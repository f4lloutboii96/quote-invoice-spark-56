import type { SupabaseClient } from '@supabase/supabase-js';
import { getRequest, setResponseHeader } from '@tanstack/react-start/server';
import { ADMIN_IDLE_MINUTES, ADMIN_SESSION_HOURS, INITIAL_ADMIN_USERNAME, hashPassword, passwordValid, randomToken, sessionLive, tokenDigest, verifyPassword } from './security';
import { ADMIN_TABLES, type AdminRecord } from './catalog';

export async function adminDb(): Promise<SupabaseClient> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  return supabaseAdmin;
}
function secureRequest() {
  // Behind the preview proxy the server may see an internal http://localhost URL, so trust the browser-facing headers.
  const req=getRequest(); const h=req.headers;
  const host=(h.get('x-forwarded-host')||h.get('host')||new URL(req.url).host).split(':')[0];
  if(h.get('x-forwarded-proto')==='https'||(h.get('origin')||'').startsWith('https:')||new URL(req.url).protocol==='https:') return true;
  return !(host==='localhost'||host==='127.0.0.1');
}
function requestCookieName() { return secureRequest() ? '__Host-tradeledger_admin' : 'tradeledger_admin_dev'; }
function cookie(token: string, clear = false) {
  const secure = secureRequest();
  setResponseHeader('Set-Cookie', `${requestCookieName()}=${token}; Path=/; HttpOnly; Max-Age=${clear ? 0 : ADMIN_SESSION_HOURS * 3600}${secure ? '; SameSite=None; Secure; Partitioned' : '; SameSite=Lax'}`);
  setResponseHeader('Cache-Control','no-store');
}
export function assertSameOrigin() {
  const req = getRequest();
  if (req.headers.get('origin') !== new URL(req.url).origin || req.headers.get('sec-fetch-site') === 'cross-site') throw new Error('This request must come from TradeLedger.');
}
async function sessionHash() {
  const parts = (getRequest().headers.get('cookie') || '').split(';').map(x => x.trim());
  const raw = ['__Host-tradeledger_admin','tradeledger_admin_dev'].map(name => parts.find(x => x.startsWith(`${name}=`))?.split('=')[1]).find(v => v && /^[a-f0-9]{64}$/.test(v));
  if (!raw || !/^[a-f0-9]{64}$/.test(raw)) return null;
  return tokenDigest(raw);
}
export async function requireAdmin(allowPasswordChange = false) {
  setResponseHeader('Cache-Control','no-store');
  const digest = await sessionHash();
  if (!digest) throw new Error('Administrator sign-in required.');
  const db = await adminDb();
  const { data: session, error } = await db.from('platform_admin_sessions').select('*').eq('token_hash',digest).maybeSingle();
  if (error || !session || session.revoked || !sessionLive(session.expires_at,session.last_seen_at)) throw new Error('Administrator session expired. Please sign in again.');
  const [{ data: account }, { data: role }] = await Promise.all([
    db.from('platform_admin_accounts').select('*').eq('id',session.account_id).maybeSingle(),
    db.from('platform_admin_roles').select('role').eq('account_id',session.account_id).maybeSingle(),
  ]);
  if (!account || account.disabled || role?.role !== 'super_administrator') throw new Error('Administrator access denied.');
  if (account.must_change_password && !allowPasswordChange) throw new Error('Change your initial password before continuing.');
  const { error: touchError } = await db.from('platform_admin_sessions').update({ last_seen_at:new Date().toISOString() }).eq('token_hash',digest);
  if (touchError) throw new Error('Could not validate administrator session.');
  return { db, account, digest };
}
export async function audit(db: SupabaseClient, account: AdminRecord | null, action: string, table: string | null, id: string | null, success: boolean, reason: string, details: { org_id?: string; before_data?: AdminRecord; after_data?: AdminRecord; error?: string } = {}) {
  const { error } = await db.from('platform_admin_audit').insert({ administrator_id:account?.['id'] ?? null, administrator_username:account?.['username'] ?? INITIAL_ADMIN_USERNAME, action,record_table:table,record_id:id,successful:success,reason,...details });
  if (error) throw new Error('Could not record administrator audit history.');
}
export async function newSession(db: SupabaseClient, accountId: string) {
  const token = randomToken();
  const { error } = await db.from('platform_admin_sessions').insert({ token_hash:await tokenDigest(token),account_id:accountId,expires_at:new Date(Date.now()+ADMIN_SESSION_HOURS*3600000).toISOString(),last_seen_at:new Date().toISOString() });
  if (error) throw new Error('Could not start administrator session.');
  cookie(token);
}
export async function login(username: string, password: string, initialPassword: string | undefined) {
  assertSameOrigin();
  const db = await adminDb();
  const ip = getRequest().headers.get('cf-connecting-ip') || 'local';
  const rateKey = await tokenDigest(ip);
  const [{ data: ipAllowed, error: ipError }, { data: globalAllowed, error: globalError }] = await Promise.all([
    db.rpc('platform_admin_rate_check',{ p_key:`login:${rateKey}`,p_limit:5 }),
    db.rpc('platform_admin_rate_check',{ p_key:'login:Admin001',p_limit:20 }),
  ]);
  if (ipError || globalError || !ipAllowed || !globalAllowed) {
    await audit(db,null,'login',null,null,false,'Sign-in rate limit');
    return { success:false,error:'Too many attempts. Try again in 15 minutes.' };
  }
  let { data: account, error } = await db.from('platform_admin_accounts').select('*').eq('username',INITIAL_ADMIN_USERNAME).maybeSingle();
  if (error) throw new Error('Administrator sign-in is unavailable.');
  if (!account) {
    if (!initialPassword || !passwordValid(initialPassword)) throw new Error('The initial administrator password must be securely configured with at least 12 characters.');
    const { error: insertError } = await db.rpc('platform_admin_bootstrap',{p_hash:await hashPassword(initialPassword)});
    if (insertError) throw new Error('Could not initialise administrator account.');
    const result = await db.from('platform_admin_accounts').select('*').eq('username',INITIAL_ADMIN_USERNAME).single();
    account=result.data;
    if (!account) throw new Error('Could not initialise administrator account.');
  }
  const valid = await verifyPassword(password,account.password_hash);
  const { data: role } = await db.from('platform_admin_roles').select('role').eq('account_id',account.id).maybeSingle();
  if (username !== INITIAL_ADMIN_USERNAME || !valid || account.disabled || role?.role !== 'super_administrator') {
    await audit(db,null,'login',null,null,false,'Invalid administrator credentials');
    return { success:false,error:'Invalid administrator username or password.' };
  }
  await audit(db,account,'login',null,null,true,'Administrator signed in');
  await newSession(db,account.id);
  return { success:true,error:null };
}
export async function changePassword(current: string, next: string) {
  assertSameOrigin();
  const { db,account }=await requireAdmin(true);
  const rate = await db.rpc('platform_admin_rate_check',{ p_key:`password:${account.id}`,p_limit:5 });
  if (rate.error || !rate.data) throw new Error('Too many password attempts. Try again in 15 minutes.');
  if (!passwordValid(next) || next === current || !await verifyPassword(current,account.password_hash)) {
    await audit(db,account,'password_change',null,null,false,'Password change rejected');
    throw new Error('Use the correct current password and a different new password of 12–128 characters.');
  }
  const { error } = await db.rpc('platform_admin_change_password',{ p_account_id:account.id,p_hash:await hashPassword(next) });
  if (error) throw new Error('Could not change administrator password.');
  await newSession(db,account.id);
  return { success:true };
}
export async function logout() {
  assertSameOrigin();
  const { db,account,digest } = await requireAdmin(true);
  await audit(db,account,'logout',null,null,true,'Administrator signed out');
  const { error }=await db.from('platform_admin_sessions').update({ revoked:true }).eq('token_hash',digest);
  if(error) throw new Error('Could not end administrator session.');
  cookie('',true);
  return { success:true };
}
export async function readRows(table: string, page: number, search: string, org: string, archived: boolean) {
  const { db,account }=await requireAdmin();
  const offset=page*50;
  if(table==='users') {
    const { data,error }=await db.auth.admin.listUsers({page:page+1,perPage:50});
    if(error) throw new Error('Could not load user accounts.');
    const rows=data.users.map(u=>({id:u.id,email:u.email ?? '',created_at:u.created_at,last_sign_in_at:u.last_sign_in_at,email_confirmed_at:u.email_confirmed_at,banned_until:(u as unknown as AdminRecord)['banned_until'] ?? null}));
    // User search is global rather than filtering just one page.
    if(search) {
      const results: AdminRecord[]=[];
      for(let n=1;n<=200;n++) {
        const batch=await db.auth.admin.listUsers({page:n,perPage:1000});
        if(batch.error) throw new Error('Could not search user accounts.');
        for(const u of batch.data.users) if(`${u.email ?? ''} ${u.id}`.toLowerCase().includes(search.toLowerCase())) results.push({id:u.id,email:u.email ?? '',created_at:u.created_at,last_sign_in_at:u.last_sign_in_at,banned_until:(u as unknown as AdminRecord)['banned_until'] ?? null});
        if(batch.data.users.length<1000) break;
      }
      await audit(db,account,'view','users',null,true,'Searched user accounts');
      return {rows:results.slice(offset,offset+50),count:results.length};
    }
    await audit(db,account,'view','users',null,true,'Viewed user accounts');
    return {rows,count:data.total ?? rows.length};
  }
  if(table==='files') {
    const { data,error }=await db.rpc('platform_admin_list_files',{p_offset:offset,p_search:search,p_org:org || null});
    if(error) throw new Error('Could not list uploaded files.');
    await audit(db,account,'view','files',null,true,'Viewed stored file inventory');
    return data as {rows:AdminRecord[];count:number};
  }
  const readOnly=['platform_admin_audit','platform_admin_archives'];
  if(!ADMIN_TABLES.includes(table as typeof ADMIN_TABLES[number]) && !readOnly.includes(table)) throw new Error('Unsupported record type.');
  const {data,error}=await db.rpc('platform_admin_list_records',{p_table:table,p_offset:offset,p_search:search,p_org:org || null,p_archived:archived});
  if(error) throw new Error('Could not load administration records.');
  if(table!=='platform_admin_audit') await audit(db,account,'view',table,null,true,'Viewed administration records');
  return data as {rows:AdminRecord[];count:number};
}
export async function mutate(table: string, action: string, id: string | null, data: AdminRecord, reason: string) {
  assertSameOrigin();
  const { db,digest }=await requireAdmin();
  const {data:result,error}=await db.rpc('platform_admin_mutate',{p_session_hash:digest,p_table:table,p_action:action,p_id:id,p_data:data,p_reason:reason});
  if(error) throw new Error('Administrative operation could not be authorised.');
  return result as {success:boolean;error:string|null;record:AdminRecord|null};
}
export async function userAction(id: string | null, action: string, email: string, password: string, reason: string) {
  assertSameOrigin();
  const { db,account }=await requireAdmin();
  const intentId = crypto.randomUUID();
  await audit(db,account,`${action}_requested`,'users',id,true,reason,{after_data:{operation_id:intentId}});
  let errorText: string|null=null;
  let resultId=id;
  if(action==='create') {
    if(!passwordValid(password)) throw new Error('Use a password of 12–128 characters.');
    const {data,error}=await db.auth.admin.createUser({email,password,email_confirm:true});
    errorText=error?.message ?? null; resultId=data.user?.id ?? null;
  } else {
    if(!id) throw new Error('Select a user account.');
    if(action==='delete') {
      const {data:related,error}=await db.rpc('platform_admin_user_dependencies',{p_user_id:id});
      if(error || related) errorText='This account has organisation memberships or business records. Manage those records before deleting the account.';
      else { const result=await db.auth.admin.deleteUser(id); errorText=result.error?.message ?? null; }
    } else if(action==='suspend' || action==='restore') {
      const result=await db.auth.admin.updateUserById(id,{ban_duration:action==='suspend'?'876000h':'none'}); errorText=result.error?.message ?? null;
      if(!errorText) {
        const status=await db.from('platform_user_status').upsert({user_id:id,suspended:action==='suspend'});
        errorText=status.error?.message ?? null;
      }
    } else if(action==='update') {
      const result=await db.auth.admin.updateUserById(id,{email}); errorText=result.error?.message ?? null;
    } else throw new Error('Unsupported user action.');
  }
  await audit(db,account,action,'users',resultId,!errorText,reason,{after_data:{operation_id:intentId},...(errorText?{error:errorText}:{})});
  return {success:!errorText,error:errorText};
}
export async function fileAction(bucket: string, path: string, action: string, reason: string) {
  assertSameOrigin();
  const {db,account}=await requireAdmin();
  if(action==='view') {
    const {data,error}=await db.storage.from(bucket).createSignedUrl(path,60);
    await audit(db,account,'file_view','files',`${bucket}/${path}`,!error,reason);
    if(error) throw new Error('Could not open uploaded file.');
    return {url:data.signedUrl};
  }
  await audit(db,account,'file_delete_requested','files',`${bucket}/${path}`,true,reason);
  const {data:referenced,error:checkError}=await db.rpc('platform_admin_file_referenced',{p_bucket:bucket,p_path:path});
  if(checkError || referenced) {
    await audit(db,account,'file_delete','files',`${bucket}/${path}`,false,reason,{error:'File is referenced by logo history or ownership could not be verified.'});
    throw new Error('This file is still referenced by an organisation logo. Manage those records before deleting it.');
  }
  const {error}=await db.storage.from(bucket).remove([path]);
  await audit(db,account,'file_delete','files',`${bucket}/${path}`,!error,reason);
  if(error)throw new Error('Could not delete uploaded file.');
  return {url:null};
}
