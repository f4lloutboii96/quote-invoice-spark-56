import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PAYMENT_TERMS_OPTIONS, type AccountType } from "@/lib/credit";

export interface CustomerFormValues {
  id?: string;
  name: string;
  company: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  account_type: AccountType;
  credit_limit: number;
  payment_terms: string | null;
  account_code?: string | null;
}

async function generateUniqueTradeCode(userId: string): Promise<string> {
  for (let i = 0; i < 25; i++) {
    const n = Math.floor(Math.random() * 90000) + 10000;
    const code = `T${n}`;
    const { data } = await supabase
      .from("customers")
      .select("id")
      .eq("user_id", userId)
      .eq("account_type", "credit")
      .eq("account_code", code)
      .maybeSingle();
    if (!data) return code;
  }
  throw new Error("Could not generate a unique account code, please retry");
}

export function CustomerFormDialog({
  open,
  onOpenChange,
  customer,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  customer: CustomerFormValues | null;
  onSaved?: (saved: { id: string; name: string; account_code: string }) => void;
}) {
  const [form, setForm] = useState<Partial<CustomerFormValues>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(
        customer ?? {
          name: "",
          account_type: "cash",
          credit_limit: 0,
          payment_terms: null,
        },
      );
    }
  }, [open, customer]);

  const accountType: AccountType = (form.account_type as AccountType) ?? "cash";

  async function save() {
    if (!form.name?.trim()) {
      toast.error("Name is required");
      return;
    }
    if (!form.account_type) {
      toast.error("Account type is required");
      return;
    }
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;

      const account_code =
        customer?.account_code && customer.account_type === form.account_type
          ? customer.account_code
          : form.account_type === "cash"
            ? "C00000"
            : await generateUniqueTradeCode(u.user.id);

      const payload = {
        name: form.name,
        company: form.company ?? null,
        email: form.email ?? null,
        phone: form.phone ?? null,
        address: form.address ?? null,
        notes: form.notes ?? null,
        account_type: form.account_type,
        credit_limit:
          accountType === "credit" ? Number(form.credit_limit) || 0 : 0,
        payment_terms:
          accountType === "credit" ? (form.payment_terms ?? null) : null,
        account_code,
      };

      if (customer?.id) {
        const { error } = await supabase
          .from("customers")
          .update(payload as never)
          .eq("id", customer.id);
        if (error) {
          toast.error(error.message);
          return;
        }
        toast.success("Customer updated");
        onSaved?.({ id: customer.id, name: payload.name, account_code });
      } else {
        const { data, error } = await supabase
          .from("customers")
          .insert({ user_id: u.user.id, ...payload } as never)
          .select("id")
          .single();
        if (error) {
          toast.error(error.message);
          return;
        }
        toast.success("Customer added");
        onSaved?.({
          id: (data as { id: string }).id,
          name: payload.name,
          account_code,
        });
      }
      onOpenChange(false);
      setForm({});
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (!v) setForm({});
      }}
    >
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {customer?.id ? "Edit customer" : "New customer"}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-3">
          {customer?.account_code && (
            <div className="text-xs text-muted-foreground">
              Account code:{" "}
              <span className="font-mono font-semibold text-foreground">
                {customer.account_code}
              </span>
            </div>
          )}
          <div>
            <Label>Name *</Label>
            <Input
              value={form.name ?? ""}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div>
            <Label>Company</Label>
            <Input
              value={form.company ?? ""}
              onChange={(e) => setForm({ ...form, company: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Email</Label>
              <Input
                type="email"
                value={form.email ?? ""}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div>
              <Label>Phone</Label>
              <Input
                value={form.phone ?? ""}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
          </div>
          <div>
            <Label>Account Type *</Label>
            <Select
              value={accountType}
              onValueChange={(v) =>
                setForm({ ...form, account_type: v as AccountType })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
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
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.credit_limit ?? 0}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      credit_limit: parseFloat(e.target.value) || 0,
                    })
                  }
                />
              </div>
              <div>
                <Label>Payment Terms</Label>
                <Select
                  value={form.payment_terms ?? ""}
                  onValueChange={(v) =>
                    setForm({ ...form, payment_terms: v })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select…" />
                  </SelectTrigger>
                  <SelectContent>
                    {PAYMENT_TERMS_OPTIONS.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <div>
            <Label>Address</Label>
            <Textarea
              rows={2}
              value={form.address ?? ""}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </div>
          <div>
            <Label>Notes</Label>
            <Textarea
              rows={2}
              value={form.notes ?? ""}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save Customer"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
