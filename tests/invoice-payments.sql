-- Requires a privileged database test connection (not sandbox_exec).
-- Run with psql against the project database; all changes roll back.
BEGIN;
SELECT set_config('request.jwt.claim.sub', 'c684426e-6242-4bc0-8bed-5cf5dc7ce09f', true);
DO $$
DECLARE before_invoice jsonb; after_invoice jsonb; result jsonb;
BEGIN
  SELECT to_jsonb(i) INTO before_invoice FROM public.invoices i WHERE id='b19c8617-bdb1-45d7-9b50-893532c8df1c';
  IF before_invoice IS NULL THEN RAISE EXCEPTION 'Expected existing unpaid invoice for regression test'; END IF;
  result := public.mark_invoice_paid('b19c8617-bdb1-45d7-9b50-893532c8df1c','2026-11-11');
  SELECT to_jsonb(i) INTO after_invoice FROM public.invoices i WHERE id='b19c8617-bdb1-45d7-9b50-893532c8df1c';
  IF after_invoice->>'status' <> 'paid' OR after_invoice->>'paid_date' <> '2026-11-11' THEN RAISE EXCEPTION 'Payment did not persist'; END IF;
  IF (before_invoice - ARRAY['status','paid_date','updated_at']) IS DISTINCT FROM (after_invoice - ARRAY['status','paid_date','updated_at']) THEN RAISE EXCEPTION 'Invoice content changed'; END IF;
  BEGIN
    PERFORM public.mark_invoice_paid('b19c8617-bdb1-45d7-9b50-893532c8df1c',CURRENT_DATE+1);
    RAISE EXCEPTION 'Expected future date rejection';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'Payment date must be today or earlier' THEN RAISE; END IF; END;
  BEGIN
    UPDATE public.invoices SET total=999 WHERE id='b19c8617-bdb1-45d7-9b50-893532c8df1c';
    RAISE EXCEPTION 'Expected immutable total rejection';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'This document is a permanent record%' THEN RAISE; END IF; END;
  BEGIN
    DELETE FROM public.invoices WHERE id='b19c8617-bdb1-45d7-9b50-893532c8df1c';
    RAISE EXCEPTION 'Expected immutable delete rejection';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'This document is a permanent record%' THEN RAISE; END IF; END;
END;
$$;
-- A different organisation's owner has payment permission but cannot target this invoice.
INSERT INTO public.organisations(id,name,owner_id) VALUES ('f0111111-1111-4111-8111-111111111111','Payment regression test','f0222222-2222-4222-8222-222222222222');
SELECT set_config('request.jwt.claim.sub', 'f0222222-2222-4222-8222-222222222222', true);
DO $$ BEGIN
  BEGIN
    PERFORM public.mark_invoice_paid('b19c8617-bdb1-45d7-9b50-893532c8df1c',CURRENT_DATE);
    RAISE EXCEPTION 'Expected cross organisation rejection';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'Invoice not found' THEN RAISE; END IF; END;
END $$;
INSERT INTO public.organisation_members(org_id,user_id,role,user_number,status) VALUES ('f0111111-1111-4111-8111-111111111111','f0333333-3333-4333-8333-333333333333','employee',2,'active');
SELECT set_config('request.jwt.claim.sub', 'f0333333-3333-4333-8333-333333333333', true);
DO $$ BEGIN
  BEGIN
    PERFORM public.mark_invoice_paid('b19c8617-bdb1-45d7-9b50-893532c8df1c',CURRENT_DATE);
    RAISE EXCEPTION 'Expected denied employee rejection';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM <> 'You do not have permission to record payments' THEN RAISE; END IF; END;
END $$;
ROLLBACK;