-- SMS provider integrations and delivery logs.
-- V1 provider: MRAM. Schema is provider-friendly so future SMS vendors can be
-- added without changing downstream CRM send flows.

CREATE TABLE IF NOT EXISTS public.sms_providers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_key text NOT NULL,
  name text NOT NULL,
  api_key_encrypted text NOT NULL,
  sender_id text NOT NULL,
  default_label text NOT NULL DEFAULT 'transactional',
  is_active boolean NOT NULL DEFAULT true,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_tested_at timestamptz,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sms_providers_provider_key_not_blank CHECK (btrim(provider_key) <> ''),
  CONSTRAINT sms_providers_name_not_blank CHECK (btrim(name) <> ''),
  CONSTRAINT sms_providers_sender_id_not_blank CHECK (btrim(sender_id) <> ''),
  CONSTRAINT sms_providers_default_label_valid CHECK (default_label IN ('transactional', 'promotional'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_sms_providers_active_provider_key
  ON public.sms_providers(provider_key)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_sms_providers_created_by
  ON public.sms_providers(created_by, created_at DESC);

DROP TRIGGER IF EXISTS set_sms_providers_updated_at ON public.sms_providers;
CREATE TRIGGER set_sms_providers_updated_at
  BEFORE UPDATE ON public.sms_providers
  FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.sms_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id uuid REFERENCES public.sms_providers(id) ON DELETE SET NULL,
  purpose text NOT NULL DEFAULT 'custom',
  recipient_phone text NOT NULL,
  message_body text NOT NULL,
  message_type text NOT NULL DEFAULT 'text',
  label text NOT NULL DEFAULT 'transactional',
  status text NOT NULL DEFAULT 'pending',
  provider_message_id text,
  provider_response jsonb NOT NULL DEFAULT '{}'::jsonb,
  error_code text,
  error_message text,
  sent_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sms_messages_purpose_valid CHECK (purpose IN ('test', 'lead_follow_up', 'meeting_reminder', 'quotation_notice', 'custom')),
  CONSTRAINT sms_messages_message_type_valid CHECK (message_type IN ('text', 'unicode')),
  CONSTRAINT sms_messages_label_valid CHECK (label IN ('transactional', 'promotional')),
  CONSTRAINT sms_messages_status_valid CHECK (status IN ('pending', 'sent', 'failed')),
  CONSTRAINT sms_messages_recipient_not_blank CHECK (btrim(recipient_phone) <> ''),
  CONSTRAINT sms_messages_body_not_blank CHECK (btrim(message_body) <> '')
);

CREATE INDEX IF NOT EXISTS idx_sms_messages_provider_created_at
  ON public.sms_messages(provider_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sms_messages_status_created_at
  ON public.sms_messages(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sms_messages_recipient_phone
  ON public.sms_messages(recipient_phone);

CREATE INDEX IF NOT EXISTS idx_sms_messages_sent_by_created_at
  ON public.sms_messages(sent_by, created_at DESC);

DROP TRIGGER IF EXISTS set_sms_messages_updated_at ON public.sms_messages;
CREATE TRIGGER set_sms_messages_updated_at
  BEFORE UPDATE ON public.sms_messages
  FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();

ALTER TABLE public.sms_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sms_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sms_providers_select_settings_managers" ON public.sms_providers;
CREATE POLICY "sms_providers_select_settings_managers"
  ON public.sms_providers
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR public.has_app_permission('Settings', 'Text Message Integrations')
    OR public.has_role_permission('settings.manage')
  );

DROP POLICY IF EXISTS "sms_providers_manage_settings_managers" ON public.sms_providers;
CREATE POLICY "sms_providers_manage_settings_managers"
  ON public.sms_providers
  FOR ALL TO authenticated
  USING (
    public.is_admin()
    OR public.has_app_permission('Settings', 'Text Message Integrations')
    OR public.has_role_permission('settings.manage')
  )
  WITH CHECK (
    public.is_admin()
    OR public.has_app_permission('Settings', 'Text Message Integrations')
    OR public.has_role_permission('settings.manage')
  );

DROP POLICY IF EXISTS "sms_messages_select_settings_managers" ON public.sms_messages;
CREATE POLICY "sms_messages_select_settings_managers"
  ON public.sms_messages
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR public.has_app_permission('Settings', 'Text Message Integrations')
    OR public.has_role_permission('settings.manage')
  );

DROP POLICY IF EXISTS "sms_messages_manage_settings_managers" ON public.sms_messages;
CREATE POLICY "sms_messages_manage_settings_managers"
  ON public.sms_messages
  FOR ALL TO authenticated
  USING (
    public.is_admin()
    OR public.has_app_permission('Settings', 'Text Message Integrations')
    OR public.has_role_permission('settings.manage')
  )
  WITH CHECK (
    public.is_admin()
    OR public.has_app_permission('Settings', 'Text Message Integrations')
    OR public.has_role_permission('settings.manage')
  );

ALTER TABLE public.sms_providers REPLICA IDENTITY FULL;
ALTER TABLE public.sms_messages REPLICA IDENTITY FULL;
