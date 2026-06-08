ALTER TABLE public.sms_messages
  ADD COLUMN IF NOT EXISTS payment_id uuid REFERENCES public.lead_payments(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'sms_messages_purpose_valid'
      AND conrelid = 'public.sms_messages'::regclass
  ) THEN
    ALTER TABLE public.sms_messages DROP CONSTRAINT sms_messages_purpose_valid;
  END IF;
END $$;

ALTER TABLE public.sms_messages
  ADD CONSTRAINT sms_messages_purpose_valid
  CHECK (purpose IN ('test', 'lead_follow_up', 'meeting_reminder', 'quotation_notice', 'payment_confirmation', 'custom'));

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'sms_templates_purpose_valid'
      AND conrelid = 'public.sms_templates'::regclass
  ) THEN
    ALTER TABLE public.sms_templates DROP CONSTRAINT sms_templates_purpose_valid;
  END IF;
END $$;

ALTER TABLE public.sms_templates
  ADD CONSTRAINT sms_templates_purpose_valid
  CHECK (purpose IN ('test', 'lead_follow_up', 'meeting_reminder', 'quotation_notice', 'payment_confirmation', 'custom'));

CREATE INDEX IF NOT EXISTS idx_lead_payments_lead_payment_date
  ON public.lead_payments(lead_id, payment_date DESC);

CREATE INDEX IF NOT EXISTS idx_lead_payments_recorded_by_payment_date
  ON public.lead_payments(recorded_by, payment_date DESC);

CREATE INDEX IF NOT EXISTS idx_sms_messages_payment_created_at
  ON public.sms_messages(payment_id, created_at DESC);

DROP POLICY IF EXISTS "Users can view lead payments" ON public.lead_payments;
DROP POLICY IF EXISTS "Users can manage lead payments" ON public.lead_payments;
DROP POLICY IF EXISTS "lead_payments_select_assigned" ON public.lead_payments;
DROP POLICY IF EXISTS "lead_payments_manage_assigned" ON public.lead_payments;

CREATE POLICY "lead_payments_select_assigned"
  ON public.lead_payments
  FOR SELECT
  USING (
    public.is_admin()
    OR (
      public.has_app_permission('Payments', 'Manage Payments')
      AND EXISTS (
      SELECT 1
      FROM public.leads l
      WHERE l.id = lead_payments.lead_id
        AND (
          l.current_owner_id = (SELECT auth.uid())
          OR l.cre_id = (SELECT auth.uid())
          OR l.sales_executive_id = (SELECT auth.uid())
          OR EXISTS (
            SELECT 1
            FROM public.lead_assignments la
            WHERE la.lead_id = l.id
              AND la.assigned_to = (SELECT auth.uid())
              AND la.is_current = true
          )
        )
      )
    )
  );

CREATE POLICY "lead_payments_manage_assigned"
  ON public.lead_payments
  FOR ALL
  USING (
    public.is_admin()
    OR (
      public.has_app_permission('Payments', 'Manage Payments')
      AND EXISTS (
        SELECT 1
        FROM public.leads l
        WHERE l.id = lead_payments.lead_id
          AND (
            l.current_owner_id = (SELECT auth.uid())
            OR l.cre_id = (SELECT auth.uid())
            OR l.sales_executive_id = (SELECT auth.uid())
            OR EXISTS (
              SELECT 1
              FROM public.lead_assignments la
              WHERE la.lead_id = l.id
                AND la.assigned_to = (SELECT auth.uid())
                AND la.is_current = true
            )
          )
      )
    )
  )
  WITH CHECK (
    public.is_admin()
    OR (
      public.has_app_permission('Payments', 'Manage Payments')
      AND EXISTS (
        SELECT 1
        FROM public.leads l
        WHERE l.id = lead_payments.lead_id
          AND (
            l.current_owner_id = (SELECT auth.uid())
            OR l.cre_id = (SELECT auth.uid())
            OR l.sales_executive_id = (SELECT auth.uid())
            OR EXISTS (
              SELECT 1
              FROM public.lead_assignments la
              WHERE la.lead_id = l.id
                AND la.assigned_to = (SELECT auth.uid())
                AND la.is_current = true
            )
          )
      )
    )
  );
