import { supabase } from "@/integrations/supabase/client";
import type { LineItem } from "./calc";

export interface CreditNote {
  id: string;
  invoice_id: string;
  number: string;
  reason: string | null;
  is_full: boolean;
  line_items: LineItem[];
  subtotal: number;
  discount_total: number;
  vat_total: number;
  total: number;
  issue_date: string;
  created_at: string;
}

export async function fetchCreditNotes(invoiceId: string): Promise<CreditNote[]> {
  const { data, error } = await supabase
    .from("credit_notes")
    .select("*")
    .eq("invoice_id", invoiceId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r) => {
    const row = r as Record<string, unknown>;
    return {
      id: row.id as string,
      invoice_id: row.invoice_id as string,
      number: row.number as string,
      reason: (row.reason as string) ?? null,
      is_full: !!row.is_full,
      line_items: (row.line_items as unknown as LineItem[]) ?? [],
      subtotal: Number(row.subtotal ?? 0),
      discount_total: Number(row.discount_total ?? 0),
      vat_total: Number(row.vat_total ?? 0),
      total: Number(row.total ?? 0),
      issue_date: row.issue_date as string,
      created_at: row.created_at as string,
    };
  });
}

/** Quantity already credited per invoice line id. */
export function creditedQuantities(notes: CreditNote[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const n of notes) {
    for (const l of n.line_items ?? []) {
      map[l.id] = (map[l.id] ?? 0) + Number(l.quantity || 0);
    }
  }
  return map;
}

export async function createInvoiceCredit(
  invoiceId: string,
  lines: { id: string; quantity: number }[],
  reason: string,
): Promise<{ number: string; total: number; is_full: boolean }> {
  const { data, error } = await supabase.rpc("create_invoice_credit", {
    p_invoice_id: invoiceId,
    p_lines: lines as unknown as never,
    p_reason: reason || undefined,
  });
  if (error) throw new Error(error.message);
  return data as unknown as { number: string; total: number; is_full: boolean };
}
