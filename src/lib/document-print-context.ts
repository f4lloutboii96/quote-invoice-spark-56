import { supabase } from "@/integrations/supabase/client";

/** Read attribution from the saved document, never from the user downloading it. */
export async function fetchDocumentPrintContext(table: "invoices" | "quotes" | "credit_notes", number: string) {
  const { data: document, error } = await supabase.from(table).select("*").eq("number", number).single();
  if (error) throw error;
  if (!document.org_id) throw new Error("The document has no organisation association.");
  const [orgResult, memberResult] = await Promise.all([
    supabase.from("organisations").select("*").eq("id", document.org_id).single(),
    supabase.from("organisation_members").select("user_number").eq("org_id", document.org_id).eq("user_id", document.user_id).maybeSingle(),
  ]);
  if (orgResult.error) throw orgResult.error;
  if (memberResult.error) throw memberResult.error;
  let jobId = "job_id" in document ? document.job_id : null;
  if ("invoice_id" in document) {
    const invoice = await supabase.from("invoices").select("job_id").eq("id", document.invoice_id).single();
    if (invoice.error) throw invoice.error;
    jobId = invoice.data.job_id;
  }
  const job = jobId ? await supabase.from("jobs").select("number").eq("id", jobId).maybeSingle() : null;
  if (job?.error) throw job.error;
  return {
    business: { ...orgResult.data, business_name: orgResult.data.name },
    generated_date: "finalised_at" in document ? document.finalised_at || document.created_at : document.created_at,
    created_by: memberResult.data ? String(memberResult.data.user_number).padStart(4, "0") : null,
    job_number: job?.data?.number ?? null,
    customer_order_number: document.customer_order_number,
  };
}