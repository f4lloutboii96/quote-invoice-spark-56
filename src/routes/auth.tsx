import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

const search = z.object({ mode: z.enum(["signin", "signup"]).optional() });

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [
    { title: "Sign In · TradeLedger" }, { name: "description", content: "Sign in to your TradeLedger business account." },
    { property: "og:title", content: "Sign In · TradeLedger" }, { property: "og:description", content: "Access your jobs and invoices securely." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  validateSearch: search,
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const { mode: initialMode } = Route.useSearch();
  const [mode, setMode] = useState<"signin" | "signup">(initialMode ?? "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/dashboard", replace: true });
    });
  }, [navigate]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email, password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { first_name: firstName, last_name: lastName },
          },
        });
        if (error) throw error;
        toast.success("Account created — welcome!");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      navigate({ to: "/dashboard", replace: true });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  async function google() {
    const res = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
    if (res.error) toast.error("Google sign-in failed");
    else if (!res.redirected) navigate({ to: "/dashboard", replace: true });
  }

  return (
    <div className="min-h-screen bg-background grid md:grid-cols-2">
      <div className="hidden md:flex flex-col justify-between p-10 bg-foreground text-background">
        <div className="flex items-center gap-2 font-bold text-lg">
          <div className="h-7 w-7 rounded-md bg-background text-foreground grid place-items-center text-xs font-black">TL</div>
          TradeLedger
        </div>
        <div>
          <h1 className="text-4xl font-black tracking-tight leading-tight">Quotes and invoices, done in minutes.</h1>
          <p className="mt-4 text-background/70 max-w-md">Built for tradespeople. Fast, mobile-first and professional.</p>
        </div>
        <div className="text-sm text-background/60">© {new Date().getFullYear()} TradeLedger</div>
      </div>

      <div className="flex items-center justify-center p-6 md:p-10">
        <div className="w-full max-w-sm">
          <div className="md:hidden flex items-center gap-2 font-bold text-lg mb-8">
            <div className="h-7 w-7 rounded-md bg-foreground text-background grid place-items-center text-xs font-black">TL</div>
            TradeLedger
          </div>
          <h2 className="text-2xl font-bold tracking-tight">{mode === "signin" ? "Welcome back" : "Create your account"}</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {mode === "signin" ? "Sign in to your business." : "Just your name and email — set up your organisation afterwards."}
          </p>

          <Button type="button" variant="outline" className="w-full mt-6 h-11" onClick={google}>
            Continue with Google
          </Button>
          <div className="relative my-6 text-center text-xs text-muted-foreground">
            <span className="bg-background px-2 relative z-10">or with email</span>
            <div className="absolute inset-x-0 top-1/2 h-px bg-border -z-0" />
          </div>

          <form onSubmit={onSubmit} className="space-y-3">
            {mode === "signup" && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="fn">First name</Label>
                    <Input id="fn" required value={firstName} onChange={(e) => setFirstName(e.target.value)} className="h-11" />
                  </div>
                  <div>
                    <Label htmlFor="ln">Last name</Label>
                    <Input id="ln" required value={lastName} onChange={(e) => setLastName(e.target.value)} className="h-11" />
                  </div>
                </div>
              </>
            )}
            <div>
              <Label htmlFor="em">Email</Label>
              <Input id="em" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-11" />
            </div>
            <div>
              <Label htmlFor="pw">Password</Label>
              <Input id="pw" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className="h-11" />
            </div>
            <Button type="submit" disabled={loading} className="w-full h-11">
              {loading ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
            </Button>
          </form>

          <button className="mt-4 text-sm text-muted-foreground hover:text-foreground w-full text-center"
            onClick={() => setMode(mode === "signin" ? "signup" : "signin")}>
            {mode === "signin" ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
          </button>
          <Button variant="link" size="sm" className="w-full mt-4 text-muted-foreground" asChild>
            <Link to="/admin/login">Administrator sign-in</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
