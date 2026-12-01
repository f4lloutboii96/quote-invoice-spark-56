CREATE TABLE public.platform_admin_accounts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), username text NOT NULL UNIQUE, password_hash text NOT NULL, must_change_password boolean NOT NULL DEFAULT true, disabled boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.platform_admin_accounts TO service_role;
ALTER TABLE public.platform_admin_accounts ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.platform_admin_roles (account_id uuid PRIMARY KEY REFERENCES public.platform_admin_accounts(id) ON DELETE CASCADE, role text NOT NULL CHECK (role = 'super_administrator'));
GRANT ALL ON public.platform_admin_roles TO service_role;
ALTER TABLE public.platform_admin_roles ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.platform_admin_sessions (token_hash text PRIMARY KEY, account_id uuid NOT NULL REFERENCES public.platform_admin_accounts(id) ON DELETE CASCADE, expires_at timestamptz NOT NULL, last_seen_at timestamptz NOT NULL DEFAULT now(), revoked boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.platform_admin_sessions TO service_role;
ALTER TABLE public.platform_admin_sessions ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.platform_admin_rate_limits (key text PRIMARY KEY, attempts integer NOT NULL DEFAULT 0, window_start timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.platform_admin_rate_limits TO service_role;
ALTER TABLE public.platform_admin_rate_limits ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.platform_admin_audit (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), administrator_id uuid REFERENCES public.platform_admin_accounts(id), administrator_username text NOT NULL, action text NOT NULL, record_table text, record_id text, org_id uuid, successful boolean NOT NULL, reason text NOT NULL, before_data jsonb, after_data jsonb, error text, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT ON public.platform_admin_audit TO service_role;
ALTER TABLE public.platform_admin_audit ENABLE ROW LEVEL SECURITY;
CREATE INDEX platform_admin_audit_time ON public.platform_admin_audit(created_at DESC);
CREATE TABLE public.platform_admin_archives (record_table text NOT NULL, record_id uuid NOT NULL, administrator_id uuid NOT NULL REFERENCES public.platform_admin_accounts(id), reason text NOT NULL, archived_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(record_table, record_id));
GRANT ALL ON public.platform_admin_archives TO service_role;
ALTER TABLE public.platform_admin_archives ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.platform_organisation_status (org_id uuid PRIMARY KEY REFERENCES public.organisations(id), account_status text NOT NULL DEFAULT 'active' CHECK(account_status IN ('active','suspended','closed')), subscription_plan text NOT NULL DEFAULT 'Not configured', subscription_status text NOT NULL DEFAULT 'Not configured', updated_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.platform_organisation_status TO service_role;
ALTER TABLE public.platform_organisation_status ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.platform_admin_rate_check(p_key text, p_limit integer) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_count integer;
BEGIN
 INSERT INTO public.platform_admin_rate_limits(key,attempts) VALUES(p_key,1)
 ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN platform_admin_rate_limits.window_start < now()-interval '15 minutes' THEN 1 ELSE platform_admin_rate_limits.attempts+1 END, window_start=CASE WHEN platform_admin_rate_limits.window_start < now()-interval '15 minutes' THEN now() ELSE platform_admin_rate_limits.window_start END RETURNING attempts INTO v_count;
 RETURN v_count <= p_limit;
END; $$;
REVOKE ALL ON FUNCTION public.platform_admin_rate_check(text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.platform_admin_rate_check(text,integer) TO service_role;

CREATE FUNCTION public.platform_admin_override() RETURNS boolean LANGUAGE sql STABLE SET search_path=public AS $$
 SELECT auth.role()='service_role' AND EXISTS(SELECT 1 FROM public.platform_admin_accounts a JOIN public.platform_admin_roles r ON r.account_id=a.id WHERE a.id::text=current_setting('app.verified_platform_admin',true) AND NOT a.disabled AND NOT a.must_change_password AND r.role='super_administrator');
$$;
REVOKE ALL ON FUNCTION public.platform_admin_override() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.platform_admin_override() TO service_role;

DO $patch$
DECLARE fn text; definition text;
BEGIN
 FOREACH fn IN ARRAY ARRAY['prevent_finalised_document_change','prevent_credit_note_change','guard_member_update','guard_org_logo_change','guard_owner_permissions','stamp_document_job_reference','stamp_logo_version','stamp_org_id'] LOOP
 SELECT pg_get_functiondef(p.oid) INTO definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=fn AND p.pronargs=0;
 IF definition IS NULL THEN RAISE EXCEPTION 'Missing expected protection function %',fn; END IF;
 definition := regexp_replace(definition, E'BEGIN\\s*', E'BEGIN\n  IF public.platform_admin_override() THEN\n    IF TG_OP = ''DELETE'' THEN RETURN OLD; END IF;\n    RETURN NEW;\n  END IF;\n');
 EXECUTE definition;
 END LOOP;
END; $patch$;
-- Trigger functions run as their existing definer and may invoke this guard.
-- Ordinary requests still fail the service-role and verified-operation checks.
GRANT EXECUTE ON FUNCTION public.platform_admin_override() TO authenticated;

CREATE FUNCTION public.platform_admin_mutate(p_session_hash text, p_table text, p_action text, p_id uuid, p_data jsonb, p_reason text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.platform_admin_accounts%ROWTYPE; old_data jsonb; new_data jsonb; v_org uuid; v_id uuid := p_id; cols text; f record; related boolean; failure text;
BEGIN
 SELECT acc.* INTO a FROM public.platform_admin_sessions s JOIN public.platform_admin_accounts acc ON acc.id=s.account_id JOIN public.platform_admin_roles r ON r.account_id=acc.id WHERE s.token_hash=p_session_hash AND NOT s.revoked AND s.expires_at>now() AND s.last_seen_at>now()-interval '15 minutes' AND NOT acc.disabled AND NOT acc.must_change_password AND r.role='super_administrator' FOR UPDATE OF s;
 IF a.id IS NULL OR auth.role()<>'service_role' THEN RAISE EXCEPTION 'Administrator authorisation required'; END IF;
 IF length(btrim(COALESCE(p_reason,''))) < 5 THEN RAISE EXCEPTION 'Provide a reason of at least five characters'; END IF;
 IF p_table NOT IN ('organisations','profiles','customers','jobs','invoices','quotes','credit_notes','organisation_members','organisation_permissions','organisation_join_codes','organisation_logo_versions','platform_organisation_status') OR p_action NOT IN ('create','update','delete','archive','restore') THEN RAISE EXCEPTION 'Unsupported administrative operation'; END IF;
 BEGIN
  PERFORM set_config('app.verified_platform_admin',a.id::text,true);
  IF p_table='platform_organisation_status' THEN
   SELECT to_jsonb(t) INTO old_data FROM public.platform_organisation_status t WHERE org_id=p_id FOR UPDATE;
  ELSE
   EXECUTE format('SELECT to_jsonb(t) FROM public.%I t WHERE id=$1 FOR UPDATE',p_table) INTO old_data USING p_id;
  END IF;
  v_org := CASE WHEN p_table='organisations' THEN p_id ELSE NULLIF(old_data->>'org_id','')::uuid END;
  IF p_action='archive' THEN
   IF old_data IS NULL THEN RAISE EXCEPTION 'Record not found'; END IF;
   INSERT INTO public.platform_admin_archives(record_table,record_id,administrator_id,reason) VALUES(p_table,p_id,a.id,p_reason) ON CONFLICT(record_table,record_id) DO UPDATE SET reason=excluded.reason, administrator_id=excluded.administrator_id,archived_at=now();
   new_data:=old_data;
  ELSIF p_action='restore' THEN
   IF old_data IS NOT NULL THEN
    DELETE FROM public.platform_admin_archives WHERE record_table=p_table AND record_id=p_id;
    new_data:=old_data;
   ELSE
    SELECT before_data INTO new_data FROM public.platform_admin_audit WHERE record_table=p_table AND record_id=p_id::text AND action='delete' AND successful ORDER BY created_at DESC LIMIT 1;
    IF new_data IS NULL THEN RAISE EXCEPTION 'No recoverable deletion exists'; END IF;
    EXECUTE format('INSERT INTO public.%I SELECT * FROM jsonb_populate_record(NULL::public.%I,$1)',p_table,p_table) USING new_data;
   END IF;
  ELSIF p_action='delete' THEN
   IF old_data IS NULL THEN RAISE EXCEPTION 'Record not found'; END IF;
   -- Refuse even cascading or SET NULL dependencies: never silently change children.
   FOR f IN SELECT c.conrelid::regclass AS child_table, att.attname AS child_column FROM pg_constraint c JOIN pg_attribute att ON att.attrelid=c.conrelid AND att.attnum=c.conkey[1] WHERE c.contype='f' AND c.confrelid=format('public.%I',p_table)::regclass LOOP
    EXECUTE format('SELECT EXISTS(SELECT 1 FROM %s WHERE %I=$1)',f.child_table,f.child_column) INTO related USING p_id;
    IF related THEN RAISE EXCEPTION 'Related records exist in %. Manage those records first.',f.child_table; END IF;
   END LOOP;
   IF p_table='platform_organisation_status' THEN DELETE FROM public.platform_organisation_status WHERE org_id=p_id;
   ELSE EXECUTE format('DELETE FROM public.%I WHERE id=$1',p_table) USING p_id; END IF;
   DELETE FROM public.platform_admin_archives WHERE record_table=p_table AND record_id=p_id;
  ELSE
   IF jsonb_typeof(p_data)<>'object' THEN RAISE EXCEPTION 'Record data must be an object'; END IF;
   IF p_action='update' AND old_data IS NULL AND p_table<>'platform_organisation_status' THEN RAISE EXCEPTION 'Record not found'; END IF;
   IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_data) k WHERE k IN ('id','created_at','updated_at','password_hash') OR NOT EXISTS(SELECT 1 FROM information_schema.columns c WHERE c.table_schema='public' AND c.table_name=p_table AND c.column_name=k)) THEN RAISE EXCEPTION 'Unknown or protected record field'; END IF;
   IF p_action='create' THEN
    SELECT string_agg(format('%I',key),',') INTO cols FROM jsonb_object_keys(p_data) key;
    IF cols IS NULL THEN RAISE EXCEPTION 'Provide record fields'; END IF;
    EXECUTE format('INSERT INTO public.%I (%s) SELECT %s FROM jsonb_populate_record(NULL::public.%I,$1) RETURNING to_jsonb(%I.*)',p_table,cols,cols,p_table,p_table) INTO new_data USING p_data;
    v_id:=COALESCE((new_data->>'id')::uuid,(new_data->>'org_id')::uuid);
   ELSIF p_table='platform_organisation_status' THEN
    INSERT INTO public.platform_organisation_status(org_id,account_status,subscription_plan,subscription_status) VALUES(p_id,COALESCE(p_data->>'account_status',old_data->>'account_status','active'),COALESCE(p_data->>'subscription_plan',old_data->>'subscription_plan','Not configured'),COALESCE(p_data->>'subscription_status',old_data->>'subscription_status','Not configured')) ON CONFLICT(org_id) DO UPDATE SET account_status=excluded.account_status,subscription_plan=excluded.subscription_plan,subscription_status=excluded.subscription_status,updated_at=now() RETURNING to_jsonb(platform_organisation_status.*) INTO new_data;
   ELSE
    SELECT string_agg(format('%I=r.%I',key,key),',') INTO cols FROM jsonb_object_keys(p_data) key;
    IF cols IS NULL THEN RAISE EXCEPTION 'Provide changed fields'; END IF;
    EXECUTE format('UPDATE public.%I t SET %s FROM jsonb_populate_record(NULL::public.%I,$1) r WHERE t.id=$2 RETURNING to_jsonb(t)',p_table,cols,p_table) INTO new_data USING old_data || p_data,p_id;
   END IF;
   v_org:=CASE WHEN p_table='organisations' THEN v_id ELSE NULLIF(new_data->>'org_id','')::uuid END;
  END IF;
 EXCEPTION WHEN OTHERS THEN failure:=SQLERRM;
 END;
 PERFORM set_config('app.verified_platform_admin','',true);
 INSERT INTO public.platform_admin_audit(administrator_id,administrator_username,action,record_table,record_id,org_id,successful,reason,before_data,after_data,error) VALUES(a.id,a.username,p_action,p_table,v_id::text,v_org,failure IS NULL,p_reason,old_data,new_data,failure);
 RETURN jsonb_build_object('success',failure IS NULL,'error',failure,'record',new_data);
END; $$;
REVOKE ALL ON FUNCTION public.platform_admin_mutate(text,text,text,uuid,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.platform_admin_mutate(text,text,text,uuid,jsonb,text) TO service_role;