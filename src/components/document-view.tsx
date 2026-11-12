import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Lock, Receipt, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { StatusBadge } from "@/components/status-badge";
import { formatDate, formatMoney } from "@/lib/format";
import { lineTotals, type LineItem } from "@/lib/calc";
import { useOrg } from "@/hooks/use-org";
import { regenerateDocumentPdf, type JobDocument } from "@/lib/jobs";
import { fetchCreditNote, generateCreditPdf, createInvoiceCredit, creditedQuantities, fetchCreditNotes } from "@/lib/credit-notes";
import { invoiceStatus, outstandingAmount, todayDate } from "@/lib/payments";

export type DocKind = "invoice" | "quote";

export interface DocumentRecord {
  id: string;
  number: string;
  status: string;
  customer_id: string | null;
  job_id: string | null;
  issue_date: string;
  end_date: string | null;
  finalised_at: string | null;
  line_items: LineItem[];
  notes: string | null;
  terms: string | null;
  subtotal: number;
  discount_total: number;
  vat_total: number;
  total: number;
  logo_version_id: string | null;
  paid_date?: string | null;
}

export function DocumentView({ kind, doc }: { kind: DocKind; doc: DocumentRecord }) {
  const qc = useQueryClient();
  const { org, can } = useOrg();
  const currency = org?.currency ?? "GBP";
  const isInvoice = kind === "invoice";
  const label = isInvoice ? "Invoice" : "Pro-forma Invoice";
  const [creditOpen, setCreditOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentDate, setPaymentDate] = useState(todayDate());
  const [paymentBusy, setPaymentBusy] = useState(false);
  const status = isInvoice ? invoiceStatus({ status: doc.status, due_date: doc.end_date }) : doc.status;

  const { data: customer } = useQuery({
    queryKey: ["doc-customer", doc.customer_id],
    enabled: !!doc.customer_id,
    queryFn: async () => {
      if (!doc.customer_id) return null;
      const { data } = await supabase.from("customers").select("*").eq("id", doc.customer_id).maybeSingle();
      return data as Record<string, unknown> | null;
    },
  });

  const { data: job } = useQuery({
    queryKey: ["doc-job", doc.job_id],
    enabled: !!doc.job_id,
    queryFn: async () => {
      if (!doc.job_id) return null;
      const { data } = await supabase.from("jobs").select("number").eq("id", doc.job_id).maybeSingle();
      return data as { number: string | null } | null;
    },
  });

  const { data: credits = [] } = useQuery({
    queryKey: ["credit-notes", doc.id],
    enabled: isInvoice,
    queryFn: () => fetchCreditNotes(doc.id),
  });

  const credited = useMemo(() => creditedQuantities(credits), [credits]);
  const creditedTotal = credits.reduce((s, c) => s + c.total, 0);
  const remainingQty = doc.line_items.reduce(
    (s, l) => s + Math.max(Number(l.quantity || 0) - (credited[l.id] ?? 0), 0), 0,
  );
  const canCredit = isInvoice && can("credit_invoices", true) && remainingQty > 0;
  const outstanding = outstandingAmount(doc, creditedTotal);
  const canPay = isInvoice && can("record_payments", true) && (["sent", "overdue"].includes(status) ? outstanding > 0 : status === "paid");

  async function recordPayment() {
    if (!paymentDate || paymentDate > todayDate()) return toast.error("Payment date must be today or earlier");
    setPaymentBusy(true);
    try {
      const { error } = await supabase.rpc("mark_invoice_paid", { p_invoice_id: doc.id, p_paid_date: paymentDate });
      if (error) throw error;
      await qc.invalidateQueries();
      setPaymentOpen(false);
      toast.success(status === "paid" ? "Payment date updated" : "Invoice marked as paid");
    } catch (e) {
      toast.error(e && typeof e === "object" && "message" in e ? String(e.message) : "Could not record payment");
    } finally { setPaymentBusy(false); }
  }

  async function download() {
    const jd: JobDocument = {
      id: doc.id,
      kind: isInvoice ? "Invoice" : "Pro-forma Invoice",
      number: doc.number,
      created_at: doc.issue_date,
      total: doc.total,
      line_items: doc.line_items,
      notes: doc.notes,
      terms: doc.terms,
      issue_date: doc.issue_date,
      end_date: doc.end_date,
      customer_id: doc.customer_id,
      subtotal: doc.subtotal,
      discount_total: doc.discount_total,
      vat_total: doc.vat_total,
      logo_version_id: doc.logo_version_id,
    };
    try {
      await regenerateDocumentPdf(jd, job?.number ?? null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not produce the PDF");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs uppercase tracking-widest text-muted-foreground">{label}</div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight truncate">{doc.number}</h1>
          <p className="text-sm text-muted-foreground mt-1 flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5" />
            Generated {doc.finalised_at ? formatDate(doc.finalised_at) : formatDate(doc.issue_date)} · document content cannot be edited or deleted
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={download}><Download className="h-4 w-4 mr-2" /> Download PDF</Button>
          {canPay && <Button variant={status === "paid" ? "outline" : "default"} onClick={() => {
            setPaymentDate(doc.paid_date ?? todayDate());
            setPaymentOpen(true);
          }}><Check className="h-4 w-4 mr-2" />{status === "paid" ? "Adjust payment date" : "Mark as Paid"}</Button>}
          {canCredit && (
            <Button onClick={() => setCreditOpen(true)}><Receipt className="h-4 w-4 mr-2" /> Credit invoice</Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Stat label="Status" value={<StatusBadge status={status} />} />
        <Stat label="Issued" value={formatDate(doc.issue_date)} />
        <Stat label={isInvoice ? "Due" : "Valid until"} value={doc.end_date ? formatDate(doc.end_date) : "—"} />
        <Stat label="Total" value={formatMoney(doc.total, currency)} dark />
      </div>

      {isInvoice && <div className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
        {status === "paid" && <div>Payment date <span className="font-semibold">{doc.paid_date ? formatDate(doc.paid_date) : "Not recorded"}</span></div>}
        <div>Outstanding <span className="font-semibold">{formatMoney(outstanding, currency)}</span></div>
      </div>}

      <div className="grid gap-4 md:grid-cols-2">
        <section className="p-4 rounded-2xl border bg-card space-y-1">
          <div className="text-xs uppercase tracking-widest text-muted-foreground mb-2">Customer</div>
          <div className="font-semibold">{(customer?.company as string) || (customer?.name as string) || "No customer"}</div>
          {!!customer?.account_code && <div className="text-sm text-muted-foreground font-mono">{customer.account_code as string}</div>}
          {!!customer?.address && <div className="text-sm text-muted-foreground whitespace-pre-line">{customer.address as string}</div>}
          {!!job?.number && <div className="text-sm text-muted-foreground pt-2">Job #{job.number}</div>}
        </section>
        <section className="p-4 rounded-2xl border bg-card space-y-3">
          <div>
            <div className="text-xs uppercase tracking-widest text-muted-foreground">Notes</div>
            <p className="text-sm whitespace-pre-line">{doc.notes || "—"}</p>
          </div>
          <div>
            <div className="text-xs uppercase tracking-widest text-muted-foreground">Terms</div>
            <p className="text-sm whitespace-pre-line">{doc.terms || "—"}</p>
          </div>
        </section>
      </div>

      <section className="rounded-2xl border bg-card overflow-hidden">
        <div className="p-4 border-b text-xs uppercase tracking-widest text-muted-foreground">Work lines</div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="text-left p-3 w-10">#</th>
                <th className="text-left p-3">Description</th>
                <th className="text-right p-3">Qty</th>
                <th className="text-right p-3">Unit</th>
                <th className="text-right p-3">Disc %</th>
                <th className="text-right p-3">VAT %</th>
                {isInvoice && <th className="text-right p-3">Credited</th>}
                <th className="text-right p-3">Total</th>
              </tr>
            </thead>
            <tbody>
              {doc.line_items.map((l, i) => (
                <tr key={l.id} className="border-t">
                  <td className="p-3 text-muted-foreground">{i + 1}</td>
                  <td className="p-3">{l.description || "—"}</td>
                  <td className="p-3 text-right">{l.quantity}</td>
                  <td className="p-3 text-right">{formatMoney(l.unit_price, currency)}</td>
                  <td className="p-3 text-right">{l.discount}</td>
                  <td className="p-3 text-right">{l.vat_rate}</td>
                  {isInvoice && <td className="p-3 text-right">{credited[l.id] ?? 0}</td>}
                  <td className="p-3 text-right font-medium">{formatMoney(lineTotals(l).total, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="p-4 border-t flex flex-col items-end gap-1 text-sm">
          <div className="flex gap-8"><span className="text-muted-foreground">Subtotal</span><span>{formatMoney(doc.subtotal, currency)}</span></div>
          {doc.discount_total > 0 && <div className="flex gap-8"><span className="text-muted-foreground">Discount</span><span>-{formatMoney(doc.discount_total, currency)}</span></div>}
          <div className="flex gap-8"><span className="text-muted-foreground">VAT</span><span>{formatMoney(doc.vat_total, currency)}</span></div>
          <div className="flex gap-8 font-bold text-base"><span>Total</span><span>{formatMoney(doc.total, currency)}</span></div>
          {isInvoice && creditedTotal > 0 && (
            <>
              <div className="flex gap-8"><span className="text-muted-foreground">Credited</span><span>-{formatMoney(creditedTotal, currency)}</span></div>
              <div className="flex gap-8 font-bold"><span>Net</span><span>{formatMoney(doc.total - creditedTotal, currency)}</span></div>
            </>
          )}
        </div>
      </section>

      {isInvoice && credits.length > 0 && (
        <section className="rounded-2xl border bg-card overflow-hidden">
          <div className="p-4 border-b text-xs uppercase tracking-widest text-muted-foreground">Credit notes</div>
          {credits.map((c) => (
            <Link key={c.id} to="/credit-notes/$id" params={{ id: c.id }} className="flex flex-wrap items-center justify-between gap-3 p-4 border-b last:border-b-0 hover:bg-accent transition">
              <div className="min-w-0">
                <div className="font-semibold">{c.number} · {c.is_full ? "Full credit" : "Partial credit"}</div>
                <div className="text-xs text-muted-foreground">{formatDate(c.created_at)}{c.reason ? ` · ${c.reason}` : ""}</div>
              </div>
              <div className="font-semibold">-{formatMoney(c.total, currency)}</div>
            </Link>
          ))}
        </section>
      )}

      {isInvoice && (
        <CreditDialog
          open={creditOpen}
          onOpenChange={setCreditOpen}
          doc={doc}
          credited={credited}
          currency={currency}
          onDone={() => {
            qc.invalidateQueries({ queryKey: ["credit-notes", doc.id] });
            qc.invalidateQueries({ queryKey: ["invoices"] });
            qc.invalidateQueries({ queryKey: ["credit-notes"] });
            qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
          }}
        />
      )}
      <Dialog open={paymentOpen} onOpenChange={(open) => { if (!paymentBusy) setPaymentOpen(open); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{status === "paid" ? "Adjust payment date" : `Mark ${doc.number} as Paid`}</DialogTitle>
            <DialogDescription>{status === "paid" ? "Update when payment was received." : `Confirm receipt of ${formatMoney(outstanding, currency)}. Invoice content remains unchanged.`}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2"><Label htmlFor="payment-date">Payment date</Label><Input id="payment-date" type="date" max={todayDate()} value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} disabled={paymentBusy} /></div>
          <DialogFooter><Button variant="outline" disabled={paymentBusy} onClick={() => setPaymentOpen(false)}>Cancel</Button><Button disabled={paymentBusy || !paymentDate} onClick={recordPayment}>{paymentBusy ? "Saving…" : status === "paid" ? "Save payment date" : "Confirm payment"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Stat({ label, value, dark }: { label: string; value: React.ReactNode; dark?: boolean }) {
  return (
    <div className={`p-4 rounded-2xl border ${dark ? "bg-foreground text-background" : "bg-card"}`}>
      <div className={`text-xs ${dark ? "text-background/60" : "text-muted-foreground"}`}>{label}</div>
      <div className="text-lg font-bold tracking-tight mt-1 truncate">{value}</div>
    </div>
  );
}

function CreditDialog({
  open, onOpenChange, doc, credited, currency, onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  doc: DocumentRecord;
  credited: Record<string, number>;
  currency: string;
  onDone: () => void;
}) {
  const [qty, setQty] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const rows = doc.line_items.map((l) => ({
    line: l,
    remaining: Math.max(Number(l.quantity || 0) - (credited[l.id] ?? 0), 0),
  }));

  const value = rows.reduce((sum, r) => {
    const q = Number(qty[r.line.id] ?? 0);
    if (!q) return sum;
    return sum + lineTotals({ ...r.line, quantity: q }).total;
  }, 0);

  function creditAll() {
    const next: Record<string, string> = {};
    for (const r of rows) if (r.remaining > 0) next[r.line.id] = String(r.remaining);
    setQty(next);
  }

  async function submit() {
    const lines = rows
      .map((r) => ({ id: r.line.id, quantity: Number(qty[r.line.id] ?? 0) }))
      .filter((l) => l.quantity > 0);
    if (lines.length === 0) return toast.error("Enter a quantity to credit on at least one line");
    const bad = rows.find((r) => Number(qty[r.line.id] ?? 0) > r.remaining);
    if (bad) return toast.error("You cannot credit more than remains on a line");
    setBusy(true);
    try {
      const res = await createInvoiceCredit(doc.id, lines, reason);
      toast.success(`Credit note ${res.number} created (${formatMoney(res.total, currency)})`);
      try {
        const note = await fetchCreditNote(res.id);
        if (note) await generateCreditPdf(note, doc.number);
      } catch { /* the credit is saved even if the PDF fails */ }
      setQty({});
      setReason("");
      onOpenChange(false);
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not create the credit");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Credit invoice {doc.number}</DialogTitle>
          <DialogDescription>
            This creates a separate credit note. The original invoice is never changed.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[45vh] overflow-y-auto -mx-1 px-1">
          <table className="w-full text-sm">
            <thead className="text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="text-left py-2">Line</th>
                <th className="text-right py-2 w-24">Remaining</th>
                <th className="text-right py-2 w-28">Credit qty</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.line.id} className="border-t">
                  <td className="py-2 pr-2">{r.line.description || "—"}</td>
                  <td className="py-2 text-right">{r.remaining}</td>
                  <td className="py-2 text-right">
                    <Input
                      className="h-8 text-right"
                      type="number"
                      min={0}
                      max={r.remaining}
                      step="any"
                      disabled={r.remaining <= 0}
                      value={qty[r.line.id] ?? ""}
                      onChange={(e) => setQty({ ...qty, [r.line.id]: e.target.value })}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="space-y-2">
          <Label>Reason (optional)</Label>
          <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is this being credited?" />
        </div>

        <DialogFooter className="items-center gap-2 sm:justify-between">
          <div className="text-sm">
            Credit value <span className="font-bold">{formatMoney(value, currency)}</span>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={creditAll} disabled={busy}>Credit everything</Button>
            <Button onClick={submit} disabled={busy}>{busy ? "Creating…" : "Create credit note"}</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
