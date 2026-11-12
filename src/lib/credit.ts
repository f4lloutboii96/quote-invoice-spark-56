import { supabase } from "@/integrations/supabase/client";
import { outstandingAmount } from "@/lib/payments";

export const PAYMENT_TERMS_OPTIONS = [
  "Due on Receipt",
  "7 Days",
  "14 Days",
  "30 Days",
  "60 Days",
  "Custom",
] as const;

export type AccountType = "cash" | "credit";

/** Statuses that count as unpaid / open toward the credit balance. */
export const OPEN_INVOICE_STATUSES = ["draft", "sent", "overdue"] as const;

export async function fetchOutstandingForCustomer(customerId: string, excludeInvoiceId?: string) {
  let query = supabase
    .from("invoices")
    .select("id,total,status")
    .eq("customer_id", customerId)
    .in("status", OPEN_INVOICE_STATUSES as unknown as ("draft" | "sent" | "overdue")[]);
  if (excludeInvoiceId) query = query.neq("id", excludeInvoiceId);
  const { data, error } = await query;
  if (error) throw error;
  if (!data?.length) return 0;
  const { data: credits, error: creditError } = await supabase.from("credit_notes").select("invoice_id,total").in("invoice_id", data.map(r => r.id));
  if (creditError) throw creditError;
  return data.reduce((sum, r) => sum + (r.status === "draft" ? Number(r.total) : outstandingAmount(r, (credits ?? []).filter(c => c.invoice_id === r.id).reduce((s,c) => s + Number(c.total), 0))), 0);
}

export interface CreditSummary {
  limit: number;
  outstanding: number;
  available: number;
  utilisation: number; // 0..100
  level: "ok" | "warn" | "danger";
}

export function summariseCredit(limit: number, outstanding: number): CreditSummary {
  const l = Number(limit) || 0;
  const o = Number(outstanding) || 0;
  const available = Math.max(l - o, 0);
  const utilisation = l > 0 ? Math.min((o / l) * 100, 999) : 0;
  const level: CreditSummary["level"] =
    utilisation > 90 ? "danger" : utilisation >= 70 ? "warn" : "ok";
  return { limit: l, outstanding: o, available, utilisation, level };
}

export const CREDIT_EXCEEDED_MESSAGE =
  "This customer has exceeded their approved trade credit limit. Reduce the invoice amount, record payment against existing invoices, or increase the customer's credit limit before creating this invoice.";
