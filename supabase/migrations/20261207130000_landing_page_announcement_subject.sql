ALTER TABLE public.public_site_settings
  ADD COLUMN announcement_subject text CHECK (char_length(announcement_subject) <= 160);
