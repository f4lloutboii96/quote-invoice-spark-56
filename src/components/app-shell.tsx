import { Image as ImageIcon, Link, useLocation, useNavigate } from "@tanstack/react-router";
import { LayoutDashboard, Users, Briefcase, FileText, Receipt, Settings, LogOut, Search, Menu, X, Building2, FileMinus2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useProfile } from "@/hooks/use-profile";
import { ROLE_LABEL, formatUserNumber, useOrg } from "@/hooks/use-org";
import { GlobalSearch } from "./global-search";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/jobs", label: "Jobs", icon: Briefcase },
  { to: "/customers", label: "Customers", icon: Users },
  { to: "/quotes", label: "Pro-formas", icon: FileText },
  { to: "/invoices", label: "Invoices", icon: Receipt },
  { to: "/credit-notes", label: "Credit Notes", icon: FileMinus2 },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

const ORG_NAV = { to: "/organisation", label: "Organisation", icon: Building2 } as const;
const LOGO_NAV = { to: "/business-logo", label: "Business Logo", icon: ImageIcon } as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { data: profile } = useProfile();
  const { org, membership, can, isOwner } = useOrg();
  const showOrg = !membership || can("organisation_details") || can("user_management") || can("join_codes");
  const navItems = [
    ...NAV,
    ...(showOrg ? [ORG_NAV] : []),
    ...(isOwner ? [LOGO_NAV] : []),
  ];
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex fixed inset-y-0 left-0 z-40 w-60 flex-col border-r bg-sidebar">
        <div className="h-16 flex items-center px-5 border-b">
          <Link to="/dashboard" className="flex items-center gap-2 font-bold tracking-tight text-lg">
            <div className="h-7 w-7 rounded-md bg-foreground text-background grid place-items-center text-xs font-black">TL</div>
            TradeLedger
          </Link>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((n) => {
            const active = location.pathname.startsWith(n.to);
            return (
              <Link key={n.to} to={n.to}
                className={cn("flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
                  active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground")}>
                <n.icon className="h-4 w-4" /> {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="p-3 border-t">
          <div className="px-3 py-2 mb-2">
            <div className="text-sm font-semibold truncate">{org?.name || profile?.business_name || "No organisation"}</div>
            <div className="text-xs text-muted-foreground truncate">
              {membership ? `${ROLE_LABEL[membership.role]} · ${formatUserNumber(membership.user_number)}` : profile?.email}
            </div>
          </div>
          <Button variant="ghost" size="sm" className="w-full justify-start" onClick={signOut}>
            <LogOut className="h-4 w-4 mr-2" /> Sign out
          </Button>
        </div>
      </aside>

      {/* Top bar (all) */}
      <header className="md:ml-60 sticky top-0 z-30 bg-background/80 backdrop-blur border-b h-16 flex items-center px-4 md:px-6 gap-3">
        <button className="md:hidden p-2 -ml-2" onClick={() => setMobileNav(true)} aria-label="Menu">
          <Menu className="h-5 w-5" />
        </button>
        <Link to="/dashboard" className="md:hidden font-bold tracking-tight">TradeLedger</Link>
        <div className="flex-1" />
        <button
          onClick={() => setSearchOpen(true)}
          className="flex items-center gap-2 px-3 py-2 rounded-lg border bg-muted/40 text-sm text-muted-foreground hover:bg-muted transition min-w-0"
        >
          <Search className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">Search customers, quotes, invoices…</span>
          <kbd className="hidden lg:inline-flex ml-4 px-1.5 py-0.5 rounded border text-[10px] font-mono">⌘K</kbd>
        </button>
      </header>

      {/* Mobile nav drawer */}
      {mobileNav && (
        <div className="md:hidden fixed inset-0 z-50 bg-black/40" onClick={() => setMobileNav(false)}>
          <aside className="absolute inset-y-0 left-0 w-72 bg-sidebar border-r flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="h-16 flex items-center justify-between px-5 border-b">
              <span className="font-bold">TradeLedger</span>
              <button onClick={() => setMobileNav(false)} className="p-2"><X className="h-5 w-5" /></button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((n) => (
                <Link key={n.to} to={n.to} onClick={() => setMobileNav(false)}
                  className="flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium hover:bg-sidebar-accent">
                  <n.icon className="h-5 w-5" /> {n.label}
                </Link>
              ))}
            </nav>
            <div className="p-3 border-t">
              <Button variant="ghost" size="sm" className="w-full justify-start" onClick={signOut}>
                <LogOut className="h-4 w-4 mr-2" /> Sign out
              </Button>
            </div>
          </aside>
        </div>
      )}

      {/* Content */}
      <main className="md:pl-60 pb-24 md:pb-8">
        <div className="px-4 md:px-8 py-6 max-w-7xl mx-auto">{children}</div>
      </main>

      {/* Mobile bottom nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-background border-t grid grid-cols-6">
        {NAV.map((n) => {
          const active = location.pathname.startsWith(n.to);
          return (
            <Link key={n.to} to={n.to}
              className={cn("flex flex-col items-center justify-center py-2 gap-1 text-[10px] font-medium",
                active ? "text-foreground" : "text-muted-foreground")}>
              <n.icon className="h-5 w-5" />
              {n.label}
            </Link>
          );
        })}
      </nav>

      <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
}
