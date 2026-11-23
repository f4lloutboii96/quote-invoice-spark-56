import { supabase } from "@/integrations/supabase/client";
import type { LineItem } from "./calc";
import { documentTotals } from "./calc";
import { generateDocumentPdf } from "./pdf";
import { fetchDocumentPrintContext } from "./document-print-context";
import { fetchActiveLogoConfig, fetchLogoConfigByVersion, prepareLogoForPdf } from "./org-logo";
import { fetchOutstandingForCustomer, CREDIT_EXCEEDED_MESSAGE } from "./credit";

export type JobStatus = "open" | "invoiced";

export interface JobRow {
  id?: string;
  number: string | null;
  title: string;
  customer_id: string | null;
  description: string | null;
  site_address: string | null;
  scheduled_date: string | null;
  customer_order_number?: string | null;
  status: JobStatus;
  notes: string | null;
  line_items: LineItem[];
}

export const JOB_STATUS_LABEL: Record<JobStatus, string> = {
  open: "Open",
  invoiced: "Invoiced",
};

/** Single source of truth: a job is Invoiced only when every work line is invoiced. */
export function computeJobStatus(items: LineItem[]): JobStatus {
  const active = (items ?? []).filter((l) => !l.deleted);
  if (active.length === 0) return "open";
  return active.every((l) => l.invoiced) ? "invoiced" : "open";
}

/** Lines eligible for the next document: active, not yet invoiced and ticked. */
export function uninvoicedLines(items: LineItem[]): LineItem[] {
  return (items ?? []).filter((l) => !l.invoiced && !l.deleted && l.selected !== false);
}


/** Organisation-wide sequential job number. */
export async function allocateJobNumber(_userId?: string): Promise<string> {
  const { data, error } = await supabase.rpc("next_org_number", { p_kind: "job" });
  if (error) throw new Error(error.message);
  return data as unknown as string;
}

async function nextDocNumber(_userId: string, kind: "quote" | "invoice") {
  const { data, error } = await supabase.rpc("next_org_number", { p_kind: kind });
  if (error) throw new Error(error.message);
  return data as unknown as string;
}

export async function saveJob(job: JobRow): Promise<JobRow> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error("Not signed in");
  const number = job.number || (await allocateJobNumber(u.user.id));
  const status = computeJobStatus(job.line_items);
  const payload = {
    user_id: u.user.id,
    number,
    title: job.title,
    customer_id: job.customer_id,
    description: job.description,
    site_address: job.site_address,
    scheduled_date: job.scheduled_date,
    customer_order_number: job.customer_order_number?.trim() || null,
    status,
    notes: job.notes,
    line_items: job.line_items as unknown as never,
  };
  if (job.id) {
    const { error } = await supabase.from("jobs").update(payload as never).eq("id", job.id);
    if (error) throw error;
    return { ...job, number, status };
  }
  const { data, error } = await supabase.from("jobs").insert(payload as never).select("id").single();
  if (error) throw error;
  return { ...job, id: (data as { id: string }).id, number, status };
}

export async function generateJobDocument(
  job: JobRow,
  kind: "quote" | "invoice",
): Promise<{ job: JobRow; documentNumber: string }> {
  const saved = await saveJob(job);
  if (!saved.id) throw new Error("The job could not be saved.");
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error("Not signed in");
  if (uninvoicedLines(saved.line_items).length === 0) {
    throw new Error("No work lines are selected for the next document. Tick at least one open work line.");
  }

  let customer: Record<string, unknown> | null = null;
  if (saved.customer_id) {
    const { data } = await supabase.from("customers").select("*").eq("id", saved.customer_id).maybeSingle();
    customer = data as Record<string, unknown> | null;
  }

  const today = new Date().toISOString().slice(0, 10);
  const endDate =
    kind === "quote"
      ? new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10)
      : new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
  const terms =
    kind === "quote"
      ? "Pro-forma valid for 30 days. This is not a VAT invoice."
      : "Payment due within 14 days of invoice date.";

  let result = saved;
  let docNumber: string;
  let docLines = uninvoicedLines(saved.line_items);
  let totals = documentTotals(docLines);

  if (kind === "quote") {
    docNumber = await nextDocNumber(u.user.id, "quote");
    const { error } = await supabase.from("quotes").insert({
      user_id: u.user.id,
      number: docNumber,
      customer_id: saved.customer_id,
      job_id: saved.id,
      status: "draft",
      issue_date: today,
      expiry_date: endDate,
      line_items: docLines as unknown as never,
      notes: null,
      terms,
      subtotal: totals.subtotal,
      discount_total: totals.discount_total,
      vat_total: totals.vat_total,
      total: totals.total,
    } as never);
    if (error) throw error;
  } else {
    if (customer && (customer.account_type as string) === "credit") {
      const outstanding = await fetchOutstandingForCustomer(saved.customer_id ?? "");
      const limit = Number((customer.credit_limit as number) || 0);
      if (outstanding + Number(totals.total || 0) > limit) {
        throw new Error(CREDIT_EXCEEDED_MESSAGE);
      }
    }

    // Atomic: the database picks the uninvoiced lines, creates the invoice,
    // locks those lines and updates the job status in one transaction.
    const { data, error } = await supabase.rpc("generate_job_invoice", {
      p_job_id: saved.id,
      p_issue_date: today,
      p_due_date: endDate,
      p_terms: terms,
      p_notes: "",
    });
    if (error) throw new Error(error.message);
    const res = data as unknown as {
      number: string;
      line_items: LineItem[];
      subtotal: number;
      discount_total: number;
      vat_total: number;
      total: number;
      job_line_items: LineItem[];
      job_status: JobStatus;
    };
    docNumber = res.number;
    docLines = res.line_items ?? [];
    totals = {
      subtotal: Number(res.subtotal ?? 0),
      discount_total: Number(res.discount_total ?? 0),
      vat_total: Number(res.vat_total ?? 0),
      total: Number(res.total ?? 0),
    };
    result = { ...saved, line_items: res.job_line_items ?? saved.line_items, status: res.job_status ?? "invoiced" };
  }

  const context = await fetchDocumentPrintContext(kind === "quote" ? "quotes" : "invoices", docNumber);

  const logo = await prepareLogoForPdf(await fetchActiveLogoConfig());

  await generateDocumentPdf(
    {
      logo,
      kind: kind === "quote" ? "Pro-forma Invoice" : "Invoice",
      number: docNumber,
      job_number: context.job_number,
      customer_order_number: context.customer_order_number,
      generated_date: context.generated_date,
      created_by: context.created_by,
      issue_date: today,
      end_date: endDate,
      end_label: kind === "quote" ? "Valid Until" : "Due",
      line_items: docLines,
      subtotal: totals.subtotal,
      discount_total: totals.discount_total,
      vat_total: totals.vat_total,
      total: totals.total,
      terms,
    },
    context.business,
    customer as never,
  );

  return { job: result, documentNumber: docNumber };
}



