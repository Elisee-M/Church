"use client";

import type { Expense } from "@/types";
import { EXPENSE_CATEGORY_LABELS } from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import { requireActiveOrganizationId } from "@/lib/organizations/client";
import { refreshDatabase } from "./store";

export type ExpenseInput = {
  title: string;
  category: Expense["category"];
  buildingId: string;
  amount: number;
  date: string;
  vendor: string;
  status: Expense["status"];
  notes?: string;
  receiptName?: string;
};

type Client = ReturnType<typeof createClient>;

async function resolveCategoryId(
  supabase: Client,
  organizationId: string,
  category: Expense["category"],
): Promise<string | null> {
  const name = EXPENSE_CATEGORY_LABELS[category] ?? category;

  const { data: existing } = await supabase
    .from("expense_categories")
    .select("id")
    .eq("organization_id", organizationId)
    .ilike("name", name)
    .limit(1);
  if (existing?.[0]?.id) return existing[0].id as string;

  const { data: created, error } = await supabase
    .from("expense_categories")
    .insert({ organization_id: organizationId, name })
    .select("id")
    .single();
  if (created?.id) return created.id as string;

  // Another request may have created the same category in the meantime.
  const { data: retry } = await supabase
    .from("expense_categories")
    .select("id")
    .eq("organization_id", organizationId)
    .ilike("name", name)
    .limit(1);
  if (retry?.[0]?.id) return retry[0].id as string;

  throw new Error(error?.message ?? "Could not save the expense category.");
}

export async function createExpense(input: ExpenseInput) {
  const supabase = createClient();
  const organizationId = await requireActiveOrganizationId(supabase);
  const categoryId = await resolveCategoryId(supabase, organizationId, input.category);
  const { data: auth } = await supabase.auth.getUser();

  const { error } = await supabase.from("expenses").insert({
    organization_id: organizationId,
    building_id: input.buildingId || null,
    category_id: categoryId,
    amount: input.amount,
    description: input.title || input.notes || null,
    expense_date: input.date,
    vendor: input.vendor || null,
    status: input.status,
    receipt_document_path: input.receiptName || null,
    recorded_by: auth.user?.id ?? null,
  });
  if (error) throw new Error(error.message);
  await refreshDatabase();
}

export async function updateExpense(id: string, patch: Partial<ExpenseInput>) {
  const supabase = createClient();
  const update: Record<string, unknown> = {};
  if (patch.amount !== undefined) update.amount = patch.amount;
  if (patch.date !== undefined) update.expense_date = patch.date;
  if (patch.title !== undefined) update.description = patch.title;
  if (patch.buildingId !== undefined) update.building_id = patch.buildingId || null;
  if (patch.vendor !== undefined) update.vendor = patch.vendor || null;
  if (patch.status !== undefined) update.status = patch.status;
  if (patch.receiptName !== undefined) update.receipt_document_path = patch.receiptName;
  if (patch.category !== undefined) {
    const organizationId = await requireActiveOrganizationId(supabase);
    update.category_id = await resolveCategoryId(supabase, organizationId, patch.category);
  }
  if (Object.keys(update).length) {
    const { error } = await supabase.from("expenses").update(update).eq("id", id);
    if (error) throw new Error(error.message);
  }
  await refreshDatabase();
}

export async function deleteExpense(id: string) {
  const supabase = createClient();
  const { error } = await supabase.from("expenses").delete().eq("id", id);
  if (error) throw new Error(error.message);
  await refreshDatabase();
}
