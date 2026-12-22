/* Copyright (C) 2026 Gethro Omilda. SPDX-License-Identifier: AGPL-3.0-only. See LICENSE and NOTICE. */
/*
 * Accounts (Supabase). Leave these empty and Sweet Hymns works without accounts:
 * everything is saved in the browser only and the sign-in button stays hidden.
 *
 * To turn accounts on, follow SETUP-ACCOUNTS.md and paste your project's
 * values here. Both are safe to publish: the "anon / publishable" key is
 * designed to be public, and the database rules (supabase/schema.sql) make
 * sure each person can only reach their own data.
 * NEVER paste the "service_role" / secret key here.
 */
window.SWEET_HYMNS_CONFIG = {
  supabaseUrl: "https://snzhhhsparkbeinlpmfb.supabase.co",
  supabaseAnonKey: "sb_publishable_7g2IkLNohhjrktBgJRUV8Q_Wod6NX0M",  // the "anon public" / "publishable" key
  providers: { google: true, facebook: false }, // Facebook in Phase 3
};
