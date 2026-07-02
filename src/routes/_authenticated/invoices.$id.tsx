import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { DocumentEditor } from "@/components/document-editor";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import type { LineItem } from "@/lib/calc";

export const Route = createFileRoute("/_authenticated/invoices/$id")({ component: InvoiceDetail });

function InvoiceDetail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({
    queryKey: ["invoice", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("invoices").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  if (isLoading) return <div className="text-sm text-muted-foreground">Loading…</div>;
  if (!data) return <div className="text-sm text-muted-foreground">Not found.</div>;

  async function setStatus(status: "sent" | "paid" | "cancelled" | "overdue") {
    const patch: Record<string, unknown> = { status };
    if (status === "paid") patch.paid_date = new Date().toISOString().slice(0, 10);
    const { error } = await supabase.from("invoices").update(patch as never).eq("id", id);
    if (error) toast.error(error.message); else { toast.success(`Marked ${status}`); navigate({ to: "/invoices" }); }
  }
  async function del() {
    if (!confirm("Delete this invoice?")) return;
    const { error } = await supabase.from("invoices").delete().eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Deleted"); navigate({ to: "/invoices" }); }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 justify-end">
        {data.status === "draft" && <Button variant="outline" onClick={() => setStatus("sent")}>Mark sent</Button>}
        {data.status !== "paid" && <Button onClick={() => setStatus("paid")}>Mark paid</Button>}
        {data.status !== "cancelled" && <Button variant="outline" onClick={() => setStatus("cancelled")}>Cancel</Button>}
        <Button variant="outline" className="text-destructive" onClick={del}>Delete</Button>
      </div>
      <DocumentEditor
        kind="invoice"
        initial={{
          id: data.id, number: data.number, customer_id: data.customer_id,
          issue_date: data.issue_date, due_date: data.due_date,
          line_items: data.line_items as unknown as LineItem[],
          notes: data.notes, terms: data.terms, status: data.status,
        }}
      />
    </div>
  );
}
