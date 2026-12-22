"use client";

import { createClient } from "@/lib/supabase/client";
import { requireActiveOrganizationId } from "@/lib/organizations/client";
import { refreshDatabase } from "./store";

export async function generateMonthlyInvoices(period: string, tenantId?: string, dueDate?: string) {
  const supabase = createClient();
  const organizationId = await requireActiveOrganizationId(supabase);
  const [y, m] = period.split("-").map(Number);
  const start = `${period}-01`;
  const endDate = new Date(y, m, 0).toISOString().slice(0, 10);

  if (dueDate) {
    if (dueDate.slice(0, 7) !== period) {
      throw new Error("The due date must be inside the billing month.");
    }
    const dueDay = Number(dueDate.slice(8, 10));
    if (dueDay < 1 || dueDay > 28) {
      throw new Error("Choose a due date between the 1st and 28th so it exists in every month.");
    }
  }

  const { data, error } = await supabase.rpc("generate_monthly_invoices", {
    p_organization_id: organizationId,
    p_period_start: start,
    p_period_end: endDate,
    p_issue_date: new Date().toISOString().slice(0, 10),
    p_due_day: dueDate ? Number(dueDate.slice(8, 10)) : null,
    p_tenant_id: tenantId ?? null,
  });
  if (error) throw new Error(error.message);
  await refreshDatabase();
  return Number(data ?? 0);
}

export async function recordEbmReference(
  invoiceId: string,
  reference: string,
  attachDocument: boolean,
  documentName?: string,
  documentPath?: string,
) {
  const supabase = createClient();
  const { data: inv } = await supabase
    .from("invoices")
    .select("id, organization_id, tenant_id")
    .eq("id", invoiceId)
    .single();
  if (!inv) throw new Error("Invoice not found.");
  const payload = {
    organization_id: (inv as { organization_id: string }).organization_id,
    invoice_id: invoiceId,
    tenant_id: (inv as { tenant_id: string }).tenant_id,
    ebm_reference: reference.trim(),
    document_path: attachDocument ? (documentPath || documentName || null) : null,
    issued_at: new Date().toISOString(),
  };
  // Try update existing record for invoice, else insert
  const { data: existing } = await supabase
    .from("ebm_records")
    .select("id")
    .eq("invoice_id", invoiceId)
    .limit(1)
    .maybeSingle();
  if (existing?.id) {
    const { error } = await supabase.from("ebm_records").update(payload).eq("id", existing.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from("ebm_records").insert(payload);
    if (error) throw new Error(error.message);
  }
  await refreshDatabase();
}

export async function updateInvoiceNotes(invoiceId: string, notes: string) {
  const supabase = createClient();
  const { error } = await supabase.from("invoices").update({ notes }).eq("id", invoiceId);
  if (error) throw new Error(error.message);
  await refreshDatabase();
}

/** Edit the fields that are safe to change on an existing invoice. */
export async function updateInvoiceDetails(
  invoiceId: string,
  input: { dueDate?: string; notes?: string },
) {
  const supabase = createClient();
  const patch: Record<string, unknown> = {};
  if (input.dueDate) patch.due_date = input.dueDate;
  if (input.notes !== undefined) patch.notes = input.notes.trim() || null;
  if (!Object.keys(patch).length) return;

  const { error } = await supabase.from("invoices").update(patch).eq("id", invoiceId);
  if (error) throw new Error(error.message);
  await refreshDatabase();
}

/** Move an unpaid invoice through its lifecycle using the existing status enum. */
export async function setInvoiceStatus(invoiceId: string, status: "issued" | "cancelled") {
  const supabase = createClient();
  const { error } = await supabase.from("invoices").update({ status }).eq("id", invoiceId);
  if (error) throw new Error(error.message);
  await refreshDatabase();
}
