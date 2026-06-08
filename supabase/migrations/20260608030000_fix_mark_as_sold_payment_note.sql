DROP FUNCTION IF EXISTS public.mark_as_sold(uuid, uuid, numeric, numeric, numeric, date, numeric, text, text, timestamptz, text, uuid);
DROP FUNCTION IF EXISTS public.mark_as_sold(uuid, uuid, numeric, numeric, numeric, timestamptz, numeric, text, text, timestamptz, text, uuid);
DROP FUNCTION IF EXISTS public.mark_as_sold(uuid, uuid, double precision, double precision, double precision, date, double precision, text, text, timestamptz, text, uuid);
DROP FUNCTION IF EXISTS public.mark_as_sold(uuid, uuid, double precision, double precision, double precision, timestamptz, double precision, text, text, timestamptz, text, uuid);

CREATE OR REPLACE FUNCTION public.mark_as_sold(
  p_meeting_id uuid,
  p_lead_id uuid,
  p_project_value numeric,
  p_sold_amount numeric,
  p_clients_budget numeric,
  p_sold_date timestamptz,
  p_payment_amount numeric,
  p_payment_method text,
  p_payment_note text,
  p_next_follow_up_time timestamptz,
  p_comment text,
  p_user_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_comment_id uuid;
  v_sold_status_id uuid;
  v_sold_stage_id uuid;
  v_payment_amount numeric := COALESCE(p_payment_amount, 0);
BEGIN
  SELECT public.resolve_pipeline_status_id('Sold')
  INTO v_sold_status_id;

  IF v_sold_status_id IS NOT NULL THEN
    SELECT stage_id
    INTO v_sold_stage_id
    FROM public.pipeline_statuses
    WHERE id = v_sold_status_id;
  END IF;

  UPDATE public.leads
  SET
    status = 'Sold',
    current_status_id = COALESCE(v_sold_status_id, current_status_id),
    current_stage_id = COALESCE(v_sold_stage_id, current_stage_id),
    finance = COALESCE(finance, '{}'::jsonb)
      || jsonb_build_object(
        'projectValue', COALESCE(p_project_value, 0),
        'soldAmount', COALESCE(p_sold_amount, 0),
        'clientsBudget', COALESCE(p_clients_budget, 0),
        'soldDate', p_sold_date
      ),
    updated_at = now()
  WHERE id = p_lead_id;

  UPDATE public.lead_meetings
  SET
    status = 'Sold',
    meeting_flow_status = 'Sold',
    audit_fields = COALESCE(audit_fields, '{}'::jsonb)
      || jsonb_build_object(
        'outcome', 'sold',
        'project_value', COALESCE(p_project_value, 0),
        'sold_amount', COALESCE(p_sold_amount, 0),
        'clients_budget', COALESCE(p_clients_budget, 0),
        'sold_date', p_sold_date,
        'payment_amount', v_payment_amount
      ),
    updated_at = now()
  WHERE id = p_meeting_id
    AND lead_id = p_lead_id;

  IF v_payment_amount > 0 THEN
    INSERT INTO public.lead_payments (
      lead_id,
      recorded_by,
      amount,
      payment_method,
      payment_date,
      payment_status,
      payment_note
    )
    VALUES (
      p_lead_id,
      p_user_id,
      v_payment_amount,
      COALESCE(NULLIF(trim(p_payment_method), ''), 'Cash'),
      COALESCE(p_sold_date, now()),
      'Paid',
      NULLIF(trim(COALESCE(p_payment_note, '')), '')
    );
  END IF;

  IF NULLIF(trim(COALESCE(p_comment, '')), '') IS NOT NULL THEN
    INSERT INTO public.lead_comments (
      lead_id,
      comment_by,
      comment,
      images
    )
    VALUES (
      p_lead_id,
      p_user_id,
      p_comment,
      '{}'::text[]
    )
    RETURNING id INTO v_comment_id;
  END IF;

  IF p_next_follow_up_time IS NOT NULL THEN
    INSERT INTO public.lead_follow_ups (
      lead_id,
      type,
      status,
      time,
      comment_id
    )
    VALUES (
      p_lead_id,
      'Call',
      'Pending',
      p_next_follow_up_time,
      v_comment_id
    );
  END IF;
END;
$$;
