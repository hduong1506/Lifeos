import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { unwrap } from "@/lib/errors";
import type { Budget, Transaction, TransactionType } from "@/types/models";

const db = () => getSupabaseBrowserClient();

export async function listTransactions(fromDate?: string, toDate?: string): Promise<Transaction[]> {
  let q = db().from("transactions").select("*").order("occurred_on", { ascending: false }).order("created_at", { ascending: false });
  if (fromDate) q = q.gte("occurred_on", fromDate);
  if (toDate) q = q.lte("occurred_on", toDate);
  return unwrap(await q);
}

export async function createTransaction(input: {
  type: TransactionType;
  amount: number;
  currency: string;
  category: string;
  note?: string | null;
  occurred_on: string;
}): Promise<Transaction> {
  return unwrap(await db().from("transactions").insert(input).select("*").single());
}

export async function updateTransaction(
  id: string,
  patch: Partial<{ type: TransactionType; amount: number; currency: string; category: string; note: string | null; occurred_on: string }>,
): Promise<Transaction> {
  return unwrap(await db().from("transactions").update(patch).eq("id", id).select("*").single());
}

export async function deleteTransaction(id: string): Promise<void> {
  unwrap(await db().from("transactions").delete().eq("id", id));
}

export async function listBudgets(month: string): Promise<Budget[]> {
  return unwrap(await db().from("budgets").select("*").eq("month", month).order("category", { nullsFirst: true }));
}

export async function upsertBudget(input: { category: string | null; amount: number; month: string }): Promise<Budget> {
  // Check existing because unique index uses NULLS NOT DISTINCT.
  let q = db().from("budgets").select("id").eq("month", input.month);
  q = input.category === null ? q.is("category", null) : q.eq("category", input.category);
  const existing = unwrap<{ id: string } | null>(await q.maybeSingle());
  if (existing) {
    return unwrap(await db().from("budgets").update({ amount: input.amount }).eq("id", existing.id).select("*").single());
  }
  return unwrap(await db().from("budgets").insert(input).select("*").single());
}

export async function deleteBudget(id: string): Promise<void> {
  unwrap(await db().from("budgets").delete().eq("id", id));
}