export interface JobDocument {
  id: string;
  kind: "Pro-forma Invoice" | "Invoice";
  number: string;
  created_at: string;
  total: number;
  line_items: LineItem[];
  notes: string | null;
  terms: string | null;
  issue_date: string;
  end_date: string | null;
  customer_id: string | null;
  subtotal: number;
  discount_total: number;
  vat_total: number;
  logo_version_id: string | null;
}

export async function fetchJobDocuments(jobId: string): Promise<JobDocument[]> {
  const [q, i] = await Promise.all([
    supabase.from("quotes").select("*").eq("job_id", jobId),
    supabase.from("invoices").select("*").eq("job_id", jobId),
  ]);
  const quotes: JobDocument[] = (q.data ?? []).map((r) => {
    const row = r as Record<string, unknown>;
    return {
      id: row.id as string,
      kind: "Pro-forma Invoice",
      number: row.number as string,
      created_at: row.created_at as string,
      total: Number(row.total ?? 0),
      line_items: (row.line_items as unknown as LineItem[]) ?? [],
      notes: (row.notes as string) ?? null,
      terms: (row.terms as string) ?? null,
      issue_date: row.issue_date as string,
      end_date: (row.expiry_date as string) ?? null,
      customer_id: (row.customer_id as string) ?? null,
      subtotal: Number(row.subtotal ?? 0),
      discount_total: Number(row.discount_total ?? 0),
      vat_total: Number(row.vat_total ?? 0),
      logo_version_id: (row.logo_version_id as string) ?? null,
    };
  });
  const invoices: JobDocument[] = (i.data ?? []).map((r) => {
    const row = r as Record<string, unknown>;
    return {
      id: row.id as string,
      kind: "Invoice",
      number: row.number as string,
      created_at: row.created_at as string,
      total: Number(row.total ?? 0),
      line_items: (row.line_items as unknown as LineItem[]) ?? [],
      notes: (row.notes as string) ?? null,
      terms: (row.terms as string) ?? null,
      issue_date: row.issue_date as string,
      end_date: (row.due_date as string) ?? null,
      customer_id: (row.customer_id as string) ?? null,
      subtotal: Number(row.subtotal ?? 0),
      discount_total: Number(row.discount_total ?? 0),
      vat_total: Number(row.vat_total ?? 0),
      logo_version_id: (row.logo_version_id as string) ?? null,
    };
  });
  return [...quotes, ...invoices].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function regenerateDocumentPdf(doc: JobDocument, jobNumber: string | null) {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error("Not signed in");
  const [context, custRes] = await Promise.all([
    fetchDocumentPrintContext(doc.kind === "Invoice" ? "invoices" : "quotes", doc.number),
    doc.customer_id
      ? supabase.from("customers").select("*").eq("id", doc.customer_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const logo = await prepareLogoForPdf(await fetchLogoConfigByVersion(doc.logo_version_id));

  await generateDocumentPdf(
    {
      logo,
      kind: doc.kind,
      number: doc.number,
      job_number: context.job_number ?? jobNumber,
      customer_order_number: context.customer_order_number,
      generated_date: context.generated_date,
      created_by: context.created_by,
      issue_date: doc.issue_date,
      end_date: doc.end_date,
      end_label: doc.kind === "Pro-forma Invoice" ? "Valid Until" : "Due",
      line_items: doc.line_items,
      subtotal: doc.subtotal,
      discount_total: doc.discount_total,
      vat_total: doc.vat_total,
      total: doc.total,
      terms: doc.terms,
    },
    context.business,
    (custRes.data as never) ?? null,
  );
}
