-- ============ 2. Document finalisation ============
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS finalised_at timestamptz;
ALTER TABLE public.quotes   ADD COLUMN IF NOT EXISTS finalised_at timestamptz;

UPDATE public.invoices SET finalised_at = COALESCE(finalised_at, created_at);
UPDATE public.quotes   SET finalised_at = COALESCE(finalised_at, created_at);

ALTER TABLE public.invoices ALTER COLUMN finalised_at SET DEFAULT now();
ALTER TABLE public.quotes   ALTER COLUMN finalised_at SET DEFAULT now();

CREATE OR REPLACE FUNCTION public.prevent_finalised_document_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.finalised_at IS NOT NULL THEN
      RAISE EXCEPTION 'This document has been generated and is a permanent record. It cannot be deleted.';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD.finalised_at IS NOT NULL THEN
    RAISE EXCEPTION 'This document has been generated and is a permanent record. It cannot be modified.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS invoices_immutable ON public.invoices;
CREATE TRIGGER invoices_immutable BEFORE UPDATE OR DELETE ON public.invoices
FOR EACH ROW EXECUTE FUNCTION public.prevent_finalised_document_change();

DROP TRIGGER IF EXISTS quotes_immutable ON public.quotes;
CREATE TRIGGER quotes_immutable BEFORE UPDATE OR DELETE ON public.quotes
FOR EACH ROW EXECUTE FUNCTION public.prevent_finalised_document_change();

-- ============ 3. RLS: view always, no edit/delete of finalised docs ============
DROP POLICY IF EXISTS "org invoices read"   ON public.invoices;
DROP POLICY IF EXISTS "org invoices write"  ON public.invoices;
DROP POLICY IF EXISTS "org invoices update" ON public.invoices;
DROP POLICY IF EXISTS "org invoices delete" ON public.invoices;

CREATE POLICY "org invoices read" ON public.invoices FOR SELECT TO authenticated
  USING (org_id = public.current_org_id());
CREATE POLICY "org invoices write" ON public.invoices FOR INSERT TO authenticated
  WITH CHECK (public.has_org_perm('jobs', true) AND user_id = auth.uid());
CREATE POLICY "org draft invoices update" ON public.invoices FOR UPDATE TO authenticated
  USING (org_id = public.current_org_id() AND finalised_at IS NULL AND public.has_org_perm('jobs', true))
  WITH CHECK (org_id = public.current_org_id() AND finalised_at IS NULL);
CREATE POLICY "org draft invoices delete" ON public.invoices FOR DELETE TO authenticated
  USING (org_id = public.current_org_id() AND finalised_at IS NULL AND public.has_org_perm('jobs', true));

DROP POLICY IF EXISTS "org quotes read"   ON public.quotes;
DROP POLICY IF EXISTS "org quotes write"  ON public.quotes;
DROP POLICY IF EXISTS "org quotes update" ON public.quotes;
DROP POLICY IF EXISTS "org quotes delete" ON public.quotes;

CREATE POLICY "org quotes read" ON public.quotes FOR SELECT TO authenticated
  USING (org_id = public.current_org_id());
CREATE POLICY "org quotes write" ON public.quotes FOR INSERT TO authenticated
  WITH CHECK (public.has_org_perm('jobs', true) AND user_id = auth.uid());
CREATE POLICY "org draft quotes update" ON public.quotes FOR UPDATE TO authenticated
  USING (org_id = public.current_org_id() AND finalised_at IS NULL AND public.has_org_perm('jobs', true))
  WITH CHECK (org_id = public.current_org_id() AND finalised_at IS NULL);
CREATE POLICY "org draft quotes delete" ON public.quotes FOR DELETE TO authenticated
  USING (org_id = public.current_org_id() AND finalised_at IS NULL AND public.has_org_perm('jobs', true));

-- ============ 4. Credit notes ============
ALTER TABLE public.organisations ADD COLUMN IF NOT EXISTS credit_note_counter integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.credit_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organisations(id),
  invoice_id uuid NOT NULL REFERENCES public.invoices(id),
  customer_id uuid REFERENCES public.customers(id),
  user_id uuid NOT NULL,
  number text NOT NULL,
  reason text,
  is_full boolean NOT NULL DEFAULT false,
  line_items jsonb NOT NULL DEFAULT '[]'::jsonb,
  subtotal numeric NOT NULL DEFAULT 0,
  discount_total numeric NOT NULL DEFAULT 0,
  vat_total numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL DEFAULT 0,
  issue_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.credit_notes TO authenticated;
GRANT ALL ON public.credit_notes TO service_role;

