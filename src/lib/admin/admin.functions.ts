import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { ADMIN_TABLES } from './catalog';

export const adminStatus = createServerFn({ method:'GET' }).handler(async () => {
  const {requireAdmin}=await import('./admin.server');
  try { const {account}=await requireAdmin(true); return {signedIn:true,username:String(account.username),mustChange:Boolean(account.must_change_password)}; }
  catch { return {signedIn:false,username:'',mustChange:false}; }
});
export const adminLogin = createServerFn({ method:'POST' }).inputValidator((v:unknown)=>z.object({username:z.string().min(1).max(64),password:z.string().min(1).max(128)}).parse(v)).handler(async({data})=>{
  const {login}=await import('./admin.server');
  return login(data.username,data.password,process.env['SUPER_ADMIN_INITIAL_PASSWORD']);
});
export const adminPassword = createServerFn({method:'POST'}).inputValidator((v:unknown)=>z.object({current:z.string().min(1).max(128),next:z.string().min(12).max(128)}).parse(v)).handler(async({data})=>{
  const {changePassword}=await import('./admin.server'); return changePassword(data.current,data.next);
});
export const adminLogout = createServerFn({method:'POST'}).handler(async()=>{const {logout}=await import('./admin.server');return logout();});
export const adminRecords = createServerFn({method:'GET'}).inputValidator((v:unknown)=>z.object({table:z.string().max(64),page:z.number().int().min(0).max(10000),search:z.string().max(200),org:z.string().max(36),archived:z.boolean()}).parse(v)).handler(async({data})=>{
  const {readRows}=await import('./admin.server'); const result=await readRows(data.table,data.page,data.search,data.org,data.archived); return {rowsJson:JSON.stringify(result.rows),count:result.count};
});
export const adminMutate = createServerFn({method:'POST'}).inputValidator((v:unknown)=>z.object({table:z.enum(ADMIN_TABLES),action:z.enum(['create','update','delete','archive','restore']),id:z.string().uuid().nullable(),data:z.record(z.unknown()),reason:z.string().min(5).max(500)}).parse(v)).handler(async({data})=>{
  const {mutate}=await import('./admin.server');const result=await mutate(data.table,data.action,data.id,data.data,data.reason);return {success:result.success,error:result.error};
});
export const adminUserAction = createServerFn({method:'POST'}).inputValidator((v:unknown)=>z.object({id:z.string().uuid().nullable(),action:z.enum(['create','update','delete','suspend','restore']),email:z.string().max(254),password:z.string().max(128),reason:z.string().min(5).max(500)}).parse(v)).handler(async({data})=>{
  const {userAction}=await import('./admin.server');return userAction(data.id,data.action,data.email,data.password,data.reason);
});
export const adminFileAction = createServerFn({method:'POST'}).inputValidator((v:unknown)=>z.object({bucket:z.string().min(1).max(100),path:z.string().min(1).max(1000),action:z.enum(['view','delete']),reason:z.string().min(5).max(500)}).parse(v)).handler(async({data})=>{
  const {fileAction}=await import('./admin.server');return fileAction(data.bucket,data.path,data.action,data.reason);
});
