"use client";

import type { Database, Invoice, Payment } from "@/types";
import {
  INVOICE_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  VERIFICATION_LABELS,
} from "@/lib/constants";
import { formatCurrency, formatDate, formatDateTime, monthLabel } from "@/lib/utils";

async function getJsPdf() {
  // Import the browser build explicitly. The package's `node` export condition
  // resolves to dist/jspdf.node.min.js, which pulls in canvg/core-js and breaks
  // Turbopack's client-component SSR bundling.
  const mod = (await import("jspdf/dist/jspdf.es.min.js")) as unknown as typeof import("jspdf");
  return mod.jsPDF;
}

function safeName(s: string) {
  return s.replace(/[^a-zA-Z0-9._-]+/g, "-");
}

export async function downloadReceiptPdf(payment: Payment, db: Database) {
  const jsPDF = await getJsPdf();
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 40;
  const contentW = pageW - margin * 2;
  const colW = (contentW - 24) / 2;
  let y = 46;

  const tenant = db.tenants.find((t) => t.id === payment.tenantId);
  const invoice = db.invoices.find((i) => i.id === payment.invoiceId);
  const org = db.settings.organization;
  const orgName = org.legalName || org.name || "Genzura";
  const reversed = payment.amount < 0;
  const pending = payment.verification === "pending";
  const balance = invoice ? Math.max(invoice.amount - invoice.amountPaid, 0) : 0;

  doc.setFillColor(31, 111, 229);
  doc.rect(0, 0, pageW, 6, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(15, 17, 21);
  doc.text(orgName, margin, y);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(107, 114, 128);
  y += 16;
  const orgLine = [org.address, org.city, org.phone, org.email].filter(Boolean).join(" · ");
  doc.text(orgLine || "Property and rental office", margin, y);
  if (org.tin) {
    y += 13;
    doc.text(`TIN: ${org.tin}`, margin, y);
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(107, 114, 128);
  doc.text("PAYMENT RECEIPT", pageW - margin, 46, { align: "right" });
  doc.setFontSize(12);
  doc.setTextColor(15, 17, 21);
  doc.text(payment.reference || payment.id, pageW - margin, 62, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(107, 114, 128);
  doc.text(formatDate(payment.date), pageW - margin, 78, { align: "right" });

  y = 112;
  doc.setFillColor(244, 245, 247);
  doc.roundedRect(margin, y, contentW, 70, 8, 8, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(107, 114, 128);
  doc.text(reversed ? "AMOUNT REVERSED" : "AMOUNT RECEIVED", margin + 16, y + 20);
  doc.setFontSize(24);
  doc.setTextColor(15, 17, 21);
  doc.text(formatCurrency(Math.abs(payment.amount)), margin + 16, y + 50);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(107, 114, 128);
  doc.text("Status", pageW - margin - 16, y + 20, { align: "right" });
  doc.setFont("helvetica", "bold");
  doc.setTextColor(15, 17, 21);
  doc.text(
    PAYMENT_STATUS_LABELS[payment.status] ?? String(payment.status),
    pageW - margin - 16,
    y + 36,
    { align: "right" },
  );

  y += 96;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(107, 114, 128);
  doc.text("FROM", margin, y);
  doc.text("TO", margin + colW + 24, y);
  y += 14;
  doc.setFontSize(10);
  doc.setTextColor(15, 17, 21);
  doc.text(orgName, margin, y);
  doc.text(tenant?.name ?? "Tenant", margin + colW + 24, y);
  y += 13;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(107, 114, 128);
  const fromLines =
    [org.address, org.city, org.phone || org.email].filter(Boolean).join(" · ") || "Rwanda";
  const toLines =
    [tenant?.address, tenant?.phone, tenant?.email].filter(Boolean).join(" · ") ||
    "Tenant account";
  const fromWrapped = doc.splitTextToSize(fromLines, colW);
  const toWrapped = doc.splitTextToSize(toLines, colW);
  doc.text(fromWrapped, margin, y);
  doc.text(toWrapped, margin + colW + 24, y);
  y += Math.max(fromWrapped.length, toWrapped.length) * 11 + 20;

  const details: Array<[string, string]> = [
    ["Invoice", invoice?.number ?? "Not linked"],
    ["Rent period", invoice ? monthLabel(invoice.period) : "—"],
    ["Due date", invoice ? formatDate(invoice.dueDate) : "—"],
    ["Payment method", PAYMENT_METHOD_LABELS[payment.method] ?? String(payment.method)],
    ["Payment date", formatDate(payment.date)],
    ["Verification", VERIFICATION_LABELS[payment.verification] ?? String(payment.verification)],
  ];
  if (payment.bankName) details.push(["Bank", payment.bankName]);
  if (payment.phone) details.push(["Mobile number", payment.phone]);
  if (payment.cashReceivedBy) details.push(["Cash received by", payment.cashReceivedBy]);
  details.push([
    "Verified by",
    payment.verifiedBy
      ? `${payment.verifiedBy}${payment.verifiedAt ? ` (${formatDateTime(payment.verifiedAt)})` : ""}`
      : "Pending verification",
  ]);

  doc.setDrawColor(231, 233, 238);
  doc.line(margin, y, pageW - margin, y);
  y += 18;
  details.forEach((row, idx) => {
    const col = idx % 2;
    const r = Math.floor(idx / 2);
    const x = margin + col * (colW + 24);
    const yy = y + r * 34;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(107, 114, 128);
    doc.text(row[0].toUpperCase(), x, yy);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(15, 17, 21);
    doc.text(doc.splitTextToSize(row[1] || "—", colW).slice(0, 2), x, yy + 12);
  });
  y += Math.ceil(details.length / 2) * 34 + 4;

  const balanceHeight = invoice ? (pending ? 122 : 108) : 52;
  doc.setFillColor(244, 245, 247);
  doc.roundedRect(margin, y, contentW, balanceHeight, 8, 8, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(107, 114, 128);
  doc.text("INVOICE BALANCE", margin + 14, y + 18);

  if (invoice) {
    const balanceRow = (label: string, value: string, offset: number, strong = false) => {
      doc.setFont("helvetica", strong ? "bold" : "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(strong ? 15 : 107, strong ? 17 : 114, strong ? 21 : 128);
      doc.text(label, margin + 14, y + offset);
      doc.text(value, pageW - margin - 14, y + offset, { align: "right" });
    };
    balanceRow("Invoice total", formatCurrency(invoice.amount), 38);
    balanceRow("Paid to date", formatCurrency(invoice.amountPaid), 54);
    balanceRow("This payment", formatCurrency(payment.amount), 70);
    doc.setDrawColor(231, 233, 238);
    doc.line(margin + 14, y + 78, pageW - margin - 14, y + 78);
    balanceRow("Balance", formatCurrency(balance), 94, true);
    if (pending) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(180, 83, 9);
      doc.text(
        "Under review: the balance updates after this payment is approved.",
        margin + 14,
        y + 112,
      );
    }
  } else {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(107, 114, 128);
    doc.text(
      `Related invoice is no longer available. Payment amount: ${formatCurrency(payment.amount)}.`,
      margin + 14,
      y + 36,
    );
  }

  y += balanceHeight + 18;

  if (payment.notes) {
    doc.setFillColor(244, 245, 247);
    doc.roundedRect(margin, y, contentW, 38, 8, 8, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(107, 114, 128);
    doc.text(
      doc.splitTextToSize(payment.notes, contentW - 24).slice(0, 2),
      margin + 12,
      y + 16,
    );
    y += 50;
  }

  y = Math.min(y, 780);
  doc.setDrawColor(231, 233, 238);
  doc.line(margin, y, pageW - margin, y);
  y += 16;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(107, 114, 128);
  doc.text(
    `Generated with Genzura · Provided by ${orgName}. This receipt confirms a payment received by ${orgName} and is not an EBM fiscal invoice.`,
    margin,
    y,
    { maxWidth: contentW - 80 },
  );
  if (payment.verification === "verified") {
    doc.setTextColor(21, 128, 61);
    doc.text("Verified", pageW - margin, y, { align: "right" });
  }

  const filename = `receipt-${safeName(payment.reference || payment.id)}.pdf`;
  doc.save(filename);
}

export async function downloadInvoicePdf(invoice: Invoice, db: Database) {
  const jsPDF = await getJsPdf();
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 48;
  const contentW = pageW - margin * 2;

  const tenant = db.tenants.find((t) => t.id === invoice.tenantId);
  const org = db.settings.organization;
  const orgName = org.name || org.legalName || "Organization";
  const preparedBy = db.users.find((user) => user.id === invoice.createdBy)?.name ?? "Staff";
  const balance = Math.max(invoice.amount - invoice.amountPaid, 0);
  const penalty = invoice.penaltyAmount ?? 0;

  const quantity = (value?: number) => (value && value > 0 ? value : 1);
  const unitPrice = (line: Invoice["lineItems"][number]) => line.unitPrice ?? line.amount;
  const lineTotal = (line: Invoice["lineItems"][number]) => quantity(line.quantity) * unitPrice(line);
  const linesTotal = invoice.lineItems.reduce((sum, line) => sum + lineTotal(line), 0);
  const grandTotal = invoice.lineItems.length ? linesTotal + penalty : invoice.amount;
  const statusLabel = INVOICE_STATUS_LABELS[invoice.status] ?? invoice.status;

  const dayMonthYear = (value: string) => {
    const date = new Date(`${value}T00:00:00`);
    if (Number.isNaN(date.getTime())) return "—";
    return `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}`;
  };
  const formatQuantity = (value: number) =>
    Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0$/, "");

  const black: [number, number, number] = [17, 17, 17];
  const grey: [number, number, number] = [107, 114, 128];
  const lightGrey: [number, number, number] = [229, 231, 235];

  // Header: organization details from settings on the left, document title on the right.
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(...black);
  doc.text(orgName, margin, 52);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...grey);
  let orgY = 67;
  if (org.tin) {
    doc.text(`TIN: ${org.tin}`, margin, orgY);
    orgY += 11;
  }
  const orgAddress = [org.address, org.city].filter(Boolean).join(", ");
  if (orgAddress) {
    const lines = doc.splitTextToSize(orgAddress, contentW / 2 - 20);
    doc.text(lines, margin, orgY);
    orgY += lines.length * 11;
  }
  if (org.phone) {
    doc.text(`Tel: ${org.phone}`, margin, orgY);
    orgY += 11;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(...black);
  doc.text("RENTAL INVOICE", pageW - margin, 46, { align: "right" });
  doc.setFontSize(11);
  doc.text(invoice.number, pageW - margin, 64, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...grey);
  doc.text(formatDate(invoice.issueDate), pageW - margin, 80, { align: "right" });
  doc.setFontSize(8);
  doc.text(String(statusLabel).toUpperCase(), pageW - margin, 94, { align: "right" });

  let y = Math.max(orgY, 104) + 6;
  doc.setDrawColor(...lightGrey);
  doc.line(margin, y, pageW - margin, y);
  y += 20;

  // Customer block
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...grey);
  doc.text("PREPARED FOR", margin, y);
  doc.text("VALID UNTIL", pageW - margin, y, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...black);
  doc.text(tenant?.name ?? "Customer", margin, y + 13);
  doc.text(dayMonthYear(invoice.dueDate), pageW - margin, y + 13, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...grey);
  const customerLines = [tenant?.phone, tenant?.email].filter(Boolean) as string[];
  customerLines.forEach((line, index) => {
    doc.text(line, margin, y + 25 + index * 11);
  });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text("PREPARED BY", pageW - margin, y + 29, { align: "right" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...black);
  doc.text(preparedBy, pageW - margin, y + 42, { align: "right" });

  y += Math.max(42, 25 + customerLines.length * 11) + 14;
  doc.setDrawColor(...lightGrey);
  doc.line(margin, y, pageW - margin, y);
  y += 20;

  // Items table
  const colQty = margin + 250;
  const colUnit = margin + 262;
  const colPrice = margin + 400;
  const colTotal = pageW - margin;

  const tableHeader = () => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...grey);
    doc.text("ITEM", margin, y);
    doc.text("QTY", colQty, y, { align: "right" });
    doc.text("UNIT", colUnit, y);
    doc.text("PRICE", colPrice, y, { align: "right" });
    doc.text("TOTAL", colTotal, y, { align: "right" });
    y += 7;
    doc.setDrawColor(...lightGrey);
    doc.line(margin, y, pageW - margin, y);
    y += 14;
  };
  tableHeader();

  for (const line of invoice.lineItems) {
    const description = doc.splitTextToSize(line.description || "Item", 225);
    const rowHeight = Math.max(description.length * 10, 11) + 10;
    if (y + rowHeight > pageH - 130) {
      doc.addPage();
      y = 56;
      tableHeader();
    }

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...black);
    doc.text(description, margin, y);
    doc.text(formatQuantity(quantity(line.quantity)), colQty, y, { align: "right" });
    doc.setTextColor(...grey);
    doc.text(line.unit ?? "month", colUnit, y);
    doc.setTextColor(...black);
    doc.text(formatCurrency(unitPrice(line)), colPrice, y, { align: "right" });
    doc.setFont("helvetica", "bold");
    doc.text(formatCurrency(lineTotal(line)), colTotal, y, { align: "right" });

    y += rowHeight;
    doc.setDrawColor(...lightGrey);
    doc.line(margin, y - 5, pageW - margin, y - 5);
  }

  if (!invoice.lineItems.length) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...grey);
    doc.text("No line items on this invoice.", margin, y);
    y += 18;
  }

  // Totals, right aligned under the table
  y += 14;
  const totalsX = pageW - margin - 190;
  doc.setDrawColor(...lightGrey);
  doc.line(totalsX, y - 8, pageW - margin, y - 8);
  y += 6;

  const totalRow = (label: string, value: string, strong = false) => {
    doc.setFont("helvetica", strong ? "bold" : "normal");
    doc.setFontSize(strong ? 11 : 9);
    doc.setTextColor(...(strong ? black : grey));
    doc.text(label, totalsX, y);
    doc.text(value, pageW - margin, y, { align: "right" });
    y += strong ? 17 : 14;
  };

  if (penalty > 0) totalRow("Penalty", formatCurrency(penalty));
  totalRow("TOTAL", formatCurrency(grandTotal), true);
  totalRow("Paid to date", formatCurrency(invoice.amountPaid));
  doc.setDrawColor(...lightGrey);
  doc.line(totalsX, y - 8, pageW - margin, y - 8);
  totalRow("Balance due", formatCurrency(balance), true);

  // Footer on every page
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    const footerY = pageH - 44;
    doc.setDrawColor(...lightGrey);
    doc.line(margin, footerY - 14, pageW - margin, footerY - 14);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...grey);
    const footerNote = db.settings.invoices.footerNote
      ? `${db.settings.invoices.footerNote} `
      : "";
    const footerLines = doc.splitTextToSize(
      `${footerNote}Generated with Genzura · Provided by ${orgName}. This rental invoice is not an EBM fiscal invoice.`,
      contentW - 70,
    );
    doc.text(footerLines, margin, footerY);
    doc.text(`Page ${page} of ${pages}`, pageW - margin, footerY, { align: "right" });
  }

  doc.save(`invoice-${safeName(invoice.number)}.pdf`);
}
