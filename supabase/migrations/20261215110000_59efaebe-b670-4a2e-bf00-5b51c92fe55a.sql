-- Required by handle_new_user() ON CONFLICT (auth_user_id).
CREATE UNIQUE INDEX profiles_auth_user_id_unique ON public.profiles (auth_user_id);
