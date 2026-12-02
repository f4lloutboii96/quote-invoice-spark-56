import {useState} from 'react';
import {useServerFn} from '@tanstack/react-start';
import {toast} from 'sonner';
import {Save,Trash2,Archive,RotateCcw,ExternalLink,Ban} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
import {Label} from '@/components/ui/label';
import {Switch} from '@/components/ui/switch';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {adminMutate,adminUserAction,adminFileAction} from '@/lib/admin/admin.functions';
import {ADMIN_TABLES,recordLabel,type AdminRecord} from '@/lib/admin/catalog';
const title=(key:string)=>key.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
const protectedKeys=['id','created_at','updated_at','email_confirmed_at','last_sign_in_at','banned_until'];
export const NEW_RECORD:Record<string,AdminRecord>={
 organisations:{name:'',owner_id:'',currency:'GBP',vat_registered:false},
 customers:{name:'',user_id:'',org_id:'',account_type:'cash',account_code:'C00000',credit_limit:0},
 jobs:{title:'',user_id:'',org_id:'',customer_id:'',status:'open',line_items:[],customer_order_number:'',notes:''},
 invoices:{number:'',user_id:'',org_id:'',customer_id:'',status:'sent',issue_date:'',line_items:[],subtotal:0,discount_total:0,vat_total:0,total:0},
 quotes:{number:'',user_id:'',org_id:'',customer_id:'',status:'sent',issue_date:'',line_items:[],subtotal:0,discount_total:0,vat_total:0,total:0},
 credit_notes:{number:'',user_id:'',org_id:'',invoice_id:'',customer_id:'',reason:'',is_full:false,line_items:[],subtotal:0,discount_total:0,vat_total:0,total:0},
 organisation_members:{org_id:'',user_id:'',role:'employee',user_number:1,status:'active'},
 organisation_permissions:{org_id:'',role:'employee',category:'jobs',can_view:false,can_edit:false},
 organisation_join_codes:{org_id:'',code:'',role:'employee',created_by:'',active:true},
 organisation_logo_versions:{org_id:'',storage_path:'',created_by:'',rotation:0,width_mm:40,greyscale:false},
 platform_organisation_status:{org_id:'',account_status:'active',subscription_plan:'Not configured',subscription_status:'Not configured'},
 profiles:{business_name:'',contact_name:'',first_name:'',last_name:'',email:''},
 users:{email:'',password:''},
};
const enums:Record<string,string[]>={role:['business_owner','manager','employee','accountant'],account_type:['cash','credit'],category:['organisation_details','user_management','user_numbers','join_codes','customers','jobs','work_lines','credit_invoices','record_payments'],account_status:['active','suspended','closed']};
export function AdminRecordEditor({table,row,creating,onClose,onSaved}:{table:string;row:AdminRecord;creating:boolean;onClose:()=>void;onSaved:()=>void}) {
 const [draft,setDraft]=useState<AdminRecord>(row);const [reason,setReason]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [confirmation,setConfirmation]=useState<string|null>(null);
 const mutate=useServerFn(adminMutate);const userAction=useServerFn(adminUserAction);const fileAction=useServerFn(adminFileAction);
 const mutable=ADMIN_TABLES.includes(table as typeof ADMIN_TABLES[number]) || table==='users';
 const recoverable=table==='platform_admin_audit'&&row['action']==='delete'&&row['successful']===true&&ADMIN_TABLES.includes(row['record_table'] as typeof ADMIN_TABLES[number])&&typeof row['record_id']==='string';
 const id=String(row['id']||row['org_id']||'');
 async function perform(action:string) {
  setBusy(true);setError('');
  try {
   if(table==='files') {if(action==='delete'&&reason.trim().length<5)throw new Error('Enter an audit reason of at least five characters.');const result=await fileAction({data:{bucket:String(row['bucket_id']),path:String(row['name']),action:action as 'view'|'delete',reason:action==='view'?'Inspected stored file':reason}});if(result.url)window.open(result.url,'_blank','noopener,noreferrer');else{toast.success('File deleted');onSaved();onClose()}return;}
   if(reason.trim().length<5)throw new Error('Enter an audit reason of at least five characters.');
   let result:{success:boolean;error:string|null};
   if(recoverable&&action==='restore')result=await mutate({data:{table:row['record_table'] as typeof ADMIN_TABLES[number],action:'restore',id:String(row['record_id']),data:{},reason}});
   else if(table==='users')result=await userAction({data:{id:creating?null:id,action:action as 'create'|'update'|'delete'|'suspend'|'restore',email:String(draft['email']||''),password:String(draft['password']||''),reason}});
   else {
    const fields=Object.fromEntries(Object.entries(draft).filter(([key,value])=>!protectedKeys.includes(key)&&!key.startsWith('_')&&(creating||JSON.stringify(value)!==JSON.stringify(row[key]))));
    result=await mutate({data:{table:table as typeof ADMIN_TABLES[number],action:action as 'create'|'update'|'delete'|'archive'|'restore',id:creating?null:id,data:fields,reason}});
   }
   if(!result.success)throw new Error(result.error||'Operation failed');
   toast.success(`${title(action)} completed`);onSaved();onClose();
  }catch(e){setError(e instanceof Error?e.message:'Operation failed')}finally{setBusy(false);setConfirmation(null)}
 }
 return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose()}}><DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{creating?`Create ${table.replaceAll('_',' ')}`:recordLabel(row)}</DialogTitle><DialogDescription>{table.replaceAll('_',' ')}{id?` · ${id}`:''}</DialogDescription></DialogHeader>
  <div className="grid sm:grid-cols-2 gap-4">{Object.entries(draft).filter(([key])=>!key.startsWith('_')).map(([key,value])=>{
   const disabled=!mutable||protectedKeys.includes(key)||busy||(table==='users'&&!['email','password'].includes(key));const complex=value!==null&&typeof value==='object';const options=enums[key];
   return <div key={key} className={complex||['notes','address','reason'].includes(key)?'sm:col-span-2':''}><Label htmlFor={`field-${key}`}>{title(key)}</Label>{typeof value==='boolean'?<div className="mt-2"><Switch id={`field-${key}`} checked={value} disabled={disabled} onCheckedChange={v=>setDraft({...draft,[key]:v})}/></div>:options&&!disabled?<select id={`field-${key}`} className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={String(value)} onChange={e=>setDraft({...draft,[key]:e.target.value})}>{options.map(v=><option key={v} value={v}>{title(v)}</option>)}</select>:complex?<Textarea id={`field-${key}`} className="font-mono text-xs min-h-32" defaultValue={JSON.stringify(value,null,2)} disabled={disabled} onBlur={e=>{try{setDraft({...draft,[key]:JSON.parse(e.target.value) as unknown});setError('')}catch{setError(`${title(key)} must contain valid JSON.`)}}}/>:<Input id={`field-${key}`} disabled={disabled} type={key==='password'?'password':typeof value==='number'?'number':'text'} step="any" autoComplete={key==='password'?'new-password':'off'} value={value==null?'':String(value)} onChange={e=>setDraft({...draft,[key]:typeof value==='number'?Number(e.target.value):e.target.value||null})}/>}</div>
  })}</div>
  {(mutable||table==='files'||recoverable)&&<div className="border-t pt-4"><Label htmlFor="audit-reason">Audit reason</Label><Textarea id="audit-reason" required minLength={5} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)} className="mt-1"/></div>}
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
  {confirmation?<div className="border border-destructive rounded-md p-4 space-y-3"><p className="font-semibold">{confirmation==='delete'?'Permanently delete this record?':`${title(confirmation)} this record?`}</p><p className="text-sm text-muted-foreground">{confirmation==='delete'?'Related records must be managed first. The action and previous record values remain in protected audit history.':confirmation==='archive'?'This marks the record as archived in administration and preserves the original business record.':'This action is recorded in audit history.'}</p><div className="flex gap-2"><Button variant={confirmation==='delete'?'destructive':'default'} disabled={busy} onClick={()=>perform(confirmation)}>Confirm {confirmation}</Button><Button variant="outline" disabled={busy} onClick={()=>setConfirmation(null)}>Cancel</Button></div></div>:<div className="flex flex-wrap gap-2 pt-3 border-t">
   {mutable&&<Button disabled={busy||reason.trim().length<5||!!error} onClick={()=>perform(creating?'create':'update')}><Save className="h-4 w-4"/>{busy?'Saving…':creating?'Create record':'Save changes'}</Button>}
   {mutable&&!creating&&<><Button variant="outline" disabled={busy} onClick={()=>setConfirmation(table==='users'?'suspend':'archive')}>{table==='users'?<Ban className="h-4 w-4"/>:<Archive className="h-4 w-4"/>}{table==='users'?'Suspend':'Archive'}</Button><Button variant="outline" disabled={busy} onClick={()=>setConfirmation('restore')}><RotateCcw className="h-4 w-4"/>Restore</Button><Button variant="destructive" disabled={busy} onClick={()=>setConfirmation('delete')}><Trash2 className="h-4 w-4"/>Delete</Button></>}
   {table==='files'&&<><Button disabled={busy} onClick={()=>perform('view')}><ExternalLink className="h-4 w-4"/>Open file</Button><Button variant="destructive" disabled={busy} onClick={()=>setConfirmation('delete')}><Trash2 className="h-4 w-4"/>Delete file</Button></>}
   {recoverable&&<Button variant="outline" disabled={busy||reason.trim().length<5} onClick={()=>setConfirmation('restore')}><RotateCcw className="h-4 w-4"/>Restore deleted record</Button>}
   <Button variant="outline" disabled={busy} onClick={onClose}>Close</Button>
  </div>}
 </DialogContent></Dialog>
}
