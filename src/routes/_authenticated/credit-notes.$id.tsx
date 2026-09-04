import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Download, Lock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatDate, formatMoney } from "@/lib/format";
import { useProfile } from "@/hooks/use-profile";
import { useOrg } from "@/hooks/use-org";
import { lineTotals } from "@/lib/calc";
import { fetchCreditNote, generateCreditPdf } from "@/lib/credit-notes";

export const Route = createFileRoute("/_authenticated/credit-notes/$id")({
  head: () => ({
    meta: [
      { title: "Credit Note · TradeLedger" },
      { name: "description", content: "View a credit note raised against an invoice and download it as a PDF." },
      { property: "og:title", content: "Credit Note · TradeLedger" },
      { property: "og:description", content: "Credit notes are permanent records in TradeLedger." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CreditNoteDetail,
});

function CreditNoteDetail() {
  const { id } = Route.useParams();
  const { data: profile } = useProfile();
  const { org } = useOrg();
  const currency = org?.currency ?? profile?.currency ?? "GBP";
  const [busy, setBusy] = useState(false);

  const { data: note, isLoading } = useQuery({
    queryKey: ["credit-note", id],
    queryFn: () => fetchCreditNote(id),
  });

  if (isLoading) return <div className="text-sm text-muted-foreground">Loading…</div>;
  if (!note) return <div className="text-sm text-muted-foreground">Not found.</div>;

  async function download() {
    if (!note) return;
    setBusy(true);
    try {
      await generateCreditPdf(note, note.invoice_number);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not create the PDF");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight">Credit {note.number}</h1>
          <p className="text-sm text-muted-foreground mt-1 flex items-center gap-2">
            <Lock className="h-3.5 w-3.5" /> Permanent record · cannot be edited or deleted
          </p>
        </div>
        <Button onClick={download} disabled={busy}>
          <Download className="h-4 w-4 mr-2" /> {busy ? "Preparing…" : "Download PDF"}
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Info label="Customer" value={note.customer_name || "—"} />
        <Info
          label="Original invoice"
          value={
            <Link to="/invoices/$id" params={{ id: note.invoice_id }} className="underline">
              {note.invoice_number || "View"}
            </Link>
          }
        />
        <Info label="Credit date" value={formatDate(note.created_at)} />
        <Info label="Type" value={note.is_full ? "Full credit" : "Partial credit"} />
      </div>

      {note.reason && (
        <div className="rounded-2xl border bg-card p-4">
          <div className="text-xs uppercase tracking-widest text-muted-foreground mb-1">Reason</div>
          <div className="text-sm">{note.reason}</div>
        </div>
      )}

      <section className="rounded-2xl border bg-card overflow-hidden">
        <div className="p-4 border-b text-xs uppercase tracking-widest text-muted-foreground">Credited lines</div>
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
                <th className="text-right p-3">Total</th>
              </tr>
            </thead>
            <tbody>
              {note.line_items.map((l, i) => (
                <tr key={l.id} className="border-t">
                  <td className="p-3 text-muted-foreground">{i + 1}</td>
                  <td className="p-3">{l.description || "—"}</td>
                  <td className="p-3 text-right">{l.quantity}</td>
                  <td className="p-3 text-right">{formatMoney(l.unit_price, currency)}</td>
                  <td className="p-3 text-right">{l.discount}</td>
                  <td className="p-3 text-right">{l.vat_rate}</td>
                  <td className="p-3 text-right font-medium">-{formatMoney(lineTotals(l).total, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="p-4 border-t flex flex-col items-end gap-1 text-sm">
          <div className="flex gap-8"><span className="text-muted-foreground">Subtotal</span><span>-{formatMoney(note.subtotal, currency)}</span></div>
          {note.discount_total > 0 && <div className="flex gap-8"><span className="text-muted-foreground">Discount</span><span>{formatMoney(note.discount_total, currency)}</span></div>}
          <div className="flex gap-8"><span className="text-muted-foreground">VAT</span><span>-{formatMoney(note.vat_total, currency)}</span></div>
          <div className="flex gap-8 font-bold text-base"><span>Total credit</span><span>-{formatMoney(note.total, currency)}</span></div>
        </div>
      </section>
    </div>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="p-4 rounded-2xl border bg-card">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-lg font-bold tracking-tight mt-1 truncate">{value}</div>
    </div>
  );
}
