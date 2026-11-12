import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/status-badge";
import { formatDate, formatMoney } from "@/lib/format";
import { useProfile } from "@/hooks/use-profile";
import { invoiceStatus } from "@/lib/payments";

export const Route = createFileRoute("/_authenticated/invoices/")({
  head: () => ({ meta: [
    { title: "Invoice Payments · TradeLedger" },
    { name: "description", content: "Track invoices, due dates and payments in TradeLedger." },
    { property: "og:title", content: "Invoice Payments · TradeLedger" },
    { property: "og:description", content: "Manage outstanding and paid invoices in TradeLedger." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }), component: InvoicesList,
});

function InvoicesList() {
  const [q, setQ] = useState("");
  const { data: profile } = useProfile();
  const currency = profile?.currency ?? "GBP";
  useQueryClient();

  const { data = [] } = useQuery({
    queryKey: ["invoices"],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("invoices")
        .select("id,number,status,issue_date,due_date,total,customer:customers(name,company)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const filtered = data.filter((x) => {
    const term = q.trim().toLowerCase();
    if (!term) return true;
    type Cust = { name?: string | null; company?: string | null } | null;
    const c: Cust = (x as unknown as { customer: Cust }).customer;
    return x.number.toLowerCase().includes(term) || c?.name?.toLowerCase().includes(term) || c?.company?.toLowerCase().includes(term);
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight">Invoices</h1>
          <p className="text-sm text-muted-foreground mt-1">{data.length} total</p>
        </div>
        <Button asChild><Link to="/jobs/new"><Plus className="h-4 w-4 mr-2" /> New Job</Link></Button>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search invoices…" className="pl-9 h-11" />
      </div>

      <div className="rounded-2xl border bg-card overflow-hidden">
        {filtered.map((iv) => {
          type Cust = { name?: string | null; company?: string | null } | null;
          const c: Cust = (iv as unknown as { customer: Cust }).customer;
          return (
            <Link key={iv.id} to="/invoices/$id" params={{ id: iv.id }}
              className="flex items-center justify-between gap-3 p-4 border-b last:border-b-0 hover:bg-muted/50 transition">
              <div className="min-w-0">
                <div className="font-semibold truncate">{iv.number}</div>
                <div className="text-xs text-muted-foreground truncate">
                  {c?.company || c?.name || "No customer"} · Due {formatDate(iv.due_date)}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-semibold">{formatMoney(iv.total, currency)}</div>
                <StatusBadge status={invoiceStatus(iv)} />
              </div>
            </Link>
          );
        })}
        {filtered.length === 0 && (
          <div className="p-12 text-center text-sm text-muted-foreground">
            No invoices yet. <Link to="/jobs/new" className="underline">Create a job</Link>.
          </div>
        )}
      </div>
    </div>
  );
}
