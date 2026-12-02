CREATE OR REPLACE FUNCTION public.platform_user_active() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
SELECT NOT EXISTS(SELECT 1 FROM public.platform_user_status WHERE user_id=auth.uid() AND suspended)
AND NOT EXISTS(SELECT 1 FROM public.organisation_members m JOIN public.platform_organisation_status s ON s.org_id=m.org_id WHERE m.user_id=auth.uid() AND m.status='active' AND s.account_status IN ('suspended','closed'));
$$;