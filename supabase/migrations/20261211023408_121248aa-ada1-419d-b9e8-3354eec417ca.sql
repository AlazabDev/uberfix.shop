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
          THEN substring(regexp_replace(COALESCE(u.phone, ''), '[^0-9]', '', 'g') FROM 3)
        WHEN regexp_replace(COALESCE(u.phone, ''), '[^0-9]', '', 'g') LIKE '20%'
          AND length(regexp_replace(COALESCE(u.phone, ''), '[^0-9]', '', 'g')) = 12
          THEN regexp_replace(COALESCE(u.phone, ''), '[^0-9]', '', 'g')
        WHEN regexp_replace(COALESCE(u.phone, ''), '[^0-9]', '', 'g') LIKE '0%'
          AND length(regexp_replace(COALESCE(u.phone, ''), '[^0-9]', '', 'g')) = 11
          THEN '20' || substring(regexp_replace(COALESCE(u.phone, ''), '[^0-9]', '', 'g') FROM 2)
        WHEN length(regexp_replace(COALESCE(u.phone, ''), '[^0-9]', '', 'g')) = 10
          THEN '20' || regexp_replace(COALESCE(u.phone, ''), '[^0-9]', '', 'g')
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
REVOKE ALL ON FUNCTION public.current_user_owns_request(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_owns_request(uuid) TO service_role;