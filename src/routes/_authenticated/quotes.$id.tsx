import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { DocumentEditor } from "@/components/document-editor";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import type { LineItem } from "@/lib/calc";
import { fetchOutstandingForCustomer, CREDIT_EXCEEDED_MESSAGE } from "@/lib/credit";

export const Route = createFileRoute("/_authenticated/quotes/$id")({ component: QuoteDetail });

function QuoteDetail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({
    queryKey: ["quote", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("quotes").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  if (isLoading) return <div className="text-sm text-muted-foreground">Loading…</div>;
  if (!data) return <div className="text-sm text-muted-foreground">Not found.</div>;

  async function setStatus(status: "accepted" | "declined" | "sent") {
    const { error } = await supabase.from("quotes").update({ status }).eq("id", id);
    if (error) toast.error(error.message); else { toast.success(`Marked ${status}`); navigate({ to: "/quotes" }); }
  }
  async function del() {
    if (!confirm("Delete this quote?")) return;
    const { error } = await supabase.from("quotes").delete().eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Deleted"); navigate({ to: "/quotes" }); }
  }
  async function duplicate() {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user || !data) return;
    const { id: _drop, created_at, updated_at, number, ...rest } = data;
    void _drop; void created_at; void updated_at;
    const { data: prof } = await supabase.from("profiles").select("quote_counter").eq("id", u.user.id).maybeSingle();
    const next = ((prof?.quote_counter as number | undefined) ?? 0) + 1;
    await supabase.from("profiles").update({ quote_counter: next } as never).eq("id", u.user.id);
    const newNumber = `Q-${new Date().getFullYear()}-${String(next).padStart(4, "0")}`;
    void number;
    const { data: inserted, error } = await supabase.from("quotes").insert({ ...rest, number: newNumber, status: "draft", user_id: u.user.id } as never).select("id").single();
    if (error) { toast.error(error.message); return; }
    toast.success("Duplicated");
    navigate({ to: "/quotes/$id", params: { id: (inserted as { id: string }).id } });
  }
  async function convert() {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user || !data) return;
    if (data.customer_id) {
      const { data: cust } = await supabase.from("customers").select("account_type,credit_limit").eq("id", data.customer_id).maybeSingle();
      const c = cust as unknown as { account_type: string; credit_limit: number } | null;
      if (c?.account_type === "credit") {
        const outstanding = await fetchOutstandingForCustomer(data.customer_id);
        if (outstanding + Number(data.total || 0) > Number(c.credit_limit || 0)) {
          toast.error(CREDIT_EXCEEDED_MESSAGE);
          return;
        }
      }
    }
    const { data: prof } = await supabase.from("profiles").select("invoice_counter").eq("id", u.user.id).maybeSingle();
    const next = ((prof?.invoice_counter as number | undefined) ?? 0) + 1;
    await supabase.from("profiles").update({ invoice_counter: next } as never).eq("id", u.user.id);
    const number = `INV-${new Date().getFullYear()}-${String(next).padStart(4, "0")}`;
    const { data: inv, error } = await supabase.from("invoices").insert({
      user_id: u.user.id, customer_id: data.customer_id, quote_id: data.id,
      number, status: "draft", issue_date: new Date().toISOString().slice(0, 10),
      due_date: new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10),
      line_items: data.line_items as never, notes: data.notes, terms: data.terms,
      subtotal: data.subtotal, discount_total: data.discount_total, vat_total: data.vat_total, total: data.total,
    } as never).select("id").single();
    if (error) { toast.error(error.message); return; }
    toast.success("Invoice created");
    navigate({ to: "/invoices/$id", params: { id: (inv as { id: string }).id } });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 justify-end">
        {data.status === "draft" && <Button variant="outline" onClick={() => setStatus("sent")}>Mark sent</Button>}
        {data.status !== "accepted" && <Button variant="outline" onClick={() => setStatus("accepted")}>Mark accepted</Button>}
        {data.status !== "declined" && <Button variant="outline" onClick={() => setStatus("declined")}>Mark declined</Button>}
        <Button variant="outline" onClick={duplicate}>Duplicate</Button>
        <Button variant="outline" onClick={convert}>Convert to invoice</Button>
        <Button variant="outline" className="text-destructive" onClick={del}>Delete</Button>
      </div>
      <DocumentEditor
        kind="quote"
        initial={{
          id: data.id, number: data.number, customer_id: data.customer_id,
          issue_date: data.issue_date, expiry_date: data.expiry_date,
          line_items: data.line_items as unknown as LineItem[],
          notes: data.notes, terms: data.terms, status: data.status,
        }}
      />
    </div>
  );
}
