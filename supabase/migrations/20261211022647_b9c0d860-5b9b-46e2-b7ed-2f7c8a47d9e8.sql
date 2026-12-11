REVOKE ALL ON FUNCTION public.current_user_owns_request(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_owns_request(uuid) TO service_role;