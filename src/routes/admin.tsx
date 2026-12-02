import {createFileRoute,Outlet,redirect,useLocation} from '@tanstack/react-router';
import {adminStatus} from '@/lib/admin/admin.functions';
import {AdminShell} from '@/components/admin-shell';
export const Route=createFileRoute('/admin')({
 beforeLoad:async({location})=>{
  if(location.pathname==='/admin/login')return;
  const status=await adminStatus();
  if(!status.signedIn)throw redirect({to:'/admin/login'});
  if(status.mustChange && location.pathname!=='/admin/password')throw redirect({to:'/admin/password'});
 },
 component:AdminLayout,
});
function AdminLayout(){const {pathname}=useLocation();return pathname==='/admin/login'?<Outlet/>:<AdminShell><Outlet/></AdminShell>}
