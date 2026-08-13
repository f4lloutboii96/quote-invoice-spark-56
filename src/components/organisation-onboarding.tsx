import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Building2, LogIn } from "lucide-react";
import { formatUserNumber, useInvalidateOrg } from "@/hooks/use-org";

/** Shown on the dashboard when the signed-in user isn't part of an organisation yet. */
export function OrganisationOnboarding() {
  const invalidate = useInvalidateOrg();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  async function join() {
    const clean = code.replace(/\D/g, "");
    if (clean.length !== 6) return toast.error("Enter the 6-digit join code");
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc("join_organisation", { p_code: clean });
      if (error) throw error;
      const res = data as { user_number: number };
      toast.success(`You've joined — your user number is ${formatUserNumber(res.user_number)}`);
      setCode("");
      invalidate();
      window.location.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not join that organisation");
    } finally { setBusy(false); }
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="p-5 rounded-2xl border bg-card space-y-3">
        <Building2 className="h-5 w-5" />
        <h2 className="font-semibold">Create your organisation</h2>
        <p className="text-sm text-muted-foreground">
          Set up your business to start adding customers, jobs and invoices. You'll be the Business Owner with user number 0001.
        </p>
        <Button asChild className="w-full"><Link to="/organisation">Set up organisation</Link></Button>
      </section>

      <section className="p-5 rounded-2xl border bg-card space-y-3">
        <LogIn className="h-5 w-5" />
        <h2 className="font-semibold">Join an organisation</h2>
        <p className="text-sm text-muted-foreground">Enter the 6-digit code you were given by your organisation.</p>
        <div>
          <Label htmlFor="joincode">Join code</Label>
          <Input
            id="joincode" inputMode="numeric" maxLength={6} placeholder="482731"
            className="font-mono tracking-[0.35em] text-center text-lg h-12"
            value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          />
        </div>
        <Button onClick={join} disabled={busy} variant="outline" className="w-full">
          {busy ? "Joining…" : "Join organisation"}
        </Button>
      </section>
    </div>
  );
}
