import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { formatDate, formatMoney } from "@/lib/format";
import { useProfile } from "@/hooks/use-profile";
import { summariseCredit, type AccountType } from "@/lib/credit";
import { StatusBadge } from "@/components/status-badge";
import { Mail, Phone, MapPin, ArrowLeft, CreditCard, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { invoiceStatus, outstandingAmount } from "@/lib/payments";

export const Route = createFileRoute("/_authenticated/customers/$id")({
  head: () => ({ meta: [
    { title: "Customer Account · TradeLedger" }, { name: "description", content: "Review customer details, credit balances and invoice history." },
    { property: "og:title", content: "Customer Account · TradeLedger" }, { property: "og:description", content: "Customer balances and invoice history in TradeLedger." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }), component: CustomerDetail,
});

interface Customer {
  id: string; name: string; company: string | null; email: string | null;
  phone: string | null; address: string | null; notes: string | null;
  account_type: AccountType; credit_limit: number; payment_terms: string | null;
  account_code: string | null;
}
interface InvoiceRow { id: string; number: string; status: string; issue_date: string; due_date: string | null; total: number; }

function CustomerDetail() {
  const { id } = Route.useParams();
  const { data: profile } = useProfile();
  const currency = profile?.currency ?? "GBP";

  const { data: customer } = useQuery({
    queryKey: ["customer", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("customers").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data as unknown as Customer | null;
    },
  });

  const { data: invoices = [] } = useQuery({
    queryKey: ["customer-invoices", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("invoices")
        .select("id,number,status,issue_date,due_date,total")
        .eq("customer_id", id)
        .order("issue_date", { ascending: false });
      if (error) throw error;
      return (data ?? []) as InvoiceRow[];
    },
  });

  const { data: credits = [] } = useQuery({
    queryKey: ["customer-credits", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("credit_notes").select("invoice_id,total").eq("customer_id", id);
      if (error) throw error;
      return data ?? [];
    },
  });

  if (!customer) return <div className="text-sm text-muted-foreground">Loading…</div>;

  const outstanding = invoices.reduce((s, i) => s + (i.status === "draft" ? Number(i.total) : outstandingAmount(i, credits.filter(c => c.invoice_id === i.id).reduce((sum,c) => sum + Number(c.total), 0))), 0);
  const isCredit = customer.account_type === "credit";
  const credit = summariseCredit(customer.credit_limit, outstanding);

  const barColor =
    credit.level === "danger" ? "bg-red-500" : credit.level === "warn" ? "bg-amber-500" : "bg-emerald-500";
  const badgeColor =
    credit.level === "danger" ? "text-red-600 border-red-200 bg-red-50" :
    credit.level === "warn" ? "text-amber-600 border-amber-200 bg-amber-50" :
    "text-emerald-700 border-emerald-200 bg-emerald-50";

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="sm"><Link to="/customers"><ArrowLeft className="h-4 w-4 mr-1" /> Customers</Link></Button>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight">{customer.name}</h1>
          {customer.company && <p className="text-sm text-muted-foreground mt-1">{customer.company}</p>}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {customer.account_code && (
            <span className="font-mono text-xs font-semibold px-3 py-1 rounded-full border bg-muted/50">
              {customer.account_code}
            </span>
          )}
          <div className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full border">
            {isCredit ? <CreditCard className="h-3.5 w-3.5" /> : <Wallet className="h-3.5 w-3.5" />}
            {isCredit ? "Trade Credit Account" : "Cash Account"}
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="p-4 rounded-2xl border bg-card space-y-2 text-sm">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">Contact</div>
          {customer.email && <div className="flex items-center gap-2"><Mail className="h-3 w-3" /> {customer.email}</div>}
          {customer.phone && <div className="flex items-center gap-2"><Phone className="h-3 w-3" /> {customer.phone}</div>}
          {customer.address && <div className="flex items-start gap-2"><MapPin className="h-3 w-3 mt-0.5" /> <span className="whitespace-pre-line">{customer.address}</span></div>}
        </div>

        {isCredit ? (
          <div className="p-4 rounded-2xl border bg-card md:col-span-2 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">Trade Credit</div>
              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${badgeColor}`}>
                {credit.utilisation.toFixed(0)}% used
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Metric label="Credit Limit" value={formatMoney(credit.limit, currency)} />
              <Metric label="Outstanding" value={formatMoney(credit.outstanding, currency)} />
              <Metric label="Available" value={formatMoney(credit.available, currency)} />
              <Metric label="Terms" value={customer.payment_terms ?? "—"} />
            </div>
            <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
              <div className={`h-full ${barColor} transition-all`} style={{ width: `${Math.min(credit.utilisation, 100)}%` }} />
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-2xl border bg-card md:col-span-2">
            <div className="text-xs uppercase tracking-wide text-muted-foreground mb-2">Balance</div>
            <Metric label="Outstanding" value={formatMoney(outstanding, currency)} />
          </div>
        )}
      </div>

      <div className="rounded-2xl border bg-card overflow-hidden">
        <div className="p-4 border-b font-semibold">Invoice History</div>
        {invoices.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">No invoices yet.</div>
        ) : invoices.map((iv) => (
          <Link key={iv.id} to="/invoices/$id" params={{ id: iv.id }}
            className="flex items-center justify-between gap-3 p-4 border-b last:border-b-0 hover:bg-muted/50 transition">
            <div className="min-w-0">
              <div className="font-semibold truncate">{iv.number}</div>
              <div className="text-xs text-muted-foreground">Issued {formatDate(iv.issue_date)}{iv.due_date ? ` · Due ${formatDate(iv.due_date)}` : ""}</div>
            </div>
            <div className="text-right shrink-0">
              <div className="font-semibold">{formatMoney(iv.total, currency)}</div>
              <StatusBadge status={invoiceStatus(iv)} />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="font-semibold">{value}</div>
    </div>
  );
}
