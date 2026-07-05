import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CustomerPicker } from "@/components/customer-picker";
import { LineItemsEditor } from "@/components/line-items-editor";
import { documentTotals, emptyLine, type LineItem } from "@/lib/calc";
import { formatMoney } from "@/lib/format";
import { useProfile } from "@/hooks/use-profile";
import { toast } from "sonner";
import { generateDocumentPdf } from "@/lib/pdf";
import { fetchOutstandingForCustomer, CREDIT_EXCEEDED_MESSAGE } from "@/lib/credit";
import { Download, Save } from "lucide-react";

export type DocKind = "quote" | "invoice";

export interface DocRow {
  id?: string;
  number: string;
  customer_id: string | null;
  issue_date: string;
  expiry_date?: string | null;
  due_date?: string | null;
  line_items: LineItem[];
  notes: string | null;
  terms: string | null;
  status: string;
}

interface Props {
  kind: DocKind;
  initial?: DocRow;
}

async function nextNumber(kind: DocKind) {
  const { data: userRes } = await supabase.auth.getUser();
  if (!userRes.user) throw new Error("Not signed in");
  const col = kind === "quote" ? "quote_counter" : "invoice_counter";
  const { data: prof } = await supabase.from("profiles").select(col).eq("id", userRes.user.id).maybeSingle();
  const rec = prof as unknown as Record<string, number> | null;
  const next = ((rec?.[col] as number | undefined) ?? 0) + 1;
  await supabase.from("profiles").update({ [col]: next } as never).eq("id", userRes.user.id);
  const year = new Date().getFullYear();
  const prefix = kind === "quote" ? "Q" : "INV";
  return `${prefix}-${year}-${String(next).padStart(4, "0")}`;
}

