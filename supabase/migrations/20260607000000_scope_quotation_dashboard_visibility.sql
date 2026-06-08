-- Scope quotation read access for the dashboard-first quotation route.
-- Admin users can see all quotation documents. Non-admin users can only see
-- quotations they created or quotations attached to leads they currently own,
-- handle as CRE/sales, or are currently assigned to.

DROP POLICY IF EXISTS "quotations_select_related" ON public.quotations;
CREATE POLICY "quotations_select_related"
  ON public.quotations
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR created_by = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.leads l
      WHERE l.id = quotations.lead_id
        AND (
          l.cre_id = (SELECT auth.uid())
          OR l.sales_executive_id = (SELECT auth.uid())
          OR l.current_owner_id = (SELECT auth.uid())
        )
    )
    OR EXISTS (
      SELECT 1
      FROM public.lead_assignments la
      WHERE la.lead_id = quotations.lead_id
        AND la.assigned_to = (SELECT auth.uid())
        AND la.is_current = true
    )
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
          OR q.created_by = (SELECT auth.uid())
          OR EXISTS (
            SELECT 1
            FROM public.leads l
            WHERE l.id = q.lead_id
              AND (
                l.cre_id = (SELECT auth.uid())
                OR l.sales_executive_id = (SELECT auth.uid())
                OR l.current_owner_id = (SELECT auth.uid())
              )
          )
          OR EXISTS (
            SELECT 1
            FROM public.lead_assignments la
            WHERE la.lead_id = q.lead_id
              AND la.assigned_to = (SELECT auth.uid())
              AND la.is_current = true
          )
        )
    )
  );
