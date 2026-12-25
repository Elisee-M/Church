"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Download,
  FileBadge,
  FileText,
  FileUp,
  FolderOpen,
  Loader2,
  ReceiptText,
  ScrollText,
  Search,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import type { AppDocument, DocumentType, Invoice, Payment } from "@/types";

import { formatDate } from "@/lib/utils";
import { useDatabase, usePageReady } from "@/hooks/use-database";
import { useCurrentTenantId } from "@/hooks/use-current-tenant";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { EmptyState, LoadingPanel } from "@/components/shared/states";
import { RentalInvoiceDocument } from "@/components/documents/rental-invoice";
import { PaymentReceiptDocument } from "@/components/documents/payment-receipt";
import { EbmReferencePanel } from "@/components/documents/ebm-panel";
import { PrintButton } from "@/components/shared/print-button";
import { downloadInvoicePdf, downloadReceiptPdf } from "@/lib/pdf/download";
import { createClient } from "@/lib/supabase/client";
import { requireActiveOrganizationId } from "@/lib/organizations/client";
import {
  downloadTenantDocumentFile,
  formatFileSize,
  listTenantDocumentFiles,
  uploadTenantDocumentFile,
  type StoredTenantDocument,
} from "@/lib/storage/tenant-documents";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const DOC_META: Record<DocumentType, { label: string; icon: typeof FileText; tone: string; note: string }> = {
  rental_invoice: {
    label: "Rental invoice",
    icon: FileText,
    tone: "bg-accent text-primary dark:text-foreground",
    note: "Issued by Genzura for rent due.",
  },
  payment_receipt: {
    label: "Payment receipt",
    icon: ReceiptText,
    tone: "bg-success/10 text-success",
    note: "Confirms money received.",
  },
  ebm_invoice: {
    label: "EBM fiscal reference",
    icon: FileBadge,
    tone: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
    note: "Issued externally — reference stored only.",
  },
  agreement: {
    label: "Agreement",
    icon: ScrollText,
    tone: "bg-accent text-primary dark:text-foreground",
    note: "Rental agreement summary.",
  },
};

