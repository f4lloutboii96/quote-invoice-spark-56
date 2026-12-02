ALTER FUNCTION public.platform_admin_override() SECURITY DEFINER;
CREATE TABLE public.platform_user_status (user_id uuid PRIMARY KEY, suspended boolean NOT NULL DEFAULT false, updated_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.platform_user_status TO service_role;
ALTER TABLE public.platform_user_status ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.platform_user_active() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT NOT EXISTS(SELECT 1 FROM public.platform_user_status WHERE user_id=auth.uid() AND suspended); $$;
REVOKE ALL ON FUNCTION public.platform_user_active() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.platform_user_active() TO authenticated,service_role;
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['organisations','organisation_members','organisation_permissions','organisation_join_codes','organisation_logo_versions','profiles','customers','jobs','invoices','quotes','credit_notes'] LOOP EXECUTE format('CREATE POLICY platform_suspension_guard ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (public.platform_user_active()) WITH CHECK (public.platform_user_active())',t); END LOOP; END; $$;
CREATE OR REPLACE FUNCTION public.current_org_id() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT org_id FROM public.organisation_members WHERE user_id=auth.uid() AND status='active' AND public.platform_user_active() LIMIT 1 $$;

CREATE FUNCTION public.platform_admin_change_password(p_account_id uuid,p_hash text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_username text;
BEGIN
 IF auth.role()<>'service_role' OR p_hash NOT LIKE 'scrypt-v1$%' THEN RAISE EXCEPTION 'Forbidden'; END IF;
 UPDATE public.platform_admin_accounts SET password_hash=p_hash,must_change_password=false WHERE id=p_account_id AND NOT disabled RETURNING username INTO v_username;
 IF v_username IS NULL THEN RAISE EXCEPTION 'Administrator not found'; END IF;
 UPDATE public.platform_admin_sessions SET revoked=true WHERE account_id=p_account_id;
 INSERT INTO public.platform_admin_audit(administrator_id,administrator_username,action,successful,reason) VALUES(p_account_id,v_username,'password_change',true,'Administrator password changed and prior sessions revoked');
END; $$;
REVOKE ALL ON FUNCTION public.platform_admin_change_password(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.platform_admin_change_password(uuid,text) TO service_role;

CREATE FUNCTION public.platform_admin_list_records(p_table text,p_offset integer,p_search text,p_org text,p_archived boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE rows jsonb; total bigint; condition text;
BEGIN
 IF auth.role()<>'service_role' THEN RAISE EXCEPTION 'Forbidden'; END IF;
 IF p_table NOT IN ('organisations','profiles','customers','jobs','invoices','quotes','credit_notes','organisation_members','organisation_permissions','organisation_join_codes','organisation_logo_versions','platform_organisation_status','platform_admin_audit','platform_admin_archives') OR p_offset<0 OR length(p_search)>200 THEN RAISE EXCEPTION 'Invalid list request'; END IF;
 condition := '($1 = '''' OR to_jsonb(t)::text ILIKE ''%'' || $1 || ''%'') AND ($2 IS NULL OR to_jsonb(t)->>''org_id''=$2 OR (''' || p_table || '''=''organisations'' AND to_jsonb(t)->>''id''=$2))';
 IF p_table NOT IN ('platform_admin_audit','platform_admin_archives') THEN condition:=condition || ' AND ($3=false OR EXISTS(SELECT 1 FROM public.platform_admin_archives a WHERE a.record_table='''||p_table||''' AND a.record_id::text=to_jsonb(t)->>''id''))'; END IF;
 EXECUTE format('SELECT count(*) FROM public.%I t WHERE %s',p_table,condition) INTO total USING p_search,p_org,p_archived;
 EXECUTE format('SELECT COALESCE(jsonb_agg(row_data),''[]''::jsonb) FROM (SELECT to_jsonb(t) AS row_data FROM public.%I t WHERE %s ORDER BY COALESCE(to_jsonb(t)->>''created_at'',to_jsonb(t)->>''updated_at'','''') DESC,to_jsonb(t)::text LIMIT 50 OFFSET $4) q',p_table,condition) INTO rows USING p_search,p_org,p_archived,p_offset;
 RETURN jsonb_build_object('rows',rows,'count',total);
END; $$;
REVOKE ALL ON FUNCTION public.platform_admin_list_records(text,integer,text,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.platform_admin_list_records(text,integer,text,text,boolean) TO service_role;

CREATE FUNCTION public.platform_admin_list_files(p_offset integer,p_search text,p_org text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE rows jsonb; total bigint;
BEGIN
 IF auth.role()<>'service_role' THEN RAISE EXCEPTION 'Forbidden'; END IF;
 SELECT count(*) INTO total FROM storage.objects o WHERE (p_search='' OR o.name ILIKE '%'||p_search||'%') AND (p_org IS NULL OR EXISTS(SELECT 1 FROM public.organisation_logo_versions l WHERE l.storage_path=o.name AND l.org_id::text=p_org));
 SELECT COALESCE(jsonb_agg(to_jsonb(q)),'[]'::jsonb) INTO rows FROM (SELECT o.id,o.bucket_id,o.name,o.metadata,o.created_at, (SELECT l.org_id FROM public.organisation_logo_versions l WHERE l.storage_path=o.name LIMIT 1) AS org_id FROM storage.objects o WHERE (p_search='' OR o.name ILIKE '%'||p_search||'%') AND (p_org IS NULL OR EXISTS(SELECT 1 FROM public.organisation_logo_versions l WHERE l.storage_path=o.name AND l.org_id::text=p_org)) ORDER BY o.created_at DESC LIMIT 50 OFFSET p_offset) q;
 RETURN jsonb_build_object('rows',rows,'count',total);
END; $$;
REVOKE ALL ON FUNCTION public.platform_admin_list_files(integer,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.platform_admin_list_files(integer,text,text) TO service_role;
CREATE FUNCTION public.platform_admin_user_dependencies(p_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.organisation_members WHERE user_id=p_user_id) OR EXISTS(SELECT 1 FROM public.organisations WHERE owner_id=p_user_id) OR EXISTS(SELECT 1 FROM public.customers WHERE user_id=p_user_id) OR EXISTS(SELECT 1 FROM public.jobs WHERE user_id=p_user_id) OR EXISTS(SELECT 1 FROM public.invoices WHERE user_id=p_user_id) OR EXISTS(SELECT 1 FROM public.quotes WHERE user_id=p_user_id) OR EXISTS(SELECT 1 FROM public.credit_notes WHERE user_id=p_user_id) OR EXISTS(SELECT 1 FROM public.organisation_logo_versions WHERE created_by=p_user_id); $$;
REVOKE ALL ON FUNCTION public.platform_admin_user_dependencies(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.platform_admin_user_dependencies(uuid) TO service_role;