-- Backfill: mark work lines already present on an invoice as invoiced
UPDATE public.jobs j
SET line_items = (
  SELECT jsonb_agg(
    CASE WHEN EXISTS (
      SELECT 1 FROM public.invoices inv, jsonb_array_elements(inv.line_items) il
      WHERE inv.job_id = j.id AND il->>'id' = l->>'id'
    ) THEN l || '{"invoiced": true}'::jsonb ELSE l END
    ORDER BY ord
  )
  FROM jsonb_array_elements(j.line_items) WITH ORDINALITY AS t(l, ord)
)
WHERE jsonb_array_length(j.line_items) > 0
  AND EXISTS (SELECT 1 FROM public.invoices inv WHERE inv.job_id = j.id);

UPDATE public.jobs j
SET status = CASE
  WHEN jsonb_array_length(j.line_items) > 0 AND NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(j.line_items) l WHERE COALESCE((l->>'invoiced')::boolean, false) = false
  ) THEN 'invoiced'::job_status
  ELSE 'open'::job_status
END;

-- Atomic invoice generation from a job's uninvoiced work lines
CREATE OR REPLACE FUNCTION public.generate_job_invoice(
  p_job_id uuid,
  p_issue_date date,
  p_due_date date,
  p_terms text,
  p_notes text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_job public.jobs%ROWTYPE;
  v_uid uuid := auth.uid();
  v_lines jsonb;
  v_subtotal numeric := 0;
  v_discount numeric := 0;
  v_vat numeric := 0;
  v_total numeric := 0;
  v_counter int;
  v_number text;
  v_invoice_id uuid;
  v_new_items jsonb;
  v_status job_status;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;

  SELECT * INTO v_job FROM public.jobs WHERE id = p_job_id FOR UPDATE;
  IF NOT FOUND OR v_job.user_id <> v_uid THEN RAISE EXCEPTION 'Job not found'; END IF;

  SELECT COALESCE(jsonb_agg(l ORDER BY ord), '[]'::jsonb) INTO v_lines
  FROM jsonb_array_elements(v_job.line_items) WITH ORDINALITY AS t(l, ord)
  WHERE COALESCE((l->>'invoiced')::boolean, false) = false;

  IF jsonb_array_length(v_lines) = 0 THEN
    RAISE EXCEPTION 'All work lines have already been invoiced. Add a new work line first.';
  END IF;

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

  UPDATE public.profiles
  SET invoice_counter = invoice_counter + 1
  WHERE id = v_uid
  RETURNING invoice_counter INTO v_counter;
  IF v_counter IS NULL THEN RAISE EXCEPTION 'Profile not found'; END IF;

  v_number := 'INV-' || EXTRACT(YEAR FROM COALESCE(p_issue_date, CURRENT_DATE))::int || '-' || LPAD(v_counter::text, 4, '0');

  INSERT INTO public.invoices (
    user_id, number, customer_id, job_id, status, issue_date, due_date,
    line_items, notes, terms, subtotal, discount_total, vat_total, total
  ) VALUES (
    v_uid, v_number, v_job.customer_id, v_job.id, 'draft',
    COALESCE(p_issue_date, CURRENT_DATE), p_due_date,
    v_lines, p_notes, p_terms, v_subtotal, v_discount, v_vat, v_total
  ) RETURNING id INTO v_invoice_id;

  SELECT jsonb_agg(
    CASE WHEN COALESCE((l->>'invoiced')::boolean, false) THEN l ELSE l || '{"invoiced": true}'::jsonb END
    ORDER BY ord
  ) INTO v_new_items
  FROM jsonb_array_elements(v_job.line_items) WITH ORDINALITY AS t(l, ord);

  v_status := 'invoiced'::job_status;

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
$$;

REVOKE ALL ON FUNCTION public.generate_job_invoice(uuid, date, date, text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.generate_job_invoice(uuid, date, date, text, text) TO authenticated;