export function TenantDocuments() {
  const db = useDatabase();
  const ready = usePageReady();
  const [preview, setPreview] = React.useState<
    | { kind: "invoice"; invoice: Invoice }
    | { kind: "receipt"; payment: Payment }
    | { kind: "ebm"; invoice: Invoice }
    | null
  >(null);
  const tenantId = useCurrentTenantId();
  const tenant = db.tenants.find((item) => item.id === tenantId);
  const documents = db.documents
    .filter((document) => document.tenantId === tenantId)
    .sort((a, b) => b.date.localeCompare(a.date));
  const uploadInput = React.useRef<HTMLInputElement>(null);
  const [organizationId, setOrganizationId] = React.useState("");
  const [uploads, setUploads] = React.useState<StoredTenantDocument[]>([]);
  const [uploadsLoading, setUploadsLoading] = React.useState(true);
  const [uploading, setUploading] = React.useState(false);
  const [documentQuery, setDocumentQuery] = React.useState("");
  const [fileQuery, setFileQuery] = React.useState("");

  const documentQueryNormalized = documentQuery.trim().toLowerCase();
  const visibleDocuments = documentQueryNormalized
    ? documents.filter((document) => {
        const meta = DOC_META[document.type];
        return [document.name, meta?.label ?? document.type, document.type]
          .join(" ")
          .toLowerCase()
          .includes(documentQueryNormalized);
      })
    : documents;
  const fileQueryNormalized = fileQuery.trim().toLowerCase();
  const visibleUploads = fileQueryNormalized
    ? uploads.filter((file) => file.name.toLowerCase().includes(fileQueryNormalized))
    : uploads;

  const loadUploads = React.useCallback(async () => {
    if (!tenantId) {
      setUploadsLoading(false);
      return;
    }
    try {
      const orgId = await requireActiveOrganizationId(createClient());
      setOrganizationId(orgId);
      setUploads(await listTenantDocumentFiles(orgId, tenantId));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load your uploaded files.");
    } finally {
      setUploadsLoading(false);
    }
  }, [tenantId]);

  React.useEffect(() => {
    // The state updates happen after the storage request resolves, not during render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadUploads();
  }, [loadUploads]);

  const handleUpload = async (file: File | undefined) => {
    if (!file || !tenantId) return;
    setUploading(true);
    try {
      const orgId = organizationId || (await requireActiveOrganizationId(createClient()));
      await uploadTenantDocumentFile(orgId, tenantId, file);
      toast.success("File uploaded", {
        description: "Your property team can now see this file in your private workspace.",
      });
      await loadUploads();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not upload file.");
    } finally {
      setUploading(false);
      if (uploadInput.current) uploadInput.current.value = "";
    }
  };

  if (!ready) {
    return (
      <>
        <PageHeader title="My documents" description="Loading your documents…" />
        <LoadingPanel />
      </>
    );
  }

  const openDocument = (document: AppDocument) => {
    if (document.type === "rental_invoice") {
      const invoice = db.invoices.find((item) => item.id === (document.invoiceId ?? document.relatedId));
      if (invoice) setPreview({ kind: "invoice", invoice });
      return;
    }
    if (document.type === "payment_receipt") {
      const payment = db.payments.find((item) => item.id === (document.paymentId ?? document.relatedId));
      if (payment) setPreview({ kind: "receipt", payment });
      return;
    }
    if (document.type === "ebm_invoice") {
      const invoice = db.invoices.find((item) => item.id === (document.invoiceId ?? document.relatedId));
      if (invoice) setPreview({ kind: "ebm", invoice });
      return;
    }
    toast.message("Agreement document", {
      description: "Agreement PDFs are available from the property team. A summary is shown under My rentals.",
    });
  };

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="My documents"
        description="Invoices, receipts and fiscal references related to your rental. Each document type is kept separate."
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href="/tenant/rentals">
              View agreements <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {[
          { type: "rental_invoice" as const, count: documents.filter((d) => d.type === "rental_invoice").length },
          { type: "payment_receipt" as const, count: documents.filter((d) => d.type === "payment_receipt").length },
          { type: "ebm_invoice" as const, count: documents.filter((d) => d.type === "ebm_invoice").length },
        ].map((item) => {
          const meta = DOC_META[item.type];
          return (
            <div key={item.type} className="rounded-card bg-surface p-3.5">
              <div className="flex items-center gap-2.5">
                <span className={`flex size-8 items-center justify-center rounded-lg ${meta.tone}`}>
                  <meta.icon className="size-3.5" />
                </span>
                <div>
                  <p className="text-xs font-medium">{meta.label}s</p>
                  <p className="text-xs text-muted-foreground">{item.count} on file</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <SectionCard
        title="Document library"
        description="Only documents related to your account are shown"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-auto sm:max-w-[220px]">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={documentQuery}
                onChange={(event) => setDocumentQuery(event.target.value)}
                placeholder="Search documents…"
                className="h-9 rounded-input bg-background pl-12 text-sm"
              />
            </div>
            <Badge variant="neutral">{visibleDocuments.length} files</Badge>
          </div>
        }
      >
        {visibleDocuments.length === 0 ? (
          <EmptyState
            icon={FolderOpen}
            title={documentQueryNormalized ? "No matches" : "No documents yet"}
            description={
              documentQueryNormalized
                ? "Try a different name or type."
                : "Invoices, receipts and agreement documents will appear here as they are issued."
            }
          />
        ) : (
          <div className="divide-y divide-border/70">
            {visibleDocuments.map((document) => {
              const meta = DOC_META[document.type];
              return (
                <div key={document.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                  <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${meta.tone}`}>
                    <meta.icon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium">{document.name}</p>
                      <Badge variant="neutral" className="h-4 px-1.5 text-xs">
                        {meta.label}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {formatDate(document.date)} · {document.fileSize} · {document.mime} · {meta.note}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => openDocument(document)}>
                      View
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={async () => {
                        try {
                          if (document.type === "payment_receipt") {
                            const payment = db.payments.find((p) => p.id === (document.paymentId ?? document.relatedId));
                            if (!payment) throw new Error("Receipt not found.");
                            await downloadReceiptPdf(payment, db);
                            return;
                          }
                          if (document.type === "rental_invoice") {
                            const invoice = db.invoices.find((i) => i.id === (document.invoiceId ?? document.relatedId));
                            if (!invoice) throw new Error("Invoice not found.");
                            await downloadInvoicePdf(invoice, db);
                            return;
                          }
                          toast.message("Download unavailable", {
                            description: "A downloadable file is not available for this document yet.",
                          });
                        } catch (error) {
                          toast.error(error instanceof Error ? error.message : "Could not download document.");
                        }
                      }}
                    >
                      <Download className="size-3.5" />
                      <span className="sr-only">Download</span>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      <SectionCard
        className="mt-4"
        title="Uploaded files"
        description="Private files you share with the property team"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-auto sm:max-w-[200px]">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={fileQuery}
                onChange={(event) => setFileQuery(event.target.value)}
                placeholder="Search files…"
                className="h-9 rounded-input bg-background pl-12 text-sm"
              />
            </div>
            <input
              ref={uploadInput}
              type="file"
              className="hidden"
              onChange={(event) => void handleUpload(event.target.files?.[0])}
            />
            <Button
              variant="outline"
              size="sm"
              disabled={uploading}
              onClick={() => uploadInput.current?.click()}
            >
              {uploading ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <FileUp className="size-3.5" />
              )}
              Upload file
            </Button>
          </div>
        }
      >
        {uploadsLoading ? (
          <div className="flex items-center justify-center gap-2 px-5 py-10 text-xs text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading uploaded files…
          </div>
        ) : visibleUploads.length === 0 ? (
          <EmptyState
            icon={FileUp}
            title={fileQueryNormalized ? "No matches" : "No uploaded files"}
            description={
              fileQueryNormalized
                ? "Try a different file name."
                : "Upload a bank slip, signed agreement or any document the property team should keep on file."
            }
          />
        ) : (
          <div className="divide-y divide-border/70">
            {visibleUploads.map((file) => (
              <div key={file.path} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-primary dark:text-foreground">
                  <FolderOpen className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{file.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {file.createdAt ? `${formatDate(file.createdAt)} · ` : ""}
                    {formatFileSize(file.size)} · {file.mime}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={async () => {
                    try {
                      await downloadTenantDocumentFile(file.path);
                    } catch (error) {
                      toast.error(error instanceof Error ? error.message : "Could not open file.");
                    }
                  }}
                >
                  <Download className="size-3.5" /> Download
                </Button>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <div className="mt-4 rounded-card bg-surface px-4 py-3">
        <div className="flex items-start gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-primary dark:text-foreground">
            <ShieldCheck className="size-4" />
          </span>
          <div>
            <p className="text-xs font-semibold">Document types are kept distinct</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              Rental invoices show what you owe. Payment receipts confirm money received. EBM fiscal
              references are issued externally and are never generated inside Genzura.
            </p>
          </div>
        </div>
      </div>

      {preview?.kind === "invoice" && (
        <Dialog open onOpenChange={(open) => !open && setPreview(null)}>
          <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Rental invoice</DialogTitle>
              <DialogDescription>{preview.invoice.number} - rental invoice document</DialogDescription>
            </DialogHeader>
            <RentalInvoiceDocument invoice={preview.invoice} tenant={tenant} />
            <div className="flex justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  try {
                    await downloadInvoicePdf(preview.invoice, db);
                  } catch (error) {
                    toast.error(error instanceof Error ? error.message : "Could not download invoice PDF.");
                  }
                }}
              >
                <Download className="size-3.5" /> Download PDF
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {preview?.kind === "receipt" && (
        <Dialog open onOpenChange={(open) => !open && setPreview(null)}>
          <DialogContent className="max-h-[92dvh] overflow-y-auto p-0 sm:max-w-lg">
            <div className="p-4 pb-0">
              <DialogHeader>
                <DialogTitle>Payment receipt</DialogTitle>
                <DialogDescription>{preview.payment.reference}</DialogDescription>
              </DialogHeader>
            </div>
            <div className="print-area p-2 sm:p-4">
              <PaymentReceiptDocument payment={preview.payment} />
            </div>
            <div className="flex justify-end gap-2 border-t border-border p-4">
              <PrintButton />
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  try {
                    await downloadReceiptPdf(preview.payment, db);
                  } catch (error) {
                    toast.error(error instanceof Error ? error.message : "Could not download receipt PDF.");
                  }
                }}
              >
                <Download className="size-3.5" /> Download PDF
              </Button>
              <Button size="sm" onClick={() => setPreview(null)}>Close</Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {preview?.kind === "ebm" && (
        <Dialog open onOpenChange={(open) => !open && setPreview(null)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>EBM fiscal reference</DialogTitle>
              <DialogDescription>
                {preview.invoice.number} · issued externally by the fiscal system
              </DialogDescription>
            </DialogHeader>
            <EbmReferencePanel invoice={preview.invoice} />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
