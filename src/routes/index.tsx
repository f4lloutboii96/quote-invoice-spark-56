import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, FileText, Receipt, Smartphone, Users, Zap } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "TradeLedger · Jobs, Invoices and Payments" },
    { name: "description", content: "Manage trade jobs, professional invoices and payment tracking with TradeLedger." },
    { property: "og:title", content: "TradeLedger · Jobs, Invoices and Payments" },
    { property: "og:description", content: "Professional paperwork and payment tracking for tradespeople." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Landing,
});

function Landing() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b">
        <div className="max-w-6xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold tracking-tight text-lg">
            <div className="h-7 w-7 rounded-md bg-foreground text-background grid place-items-center text-xs font-black">TL</div>
            TradeLedger
          </div>
          <div className="flex items-center gap-2">
            <Link to="/auth" className="text-sm font-medium px-3 py-2 hover:text-muted-foreground">Sign in</Link>
            <Link to="/auth" search={{ mode: "signup" }} className="text-sm font-medium px-4 py-2 rounded-lg bg-foreground text-background hover:opacity-90">
              Get started
            </Link>
          </div>
        </div>
      </header>

      <section className="max-w-6xl mx-auto px-4 md:px-8 py-16 md:py-28 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-medium mb-6">
          <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--color-success)]" />
          Built for tradespeople
        </div>
        <h1 className="text-4xl md:text-6xl font-black tracking-tight max-w-3xl mx-auto">
          Send quotes and invoices in minutes — from any device.
        </h1>
        <p className="mt-6 text-lg text-muted-foreground max-w-xl mx-auto">
          TradeLedger is the fast, no-nonsense way for independent tradespeople and small businesses to run their paperwork.
        </p>
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link to="/auth" search={{ mode: "signup" }} className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-foreground text-background font-medium w-full sm:w-auto justify-center">
            Start free <ArrowRight className="h-4 w-4" />
          </Link>
          <Link to="/auth" className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border font-medium w-full sm:w-auto justify-center">
            Sign in
          </Link>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-4 md:px-8 pb-24 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: Zap, title: "Fast quotes", body: "Draft, calculate and send in under a minute." },
          { icon: Users, title: "Customer CRM", body: "Every job, quote and invoice in one place." },
          { icon: FileText, title: "Pro PDFs", body: "Branded with your logo, VAT and totals." },
          { icon: Smartphone, title: "Mobile-first", body: "Big touch targets. Bottom nav. On-site ready." },
        ].map((f) => (
          <div key={f.title} className="p-5 rounded-2xl border bg-card">
            <f.icon className="h-5 w-5" />
            <div className="mt-4 font-semibold">{f.title}</div>
            <div className="text-sm text-muted-foreground mt-1">{f.body}</div>
          </div>
        ))}
      </section>

      <section className="border-t bg-muted/40">
        <div className="max-w-6xl mx-auto px-4 md:px-8 py-16 grid md:grid-cols-2 gap-10 items-center">
          <div>
            <h2 className="text-3xl md:text-4xl font-black tracking-tight">Everything you need. Nothing you don't.</h2>
            <ul className="mt-6 space-y-3 text-sm">
              {["Quotes, invoices and customers", "Automatic totals with VAT & discounts", "One-tap Accept / Paid tracking", "Professional PDFs with your branding", "Global search across everything", "Ready to grow — payments, scheduling, AI coming"].map((x) => (
                <li key={x} className="flex items-start gap-2"><Check className="h-4 w-4 mt-0.5 text-[color:var(--color-success)]" /> {x}</li>
              ))}
            </ul>
          </div>
          <div className="p-6 rounded-2xl border bg-card">
            <div className="flex items-center gap-2 mb-4">
              <Receipt className="h-4 w-4" />
              <div className="font-semibold text-sm">INV-2026-0142</div>
            </div>
            <div className="text-xs text-muted-foreground">Bill to</div>
            <div className="font-medium mt-1">Willow Cottage Renovation</div>
            <div className="mt-6 border-t pt-4 space-y-2 text-sm">
              <div className="flex justify-between"><span>Kitchen rewire</span><span>£1,240.00</span></div>
              <div className="flex justify-between"><span>Fittings & materials</span><span>£384.50</span></div>
              <div className="flex justify-between text-muted-foreground text-xs pt-2"><span>VAT (20%)</span><span>£324.90</span></div>
              <div className="flex justify-between pt-2 border-t font-bold text-base"><span>Total</span><span>£1,949.40</span></div>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t">
        <div className="max-w-6xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between text-xs text-muted-foreground">
          <span>© {new Date().getFullYear()} TradeLedger</span>
          <Link to="/auth" className="hover:text-foreground">Sign in</Link>
        </div>
      </footer>
    </div>
  );
}
