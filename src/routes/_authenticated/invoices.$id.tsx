import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { DocumentView, type DocumentRecord } from "@/components/document-view";
import type { LineItem } from "@/lib/calc";

export const Route = createFileRoute("/_authenticated/invoices/$id")({
  head: () => ({
    meta: [
      { title: "Invoice · TradeLedger" },
      { name: "description", content: "View a generated invoice, download the PDF and raise full or partial credits." },
      { property: "og:title", content: "Invoice · TradeLedger" },
      { property: "og:description", content: "Generated invoices are permanent records in TradeLedger." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: InvoiceDetail,
});

function InvoiceDetail() {
  const { id } = Route.useParams();
  const { data, isLoading } = useQuery({
    queryKey: ["invoice", id],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("invoices").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  if (isLoading) return <div className="text-sm text-muted-foreground">Loading…</div>;
  if (!data) return <div className="text-sm text-muted-foreground">Not found.</div>;

  const doc: DocumentRecord = {
    id: data.id,
    number: data.number,
    status: data.status,
    customer_id: data.customer_id,
    job_id: data.job_id,
    issue_date: data.issue_date,
    end_date: data.due_date,
    finalised_at: data.finalised_at,
    line_items: (data.line_items as unknown as LineItem[]) ?? [],
    notes: data.notes,
    terms: data.terms,
    subtotal: Number(data.subtotal ?? 0),
    discount_total: Number(data.discount_total ?? 0),
    vat_total: Number(data.vat_total ?? 0),
    total: Number(data.total ?? 0),
    logo_version_id: (data as { logo_version_id?: string | null }).logo_version_id ?? null,
    paid_date: data.paid_date,
  };

  return <DocumentView kind="invoice" doc={doc} />;
}
