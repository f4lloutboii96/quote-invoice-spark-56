CREATE OR REPLACE FUNCTION public.prevent_finalised_document_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.finalised_at IS NOT NULL THEN RAISE EXCEPTION 'This document is a permanent record and cannot be deleted.'; END IF;
    RETURN OLD;
  END IF;
  IF OLD.finalised_at IS NOT NULL THEN
    IF TG_TABLE_NAME = 'invoices'
      AND (to_jsonb(NEW) - ARRAY['status','paid_date','updated_at']) = (to_jsonb(OLD) - ARRAY['status','paid_date','updated_at'])
      AND OLD.status IN ('sent','overdue','paid') AND NEW.status = 'paid'
      AND NEW.paid_date IS NOT NULL AND NEW.paid_date <= CURRENT_DATE
      AND OLD.org_id = public.current_org_id()
      AND public.has_org_perm('record_payments', true) THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'This document is a permanent record; only authorised payment recording is allowed.';
  END IF;
  RETURN NEW;
END;
$$;
CREATE OR REPLACE FUNCTION public.mark_invoice_paid(p_invoice_id uuid, p_paid_date date DEFAULT CURRENT_DATE)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_inv public.invoices%ROWTYPE; v_credits numeric;
BEGIN
  IF auth.uid() IS NULL OR public.current_org_id() IS NULL THEN RAISE EXCEPTION 'Not signed in to an active organisation'; END IF;
  IF NOT public.has_org_perm('record_payments', true) THEN RAISE EXCEPTION 'You do not have permission to record payments'; END IF;
  SELECT * INTO v_inv FROM public.invoices WHERE id = p_invoice_id AND org_id = public.current_org_id() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found'; END IF;
  IF v_inv.status NOT IN ('sent','overdue','paid') THEN RAISE EXCEPTION 'Only issued invoices can be marked paid'; END IF;
  IF p_paid_date IS NULL OR p_paid_date > CURRENT_DATE THEN RAISE EXCEPTION 'Payment date must be today or earlier'; END IF;
  SELECT COALESCE(SUM(total),0) INTO v_credits FROM public.credit_notes WHERE invoice_id = v_inv.id;
  IF v_inv.status <> 'paid' AND v_inv.total - v_credits <= 0 THEN RAISE EXCEPTION 'This invoice has been fully credited and has no payment outstanding'; END IF;
  UPDATE public.invoices SET status = 'paid', paid_date = p_paid_date WHERE id = v_inv.id;
  RETURN jsonb_build_object('id',v_inv.id,'status','paid','paid_date',p_paid_date);
END;
$$;
REVOKE ALL ON FUNCTION public.mark_invoice_paid(uuid,date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_invoice_paid(uuid,date) TO authenticated;
INSERT INTO public.organisation_permissions(org_id,role,category,can_view,can_edit)
SELECT id, r::public.org_role, 'record_payments'::public.perm_category, true, r <> 'employee'
FROM public.organisations CROSS JOIN unnest(ARRAY['manager','employee','accountant']) r
ON CONFLICT (org_id,role,category) DO NOTHING;
CREATE OR REPLACE FUNCTION public.seed_org_permissions(_org uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
INSERT INTO public.organisation_permissions (org_id,role,category,can_view,can_edit)
SELECT _org,x.role::public.org_role,x.category::public.perm_category,x.v,x.e
FROM (VALUES
('manager','organisation_details',true,false),('manager','user_management',true,false),('manager','user_numbers',false,false),('manager','join_codes',false,false),('manager','customers',true,true),('manager','jobs',true,true),('manager','work_lines',true,true),('manager','credit_invoices',true,true),('manager','record_payments',true,true),
('employee','organisation_details',true,false),('employee','user_management',false,false),('employee','user_numbers',false,false),('employee','join_codes',false,false),('employee','customers',true,false),('employee','jobs',true,true),('employee','work_lines',true,true),('employee','credit_invoices',false,false),('employee','record_payments',true,false),
('accountant','organisation_details',true,false),('accountant','user_management',false,false),('accountant','user_numbers',false,false),('accountant','join_codes',false,false),('accountant','customers',true,false),('accountant','jobs',true,false),('accountant','work_lines',true,false),('accountant','credit_invoices',true,true),('accountant','record_payments',true,true)
) x(role,category,v,e) ON CONFLICT (org_id,role,category) DO NOTHING;
$$;