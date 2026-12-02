ALTER TABLE public.platform_admin_audit DROP CONSTRAINT platform_admin_audit_administrator_id_fkey;
ALTER TABLE public.platform_admin_audit ADD CONSTRAINT platform_admin_audit_administrator_id_fkey FOREIGN KEY(administrator_id) REFERENCES public.platform_admin_accounts(id) ON DELETE SET NULL;
CREATE FUNCTION public.platform_admin_bootstrap(p_hash text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a_id uuid;
BEGIN
 IF auth.role()<>'service_role' OR p_hash NOT LIKE 'scrypt-v1$%' THEN RAISE EXCEPTION 'Forbidden'; END IF;
 INSERT INTO public.platform_admin_accounts(username,password_hash) VALUES('Admin001',p_hash) ON CONFLICT(username) DO NOTHING RETURNING id INTO a_id;
 IF a_id IS NOT NULL THEN
  INSERT INTO public.platform_admin_roles(account_id,role) VALUES(a_id,'super_administrator');
  INSERT INTO public.platform_admin_audit(administrator_id,administrator_username,action,record_table,record_id,successful,reason) VALUES(a_id,'Admin001','bootstrap','platform_admin_accounts',a_id::text,true,'Initial administrator securely created');
 END IF;
END; $$;
REVOKE ALL ON FUNCTION public.platform_admin_bootstrap(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.platform_admin_bootstrap(text) TO service_role;
CREATE FUNCTION public.platform_admin_file_referenced(p_bucket text,p_path text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.organisation_logo_versions WHERE storage_path=p_path) OR EXISTS(SELECT 1 FROM public.organisations WHERE logo_url=p_path OR logo_url LIKE '%' || p_path); $$;
REVOKE ALL ON FUNCTION public.platform_admin_file_referenced(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.platform_admin_file_referenced(text,text) TO service_role;