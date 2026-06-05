-- Align product catalog and full quotation RLS with the app permission model.
--
-- The role editor stores permissions as nested JSON:
--   { "Products": { "Manage Products": true } }
-- Older lifecycle RLS also uses flat technical keys such as quotation.create.
-- This migration keeps existing lifecycle helpers intact and adds a UI-permission
-- helper for the Products/Quotations features that were ported from another app.

CREATE OR REPLACE FUNCTION public.has_app_permission(resource_name text, action_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.is_admin(), false)
    OR EXISTS (
      SELECT 1
      FROM public.users u
      JOIN public.roles r ON r.id = u.role_id
      WHERE u.id = auth.uid()
        AND COALESCE((r.permissions -> resource_name ->> action_name)::boolean, false)
    );
$$;

GRANT EXECUTE ON FUNCTION public.has_app_permission(text, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- Product catalog
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "product_global_series_select_authenticated" ON public.product_global_series;
CREATE POLICY "product_global_series_select_allowed"
  ON public.product_global_series
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR public.has_app_permission('Products', 'View Products')
    OR public.has_app_permission('Products', 'Manage Products')
    OR public.has_app_permission('Quotations', 'Create Quotation')
    OR public.has_app_permission('Quotations', 'View Quotations')
  );

DROP POLICY IF EXISTS "product_global_series_manage_allowed" ON public.product_global_series;
CREATE POLICY "product_global_series_manage_allowed"
  ON public.product_global_series
  FOR ALL TO authenticated
  USING (
    public.is_admin()
    OR public.has_app_permission('Products', 'Manage Products')
  )
  WITH CHECK (
    public.is_admin()
    OR public.has_app_permission('Products', 'Manage Products')
  );

DROP POLICY IF EXISTS "product_catalog_products_select_authenticated" ON public.product_catalog_products;
CREATE POLICY "product_catalog_products_select_allowed"
  ON public.product_catalog_products
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR public.has_app_permission('Products', 'View Products')
    OR public.has_app_permission('Products', 'Manage Products')
    OR public.has_app_permission('Quotations', 'Create Quotation')
    OR public.has_app_permission('Quotations', 'View Quotations')
  );

DROP POLICY IF EXISTS "product_catalog_products_manage_allowed" ON public.product_catalog_products;
CREATE POLICY "product_catalog_products_manage_allowed"
  ON public.product_catalog_products
  FOR ALL TO authenticated
  USING (
    public.is_admin()
    OR public.has_app_permission('Products', 'Manage Products')
  )
  WITH CHECK (
    public.is_admin()
    OR public.has_app_permission('Products', 'Manage Products')
  );

DROP POLICY IF EXISTS "product_catalog_series_select_authenticated" ON public.product_catalog_series;
CREATE POLICY "product_catalog_series_select_allowed"
  ON public.product_catalog_series
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR public.has_app_permission('Products', 'View Products')
    OR public.has_app_permission('Products', 'Manage Products')
    OR public.has_app_permission('Quotations', 'Create Quotation')
    OR public.has_app_permission('Quotations', 'View Quotations')
  );

DROP POLICY IF EXISTS "product_catalog_series_manage_allowed" ON public.product_catalog_series;
CREATE POLICY "product_catalog_series_manage_allowed"
  ON public.product_catalog_series
  FOR ALL TO authenticated
  USING (
    public.is_admin()
    OR public.has_app_permission('Products', 'Manage Products')
  )
  WITH CHECK (
    public.is_admin()
    OR public.has_app_permission('Products', 'Manage Products')
  );

-- ---------------------------------------------------------------------------
-- Full quotation documents
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "quotations_select_related" ON public.quotations;
CREATE POLICY "quotations_select_related"
  ON public.quotations
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR public.has_app_permission('Quotations', 'View Quotations')
    OR public.has_app_permission('Quotations', 'Create Quotation')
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

DROP POLICY IF EXISTS "quotations_insert_allowed" ON public.quotations;
CREATE POLICY "quotations_insert_allowed"
  ON public.quotations
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin()
    OR public.has_app_permission('Quotations', 'Create Quotation')
    OR public.has_role_permission('quotation.create')
  );

DROP POLICY IF EXISTS "quotations_update_own" ON public.quotations;
CREATE POLICY "quotations_update_own"
  ON public.quotations
  FOR UPDATE TO authenticated
  USING (
    public.is_admin()
    OR created_by = auth.uid()
  )
  WITH CHECK (
    public.is_admin()
    OR created_by = auth.uid()
  );

DROP POLICY IF EXISTS "quotations_delete_own" ON public.quotations;
CREATE POLICY "quotations_delete_own"
  ON public.quotations
  FOR DELETE TO authenticated
  USING (
    public.is_admin()
    OR created_by = auth.uid()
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
          OR public.has_app_permission('Quotations', 'View Quotations')
          OR public.has_app_permission('Quotations', 'Create Quotation')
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

DROP POLICY IF EXISTS "quotation_items_insert_allowed" ON public.quotation_items;
CREATE POLICY "quotation_items_insert_allowed"
  ON public.quotation_items
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.quotations q
      WHERE q.id = quotation_items.quotation_id
        AND (
          public.is_admin()
          OR q.created_by = auth.uid()
        )
    )
  );

DROP POLICY IF EXISTS "quotation_items_update_own" ON public.quotation_items;
CREATE POLICY "quotation_items_update_own"
  ON public.quotation_items
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.quotations q
      WHERE q.id = quotation_items.quotation_id
        AND (
          public.is_admin()
          OR q.created_by = auth.uid()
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
        )
    )
  );

DROP POLICY IF EXISTS "quotation_items_delete_own" ON public.quotation_items;
CREATE POLICY "quotation_items_delete_own"
  ON public.quotation_items
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.quotations q
      WHERE q.id = quotation_items.quotation_id
        AND (
          public.is_admin()
          OR q.created_by = auth.uid()
        )
    )
  );
