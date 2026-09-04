import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { formatDate, formatMoney } from "@/lib/format";
import { useProfile } from "@/hooks/use-profile";
import { useOrg } from "@/hooks/use-org";
import { fetchAllCreditNotes } from "@/lib/credit-notes";

export const Route = createFileRoute("/_authenticated/credit-notes/")({
  head: () => ({
    meta: [
      { title: "Credit Notes · TradeLedger" },
      { name: "description", content: "Every credit raised against your invoices, with searchable records and downloadable credit documents." },
      { property: "og:title", content: "Credit Notes · TradeLedger" },
      { property: "og:description", content: "Search and download the credits raised against your invoices." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CreditNotesList,
});

function CreditNotesList() {
  const [q, setQ] = useState("");
  const { data: profile } = useProfile();
  const { org } = useOrg();
  const currency = org?.currency ?? profile?.currency ?? "GBP";

  const { data = [], isLoading } = useQuery({
    queryKey: ["credit-notes"],
    queryFn: fetchAllCreditNotes,
  });

  const term = q.trim().toLowerCase();
  const filtered = data.filter((c) =>
    !term ||
    c.number.toLowerCase().includes(term) ||
    (c.invoice_number ?? "").toLowerCase().includes(term) ||
    (c.customer_name ?? "").toLowerCase().includes(term),
  );

  const total = filtered.reduce((s, c) => s + c.total, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight">Credit Notes</h1>
          <p className="text-sm text-muted-foreground mt-1">Permanent records raised against generated invoices.</p>
        </div>
        <div className="text-right">
          <div className="text-xs text-muted-foreground">Total credited</div>
          <div className="text-xl font-bold">{formatMoney(total, currency)}</div>
        </div>
      </div>

      <div className="relative max-w-sm">
        <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Search credit, invoice or customer" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="rounded-2xl border bg-card overflow-hidden">
        {isLoading && <div className="p-6 text-sm text-muted-foreground">Loading…</div>}
        {!isLoading && filtered.length === 0 && (
          <div className="p-6 text-sm text-muted-foreground">No credit notes yet.</div>
        )}
        {filtered.map((c) => (
          <Link
            key={c.id}
            to="/credit-notes/$id"
            params={{ id: c.id }}
            className="flex flex-wrap items-center justify-between gap-3 p-4 border-b last:border-b-0 hover:bg-accent transition"
          >
            <div className="min-w-0">
              <div className="font-semibold truncate">{c.number}</div>
              <div className="text-xs text-muted-foreground truncate">
                {c.customer_name || "—"} · against invoice {c.invoice_number || "—"} · {formatDate(c.created_at)}
              </div>
            </div>
            <div className="text-right">
              <div className="font-semibold">-{formatMoney(c.total, currency)}</div>
              <div className="text-xs text-muted-foreground">{c.is_full ? "Full credit" : "Partial credit"}</div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
