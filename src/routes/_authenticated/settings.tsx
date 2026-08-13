import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/use-profile";
import { useOrg, useInvalidateOrg, ROLE_LABEL, formatUserNumber } from "@/hooks/use-org";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CURRENCIES } from "@/lib/format";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Upload } from "lucide-react";

export const Route = createFileRoute("/_authenticated/settings")({ component: SettingsPage });

function SettingsPage() {
  const { data: profile } = useProfile();
  const { org, membership, can } = useOrg();
  const invalidateOrg = useInvalidateOrg();
  const qc = useQueryClient();
  const editable = can("organisation_details", true);

  const [me, setMe] = useState({ first_name: "", last_name: "", email: "" });
  const [form, setForm] = useState({
    name: "", email: "", currency: "GBP",
    vat_registered: false, vat_number: "", address: "", phone: "", website: "", logo_url: "" as string | null,
  });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setMe({
        first_name: profile.first_name ?? "",
        last_name: profile.last_name ?? "",
        email: profile.email ?? "",
      });
    }
  }, [profile]);

  useEffect(() => {
    if (!org) return;
    setForm({
      name: org.name ?? "",
      email: org.email ?? "",
      currency: org.currency ?? "GBP",
      vat_registered: org.vat_registered,
      vat_number: org.vat_number ?? "",
      address: org.address ?? "",
      phone: org.phone ?? "",
      website: org.website ?? "",
      logo_url: org.logo_url,
    });
    if (org.logo_url) {
      supabase.storage.from("logos").createSignedUrl(org.logo_url, 3600).then(({ data }) => {
        if (data?.signedUrl) setLogoPreview(data.signedUrl);
      });
    }
  }, [org]);

  async function save() {
    setSaving(true);
    try {
      if (profile) {
        const { error } = await supabase
          .from("profiles")
          .update({
            first_name: me.first_name,
            last_name: me.last_name,
            contact_name: `${me.first_name} ${me.last_name}`.trim(),
          } as never)
          .eq("id", profile.id);
        if (error) throw error;
      }
      if (org && editable) {
        const { error } = await supabase.from("organisations").update(form as never).eq("id", org.id);
        if (error) throw error;
      }
      toast.success("Settings saved");
      qc.invalidateQueries({ queryKey: ["profile"] });
      invalidateOrg();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally { setSaving(false); }
  }

  async function uploadLogo(file: File) {
    if (!org) return;
    setUploading(true);
    try {
      const ext = file.name.split(".").pop() ?? "png";
      const path = `${org.id}/logo.${ext}`;
      const { error } = await supabase.storage.from("logos").upload(path, file, { upsert: true });
      if (error) throw error;
      const { error: oErr } = await supabase.from("organisations").update({ logo_url: path } as never).eq("id", org.id);
      if (oErr) throw oErr;
      const { data: signed } = await supabase.storage.from("logos").createSignedUrl(path, 3600);
      setLogoPreview(signed?.signedUrl ?? null);
      setForm((f) => ({ ...f, logo_url: path }));
      invalidateOrg();
      toast.success("Logo uploaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally { setUploading(false); }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl md:text-3xl font-black tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {membership && org
            ? `${org.name || "Your organisation"} · ${ROLE_LABEL[membership.role]} · User ${formatUserNumber(membership.user_number)}`
            : "You're not part of an organisation yet."}
        </p>
      </div>

      <section className="p-5 rounded-2xl border bg-card space-y-4">
        <h2 className="font-semibold">Your details</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <div><Label>First name</Label><Input value={me.first_name} onChange={(e) => setMe({ ...me, first_name: e.target.value })} /></div>
          <div><Label>Last name</Label><Input value={me.last_name} onChange={(e) => setMe({ ...me, last_name: e.target.value })} /></div>
          <div className="sm:col-span-2"><Label>Email</Label><Input value={me.email} disabled /></div>
        </div>
      </section>

      {!org ? (
        <section className="p-5 rounded-2xl border bg-card space-y-3">
          <h2 className="font-semibold">Business details</h2>
          <p className="text-sm text-muted-foreground">
            Business details now live with your organisation.
          </p>
          <Button asChild variant="outline"><Link to="/organisation">Go to Organisation Management</Link></Button>
        </section>
      ) : (
        <>
          <section className="p-5 rounded-2xl border bg-card space-y-4">
            <h2 className="font-semibold">Company logo</h2>
            <div className="flex items-center gap-4">
              <div className="h-20 w-20 rounded-xl border grid place-items-center overflow-hidden bg-muted">
                {logoPreview ? <img src={logoPreview} alt="Organisation logo" className="h-full w-full object-contain" /> : <span className="text-xs text-muted-foreground">No logo</span>}
              </div>
              {editable && (
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border cursor-pointer hover:bg-muted text-sm font-medium">
                  <Upload className="h-4 w-4" /> {uploading ? "Uploading…" : "Upload"}
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadLogo(f); }} />
                </label>
              )}
            </div>
          </section>

          <section className="p-5 rounded-2xl border bg-card space-y-4">
            <h2 className="font-semibold">Business details</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2"><Label>Business name</Label><Input disabled={!editable} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
              <div><Label>Email</Label><Input type="email" disabled={!editable} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
              <div><Label>Phone</Label><Input disabled={!editable} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
              <div className="sm:col-span-2"><Label>Address</Label><Textarea rows={2} disabled={!editable} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
              <div><Label>Website</Label><Input disabled={!editable} value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} /></div>
              <div>
                <Label>Currency</Label>
                <Select value={form.currency} disabled={!editable} onValueChange={(v) => setForm({ ...form, currency: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
          </section>

          <section className="p-5 rounded-2xl border bg-card space-y-4">
            <h2 className="font-semibold">VAT</h2>
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-base">VAT registered</Label>
                <p className="text-sm text-muted-foreground">Show VAT number on documents</p>
              </div>
              <Switch checked={form.vat_registered} disabled={!editable} onCheckedChange={(v) => setForm({ ...form, vat_registered: v })} />
            </div>
            {form.vat_registered && (
              <div><Label>VAT number</Label><Input disabled={!editable} value={form.vat_number} onChange={(e) => setForm({ ...form, vat_number: e.target.value })} /></div>
            )}
          </section>
        </>
      )}

      <div className="flex justify-end">
        <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button>
      </div>
    </div>
  );
}
