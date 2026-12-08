CREATE OR REPLACE FUNCTION public.transfer_organisation_ownership(p_new_owner_member_id uuid, p_outcome text, p_new_role public.org_role, p_confirm_name text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); o public.organisations%ROWTYPE; old_m public.organisation_members%ROWTYPE; new_m public.organisation_members%ROWTYPE;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF NOT public.platform_user_active() THEN RAISE EXCEPTION 'Your account is not active'; END IF;
  SELECT * INTO old_m FROM public.organisation_members WHERE user_id = uid AND status = 'active' AND role = 'business_owner' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Only the current Business Owner can transfer ownership'; END IF;
  SELECT * INTO o FROM public.organisations WHERE id = old_m.org_id FOR UPDATE;
  IF o.owner_id IS DISTINCT FROM uid THEN RAISE EXCEPTION 'Only the current Business Owner can transfer ownership'; END IF;
  IF p_confirm_name IS NULL OR btrim(p_confirm_name) <> btrim(o.name) THEN RAISE EXCEPTION 'The organisation name you typed does not match'; END IF;
  IF p_outcome NOT IN ('remain','leave') THEN RAISE EXCEPTION 'Choose whether to remain or leave'; END IF;
  IF p_outcome = 'remain' AND (p_new_role IS NULL OR p_new_role = 'business_owner') THEN RAISE EXCEPTION 'Choose Manager, Employee or Accountant'; END IF;
  SELECT * INTO new_m FROM public.organisation_members WHERE id = p_new_owner_member_id AND org_id = o.id FOR UPDATE;
  IF NOT FOUND OR new_m.user_id = uid THEN RAISE EXCEPTION 'Choose another member of this organisation'; END IF;
  IF new_m.status <> 'active' THEN RAISE EXCEPTION 'The new owner must be an active member'; END IF;
  IF EXISTS (SELECT 1 FROM public.platform_user_status s WHERE s.user_id = new_m.user_id AND s.suspended) THEN RAISE EXCEPTION 'The new owner''s account is suspended'; END IF;

  UPDATE public.organisation_members SET role = 'business_owner' WHERE id = new_m.id;
  UPDATE public.organisations SET owner_id = new_m.user_id WHERE id = o.id;
  IF p_outcome = 'remain' THEN
    UPDATE public.organisation_members SET role = p_new_role WHERE id = old_m.id;
  ELSE
    DELETE FROM public.organisation_members WHERE id = old_m.id;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.organisation_members m JOIN public.organisations g ON g.id = m.org_id AND g.owner_id = m.user_id
                 WHERE m.org_id = o.id AND m.role = 'business_owner' AND m.status = 'active') THEN
    RAISE EXCEPTION 'Transfer failed: organisation would have no owner';
  END IF;

  INSERT INTO public.platform_admin_audit (administrator_username, action, record_table, record_id, org_id, successful, reason, before_data, after_data)
  VALUES ('Organisation owner', 'ownership_transfer', 'organisations', o.id::text, o.id, true,
    'Business ownership transferred by the owner',
    jsonb_build_object('owner_user_id', uid, 'owner_user_number', old_m.user_number, 'new_owner_previous_role', new_m.role),
    jsonb_build_object('owner_user_id', new_m.user_id, 'owner_user_number', new_m.user_number, 'previous_owner_outcome', p_outcome,
      'previous_owner_role', CASE WHEN p_outcome = 'remain' THEN p_new_role::text END, 'transferred_at', now()));

  RETURN jsonb_build_object('org_id', o.id, 'new_owner', new_m.user_id, 'outcome', p_outcome);
END $$;
REVOKE EXECUTE ON FUNCTION public.transfer_organisation_ownership(uuid, text, public.org_role, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.transfer_organisation_ownership(uuid, text, public.org_role, text) TO authenticated;