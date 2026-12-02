-- Rollback-only regression checks: no fixture or existing-data changes persist.
DO $tests$
DECLARE admin_id uuid := '940814b7-c695-4e50-a216-fdc52f9f2d2d'; session_hash text := '80c5444bdb9b006d9f15c85e04e8e87714b1d19acdee7c99ef35478e542911d9'; org_id uuid; user_id uuid; inv_id uuid := gen_random_uuid(); result jsonb; rejected boolean;
BEGIN
 BEGIN
  PERFORM set_config('request.jwt.claims','{"role":"service_role"}',true);
  SELECT id,owner_id INTO org_id,user_id FROM public.organisations ORDER BY created_at LIMIT 1;
  IF org_id IS NULL THEN RAISE EXCEPTION 'Existing organisation fixture required'; END IF;
  PERFORM set_config('app.verified_platform_admin',admin_id::text,true);
  INSERT INTO public.invoices(id,user_id,org_id,number,status,issue_date,line_items,total) VALUES(inv_id,user_id,org_id,'ADMIN-ROLLBACK-TEST','sent',CURRENT_DATE,'[]',100);
  PERFORM set_config('app.verified_platform_admin','',true);
  rejected:=false;
  BEGIN UPDATE public.invoices SET total=200 WHERE id=inv_id; EXCEPTION WHEN OTHERS THEN rejected:=true; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Ordinary document protection was weakened'; END IF;
  rejected:=false;
  BEGIN PERFORM public.platform_admin_mutate('invalid-session','invoices','delete',inv_id,'{}','Regression verification'); EXCEPTION WHEN OTHERS THEN rejected:=true; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Invalid session permitted administrator mutation'; END IF;
  result:=public.platform_admin_mutate(session_hash,'invoices','update',inv_id,'{"total":200}','Regression verification');
  IF NOT (result->>'success')::boolean OR (SELECT total FROM public.invoices WHERE id=inv_id)<>200 THEN RAISE EXCEPTION 'Authorised immutable invoice update failed: %',result; END IF;
  result:=public.platform_admin_mutate(session_hash,'organisations','delete',org_id,'{}','Regression verification');
  IF (result->>'success')::boolean THEN RAISE EXCEPTION 'Dependent organisation deletion was allowed'; END IF;
  result:=public.platform_admin_mutate(session_hash,'invoices','delete',inv_id,'{}','Regression verification');
  IF NOT (result->>'success')::boolean OR EXISTS(SELECT 1 FROM public.invoices WHERE id=inv_id) THEN RAISE EXCEPTION 'Authorised document deletion failed: %',result; END IF;
  result:=public.platform_admin_mutate(session_hash,'invoices','restore',inv_id,'{}','Regression verification');
  IF NOT (result->>'success')::boolean OR (SELECT total FROM public.invoices WHERE id=inv_id)<>200 THEN RAISE EXCEPTION 'Audit snapshot restoration failed: %',result; END IF;
  result:=public.platform_admin_mutate(session_hash,'invoices','archive',inv_id,'{}','Regression verification');
  IF NOT (result->>'success')::boolean OR NOT EXISTS(SELECT 1 FROM public.platform_admin_archives WHERE record_id=inv_id) THEN RAISE EXCEPTION 'Archive marker missing'; END IF;
  result:=public.platform_admin_mutate(session_hash,'invoices','restore',inv_id,'{}','Regression verification');
  IF NOT (result->>'success')::boolean OR EXISTS(SELECT 1 FROM public.platform_admin_archives WHERE record_id=inv_id) THEN RAISE EXCEPTION 'Archive restoration failed'; END IF;
  IF (SELECT count(*) FROM public.platform_admin_audit WHERE record_id=inv_id::text AND successful)<5 THEN RAISE EXCEPTION 'Successful administrative actions not audited'; END IF;
  UPDATE public.platform_admin_accounts SET must_change_password=true WHERE id=admin_id;
  rejected:=false;
  BEGIN PERFORM public.platform_admin_mutate(session_hash,'invoices','delete',inv_id,'{}','Regression verification'); EXCEPTION WHEN OTHERS THEN rejected:=true; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Initial-password session permitted record management'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='All platform administration regression checks passed; rolling back fixtures';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN RAISE NOTICE 'All platform administration regression checks passed; fixtures rolled back';
 END;
END; $tests$;
