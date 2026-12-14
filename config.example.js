/* config.example.js — reference only.
   The real config.js is GENERATED at build time by scripts/build-config.mjs from environment
   variables (SUPABASE_URL, SUPABASE_ANON_KEY, APP_NAME). Never commit a filled-in config.js.

   The anon (publishable) key is safe to ship to browsers ONLY because every row is protected by
   Row Level Security (see supabase/schema.sql). NEVER put the service_role / secret key here. */
window.APP_CONFIG = Object.freeze({
  SUPABASE_URL: "https://YOUR-PROJECT-REF.supabase.co",
  SUPABASE_ANON_KEY: "YOUR-SUPABASE-ANON-KEY",
  APP_NAME: "My Budget",
  APP_VERSION: "dev"
});
