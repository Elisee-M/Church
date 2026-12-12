"use client";

import type { Database, Invoice, Payment } from "@/types";
import {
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
  doc.text(orgLine || "Church property and rental office", margin, y);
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
  const margin = 40;
  let y = 46;

  const tenant = db.tenants.find((t) => t.id === invoice.tenantId);
  const org = db.settings.organization;
  const balance = Math.max(invoice.amount - invoice.amountPaid, 0);

  doc.setFillColor(20, 43, 74);
  doc.rect(0, 0, pageW, 8, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(20, 43, 74);
  doc.text(org.name || "Genzura", margin, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(100);
  y += 18;
  doc.text("Rental Invoice (not an EBM fiscal invoice)", margin, y);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text("Invoice", pageW - margin, 40, { align: "right" });
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(invoice.number, pageW - margin, 58, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text(`Issued: ${formatDate(invoice.issueDate)}`, pageW - margin, 74, { align: "right" });
  doc.text(`Due: ${formatDate(invoice.dueDate)}`, pageW - margin, 88, { align: "right" });

  y = 110;
  doc.setDrawColor(226);
  doc.line(margin, y, pageW - margin, y);
  y += 18;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text("FROM", margin, y);
  doc.text("BILLED TO", pageW / 2 + 10, y);
  y += 14;
  doc.setFont("helvetica", "bold");
  doc.setTextColor(15, 23, 42);
  doc.text(org.legalName || org.name || "Genzura", margin, y);
  doc.text(tenant?.name ?? "Tenant", pageW / 2 + 10, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(90);
  y += 14;
  const fromLines = [org.address, org.tin ? `TIN: ${org.tin}` : ""].filter(Boolean).join("\n");
  const toLines = [tenant?.email, tenant?.phone, tenant?.tin ? `TIN: ${tenant.tin}` : ""].filter(Boolean).join("\n");
  doc.text(doc.splitTextToSize(fromLines || "—", pageW / 2 - margin - 10), margin, y);
  doc.text(doc.splitTextToSize(toLines || "—", pageW / 2 - margin - 10), pageW / 2 + 10, y);
  y += 46;
  doc.line(margin, y, pageW - margin, y);
  y += 20;

  // Table header
  doc.setFont("helvetica", "bold");
  doc.setTextColor(100);
  doc.text("Description", margin, y);
  doc.text("Amount", pageW - margin, y, { align: "right" });
  y += 8;
  doc.line(margin, y, pageW - margin, y);
  y += 16;
  doc.setFont("helvetica", "normal");
  doc.setTextColor(15, 23, 42);
  for (const line of invoice.lineItems ?? []) {
    if (y > 720) { doc.addPage(); y = 50; }
    const desc = doc.splitTextToSize(line.description || "Item", pageW - margin * 2 - 120);
    doc.text(desc, margin, y);
    doc.setFont("helvetica", "bold");
    doc.text(formatCurrency(line.amount), pageW - margin, y, { align: "right" });
    doc.setFont("helvetica", "normal");
    y += Math.max(16, desc.length * 12);
  }

  y += 8;
  doc.line(margin, y, pageW - margin, y);
  y += 18;
  const totalsX = pageW - margin - 180;
  const row = (label: string, value: string, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setTextColor(bold ? 15 : 100, bold ? 23 : 100, bold ? 42 : 100);
    doc.text(label, totalsX, y);
    doc.text(value, pageW - margin, y, { align: "right" });
    y += 16;
  };
  row("Subtotal", formatCurrency(invoice.amount));
  row("Paid to date", formatCurrency(invoice.amountPaid));
  row("Balance due", formatCurrency(balance), true);

  y += 10;
  doc.setDrawColor(226);
  doc.line(margin, y, pageW - margin, y);
  y += 16;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(120);
  const footer = db.settings.invoices.footerNote || "";
  if (footer) {
    doc.text(doc.splitTextToSize(footer, pageW - margin * 2), margin, y);
    y += 14;
  }
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(120);
  doc.text(
    `Generated with Genzura · Provided by ${org.name || "the organization"}`,
    margin,
    y,
  );

  doc.save(`invoice-${safeName(invoice.number)}.pdf`);
}
