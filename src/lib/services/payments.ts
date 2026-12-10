"use client";

import type { PaymentMethod, PaymentStatus, VerificationStatus } from "@/types";
import { createClient } from "@/lib/supabase/client";
import { refreshDatabase } from "./store";

export type RecordPaymentInput = {
  invoiceId: string;
  amount: number;
  method: PaymentMethod;
  date?: string;
  phone?: string;
  bankName?: string;
  reference?: string;
  proofName?: string;
  cashReceivedBy?: string;
  notes?: string;
  status?: Extract<PaymentStatus, "completed" | "pending">;
  verification?: VerificationStatus;
  ebmReference?: string;
  actor?: string;
};

function dbMethod(method: PaymentMethod): "mtn_mobile_money" | "airtel_money" | "bank_transfer" | "cash" | "other" {
  if (method === "mtn_momo") return "mtn_mobile_money";
  if (method === "airtel_money") return "airtel_money";
  if (method === "bank_transfer") return "bank_transfer";
  if (method === "cash") return "cash";
  return "other";
}

function dbStatus(status: PaymentStatus): "pending" | "successful" | "failed" | "cancelled" | "under_review" {
  if (status === "completed") return "successful";
  if (status === "reversed") return "cancelled";
  if (status === "pending") return "pending";
  return "failed";
}

export async function recordPayment(input: RecordPaymentInput) {
  const supabase = createClient();
  const { data: inv, error: invErr } = await supabase
    .from("invoices")
    .select("id, organization_id, tenant_id")
    .eq("id", input.invoiceId)
    .maybeSingle();
  if (invErr || !inv) throw new Error(invErr?.message || "Invoice not found.");

  const status = dbStatus(input.status ?? "completed");
  const ref = `PAY-${Date.now().toString().slice(-8)}`;
  const { data, error } = await supabase
    .from("payments")
    .insert({
      organization_id: (inv as { organization_id: string }).organization_id,
      tenant_id: (inv as { tenant_id: string }).tenant_id,
      invoice_id: input.invoiceId,
      amount: Math.round(input.amount),
      payment_method: dbMethod(input.method),
      provider: input.method,
      transaction_reference: input.reference?.trim() || ref,
      phone_number: input.phone || null,
      bank_name: input.bankName || null,
      proof_document_path: input.proofName || null,
      cash_received_by: input.cashReceivedBy || null,
      payment_status: status,
      payment_date: input.date ? new Date(input.date).toISOString() : new Date().toISOString(),
      notes: input.notes || null,
      verified_by: status === "successful" ? (await supabase.auth.getUser()).data.user?.id ?? null : null,
      verified_at: status === "successful" ? new Date().toISOString() : null,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  await refreshDatabase();
  return data.id as string;
}

export async function verifyPayment(paymentId: string, decision: "approve" | "reject", reason?: string) {
  const supabase = createClient();
  const { error } = await supabase.rpc("verify_payment", {
    p_payment_id: paymentId,
    p_approve: decision === "approve",
    p_reason: reason ?? null,
  });
  if (error) throw new Error(error.message);
  await refreshDatabase();
}

export async function reversePayment(paymentId: string, reason: string) {
  const supabase = createClient();
  const { error } = await supabase.rpc("correct_payment", {
    p_payment_id: paymentId,
    p_reason: reason,
  });
  if (error) throw new Error(error.message);
  await refreshDatabase();
}

export function randomSimulationOutcome(): "success" | "failed" {
  return Math.random() > 0.2 ? "success" : "failed";
}

export async function simulateMobileMoneyPayment(input: {
  invoiceId: string;
  amount: number;
  method: "mtn_momo" | "airtel_money";
  phone: string;
  outcome: "success" | "failed";
}) {
  const supabase = createClient();
  const { data: inv, error: invErr } = await supabase
    .from("invoices")
    .select("id, organization_id, tenant_id")
    .eq("id", input.invoiceId)
    .maybeSingle();
  if (invErr || !inv) throw new Error(invErr?.message || "Invoice not found.");
  const ref = `SIM-${Date.now().toString().slice(-8)}`;
  const succeeded = input.outcome === "success";
  const { error } = await supabase.from("payments").insert({
    organization_id: (inv as { organization_id: string }).organization_id,
    tenant_id: (inv as { tenant_id: string }).tenant_id,
    invoice_id: input.invoiceId,
    amount: Math.round(input.amount),
    payment_method: input.method === "mtn_momo" ? "mtn_mobile_money" : "airtel_money",
    provider: "simulated",
    transaction_reference: ref,
    phone_number: input.phone,
    payment_status: succeeded ? "successful" : "failed",
    payment_date: new Date().toISOString(),
    notes: succeeded
      ? "Simulated Mobile Money payment. No real transaction was made."
      : "Simulated transaction declined. No invoice balance was changed.",
    verified_by: succeeded ? (await supabase.auth.getUser()).data.user?.id ?? null : null,
    verified_at: succeeded ? new Date().toISOString() : null,
  });
  if (error) throw new Error(error.message);
  await refreshDatabase();
  return ref;
}

export async function submitBankTransferProof(input: {
  invoiceId: string;
  amount: number;
  method?: "mtn_momo" | "airtel_money" | "bank_transfer" | "cash";
  bankName?: string;
  reference?: string;
  proofName?: string;
  proofPath?: string;
  cashReceivedBy?: string;
}) {
  const supabase = createClient();
  const { data: inv, error: invErr } = await supabase
    .from("invoices")
    .select("id, organization_id, tenant_id")
    .eq("id", input.invoiceId)
    .maybeSingle();
  if (invErr || !inv) throw new Error(invErr?.message || "Invoice not found.");
  const method = input.method ?? "bank_transfer";
  const dbMethod =
    method === "mtn_momo"
      ? "mtn_mobile_money"
      : method === "airtel_money"
        ? "airtel_money"
        : method === "cash"
          ? "cash"
          : "bank_transfer";
  const ref = input.reference?.trim() || `${method === "cash" ? "CASH" : method.toUpperCase().slice(0, 3)}-${Date.now().toString().slice(-8)}`;
  const { error } = await supabase.from("payments").insert({
    organization_id: (inv as { organization_id: string }).organization_id,
    tenant_id: (inv as { tenant_id: string }).tenant_id,
    invoice_id: input.invoiceId,
    amount: Math.round(input.amount),
    payment_method: dbMethod,
    provider: method === "bank_transfer" ? input.bankName || "bank" : method,
    transaction_reference: ref,
    bank_name: input.bankName?.trim() || null,
    proof_document_path: input.proofPath || input.proofName || null,
    cash_received_by: input.cashReceivedBy?.trim() || null,
    payment_status: "under_review",
    payment_date: new Date().toISOString(),
    notes:
      method === "cash"
        ? "Cash payment submitted. Awaiting verification."
        : `${method === "bank_transfer" ? "Bank transfer" : method === "mtn_momo" ? "MTN MoMo" : "Airtel Money"} payment submitted. Awaiting verification.`,
  });
  if (error) throw new Error(error.message);
  await refreshDatabase();
}
