-- Persist full quotation documents and line items.
--
-- The lifecycle migration introduced public.quotations as a summary table.
-- This migration keeps that table compatible, then adds enough structure to
-- store the imported quotation builder permanently under a lead.

-- ---------------------------------------------------------------------------
-- 1. Extend quotation headers
-- ---------------------------------------------------------------------------

ALTER TABLE public.quotations
  ADD COLUMN IF NOT EXISTS quotation_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS client_info jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS transportation_location text NOT NULL DEFAULT 'inside',
  ADD COLUMN IF NOT EXISTS transportation_cost numeric(12, 2),
  ADD COLUMN IF NOT EXISTS has_discount boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS discount_amount numeric(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS subtotal numeric(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total numeric(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS global_series_id text,
  ADD COLUMN IF NOT EXISTS global_series_name text,
  ADD COLUMN IF NOT EXISTS variant_group_id text,
  ADD COLUMN IF NOT EXISTS variant_name text,
  ADD COLUMN IF NOT EXISTS variant_type text,
  ADD COLUMN IF NOT EXISTS created_from_quotation_id uuid REFERENCES public.quotations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS variant_apply_result jsonb,
  ADD COLUMN IF NOT EXISTS last_opened_at timestamptz;

UPDATE public.quotations
SET
  total = COALESCE(total, amount, 0),
  subtotal = COALESCE(subtotal, amount, 0)
WHERE total IS NULL
   OR subtotal IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'quotations_transportation_location_check'
      AND conrelid = 'public.quotations'::regclass
  ) THEN
    ALTER TABLE public.quotations
      ADD CONSTRAINT quotations_transportation_location_check
      CHECK (transportation_location IN ('inside', 'outside'));
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'quotations_variant_type_check'
      AND conrelid = 'public.quotations'::regclass
  ) THEN
    ALTER TABLE public.quotations
      ADD CONSTRAINT quotations_variant_type_check
      CHECK (variant_type IS NULL OR variant_type IN ('base', 'series'));
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Store full quotation line item snapshots
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.quotation_items (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  quotation_id uuid NOT NULL REFERENCES public.quotations(id) ON DELETE CASCADE,
  sort_order integer NOT NULL DEFAULT 0,

  is_manual boolean NOT NULL DEFAULT true,
  product_id text,
  product_name text NOT NULL DEFAULT '',
  series_id text,
  global_series_id text,
  series_name text NOT NULL DEFAULT '',
  specification_id text,

  application_area text NOT NULL DEFAULT '',
  application_name text NOT NULL DEFAULT '',
  quantity_type text NOT NULL DEFAULT 'SQFT',
  quantity numeric(12, 2) NOT NULL DEFAULT 1,
  unit_price numeric(12, 2) NOT NULL DEFAULT 0,
  sqft numeric(12, 2) NOT NULL DEFAULT 0,
  price_per_sqft numeric(12, 2) NOT NULL DEFAULT 0,
  total_price numeric(12, 2) NOT NULL DEFAULT 0,

  description text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '',

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT quotation_items_pkey PRIMARY KEY (id)
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'quotation_items_quantity_type_check'
      AND conrelid = 'public.quotation_items'::regclass
  ) THEN
    ALTER TABLE public.quotation_items
      ADD CONSTRAINT quotation_items_quantity_type_check
      CHECK (quantity_type IN ('SQFT', 'NOS', 'JOB'));
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'quotation_items_non_negative_amounts_check'
      AND conrelid = 'public.quotation_items'::regclass
  ) THEN
    ALTER TABLE public.quotation_items
      ADD CONSTRAINT quotation_items_non_negative_amounts_check
      CHECK (
        quantity >= 0
        AND unit_price >= 0
        AND sqft >= 0
        AND price_per_sqft >= 0
        AND total_price >= 0
      );
  END IF;
END $$;