ALTER TABLE public.credit_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "org credit notes read" ON public.credit_notes;
CREATE POLICY "org credit notes read" ON public.credit_notes FOR SELECT TO authenticated
  USING (org_id = public.current_org_id());
-- No INSERT/UPDATE/DELETE policies: credit notes are only created by the
-- create_invoice_credit function and are permanent afterwards.

CREATE INDEX IF NOT EXISTS credit_notes_invoice_idx ON public.credit_notes(invoice_id);

CREATE OR REPLACE FUNCTION public.prevent_credit_note_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'Credit notes are permanent records and cannot be modified or deleted.';
END;
$$;

DROP TRIGGER IF EXISTS credit_notes_immutable ON public.credit_notes;
CREATE TRIGGER credit_notes_immutable BEFORE UPDATE OR DELETE ON public.credit_notes
FOR EACH ROW EXECUTE FUNCTION public.prevent_credit_note_change();

-- ============ 5. Credit creation RPC ============
CREATE OR REPLACE FUNCTION public.create_invoice_credit(
  p_invoice_id uuid,
  p_lines jsonb,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_org uuid := public.current_org_id();
  v_inv public.invoices%ROWTYPE;
  v_lines jsonb := '[]'::jsonb;
  v_line jsonb;
  v_src jsonb;
  v_qty numeric;
  v_already numeric;
  v_invoiced_qty numeric;
  v_subtotal numeric := 0;
  v_discount numeric := 0;
  v_vat numeric := 0;
  v_total numeric := 0;
  v_gross numeric;
  v_disc numeric;
  v_counter int;
  v_number text;
  v_id uuid;
  v_is_full boolean;
  v_remaining numeric;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF v_org IS NULL THEN RAISE EXCEPTION 'You must belong to an organisation first'; END IF;
  IF NOT public.has_org_perm('credit_invoices', true) THEN
    RAISE EXCEPTION 'You do not have permission to credit invoices';
  END IF;

  SELECT * INTO v_inv FROM public.invoices WHERE id = p_invoice_id FOR UPDATE;
  IF NOT FOUND OR v_inv.org_id <> v_org THEN RAISE EXCEPTION 'Invoice not found'; END IF;
  IF v_inv.finalised_at IS NULL THEN
    RAISE EXCEPTION 'Only generated invoices can be credited';
  END IF;

  IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) = 0 THEN
    RAISE EXCEPTION 'Select at least one line to credit';
  END IF;

  FOR v_line IN SELECT * FROM jsonb_array_elements(p_lines) LOOP
    SELECT l INTO v_src
    FROM jsonb_array_elements(v_inv.line_items) l
    WHERE l->>'id' = v_line->>'id'
    LIMIT 1;
    IF v_src IS NULL THEN
      RAISE EXCEPTION 'A selected line does not belong to this invoice';
    END IF;

    v_qty := COALESCE((v_line->>'quantity')::numeric, 0);
    IF v_qty <= 0 THEN CONTINUE; END IF;

    v_invoiced_qty := COALESCE((v_src->>'quantity')::numeric, 0);

    SELECT COALESCE(SUM(COALESCE((cl->>'quantity')::numeric, 0)), 0)
      INTO v_already
    FROM public.credit_notes cn,
         LATERAL jsonb_array_elements(cn.line_items) cl
    WHERE cn.invoice_id = v_inv.id AND cl->>'id' = v_src->>'id';

    IF v_already + v_qty > v_invoiced_qty + 0.0001 THEN
      RAISE EXCEPTION 'Cannot credit more than was invoiced for "%" (invoiced %, already credited %)',
        COALESCE(v_src->>'description', 'line'), v_invoiced_qty, v_already;
    END IF;

    v_gross := v_qty * COALESCE((v_src->>'unit_price')::numeric, 0);
    v_disc := v_gross * COALESCE((v_src->>'discount')::numeric, 0) / 100;
    v_subtotal := v_subtotal + v_gross;
    v_discount := v_discount + v_disc;
    v_vat := v_vat + (v_gross - v_disc) * COALESCE((v_src->>'vat_rate')::numeric, 0) / 100;

    v_lines := v_lines || jsonb_build_array(
      jsonb_build_object(
        'id', v_src->>'id',
        'description', v_src->>'description',
        'quantity', v_qty,
        'unit_price', COALESCE((v_src->>'unit_price')::numeric, 0),
        'discount', COALESCE((v_src->>'discount')::numeric, 0),
        'vat_rate', COALESCE((v_src->>'vat_rate')::numeric, 0)
      )
    );
  END LOOP;

  IF jsonb_array_length(v_lines) = 0 THEN
    RAISE EXCEPTION 'Enter a quantity to credit on at least one line';
  END IF;

  v_subtotal := ROUND(v_subtotal, 2);
  v_discount := ROUND(v_discount, 2);
  v_vat := ROUND(v_vat, 2);
  v_total := ROUND(v_subtotal - v_discount + v_vat, 2);

  -- full credit when nothing is left to credit afterwards
  SELECT COALESCE(SUM(GREATEST(COALESCE((l->>'quantity')::numeric,0) - (
      SELECT COALESCE(SUM(COALESCE((cl->>'quantity')::numeric,0)),0)
      FROM public.credit_notes cn, LATERAL jsonb_array_elements(cn.line_items) cl
      WHERE cn.invoice_id = v_inv.id AND cl->>'id' = l->>'id'
    ), 0)), 0)
    INTO v_remaining
  FROM jsonb_array_elements(v_inv.line_items) l;

  SELECT COALESCE(SUM(COALESCE((l->>'quantity')::numeric,0)), 0) INTO v_qty
  FROM jsonb_array_elements(v_lines) l;
  v_is_full := (v_remaining - v_qty) <= 0.0001;

  UPDATE public.organisations SET credit_note_counter = credit_note_counter + 1
  WHERE id = v_org RETURNING credit_note_counter INTO v_counter;

  v_number := 'CN-' || EXTRACT(YEAR FROM CURRENT_DATE)::int || '-' || LPAD(v_counter::text, 4, '0');

  INSERT INTO public.credit_notes (
    org_id, invoice_id, customer_id, user_id, number, reason, is_full,
    line_items, subtotal, discount_total, vat_total, total
  ) VALUES (
    v_org, v_inv.id, v_inv.customer_id, v_uid, v_number, NULLIF(TRIM(COALESCE(p_reason,'')), ''), v_is_full,
    v_lines, v_subtotal, v_discount, v_vat, v_total
  ) RETURNING id INTO v_id;

  RETURN jsonb_build_object('id', v_id, 'number', v_number, 'total', v_total, 'is_full', v_is_full);
