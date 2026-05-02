-- Stores Expo push token (FCM on Android via Expo) for remote notifications.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS fcm_token text;

COMMENT ON COLUMN public.profiles.fcm_token IS 'Expo push token / device push token for remote notifications; updated by the client.';
