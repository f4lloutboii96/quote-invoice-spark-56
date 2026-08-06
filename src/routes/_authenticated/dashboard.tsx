import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/use-profile";
import { formatMoney } from "@/lib/format";
import { StatusBadge } from "@/components/status-badge";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { FileText, Receipt, Users, ArrowUpRight, Briefcase } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/dashboard")({ component: Dashboard });

function Dashboard() {
  const { data: profile } = useProfile();
  const currency = profile?.currency ?? "GBP";

  const { data: stats } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: async () => {
      const [quotes, invoices] = await Promise.all([
        supabase.from("quotes").select("id,status,total,created_at,updated_at"),
        supabase.from("invoices").select("id,status,total,due_date,paid_date,created_at,updated_at,issue_date"),
      ]);
      const qs = quotes.data ?? [];
      const ivs = invoices.data ?? [];
      const today = new Date().toISOString().slice(0, 10);
      const outstanding = ivs.filter((i) => i.status === "sent" || i.status === "overdue").reduce((s, i) => s + Number(i.total ?? 0), 0);
      const paidTotal = ivs.filter((i) => i.status === "paid").reduce((s, i) => s + Number(i.total ?? 0), 0);

      // Monthly revenue (last 6 months, from paid invoices)
      const now = new Date();
      const months: { key: string; label: string; revenue: number }[] = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        months.push({ key: d.toISOString().slice(0, 7), label: d.toLocaleDateString(undefined, { month: "short" }), revenue: 0 });
      }
      for (const iv of ivs) {
        if (iv.status !== "paid") continue;
        const k = (iv.paid_date ?? iv.issue_date ?? "").slice(0, 7);
        const m = months.find((x) => x.key === k);
        if (m) m.revenue += Number(iv.total ?? 0);
      }

      return {
        quotesCreated: qs.length,
        quotesAccepted: qs.filter((q) => q.status === "accepted").length,
        quotesPending: qs.filter((q) => q.status === "sent" || q.status === "draft").length,
        invoicesSent: ivs.filter((i) => i.status === "sent" || i.status === "overdue" || i.status === "paid").length,
        invoicesPaid: ivs.filter((i) => i.status === "paid").length,
        outstanding,
        paidTotal,
        months,
        today,
      };
    },
  });

  const { data: customersCount } = useQuery({
    queryKey: ["customers-count"],
    queryFn: async () => {
      const { count } = await supabase.from("customers").select("*", { count: "exact", head: true });
      return count ?? 0;
    },
  });

  const { data: recentInvoices } = useQuery({
    queryKey: ["recent-invoices"],
    queryFn: async () => {
      const { data } = await supabase.from("invoices").select("id,number,total,status,due_date,customer:customers(name,company)").order("updated_at", { ascending: false }).limit(5);
      return data ?? [];
    },
  });

  const outstandingByStatus = [
    { name: "Sent", value: (stats && recentInvoices ? undefined : 0) },
  ];

  const kpis = [
    { label: "Outstanding", value: formatMoney(stats?.outstanding ?? 0, currency), accent: true },
    { label: "Paid (all time)", value: formatMoney(stats?.paidTotal ?? 0, currency) },
    { label: "Quotes created", value: String(stats?.quotesCreated ?? 0) },
    { label: "Quotes accepted", value: String(stats?.quotesAccepted ?? 0) },
    { label: "Quotes pending", value: String(stats?.quotesPending ?? 0) },
    { label: "Invoices sent", value: String(stats?.invoicesSent ?? 0) },
    { label: "Invoices paid", value: String(stats?.invoicesPaid ?? 0) },
    { label: "Customers", value: String(customersCount ?? 0) },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {profile?.business_name ? `Welcome back, ${profile.business_name}.` : "Welcome back."}
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild><Link to="/jobs/new"><Briefcase className="h-4 w-4 mr-2" /> New Job</Link></Button>
        </div>
      </div>

      <div className="rounded-2xl border bg-card p-4 flex flex-wrap items-center gap-2 text-xs font-medium text-muted-foreground">
        {["New Job", "Select or create customer", "Add work lines", "Save job or generate pro-forma", "Generate invoice"].map((step, i, arr) => (
          <span key={step} className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full border bg-background text-foreground">{i + 1}. {step}</span>
            {i < arr.length - 1 && <span aria-hidden>→</span>}
          </span>
        ))}
      </div>



      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {kpis.map((k) => (
          <div key={k.label} className={`p-4 rounded-2xl border ${k.accent ? "bg-foreground text-background" : "bg-card"}`}>
            <div className={`text-xs ${k.accent ? "text-background/60" : "text-muted-foreground"}`}>{k.label}</div>
            <div className="text-2xl font-bold mt-1 tracking-tight">{k.value}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 p-5 rounded-2xl border bg-card">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-semibold">Monthly revenue</h2>
              <p className="text-xs text-muted-foreground">Paid invoices, last 6 months</p>
            </div>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats?.months ?? []}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis tickLine={false} axisLine={false} fontSize={12} tickFormatter={(v) => formatMoney(v, currency).replace(/\.00$/, "")} />
                <Tooltip formatter={(v: number) => formatMoney(v, currency)} contentStyle={{ borderRadius: 8, border: "1px solid var(--color-border)" }} />
                <Bar dataKey="revenue" fill="var(--color-foreground)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-5 rounded-2xl border bg-card">
          <h2 className="font-semibold mb-4">Recent activity</h2>
          <ul className="space-y-3">
            {(recentInvoices ?? []).map((iv) => {
              type Cust = { name?: string | null; company?: string | null } | null;
              const c: Cust = (iv as unknown as { customer: Cust }).customer;
              return (
                <li key={iv.id}>
                  <Link to="/invoices/$id" params={{ id: iv.id }} className="flex items-center justify-between gap-3 group">
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">Invoice {iv.number}</div>
                      <div className="text-xs text-muted-foreground truncate">{c?.company || c?.name || "—"}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-semibold">{formatMoney(iv.total, currency)}</div>
                      <StatusBadge status={iv.status} />
                    </div>
                  </Link>
                </li>
              );
            })}
            {(!recentInvoices || recentInvoices.length === 0) && (
              <li className="text-sm text-muted-foreground">No invoices yet. <Link to="/jobs/new" className="underline">Create a job</Link>.</li>
            )}
          </ul>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <QuickCard to="/jobs" icon={Briefcase} title="Jobs" body="Every job starts here." />
        <QuickCard to="/customers" icon={Users} title="Customers" body="Add and manage clients." />
        <QuickCard to="/quotes" icon={FileText} title="Pro-formas" body="Generated from a job." />
        <QuickCard to="/invoices" icon={Receipt} title="Invoices" body="Track what you're owed." />
      </div>
    </div>
  );
}

function QuickCard({ to, icon: Icon, title, body }: { to: string; icon: typeof Users; title: string; body: string }) {
  return (
    <Link to={to} className="group p-5 rounded-2xl border bg-card hover:bg-accent transition flex items-center justify-between">
      <div>
        <Icon className="h-5 w-5" />
        <div className="mt-3 font-semibold">{title}</div>
        <div className="text-sm text-muted-foreground">{body}</div>
      </div>
      <ArrowUpRight className="h-5 w-5 opacity-0 group-hover:opacity-100 transition" />
    </Link>
  );
}