END;
$$;

REVOKE ALL ON FUNCTION public.create_invoice_credit(uuid, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_invoice_credit(uuid, jsonb, text) TO authenticated;

-- ============ 6. Permission model clean-up ============
DELETE FROM public.organisation_permissions
WHERE category IN ('documents', 'invoices', 'quotes');

INSERT INTO public.organisation_permissions (org_id, role, category, can_view, can_edit)
SELECT o.id, x.role::public.org_role, 'credit_invoices'::public.perm_category, x.v, x.e
FROM public.organisations o
CROSS JOIN (VALUES ('manager', true, true), ('employee', false, false), ('accountant', true, true))
  AS x(role, v, e)
ON CONFLICT (org_id, role, category) DO NOTHING;

CREATE OR REPLACE FUNCTION public.seed_org_permissions(_org uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  INSERT INTO public.organisation_permissions (org_id, role, category, can_view, can_edit)
  SELECT _org, x.role::public.org_role, x.category::public.perm_category, x.v, x.e
  FROM (VALUES
    ('manager','organisation_details',true,false),
    ('manager','user_management',true,false),
    ('manager','user_numbers',false,false),
    ('manager','join_codes',false,false),
    ('manager','customers',true,true),
    ('manager','jobs',true,true),
    ('manager','work_lines',true,true),
    ('manager','credit_invoices',true,true),
    ('employee','organisation_details',true,false),
    ('employee','user_management',false,false),
    ('employee','user_numbers',false,false),
    ('employee','join_codes',false,false),
    ('employee','customers',true,false),
    ('employee','jobs',true,true),
    ('employee','work_lines',true,true),
    ('employee','credit_invoices',false,false),
    ('accountant','organisation_details',true,false),
    ('accountant','user_management',false,false),
    ('accountant','user_numbers',false,false),
    ('accountant','join_codes',false,false),
    ('accountant','customers',true,false),
    ('accountant','jobs',true,false),
    ('accountant','work_lines',true,false),
    ('accountant','credit_invoices',true,true)
  ) AS x(role, category, v, e)
  ON CONFLICT (org_id, role, category) DO NOTHING;
$function$;

-- Block obsolete document permission categories from coming back
CREATE OR REPLACE FUNCTION public.guard_owner_permissions()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.role = 'business_owner' THEN
    RAISE EXCEPTION 'Business Owner permissions cannot be restricted';
  END IF;
  IF NEW.category IN ('documents', 'invoices', 'quotes') THEN
    RAISE EXCEPTION 'Document viewing and editing permissions no longer exist: generated documents are always viewable and never editable';
  END IF;
  RETURN NEW;
END;
$$;

-- ============ 7. Invoice generation uses job permission and finalises ============
CREATE OR REPLACE FUNCTION public.generate_job_invoice(p_job_id uuid, p_issue_date date, p_due_date date, p_terms text, p_notes text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_job public.jobs%ROWTYPE;
  v_uid uuid := auth.uid();
  v_org uuid := public.current_org_id();
  v_lines jsonb;
  v_ids text[];
  v_subtotal numeric := 0;
  v_discount numeric := 0;
  v_vat numeric := 0;
  v_total numeric := 0;
  v_counter int;
  v_number text;
  v_invoice_id uuid;
  v_new_items jsonb;
  v_status job_status;
  v_remaining int;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF v_org IS NULL THEN RAISE EXCEPTION 'You must belong to an organisation first'; END IF;
  IF NOT public.has_org_perm('jobs', true) THEN RAISE EXCEPTION 'You do not have permission to generate invoices'; END IF;

  SELECT * INTO v_job FROM public.jobs WHERE id = p_job_id FOR UPDATE;
  IF NOT FOUND OR v_job.org_id <> v_org THEN RAISE EXCEPTION 'Job not found'; END IF;

  SELECT COALESCE(jsonb_agg(l ORDER BY ord), '[]'::jsonb) INTO v_lines
  FROM jsonb_array_elements(v_job.line_items) WITH ORDINALITY AS t(l, ord)
  WHERE COALESCE((l->>'invoiced')::boolean, false) = false
    AND COALESCE((l->>'deleted')::boolean, false) = false
    AND COALESCE((l->>'selected')::boolean, true) = true;

  IF jsonb_array_length(v_lines) = 0 THEN
    RAISE EXCEPTION 'No work lines are selected for invoicing. Tick at least one open work line first.';
  END IF;

  SELECT array_agg(l->>'id') INTO v_ids FROM jsonb_array_elements(v_lines) l;

  SELECT
    ROUND(SUM(gross)::numeric, 2),
    ROUND(SUM(gross * disc / 100)::numeric, 2),
    ROUND(SUM((gross - gross * disc / 100) * vat / 100)::numeric, 2),
    ROUND(SUM((gross - gross * disc / 100) * (1 + vat / 100))::numeric, 2)
  INTO v_subtotal, v_discount, v_vat, v_total
  FROM (
    SELECT
      COALESCE((l->>'quantity')::numeric, 0) * COALESCE((l->>'unit_price')::numeric, 0) AS gross,
      COALESCE((l->>'discount')::numeric, 0) AS disc,
      COALESCE((l->>'vat_rate')::numeric, 0) AS vat
    FROM jsonb_array_elements(v_lines) l
  ) s;

  UPDATE public.organisations SET invoice_counter = invoice_counter + 1
  WHERE id = v_org RETURNING invoice_counter INTO v_counter;
  IF v_counter IS NULL THEN RAISE EXCEPTION 'Organisation not found'; END IF;

  v_number := 'INV-' || EXTRACT(YEAR FROM COALESCE(p_issue_date, CURRENT_DATE))::int || '-' || LPAD(v_counter::text, 4, '0');

  INSERT INTO public.invoices (
    user_id, org_id, number, customer_id, job_id, status, issue_date, due_date,
    line_items, notes, terms, subtotal, discount_total, vat_total, total, finalised_at
  ) VALUES (
    v_uid, v_org, v_number, v_job.customer_id, v_job.id, 'sent',
    COALESCE(p_issue_date, CURRENT_DATE), p_due_date,
    v_lines, p_notes, p_terms, v_subtotal, v_discount, v_vat, v_total, now()
  ) RETURNING id INTO v_invoice_id;

  SELECT jsonb_agg(
    CASE WHEN (l->>'id') = ANY(v_ids) THEN l || '{"invoiced": true}'::jsonb ELSE l END
    ORDER BY ord
  ) INTO v_new_items
  FROM jsonb_array_elements(v_job.line_items) WITH ORDINALITY AS t(l, ord);

  SELECT count(*) INTO v_remaining
  FROM jsonb_array_elements(v_new_items) l
  WHERE COALESCE((l->>'invoiced')::boolean, false) = false
    AND COALESCE((l->>'deleted')::boolean, false) = false;

  v_status := CASE WHEN v_remaining = 0 THEN 'invoiced'::job_status ELSE 'open'::job_status END;

  UPDATE public.jobs SET line_items = v_new_items, status = v_status WHERE id = v_job.id;

  RETURN jsonb_build_object(
    'invoice_id', v_invoice_id,
    'number', v_number,
    'line_items', v_lines,
    'subtotal', v_subtotal,
    'discount_total', v_discount,
    'vat_total', v_vat,
    'total', v_total,
    'job_line_items', v_new_items,
    'job_status', v_status
  );
END;
$function$;