CREATE OR REPLACE FUNCTION public.current_user_owns_request(p_request_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM auth.users AS u
    JOIN public.maintenance_requests AS mr ON mr.id = p_request_id
    WHERE u.id = auth.uid()
      AND u.phone_confirmed_at IS NOT NULL
      AND CASE
        WHEN regexp_replace(COALESCE(u.phone, ''), '[^0-9]', '', 'g') LIKE '0020%'
          THEN regexp_replace(COALESCE(u.phone, ''), '[^0-9]', '', 'g')::text
        WHEN regexp_replace(COALESCE(u.phone, ''), '[^0-9]', '', 'g') LIKE '20%'
          AND length(regexp_replace(COALESCE(u.phone, ''), '[^0-9]', '', 'g')) = 12
          THEN regexp_replace(COALESCE(u.phone, ''), '[^0-9]', '', 'g')
        WHEN regexp_replace(COALESCE(u.phone, ''), '[^0-9]', '', 'g') LIKE '0%'
          AND length(regexp_replace(COALESCE(u.phone, ''), '[^0-9]', '', 'g')) = 11
          THEN '20' || substring(regexp_replace(COALESCE(u.phone, ''), '[^0-9]', '', 'g') FROM 2)
        WHEN length(regexp_replace(COALESCE(u.phone, ''), '[^0-9]', '', 'g')) = 10
          THEN '20' || regexp_replace(COALESCE(u.phone, ''), '[^0-9]', '', 'g')
        WHEN regexp_replace(COALESCE(u.phone, ''), '[^0-9]', '', 'g') LIKE '0020%'
          THEN substring(regexp_replace(COALESCE(u.phone, ''), '[^0-9]', '', 'g') FROM 3)
        ELSE regexp_replace(COALESCE(u.phone, ''), '[^0-9]', '', 'g')
      END
      = CASE
        WHEN regexp_replace(COALESCE(mr.client_phone, ''), '[^0-9]', '', 'g') LIKE '0020%'
          THEN substring(regexp_replace(COALESCE(mr.client_phone, ''), '[^0-9]', '', 'g') FROM 3)
        WHEN regexp_replace(COALESCE(mr.client_phone, ''), '[^0-9]', '', 'g') LIKE '20%'
          AND length(regexp_replace(COALESCE(mr.client_phone, ''), '[^0-9]', '', 'g')) = 12
          THEN regexp_replace(COALESCE(mr.client_phone, ''), '[^0-9]', '', 'g')
        WHEN regexp_replace(COALESCE(mr.client_phone, ''), '[^0-9]', '', 'g') LIKE '0%'
          AND length(regexp_replace(COALESCE(mr.client_phone, ''), '[^0-9]', '', 'g')) = 11
          THEN '20' || substring(regexp_replace(COALESCE(mr.client_phone, ''), '[^0-9]', '', 'g') FROM 2)
        WHEN length(regexp_replace(COALESCE(mr.client_phone, ''), '[^0-9]', '', 'g')) = 10
          THEN '20' || regexp_replace(COALESCE(mr.client_phone, ''), '[^0-9]', '', 'g')
        ELSE regexp_replace(COALESCE(mr.client_phone, ''), '[^0-9]', '', 'g')
      END
      AND length(regexp_replace(COALESCE(u.phone, ''), '[^0-9]', '', 'g')) >= 10
      AND length(regexp_replace(COALESCE(mr.client_phone, ''), '[^0-9]', '', 'g')) >= 10
  )
$function$;
REVOKE ALL ON FUNCTION public.current_user_owns_request(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_owns_request(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.public_track_request(query_text text)
RETURNS TABLE(
  id uuid,
  request_number text,
  title text,
  description text,
  status text,
  workflow_stage text,
  created_at timestamp with time zone,
  updated_at timestamp with time zone,
  client_name text,
  location text,
  priority text,
  service_type text,
  sla_due_date timestamp with time zone,
  rating integer,
  channel text,
  branch_name text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $function$
DECLARE
  cleaned text := trim(query_text);
BEGIN
  IF cleaned IS NULL OR cleaned = '' THEN RETURN; END IF;

  IF cleaned ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN QUERY
    SELECT r.request_id, r.request_number, r.title, NULL::text, r.status, r.workflow_stage,
           r.created_at, r.updated_at, NULL::text, r.location, r.priority, r.service_type,
           r.sla_due_date, r.rating, r.channel, r.branch_name
    FROM public.request_public_tracking AS r
    WHERE r.request_id = cleaned::uuid
      AND public.current_user_owns_request(r.request_id)
    LIMIT 1;
    IF FOUND THEN RETURN; END IF;
  END IF;

  RETURN QUERY
  SELECT r.request_id, r.request_number, r.title, NULL::text, r.status, r.workflow_stage,
         r.created_at, r.updated_at, NULL::text, r.location, r.priority, r.service_type,
         r.sla_due_date, r.rating, r.channel, r.branch_name
  FROM public.request_public_tracking AS r
  WHERE upper(r.request_number) = upper(cleaned)
    AND public.current_user_owns_request(r.request_id)
  LIMIT 1;
END;
$function$;
REVOKE ALL ON FUNCTION public.public_track_request(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.public_track_request(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.public_get_invoice_by_request(p_request_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $function$
  SELECT CASE WHEN r.request_id IS NULL THEN jsonb_build_object('error', 'request_not_found')
    ELSE jsonb_build_object(
      'request', jsonb_build_object(
        'id', r.request_id, 'request_number', r.request_number, 'title', r.title,
        'status', r.status, 'workflow_stage', r.workflow_stage, 'created_at', r.created_at,
        'location', r.location, 'service_type', r.service_type, 'branch_name', r.branch_name
      ),
      'invoice', CASE WHEN i.request_id IS NULL THEN NULL ELSE jsonb_build_object(
        'invoice_number', i.invoice_number, 'issue_date', i.issue_date, 'due_date', i.due_date,
        'status', i.status, 'amount', i.amount, 'subtotal', i.subtotal, 'tax_amount', i.tax_amount,
        'total_amount', i.total_amount, 'currency', i.currency, 'paid_at', i.paid_at,
        'pdf_url', i.pdf_url, 'items', i.items
      ) END
    ) END
  FROM (SELECT * FROM public.request_public_tracking WHERE request_id = p_request_id
        AND public.current_user_owns_request(p_request_id)) AS r
  LEFT JOIN public.invoice_public_summaries AS i ON i.request_id = r.request_id
$function$;
REVOKE ALL ON FUNCTION public.public_get_invoice_by_request(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.public_get_invoice_by_request(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.public_get_request_timeline_notes(p_request_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $function$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'from_stage', e.from_stage, 'to_stage', e.to_stage, 'reason', NULL, 'occurred_at', e.occurred_at
  ) ORDER BY e.occurred_at), '[]'::jsonb)
  FROM public.request_public_events AS e
  WHERE e.request_id = p_request_id
    AND public.current_user_owns_request(p_request_id)
$function$;
REVOKE ALL ON FUNCTION public.public_get_request_timeline_notes(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.public_get_request_timeline_notes(uuid) TO authenticated, service_role;