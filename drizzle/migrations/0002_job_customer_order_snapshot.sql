ALTER TABLE public.jobs ADD COLUMN customer_order_number text;
ALTER TABLE public.invoices ADD COLUMN customer_order_number text;
ALTER TABLE public.quotes ADD COLUMN customer_order_number text;
ALTER TABLE public.credit_notes ADD COLUMN customer_order_number text;
COMMENT ON COLUMN public.jobs.customer_order_number IS 'Customer purchase order/reference, editable under existing job permissions.';
COMMENT ON COLUMN public.invoices.customer_order_number IS 'Immutable job order reference captured at document creation; NULL on historical documents.';
COMMENT ON COLUMN public.quotes.customer_order_number IS 'Immutable job order reference captured at document creation; NULL on historical documents.';
COMMENT ON COLUMN public.credit_notes.customer_order_number IS 'Immutable reference from the linked invoice job at credit creation; NULL on historical documents.';

CREATE FUNCTION public.stamp_document_job_reference()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_job_id uuid; v_invoice_org uuid; v_job_org uuid; v_reference text;
BEGIN
  IF TG_TABLE_NAME = 'credit_notes' THEN
    SELECT job_id, org_id INTO v_job_id, v_invoice_org FROM public.invoices WHERE id = NEW.invoice_id;
    IF NOT FOUND OR v_invoice_org IS DISTINCT FROM NEW.org_id THEN
      RAISE EXCEPTION 'The original invoice must belong to the document organisation.';
    END IF;
  ELSE
    v_job_id := NEW.job_id;
    -- Job notes are internal, not customer-facing document content.
    IF v_job_id IS NOT NULL THEN NEW.notes := NULL; END IF;
  END IF;
  NEW.customer_order_number := NULL;
  IF v_job_id IS NOT NULL THEN
    SELECT org_id, customer_order_number INTO v_job_org, v_reference
    FROM public.jobs WHERE id = v_job_id FOR SHARE;
    IF NOT FOUND OR v_job_org IS DISTINCT FROM NEW.org_id THEN
      RAISE EXCEPTION 'The job must belong to the document organisation.';
    END IF;
    NEW.customer_order_number := NULLIF(btrim(v_reference), '');
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.stamp_document_job_reference() FROM PUBLIC, anon, authenticated;
-- Alphabetically last: organisation stamping must have completed first.
CREATE TRIGGER zz_invoices_job_reference BEFORE INSERT ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.stamp_document_job_reference();
CREATE TRIGGER zz_quotes_job_reference BEFORE INSERT ON public.quotes FOR EACH ROW EXECUTE FUNCTION public.stamp_document_job_reference();
CREATE TRIGGER zz_credits_job_reference BEFORE INSERT ON public.credit_notes FOR EACH ROW EXECUTE FUNCTION public.stamp_document_job_reference();