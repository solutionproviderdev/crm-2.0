-- Persist quotation product catalog and global pricing series.
--
-- The UI still uses Redux for immediate editing, but these tables are the
-- durable source for products, rich HTML descriptions, and tier rates.

CREATE TABLE IF NOT EXISTS public.product_global_series (
  id text NOT NULL,
  name text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT product_global_series_pkey PRIMARY KEY (id),
  CONSTRAINT product_global_series_name_nonempty CHECK (length(trim(name)) > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS product_global_series_name_unique_ci
  ON public.product_global_series (lower(trim(name)));

CREATE INDEX IF NOT EXISTS idx_product_global_series_active_order
  ON public.product_global_series (is_active, sort_order);

CREATE TABLE IF NOT EXISTS public.product_catalog_products (
  id text NOT NULL,
  name text NOT NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT product_catalog_products_pkey PRIMARY KEY (id),
  CONSTRAINT product_catalog_products_name_nonempty CHECK (length(trim(name)) > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS product_catalog_products_name_unique_ci
  ON public.product_catalog_products (lower(trim(name)));

CREATE INDEX IF NOT EXISTS idx_product_catalog_products_updated
  ON public.product_catalog_products (updated_at DESC);

CREATE TABLE IF NOT EXISTS public.product_catalog_series (
  id text NOT NULL,
  product_id text NOT NULL REFERENCES public.product_catalog_products(id) ON DELETE CASCADE,
  global_series_id text NOT NULL REFERENCES public.product_global_series(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  price_per_sqft numeric(12, 2) NOT NULL DEFAULT 0,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT product_catalog_series_pkey PRIMARY KEY (id),
  CONSTRAINT product_catalog_series_name_nonempty CHECK (length(trim(name)) > 0),
  CONSTRAINT product_catalog_series_price_non_negative CHECK (price_per_sqft >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS product_catalog_series_product_global_unique
  ON public.product_catalog_series (product_id, global_series_id);

CREATE INDEX IF NOT EXISTS idx_product_catalog_series_product
  ON public.product_catalog_series (product_id);

CREATE INDEX IF NOT EXISTS idx_product_catalog_series_global
  ON public.product_catalog_series (global_series_id);

DROP TRIGGER IF EXISTS set_product_global_series_updated_at ON public.product_global_series;
CREATE TRIGGER set_product_global_series_updated_at
BEFORE UPDATE ON public.product_global_series
FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();

DROP TRIGGER IF EXISTS set_product_catalog_products_updated_at ON public.product_catalog_products;
CREATE TRIGGER set_product_catalog_products_updated_at
BEFORE UPDATE ON public.product_catalog_products
FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();

DROP TRIGGER IF EXISTS set_product_catalog_series_updated_at ON public.product_catalog_series;
CREATE TRIGGER set_product_catalog_series_updated_at
BEFORE UPDATE ON public.product_catalog_series
FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();

ALTER TABLE public.product_global_series ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_catalog_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_catalog_series ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "product_global_series_select_authenticated" ON public.product_global_series;
CREATE POLICY "product_global_series_select_authenticated"
  ON public.product_global_series
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "product_global_series_manage_allowed" ON public.product_global_series;
CREATE POLICY "product_global_series_manage_allowed"
  ON public.product_global_series
  FOR ALL TO authenticated
  USING (
    public.is_admin()
    OR public.has_role_permission('product.manage')
    OR public.has_role_permission('quotation.create')
  )
  WITH CHECK (
    public.is_admin()
    OR public.has_role_permission('product.manage')
    OR public.has_role_permission('quotation.create')
  );

DROP POLICY IF EXISTS "product_catalog_products_select_authenticated" ON public.product_catalog_products;
CREATE POLICY "product_catalog_products_select_authenticated"
  ON public.product_catalog_products
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "product_catalog_products_manage_allowed" ON public.product_catalog_products;
CREATE POLICY "product_catalog_products_manage_allowed"
  ON public.product_catalog_products
  FOR ALL TO authenticated
  USING (
    public.is_admin()
    OR public.has_role_permission('product.manage')
    OR public.has_role_permission('quotation.create')
  )
  WITH CHECK (
    public.is_admin()
    OR public.has_role_permission('product.manage')
    OR public.has_role_permission('quotation.create')
  );

DROP POLICY IF EXISTS "product_catalog_series_select_authenticated" ON public.product_catalog_series;
CREATE POLICY "product_catalog_series_select_authenticated"
  ON public.product_catalog_series
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "product_catalog_series_manage_allowed" ON public.product_catalog_series;
CREATE POLICY "product_catalog_series_manage_allowed"
  ON public.product_catalog_series
  FOR ALL TO authenticated
  USING (
    public.is_admin()
    OR public.has_role_permission('product.manage')
    OR public.has_role_permission('quotation.create')
  )
  WITH CHECK (
    public.is_admin()
    OR public.has_role_permission('product.manage')
    OR public.has_role_permission('quotation.create')
  );

COMMENT ON TABLE public.product_catalog_products IS
  'Durable quotation product catalog. Each product owns one or more series/rate definitions.';

COMMENT ON COLUMN public.product_catalog_series.description IS
  'Trusted TipTap HTML copied into quotation item snapshots and print output.';
