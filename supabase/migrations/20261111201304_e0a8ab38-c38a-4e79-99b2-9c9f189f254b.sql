GRANT EXECUTE ON FUNCTION public.current_org_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_org_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_org_perm(public.perm_category, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_org_owner() TO authenticated;