export function DocumentEditor({ kind, initial }: Props) {
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const [form, setForm] = useState<DocRow>(
    initial ?? {
      number: "",
      customer_id: null,
      issue_date: new Date().toISOString().slice(0, 10),
      expiry_date: kind === "quote" ? new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10) : null,
      due_date: kind === "invoice" ? new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10) : null,
      line_items: [emptyLine()],
      notes: "",
      terms: kind === "quote" ? "Quote valid for 30 days. 50% deposit required to confirm." : "Payment due within 14 days of invoice date.",
      status: "draft",
    }
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!form.number) nextNumber(kind).then((n) => setForm((f) => ({ ...f, number: n }))).catch(() => {});
  }, [kind, form.number]);

  const totals = useMemo(() => documentTotals(form.line_items), [form.line_items]);
  const currency = profile?.currency ?? "GBP";

  async function save(exitAfter = true) {
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Not signed in");
      if (kind === "invoice" && form.customer_id && form.status !== "paid" && form.status !== "cancelled") {
        const { data: cust } = await supabase.from("customers").select("account_type,credit_limit").eq("id", form.customer_id).maybeSingle();
        const c = cust as unknown as { account_type: string; credit_limit: number } | null;
        if (c?.account_type === "credit") {
          const outstanding = await fetchOutstandingForCustomer(form.customer_id, form.id);
          if (outstanding + Number(totals.total || 0) > Number(c.credit_limit || 0)) {
            toast.error(CREDIT_EXCEEDED_MESSAGE);
            setSaving(false);
            return;
          }
        }
      }
      const payload = {
        user_id: u.user.id,
        number: form.number,
        customer_id: form.customer_id,
        status: form.status,
        issue_date: form.issue_date,
        ...(kind === "quote" ? { expiry_date: form.expiry_date } : { due_date: form.due_date }),
        line_items: form.line_items as unknown as never,
        notes: form.notes,
        terms: form.terms,
        subtotal: totals.subtotal,
        discount_total: totals.discount_total,
        vat_total: totals.vat_total,
        total: totals.total,
      };
      if (form.id) {
        if (kind === "quote") {
          const { error } = await supabase.from("quotes").update(payload as never).eq("id", form.id);
          if (error) throw error;
        } else {
          const { error } = await supabase.from("invoices").update(payload as never).eq("id", form.id);
          if (error) throw error;
        }
      } else {
        const { data, error } = await (kind === "quote"
          ? supabase.from("quotes").insert(payload as never).select("id").single()
          : supabase.from("invoices").insert(payload as never).select("id").single());
        if (error) throw error;
        setForm((f) => ({ ...f, id: (data as { id: string }).id }));
      }
      toast.success("Saved");
      if (exitAfter) navigate({ to: kind === "quote" ? "/quotes" : "/invoices" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  async function downloadPdf() {
    let customer = null;
    if (form.customer_id) {
      const { data } = await supabase.from("customers").select("*").eq("id", form.customer_id).maybeSingle();
      customer = data;
    }
    await generateDocumentPdf({
      kind: kind === "quote" ? "Quote" : "Invoice",
      number: form.number,
      issue_date: form.issue_date,
      end_date: kind === "quote" ? form.expiry_date : form.due_date,
      end_label: kind === "quote" ? "Expires" : "Due",
      line_items: form.line_items,
      subtotal: totals.subtotal,
      discount_total: totals.discount_total,
      vat_total: totals.vat_total,
      total: totals.total,
      notes: form.notes,
      terms: form.terms,
    }, profile ?? {}, customer);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight capitalize">{form.id ? "Edit" : "New"} {kind}</h1>
          <p className="text-sm text-muted-foreground mt-1">{form.number || "—"}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={downloadPdf}><Download className="h-4 w-4 mr-2" /> PDF</Button>
          <Button onClick={() => save(true)} disabled={saving}><Save className="h-4 w-4 mr-2" /> {saving ? "Saving…" : "Save"}</Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="p-4 rounded-2xl border bg-card space-y-3 md:col-span-2">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label>Customer</Label>
              <CustomerPicker value={form.customer_id} onChange={(v) => setForm({ ...form, customer_id: v })} />
            </div>
            <div>
              <Label>{kind === "quote" ? "Quote" : "Invoice"} number</Label>
              <Input value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} />
            </div>
            <div>
              <Label>Issue date</Label>
              <Input type="date" value={form.issue_date} onChange={(e) => setForm({ ...form, issue_date: e.target.value })} />
            </div>
            {kind === "quote" ? (
              <div>
                <Label>Expiry date</Label>
                <Input type="date" value={form.expiry_date ?? ""} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} />
              </div>
            ) : (
              <div>
                <Label>Due date</Label>
                <Input type="date" value={form.due_date ?? ""} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
              </div>
            )}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-foreground text-background space-y-2">
          <div className="text-xs text-background/60">Total</div>
          <div className="text-3xl font-black tracking-tight">{formatMoney(totals.total, currency)}</div>
          <div className="pt-3 space-y-1 text-sm border-t border-background/20">
            <div className="flex justify-between"><span className="text-background/60">Subtotal</span><span>{formatMoney(totals.subtotal, currency)}</span></div>
            {totals.discount_total > 0 && <div className="flex justify-between"><span className="text-background/60">Discount</span><span>-{formatMoney(totals.discount_total, currency)}</span></div>}
            <div className="flex justify-between"><span className="text-background/60">VAT</span><span>{formatMoney(totals.vat_total, currency)}</span></div>
          </div>
        </div>
      </div>

      <div className="p-4 rounded-2xl border bg-card">
        <h2 className="font-semibold mb-3">Line items</h2>
        <LineItemsEditor items={form.line_items} onChange={(items) => setForm({ ...form, line_items: items })} currency={currency} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="p-4 rounded-2xl border bg-card">
          <Label>Notes</Label>
          <Textarea rows={4} value={form.notes ?? ""} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </div>
        <div className="p-4 rounded-2xl border bg-card">
          <Label>Terms & conditions</Label>
          <Textarea rows={4} value={form.terms ?? ""} onChange={(e) => setForm({ ...form, terms: e.target.value })} />
        </div>
      </div>
    </div>
  );
}
