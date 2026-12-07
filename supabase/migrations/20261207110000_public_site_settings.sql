BEGIN;

CREATE TABLE public.public_site_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  facebook_livestream_url text CHECK (
    facebook_livestream_url IS NULL OR char_length(facebook_livestream_url) <= 2048
  )
);

ALTER TABLE public.public_site_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.public_site_settings FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.public_site_settings TO service_role;

COMMIT;
