ALTER TABLE public.public_site_settings
  ADD COLUMN announcement text CHECK (char_length(announcement) <= 2000),
  ADD COLUMN daily_message text CHECK (char_length(daily_message) <= 1000),
  ADD COLUMN daily_reference text CHECK (char_length(daily_reference) <= 120);