DROP TRIGGER IF EXISTS set_quotation_items_updated_at ON public.quotation_items;
CREATE TRIGGER set_quotation_items_updated_at
BEFORE UPDATE ON public.quotation_items
FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Indexes for lead detail, quotation editor, and variant lookup
-- ---------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_quotations_lead_updated
  ON public.quotations(lead_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_quotations_created_by
  ON public.quotations(created_by, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_quotations_status
  ON public.quotations(status);

CREATE INDEX IF NOT EXISTS idx_quotations_variant_group
  ON public.quotations(variant_group_id)
  WHERE variant_group_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_quotations_created_from
  ON public.quotations(created_from_quotation_id)
  WHERE created_from_quotation_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_quotation_items_quotation_order
  ON public.quotation_items(quotation_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_quotation_items_product
  ON public.quotation_items(product_id)
  WHERE product_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_quotation_items_global_series
  ON public.quotation_items(global_series_id)
  WHERE global_series_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 4. RLS policies
-- ---------------------------------------------------------------------------

ALTER TABLE public.quotation_items ENABLE ROW LEVEL SECURITY;

-- Keep quotation header access in sync with lead assignment ownership.
DROP POLICY IF EXISTS "quotations_select_related" ON public.quotations;
CREATE POLICY "quotations_select_related"
  ON public.quotations
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR public.has_role_permission('client.view_all')
    OR public.has_role_permission('quotation.view_all')
    OR created_by = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.leads l
      WHERE l.id = quotations.lead_id
        AND (
          l.cre_id = auth.uid()
          OR l.sales_executive_id = auth.uid()
          OR l.current_owner_id = auth.uid()
        )
    )
    OR EXISTS (
      SELECT 1
      FROM public.lead_assignments la
      WHERE la.lead_id = quotations.lead_id
        AND la.assigned_to = auth.uid()
        AND la.is_current = true
    )
  );

DROP POLICY IF EXISTS "quotations_manage_allowed" ON public.quotations;
CREATE POLICY "quotations_manage_allowed"
  ON public.quotations
  FOR ALL TO authenticated
  USING (
    public.is_admin()
    OR created_by = auth.uid()
    OR public.has_role_permission('quotation.create')
    OR public.has_role_permission('quotation.update_own')
  )
  WITH CHECK (
    public.is_admin()
    OR created_by = auth.uid()
    OR public.has_role_permission('quotation.create')
    OR public.has_role_permission('quotation.update_own')
  );

DROP POLICY IF EXISTS "quotation_items_select_related" ON public.quotation_items;
CREATE POLICY "quotation_items_select_related"
  ON public.quotation_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.quotations q
      WHERE q.id = quotation_items.quotation_id
        AND (
          public.is_admin()
          OR public.has_role_permission('client.view_all')
          OR public.has_role_permission('quotation.view_all')
          OR q.created_by = auth.uid()
          OR EXISTS (
            SELECT 1
            FROM public.leads l
            WHERE l.id = q.lead_id
              AND (
                l.cre_id = auth.uid()
                OR l.sales_executive_id = auth.uid()
                OR l.current_owner_id = auth.uid()
              )
          )
          OR EXISTS (
            SELECT 1
            FROM public.lead_assignments la
            WHERE la.lead_id = q.lead_id
              AND la.assigned_to = auth.uid()
              AND la.is_current = true
          )
        )
    )
  );

DROP POLICY IF EXISTS "quotation_items_manage_allowed" ON public.quotation_items;
CREATE POLICY "quotation_items_manage_allowed"
  ON public.quotation_items
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.quotations q
      WHERE q.id = quotation_items.quotation_id
        AND (
          public.is_admin()
          OR q.created_by = auth.uid()
          OR public.has_role_permission('quotation.create')
          OR public.has_role_permission('quotation.update_own')
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.quotations q
      WHERE q.id = quotation_items.quotation_id
        AND (
          public.is_admin()
          OR q.created_by = auth.uid()
          OR public.has_role_permission('quotation.create')
          OR public.has_role_permission('quotation.update_own')
        )
    )
  );

ALTER TABLE public.quotations REPLICA IDENTITY FULL;
ALTER TABLE public.quotation_items REPLICA IDENTITY FULL;

COMMENT ON TABLE public.quotation_items IS
  'Permanent line item snapshots for CRM quotations. Product catalog data is copied here so old quotations do not change when catalog prices/descriptions change.';

COMMENT ON COLUMN public.quotations.quotation_details IS
  'Snapshot of quotationDetails from the quotation editor, including date, validUntil, notes, and terms.';

COMMENT ON COLUMN public.quotations.client_info IS
  'Snapshot of clientInfo from the quotation editor at save time.';
