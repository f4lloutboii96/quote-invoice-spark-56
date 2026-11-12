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

export const Route = createFileRoute("/_authenticated/quotes/")({
  head: () => ({ meta: [
    { title: "Pro-forma Invoices · TradeLedger" }, { name: "description", content: "Review your generated pro-forma invoices." },
    { property: "og:title", content: "Pro-forma Invoices · TradeLedger" }, { property: "og:description", content: "Your organisation's pro-forma paperwork." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }), component: QuotesList,
});

function QuotesList() {
  const [q, setQ] = useState("");
  const { data: profile } = useProfile();
  const currency = profile?.currency ?? "GBP";
  useQueryClient();

  const { data = [] } = useQuery({
    queryKey: ["quotes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("quotes")
        .select("id,number,status,issue_date,expiry_date,total,customer:customers(name,company)")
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
          <h1 className="text-2xl md:text-3xl font-black tracking-tight">Quotes</h1>
          <p className="text-sm text-muted-foreground mt-1">{data.length} total</p>
        </div>
        <Button asChild><Link to="/jobs/new"><Plus className="h-4 w-4 mr-2" /> New Job</Link></Button>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search quotes…" className="pl-9 h-11" />
      </div>

      <div className="rounded-2xl border bg-card overflow-hidden">
        {filtered.map((qt) => {
          type Cust = { name?: string | null; company?: string | null } | null;
          const c: Cust = (qt as unknown as { customer: Cust }).customer;
          return (
            <Link key={qt.id} to="/quotes/$id" params={{ id: qt.id }}
              className="flex items-center justify-between gap-3 p-4 border-b last:border-b-0 hover:bg-muted/50 transition">
              <div className="min-w-0">
                <div className="font-semibold truncate">{qt.number}</div>
                <div className="text-xs text-muted-foreground truncate">
                  {c?.company || c?.name || "No customer"} · {formatDate(qt.issue_date)}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-semibold">{formatMoney(qt.total, currency)}</div>
                <StatusBadge status={qt.status} />
              </div>
            </Link>
          );
        })}
        {filtered.length === 0 && (
          <div className="p-12 text-center text-sm text-muted-foreground">
            No pro-formas yet. <Link to="/jobs/new" className="underline">Create a job</Link>.
          </div>
        )}
      </div>
    </div>
  );
}
