import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { Building2, Users, Briefcase, FileText, ShieldCheck, LogOut, KeyRound, Contact } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { adminLogout } from '@/lib/admin/admin.functions';
import { ADMIN_SECTIONS, SECTION_LABELS } from '@/lib/admin/catalog';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
const icons={organisations:Building2,users:Users,customers:Contact,jobs:Briefcase,documents:FileText,platform:ShieldCheck};
export function AdminShell({children}:{children:ReactNode}) {
 const location=useLocation();const navigate=useNavigate();const logout=useServerFn(adminLogout);
 return <div className="min-h-screen overflow-x-clip bg-background text-foreground">
  <aside className="min-w-0 max-w-full md:fixed md:inset-y-0 md:w-60 border-r bg-sidebar flex flex-col">
   <Link to="/admin/$section" params={{section:'organisations'}} className="h-16 border-b flex items-center gap-3 px-5 font-bold"><ShieldCheck className="h-6 w-6"/>TradeLedger Pro</Link>
   <div className="px-5 pt-5 pb-3 text-xs font-semibold uppercase text-muted-foreground">Administration</div>
   <nav className="p-3 flex md:flex-col gap-1 min-w-0 w-full overflow-x-auto">{ADMIN_SECTIONS.map(section=>{const Icon=icons[section];return <Link key={section} to="/admin/$section" params={{section}} className={cn('flex items-center gap-3 px-3 py-2.5 rounded-md text-sm whitespace-nowrap shrink-0',location.pathname===`/admin/${section}`?'bg-sidebar-accent font-semibold':'text-muted-foreground hover:bg-sidebar-accent')}><Icon className="h-4 w-4 shrink-0"/>{SECTION_LABELS[section]}</Link>})}</nav>
   <div className="md:mt-auto p-4 border-t hidden md:block"><p className="font-semibold text-sm">Admin001</p><p className="text-xs text-muted-foreground mb-3">Super Administrator</p><Button variant="ghost" size="sm" className="w-full justify-start" asChild><Link to="/admin/password"><KeyRound className="h-4 w-4"/>Change password</Link></Button><Button variant="ghost" size="sm" className="w-full justify-start" onClick={async()=>{try{await logout();await navigate({to:'/admin/login'});}catch(e){toast.error(e instanceof Error?e.message:'Could not sign out')}}}><LogOut className="h-4 w-4"/>Sign out</Button></div>
  </aside><main className="md:ml-60 min-w-0"><header className="h-16 px-5 md:px-8 border-b flex items-center justify-between"><span className="text-sm text-muted-foreground">Platform control</span><div className="flex items-center gap-2 text-xs"><ShieldCheck className="h-4 w-4"/>Super Administrator<Button variant="ghost" size="icon" className="md:hidden" title="Sign out" onClick={async()=>{await logout();await navigate({to:'/admin/login'})}}><LogOut className="h-4 w-4"/></Button></div></header>{children}</main>
 </div>
}
