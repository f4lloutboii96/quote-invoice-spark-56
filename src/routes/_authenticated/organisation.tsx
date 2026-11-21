import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { OrganisationLogo } from "@/components/organisation-logo";
import { CURRENCIES } from "@/lib/format";
import { toast } from "sonner";
import {
  ASSIGNABLE_ROLES, CATEGORIES, CATEGORY_LABEL, CATEGORY_DESCRIPTION, ROLE_LABEL, formatUserNumber, errorMessage,
  useInvalidateOrg, useOrg, useOrgMembers, type OrgRole, type PermCategory,
} from "@/hooks/use-org";
import { Building2, KeyRound, RefreshCw, ShieldCheck, Users, Image as ImageIcon } from "lucide-react";

export const Route = createFileRoute("/_authenticated/organisation")({
  validateSearch: (search: Record<string, unknown>): { tab?: "details" | "users" | "perms" | "codes" | "logo" } => {
    const tab = search["tab"];
    return tab === "details" || tab === "users" || tab === "perms" || tab === "codes" || tab === "logo" ? { tab } : {};
  },
  head: () => ({
    meta: [
      { title: "Organisation Management · TradeLedger" },
      { name: "description", content: "Manage your organisation details, team members, roles, permissions, join codes and logo." },
      { property: "og:title", content: "Organisation Management · TradeLedger" },
      { property: "og:description", content: "Manage organisation details, users, roles, join codes and logo in TradeLedger." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: OrganisationPage,
});

function OrganisationPage() {
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { org, membership, isOwner, can, isLoading, error, refetch } = useOrg();
  const invalidate = useInvalidateOrg();

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (error) return <OrgLoadError message={error.message} onRetry={() => refetch()} />;
  if (!membership || !org) return <CreateOrganisation onDone={invalidate} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight">Organisation Management</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {org.name || "Unnamed organisation"} · {ROLE_LABEL[membership.role]} · User {formatUserNumber(membership.user_number)}
          </p>
        </div>
      </div>

      <Tabs value={tab ?? "details"} onValueChange={(value) => {
        if (value === "details" || value === "users" || value === "perms" || value === "codes" || value === "logo") {
          void navigate({ search: { tab: value }, replace: true });
        }
      }}>
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="details"><Building2 className="h-4 w-4 mr-1.5" />Details</TabsTrigger>
          <TabsTrigger value="users"><Users className="h-4 w-4 mr-1.5" />Users</TabsTrigger>
          {isOwner && <TabsTrigger value="perms"><ShieldCheck className="h-4 w-4 mr-1.5" />Roles &amp; permissions</TabsTrigger>}
          {can("join_codes") && <TabsTrigger value="codes"><KeyRound className="h-4 w-4 mr-1.5" />Join codes</TabsTrigger>}
          {isOwner && <TabsTrigger value="logo"><ImageIcon className="h-4 w-4 mr-1.5" />Logo</TabsTrigger>}
        </TabsList>

        <TabsContent value="details" className="mt-5"><OrgDetails /></TabsContent>
        <TabsContent value="users" className="mt-5"><OrgUsers /></TabsContent>
        {isOwner && <TabsContent value="perms" className="mt-5"><OrgPermissions /></TabsContent>}
        {can("join_codes") && <TabsContent value="codes" className="mt-5"><JoinCodes /></TabsContent>}
        {isOwner && <TabsContent value="logo" className="mt-5"><OrganisationLogo /></TabsContent>}
      </Tabs>
    </div>
  );
}

export function OrgLoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="max-w-lg p-5 rounded-2xl border border-destructive/40 bg-card space-y-3">
      <h2 className="font-semibold">Your organisation could not be loaded</h2>
      <p className="text-sm text-muted-foreground">This is a loading problem, not a missing organisation. Your data has not been changed.</p>
      <p className="text-xs font-mono text-muted-foreground break-words">{message}</p>
      <Button variant="outline" onClick={onRetry}>Try again</Button>
    </div>
  );
}

function CreateOrganisation({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);

  async function create() {
    if (!name.trim()) return toast.error("Give your organisation a name");
    setBusy(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Not signed in");
      const { data: existing, error: exErr } = await supabase
        .from("organisation_members").select("id").eq("user_id", u.user.id).maybeSingle();
      if (exErr) throw exErr;
      if (existing) {
        toast.info("You already belong to an organisation — loading it.");
        onDone();
        return;
      }
      const { error } = await supabase
        .from("organisations")
        .insert({ name: name.trim(), address: address || null, owner_id: u.user.id, email: u.user.email } as never);
      if (error) throw error;
      toast.success("Organisation created — you are the Business Owner (0001)");
      onDone();
    } catch (e) {
      toast.error(`Could not create organisation: ${errorMessage(e, "unknown error")}`);
    } finally { setBusy(false); }
  }

  return (
    <div className="max-w-lg space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-black tracking-tight">Set up your organisation</h1>
        <p className="text-sm text-muted-foreground mt-1">
          You'll become the Business Owner with user number 0001 and full control.
        </p>
      </div>
      <section className="p-5 rounded-2xl border bg-card space-y-4">
        <div><Label>Business name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div><Label>Business address</Label><Textarea rows={2} value={address} onChange={(e) => setAddress(e.target.value)} /></div>
        <Button onClick={create} disabled={busy} className="w-full">{busy ? "Creating…" : "Create organisation"}</Button>
      </section>
    </div>
  );
}

function OrgDetails() {
  const { org, can } = useOrg();
  const invalidate = useInvalidateOrg();
  const editable = can("organisation_details", true);
  const [form, setForm] = useState({
    name: "", address: "", phone: "", email: "", website: "", currency: "GBP",
    vat_registered: false, vat_number: "",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!org) return;
    setForm({
      name: org.name ?? "", address: org.address ?? "", phone: org.phone ?? "", email: org.email ?? "",
      website: org.website ?? "", currency: org.currency ?? "GBP",
      vat_registered: org.vat_registered, vat_number: org.vat_number ?? "",
    });
  }, [org]);

  async function save() {
    if (!org) return;
    setSaving(true);
    try {
      const { error } = await supabase.from("organisations").update(form as never).eq("id", org.id);
      if (error) throw error;
      toast.success("Organisation saved");
      invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally { setSaving(false); }
  }

  return (
    <div className="max-w-3xl space-y-5">
      <section className="p-5 rounded-2xl border bg-card space-y-4">
        <h2 className="font-semibold">Organisation details</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2"><Label>Business name</Label><Input disabled={!editable} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="sm:col-span-2"><Label>Business address</Label><Textarea rows={2} disabled={!editable} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
          <div><Label>Email</Label><Input type="email" disabled={!editable} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div><Label>Phone</Label><Input disabled={!editable} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <div><Label>Website</Label><Input disabled={!editable} value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} /></div>
          <div>
            <Label>Currency</Label>
            <Select value={form.currency} disabled={!editable} onValueChange={(v) => setForm({ ...form, currency: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex items-center justify-between pt-2">
          <div>
            <Label className="text-base">VAT registered</Label>
            <p className="text-sm text-muted-foreground">Show the VAT number on documents</p>
          </div>
          <Switch checked={form.vat_registered} disabled={!editable} onCheckedChange={(v) => setForm({ ...form, vat_registered: v })} />
        </div>
        {form.vat_registered && (
          <div><Label>VAT number</Label><Input disabled={!editable} value={form.vat_number} onChange={(e) => setForm({ ...form, vat_number: e.target.value })} /></div>
        )}
        {editable ? (
          <div className="flex justify-end"><Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button></div>
        ) : (
          <p className="text-xs text-muted-foreground">You have view-only access to organisation details.</p>
        )}
      </section>
    </div>
  );
}

function OrgUsers() {
  const { membership, isOwner, can } = useOrg();
  const invalidate = useInvalidateOrg();
  const { data: members, isLoading } = useOrgMembers(!!membership);
  const canManage = can("user_management", true);
  const canNumbers = isOwner || can("user_numbers", true);

  async function update(id: string, patch: Record<string, unknown>) {
    const { error } = await supabase.from("organisation_members").update(patch as never).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("User updated");
    invalidate();
  }

  return (
    <section className="rounded-2xl border bg-card overflow-hidden">
      <div className="p-5 border-b">
        <h2 className="font-semibold">Users</h2>
        <p className="text-sm text-muted-foreground">Everyone who belongs to this organisation.</p>
      </div>
      {isLoading ? (
        <p className="p-5 text-sm text-muted-foreground">Loading…</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="text-left p-3">User no.</th>
                <th className="text-left p-3">First name</th>
                <th className="text-left p-3">Last name</th>
                <th className="text-left p-3">Email</th>
                <th className="text-left p-3">Role</th>
                <th className="text-left p-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {(members ?? []).map((m) => {
                const isTheOwner = m.role === "business_owner";
                const selfNumber = m.user_id === membership?.user_id;
                const numberEditable = canNumbers && (!selfNumber || can("user_numbers", true));
                return (
                  <tr key={m.id} className="border-t">
                    <td className="p-3 font-mono">
                      {numberEditable ? (
                        <Input
                          className="h-8 w-24 font-mono"
                          defaultValue={formatUserNumber(m.user_number)}
                          onBlur={(e) => {
                            const n = parseInt(e.target.value, 10);
                            if (!Number.isFinite(n) || n < 1 || n === m.user_number) return;
                            update(m.id, { user_number: n });
                          }}
                        />
                      ) : formatUserNumber(m.user_number)}
                    </td>
                    <td className="p-3">{m.first_name || "—"}</td>
                    <td className="p-3">{m.last_name || "—"}</td>
                    <td className="p-3">{m.email || "—"}</td>
                    <td className="p-3">
                      {canManage && !isTheOwner ? (
                        <Select value={m.role} onValueChange={(v) => update(m.id, { role: v as OrgRole })}>
                          <SelectTrigger className="h-8 w-40"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {ASSIGNABLE_ROLES.map((r) => <SelectItem key={r} value={r}>{ROLE_LABEL[r]}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      ) : ROLE_LABEL[m.role]}
                    </td>
                    <td className="p-3">
                      {canManage && !isTheOwner ? (
                        <Select value={m.status} onValueChange={(v) => update(m.id, { status: v })}>
                          <SelectTrigger className="h-8 w-32"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="active">Active</SelectItem>
                            <SelectItem value="inactive">Deactivated</SelectItem>
                          </SelectContent>
                        </Select>
                      ) : (m.status === "active" ? "Active" : "Deactivated")}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="p-4 text-xs text-muted-foreground border-t">
        Deactivated users keep their history — their jobs, documents and invoices are preserved.
      </p>
    </section>
  );
}

function OrgPermissions() {
  const { org, permissions } = useOrg();
  const invalidate = useInvalidateOrg();
  const [saving, setSaving] = useState(false);

  async function toggle(role: OrgRole, category: PermCategory, field: "can_view" | "can_edit", value: boolean) {
    const row = permissions.find((p) => p.role === role && p.category === category);
    if (!row || !org) return;
    setSaving(true);
    const patch: Record<string, boolean> = { [field]: value };
    if (field === "can_edit" && value) patch.can_view = true;
    if (field === "can_view" && !value) patch.can_edit = false;
    const { error } = await supabase.from("organisation_permissions").update(patch as never).eq("id", row.id);
    setSaving(false);
    if (error) return toast.error(error.message);
    invalidate();
  }

  return (
    <section className="rounded-2xl border bg-card overflow-hidden">
      <div className="p-5 border-b">
        <h2 className="font-semibold">Roles &amp; permissions</h2>
        <p className="text-sm text-muted-foreground">
          The Business Owner always keeps full control and cannot be restricted.{saving ? " Saving…" : ""}
        </p>
        <p className="text-xs text-muted-foreground mt-2">
          Generated invoices and pro-formas are permanent records: everyone can view, print and download them, and
          nobody can edit or delete them. Crediting is only available on invoices, never on pro-formas.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="text-left p-3">Category</th>
              <th className="text-left p-3">Business Owner</th>
              {ASSIGNABLE_ROLES.map((r) => <th key={r} className="text-left p-3">{ROLE_LABEL[r]}</th>)}
            </tr>
          </thead>
          <tbody>
            {CATEGORIES.map((c) => (
              <tr key={c} className="border-t align-top">
                <td className="p-3 font-medium">
                  {CATEGORY_LABEL[c]}
                  {CATEGORY_DESCRIPTION[c] && (
                    <div className="text-xs font-normal text-muted-foreground mt-1 max-w-xs">{CATEGORY_DESCRIPTION[c]}</div>
                  )}
                </td>
                <td className="p-3 text-xs text-muted-foreground">
                  {c === "credit_invoices" || c === "record_payments" ? "Allowed (locked)" : "View + Edit (locked)"}
                </td>
                {ASSIGNABLE_ROLES.map((r) => {
                  const row = permissions.find((p) => p.role === r && p.category === c);
                  return (
                    <td key={r} className="p-3">
                      {c === "credit_invoices" || c === "record_payments" ? (
                        <label className="flex items-center gap-1.5 text-xs">
                          <Checkbox checked={!!row?.can_edit} onCheckedChange={(v) => toggle(r, c, "can_edit", !!v)} /> Allowed
                        </label>
                      ) : (
                        <div className="flex items-center gap-4">
                          <label className="flex items-center gap-1.5 text-xs">
                            <Checkbox checked={!!row?.can_view} onCheckedChange={(v) => toggle(r, c, "can_view", !!v)} /> View
                          </label>
                          <label className="flex items-center gap-1.5 text-xs">
                            <Checkbox checked={!!row?.can_edit} onCheckedChange={(v) => toggle(r, c, "can_edit", !!v)} /> Edit
                          </label>
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function JoinCodes() {
  const { org, can } = useOrg();
  const invalidate = useInvalidateOrg();
  const [role, setRole] = useState<OrgRole>("employee");
  const [busy, setBusy] = useState(false);
  const canGenerate = can("join_codes", true);

  const { data: active } = useQuery({
    queryKey: ["org-join-code"],
    enabled: !!org,
    queryFn: async () => {
      const { data } = await supabase
        .from("organisation_join_codes")
        .select("code,role,expires_at,created_at")
        .eq("active", true)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return data as { code: string; role: OrgRole; expires_at: string } | null;
    },
  });

  async function generate() {
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc("generate_join_code", { p_role: role });
      if (error) throw error;
      toast.success(`New join code: ${(data as { code: string }).code}`);
      invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not generate a code");
    } finally { setBusy(false); }
  }

  return (
    <section className="p-5 rounded-2xl border bg-card space-y-4 max-w-xl">
      <div>
        <h2 className="font-semibold">Organisation join code</h2>
        <p className="text-sm text-muted-foreground">
          Share this 6-digit code with someone so they can join. Generating a new code cancels the previous one.
        </p>
      </div>
      <div className="rounded-xl border bg-muted/40 p-5 text-center">
        <div className="text-3xl font-black tracking-[0.4em] font-mono">{active?.code ?? "——————"}</div>
        {active && (
          <p className="text-xs text-muted-foreground mt-2">
            Joins as {ROLE_LABEL[active.role]} · expires {new Date(active.expires_at).toLocaleDateString()}
          </p>
        )}
      </div>
      {canGenerate ? (
        <div className="flex flex-col sm:flex-row gap-2">
          <Select value={role} onValueChange={(v) => setRole(v as OrgRole)}>
            <SelectTrigger className="sm:w-52"><SelectValue /></SelectTrigger>
            <SelectContent>
              {ASSIGNABLE_ROLES.map((r) => <SelectItem key={r} value={r}>Join as {ROLE_LABEL[r]}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button onClick={generate} disabled={busy} className="flex-1">
            <RefreshCw className="h-4 w-4 mr-2" /> {busy ? "Generating…" : "Generate new code"}
          </Button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">You do not have permission to generate join codes.</p>
      )}
    </section>
  );
}
