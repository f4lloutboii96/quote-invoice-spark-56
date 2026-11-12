import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Search, Trash2, Pencil, Mail, Phone, Wallet, CreditCard } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { type AccountType } from "@/lib/credit";
import { CustomerFormDialog, type CustomerFormValues } from "@/components/customer-form-dialog";

export const Route = createFileRoute("/_authenticated/customers")({
  head: () => ({ meta: [
    { title: "Customers · TradeLedger" }, { name: "description", content: "Manage your trade customers and accounts." },
    { property: "og:title", content: "Customers · TradeLedger" }, { property: "og:description", content: "Your business customer directory." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }), component: CustomersPage,
});

interface Customer {
  id: string; name: string; company: string | null; email: string | null;
  phone: string | null; address: string | null; notes: string | null;
  account_type: AccountType; credit_limit: number; payment_terms: string | null;
  account_code: string | null;
}

function CustomersPage() {
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<CustomerFormValues | null>(null);
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();

  const { data = [] } = useQuery({
    queryKey: ["customers"],
    queryFn: async () => {
      const { data, error } = await supabase.from("customers").select("*").order("name");
      if (error) throw error;
      return data as unknown as Customer[];
    },
  });

  const filtered = data.filter((c) => {
    const term = q.trim().toLowerCase();
    if (!term) return true;
    return [c.name, c.company, c.email, c.phone, c.account_code].some((x) => x?.toLowerCase().includes(term));
  });

  function openNew() { setEditing(null); setOpen(true); }
  function openEdit(c: Customer) { setEditing(c as CustomerFormValues); setOpen(true); }

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("customers").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Customer deleted"); qc.invalidateQueries({ queryKey: ["customers"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight">Customers</h1>
          <p className="text-sm text-muted-foreground mt-1">{data.length} total</p>
        </div>
        <Button onClick={openNew}><Plus className="h-4 w-4 mr-2" /> New customer</Button>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, company, phone, account code…" className="pl-9 h-11" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((c) => (
          <div key={c.id} className="p-4 rounded-2xl border bg-card">
            <div className="flex items-start justify-between gap-2">
              <Link to="/customers/$id" params={{ id: c.id }} className="min-w-0 flex-1">
                <div className="font-semibold truncate hover:underline">{c.name}</div>
                {c.company && <div className="text-xs text-muted-foreground truncate">{c.company}</div>}
              </Link>
              <div className="flex gap-1">
                <Button size="icon" variant="ghost" onClick={() => openEdit(c)}><Pencil className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" onClick={() => del.mutate(c.id)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </div>
            <div className="mt-2 flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full border">
                {c.account_type === "credit" ? <CreditCard className="h-3 w-3" /> : <Wallet className="h-3 w-3" />}
                {c.account_type === "credit" ? "Trade Credit" : "Cash"}
              </span>
              {c.account_code && (
                <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full border bg-muted/50">
                  {c.account_code}
                </span>
              )}
            </div>
            <div className="mt-3 space-y-1 text-sm text-muted-foreground">
              {c.email && <div className="flex items-center gap-2 truncate"><Mail className="h-3 w-3 shrink-0" /> {c.email}</div>}
              {c.phone && <div className="flex items-center gap-2 truncate"><Phone className="h-3 w-3 shrink-0" /> {c.phone}</div>}
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="col-span-full text-center py-16 text-muted-foreground text-sm">
            No customers yet. <button onClick={openNew} className="underline">Add your first</button>.
          </div>
        )}
      </div>

      <CustomerFormDialog
        open={open}
        onOpenChange={setOpen}
        customer={editing}
        onSaved={() => {
          qc.invalidateQueries({ queryKey: ["customers"] });
          qc.invalidateQueries({ queryKey: ["customers-picker"] });
        }}
      />
    </div>
  );
}

