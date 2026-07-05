import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Search, Trash2, Pencil, Mail, Phone, Wallet, CreditCard } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { PAYMENT_TERMS_OPTIONS, type AccountType } from "@/lib/credit";

export const Route = createFileRoute("/_authenticated/customers")({ component: CustomersPage });

interface Customer {
  id: string; name: string; company: string | null; email: string | null;
  phone: string | null; address: string | null; notes: string | null;
  account_type: AccountType; credit_limit: number; payment_terms: string | null;
}

function CustomersPage() {
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Customer | null>(null);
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
    return [c.name, c.company, c.email, c.phone].some((x) => x?.toLowerCase().includes(term));
  });

  function openNew() { setEditing(null); setOpen(true); }
  function openEdit(c: Customer) { setEditing(c); setOpen(true); }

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
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search customers…" className="pl-9 h-11" />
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
            <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full border">
              {c.account_type === "credit" ? <CreditCard className="h-3 w-3" /> : <Wallet className="h-3 w-3" />}
              {c.account_type === "credit" ? "Trade Credit" : "Cash"}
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

      <CustomerDialog open={open} onOpenChange={setOpen} customer={editing} onSaved={() => qc.invalidateQueries({ queryKey: ["customers"] })} />
    </div>
  );
}

function CustomerDialog({ open, onOpenChange, customer, onSaved }:
  { open: boolean; onOpenChange: (v: boolean) => void; customer: Customer | null; onSaved: () => void }) {
  const [form, setForm] = useState<Partial<Customer>>({});
  useEffect(() => {
    if (open) setForm(customer ?? { name: "", account_type: "cash", credit_limit: 0, payment_terms: null });
  }, [open, customer]);

  const accountType: AccountType = (form.account_type as AccountType) ?? "cash";

  async function save() {
    if (!form.name?.trim()) { toast.error("Name is required"); return; }
    if (!form.account_type) { toast.error("Account type is required"); return; }
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    const payload = {
      name: form.name,
      company: form.company ?? null,
      email: form.email ?? null,
      phone: form.phone ?? null,
      address: form.address ?? null,
      notes: form.notes ?? null,
      account_type: form.account_type,
      credit_limit: accountType === "credit" ? Number(form.credit_limit) || 0 : 0,
      payment_terms: accountType === "credit" ? (form.payment_terms ?? null) : null,
    };
    if (customer) {
      const { error } = await supabase.from("customers").update(payload as never).eq("id", customer.id);
      if (error) { toast.error(error.message); return; }
      toast.success("Customer updated");
    } else {
      const { error } = await supabase.from("customers").insert({ user_id: u.user.id, ...payload } as never);
      if (error) { toast.error(error.message); return; }
      toast.success("Customer added");
    }
    onSaved();
    onOpenChange(false);
    setForm({});
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) setForm({}); }}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{customer ? "Edit customer" : "New customer"}</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <div><Label>Name *</Label><Input value={form.name ?? ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div><Label>Company</Label><Input value={form.company ?? ""} onChange={(e) => setForm({ ...form, company: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Email</Label><Input type="email" value={form.email ?? ""} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div><Label>Phone</Label><Input value={form.phone ?? ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          </div>
          <div>
            <Label>Account Type *</Label>
            <Select value={accountType} onValueChange={(v) => setForm({ ...form, account_type: v as AccountType })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="cash">Cash Account</SelectItem>
                <SelectItem value="credit">Trade Credit Account</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {accountType === "credit" && (
            <div className="grid grid-cols-2 gap-3 p-3 rounded-lg border bg-muted/30">
              <div>
                <Label>Credit Limit</Label>
                <Input type="number" min="0" step="0.01" value={form.credit_limit ?? 0}
                  onChange={(e) => setForm({ ...form, credit_limit: parseFloat(e.target.value) || 0 })} />
              </div>
              <div>
                <Label>Payment Terms</Label>
                <Select value={form.payment_terms ?? ""} onValueChange={(v) => setForm({ ...form, payment_terms: v })}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {PAYMENT_TERMS_OPTIONS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <div><Label>Address</Label><Textarea rows={2} value={form.address ?? ""} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
          <div><Label>Notes</Label><Textarea rows={2} value={form.notes ?? ""} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
