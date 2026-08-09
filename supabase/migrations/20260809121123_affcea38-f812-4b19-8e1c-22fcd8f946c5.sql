-- 1. Backfill invoiced flags on job work lines
UPDATE public.jobs j
SET line_items = COALESCE((
  SELECT jsonb_agg(
    CASE WHEN EXISTS (
      SELECT 1 FROM public.invoices i, jsonb_array_elements(i.line_items) il
      WHERE i.job_id = j.id AND il->>'id' = e->>'id'
    ) THEN e || '{"invoiced":true}'::jsonb ELSE e END
    ORDER BY ord
  )
  FROM jsonb_array_elements(j.line_items) WITH ORDINALITY AS t(e, ord)
), '[]'::jsonb)
WHERE jsonb_typeof(j.line_items) = 'array' AND jsonb_array_length(j.line_items) > 0;

-- 2. Migrate the status enum to open/invoiced
ALTER TABLE public.jobs ALTER COLUMN status DROP DEFAULT;
ALTER TABLE public.jobs ALTER COLUMN status TYPE text USING status::text;

UPDATE public.jobs j
SET status = CASE
  WHEN jsonb_typeof(j.line_items) = 'array'
   AND jsonb_array_length(j.line_items) > 0
   AND NOT EXISTS (
     SELECT 1 FROM jsonb_array_elements(j.line_items) e
     WHERE COALESCE((e->>'invoiced')::boolean, false) = false
   )
  THEN 'invoiced' ELSE 'open' END;

DROP TYPE IF EXISTS public.job_status_new;
CREATE TYPE public.job_status_new AS ENUM ('open', 'invoiced');
ALTER TABLE public.jobs ALTER COLUMN status TYPE public.job_status_new USING status::public.job_status_new;
DROP TYPE public.job_status;
ALTER TYPE public.job_status_new RENAME TO job_status;
ALTER TABLE public.jobs ALTER COLUMN status SET DEFAULT 'open'::public.job_status;