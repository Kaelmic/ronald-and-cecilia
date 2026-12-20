/* Public settings only. The anon / publishable key is the same one the public
   wedding site already ships; it is safe to expose and grants nothing by itself.
   NEVER put a service-role key, secret key or password in this file. */
window.ADMIN_CONFIG = {
  supabaseUrl: "https://pczeqibqrfxqkuryaktu.supabase.co",
  supabaseAnonKey: "sb_publishable_aBNdGDoh_HOefo_mNW6v_g_mrBiLggV",
  defaultSiteUrl: "https://ronaldandcecilia.primeridgestudios.com",
  couple: "Ronald & Cecilia",
  maxAllowance: 10,   // matches the database check in wedding_admin_* functions
  rsvpEditLimit: 3    // guests may change their RSVP three times after the first submission
};
