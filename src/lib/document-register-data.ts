import { supabase } from "@/integrations/supabase/client";
import { mapRegisterRow, type RegisterSource, type RegisterRow } from "./document-register";

// Explicit organisation filters supplement, never replace, existing RLS policies.
export async function fetchDocumentRegister(orgId: string): Promise<RegisterRow[]> {
  const fields = "id,number,issue_date,subtotal,discount_total,vat_total,total,customer:customers(name,company)";
  async function fetchAll(table: "invoices" | "quotes" | "credit_notes", select: string) {
    const rows: RegisterSource[] = [];
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase.from(table).select(select).eq("org_id", orgId).order("id").range(offset, offset + pageSize - 1);
      if (error) throw new Error(`Could not load ${table.replaceAll("_", " ")}: ${error.message}`);
      const batch = (data ?? []) as unknown as RegisterSource[];
      rows.push(...batch);
      if (batch.length < pageSize) return rows;
    }
  }
  const [invoices, quotes, credits] = await Promise.all([
    fetchAll("invoices", `${fields},status,due_date,job:jobs(number)`),
    fetchAll("quotes", `${fields},job:jobs(number)`),
    fetchAll("credit_notes", `${fields},invoice:invoices(job:jobs(number))`),
  ]);
  return [
    ...invoices.map(row => mapRegisterRow(row, "Invoice")),
    ...quotes.map(row => mapRegisterRow(row, "Pro-forma")),
    ...credits.map(row => mapRegisterRow(row, "Credit Note")),
  ];
}