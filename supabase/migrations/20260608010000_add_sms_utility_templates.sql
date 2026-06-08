ALTER TABLE public.sms_messages
  ADD COLUMN IF NOT EXISTS lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS template_id uuid,
  ADD COLUMN IF NOT EXISTS recipient_name text;

CREATE TABLE IF NOT EXISTS public.sms_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  body text NOT NULL,
  purpose text NOT NULL DEFAULT 'custom',
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sms_templates_name_not_blank CHECK (btrim(name) <> ''),
  CONSTRAINT sms_templates_body_not_blank CHECK (btrim(body) <> ''),
  CONSTRAINT sms_templates_purpose_valid CHECK (purpose IN ('test', 'lead_follow_up', 'meeting_reminder', 'quotation_notice', 'custom'))
);

ALTER TABLE public.sms_messages
  ADD CONSTRAINT sms_messages_template_id_fkey
  FOREIGN KEY (template_id) REFERENCES public.sms_templates(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_sms_messages_lead_created_at
  ON public.sms_messages(lead_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sms_messages_template_created_at
  ON public.sms_messages(template_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sms_templates_active_created_at
  ON public.sms_templates(is_active, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sms_templates_created_by
  ON public.sms_templates(created_by, created_at DESC);

DROP TRIGGER IF EXISTS set_sms_templates_updated_at ON public.sms_templates;
CREATE TRIGGER set_sms_templates_updated_at
  BEFORE UPDATE ON public.sms_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.sms_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sms_templates_select_utility_users" ON public.sms_templates;
CREATE POLICY "sms_templates_select_utility_users"
  ON public.sms_templates
  FOR SELECT
  USING (
    public.is_admin()
    OR public.has_app_permission('Utility', 'Text Messages')
    OR public.has_app_permission('Settings', 'Text Message Integrations')
  );

DROP POLICY IF EXISTS "sms_templates_manage_utility_users" ON public.sms_templates;
CREATE POLICY "sms_templates_manage_utility_users"
  ON public.sms_templates
  FOR ALL
  USING (
    public.is_admin()
    OR public.has_app_permission('Utility', 'Text Messages')
  )
  WITH CHECK (
    public.is_admin()
    OR public.has_app_permission('Utility', 'Text Messages')
  );

DROP POLICY IF EXISTS "sms_messages_select_settings_managers" ON public.sms_messages;
DROP POLICY IF EXISTS "sms_messages_manage_settings_managers" ON public.sms_messages;

CREATE POLICY "sms_messages_select_allowed"
  ON public.sms_messages
  FOR SELECT
  USING (
    public.is_admin()
    OR public.has_app_permission('Settings', 'Text Message Integrations')
    OR (
      public.has_app_permission('Utility', 'Text Messages')
      AND (
        sent_by = (SELECT auth.uid())
        OR EXISTS (
          SELECT 1
          FROM public.leads l
          WHERE l.id = sms_messages.lead_id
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
  );

CREATE POLICY "sms_messages_manage_allowed"
  ON public.sms_messages
  FOR ALL
  USING (
    public.is_admin()
    OR public.has_app_permission('Settings', 'Text Message Integrations')
    OR public.has_app_permission('Utility', 'Text Messages')
  )
  WITH CHECK (
    public.is_admin()
    OR public.has_app_permission('Settings', 'Text Message Integrations')
    OR public.has_app_permission('Utility', 'Text Messages')
  );

ALTER TABLE public.sms_templates REPLICA IDENTITY FULL;
