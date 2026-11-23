import { supabase } from "@/integrations/supabase/client";
import type { LineItem } from "./calc";
import { generateDocumentPdf } from "./pdf";
import { fetchDocumentPrintContext } from "./document-print-context";
import { fetchLogoConfigByVersion, prepareLogoForPdf } from "./org-logo";

export interface CreditNote {
  id: string;
  invoice_id: string;
  customer_id: string | null;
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
  logo_version_id: string | null;
}

export interface CreditNoteListRow extends CreditNote {
  customer_name: string | null;
  invoice_number: string | null;
}

function mapRow(r: unknown): CreditNote {
  const row = r as Record<string, unknown>;
  return {
    id: row.id as string,
    invoice_id: row.invoice_id as string,
    customer_id: (row.customer_id as string) ?? null,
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
    logo_version_id: (row.logo_version_id as string) ?? null,
  };
}

export async function fetchCreditNotes(invoiceId: string): Promise<CreditNote[]> {
  const { data, error } = await supabase
    .from("credit_notes")
    .select("*")
    .eq("invoice_id", invoiceId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapRow);
}

/** All credits for the signed-in user's organisation (RLS scoped). */
export async function fetchAllCreditNotes(): Promise<CreditNoteListRow[]> {
  const { data, error } = await supabase
    .from("credit_notes")
    .select("*, customer:customers(name,company), invoice:invoices(number)")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r) => {
    const row = r as Record<string, unknown>;
    const cust = row.customer as { name?: string | null; company?: string | null } | null;
    const inv = row.invoice as { number?: string | null } | null;
    return {
      ...mapRow(row),
      customer_name: cust?.company || cust?.name || null,
      invoice_number: inv?.number ?? null,
    };
  });
}

export async function fetchCreditNote(id: string): Promise<CreditNoteListRow | null> {
  const { data, error } = await supabase
    .from("credit_notes")
    .select("*, customer:customers(name,company), invoice:invoices(number)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = data as Record<string, unknown>;
  const cust = row.customer as { name?: string | null; company?: string | null } | null;
  const inv = row.invoice as { number?: string | null } | null;
  return {
    ...mapRow(row),
    customer_name: cust?.company || cust?.name || null,
    invoice_number: inv?.number ?? null,
  };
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
): Promise<{ id: string; number: string; total: number; is_full: boolean }> {
  const { data, error } = await supabase.rpc("create_invoice_credit", {
    p_invoice_id: invoiceId,
    p_lines: lines as unknown as never,
    p_reason: reason || undefined,
  });
  if (error) throw new Error(error.message);
  return data as unknown as { id: string; number: string; total: number; is_full: boolean };
}

/** Produce the CREDIT PDF using the shared document layout. */
export async function generateCreditPdf(note: CreditNote, invoiceNumber: string | null) {
  const [context, custRes] = await Promise.all([
    fetchDocumentPrintContext("credit_notes", note.number),
    note.customer_id
      ? supabase.from("customers").select("*").eq("id", note.customer_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const logo = await prepareLogoForPdf(await fetchLogoConfigByVersion(note.logo_version_id));

  await generateDocumentPdf(
    {
      logo,
      kind: "Credit",
      number: note.number,
      job_number: context.job_number,
      customer_order_number: context.customer_order_number,
      generated_date: context.generated_date,
      created_by: context.created_by,
      issue_date: note.issue_date ?? note.created_at,
      end_date: null,
      original_ref: invoiceNumber,
      credit_type: note.is_full ? "Full Credit" : "Partial Credit",
      line_items: note.line_items,
      subtotal: note.subtotal,
      discount_total: note.discount_total,
      vat_total: note.vat_total,
      total: note.total,
      credit_reason: note.reason,
      terms: null,
    },
    context.business,
    (custRes.data as never) ?? null,
  );
}
