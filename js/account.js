/* Copyright (C) 2026 Gethro Omilda. SPDX-License-Identifier: AGPL-3.0-only. See LICENSE and NOTICE. */
/*
 * Accounts & sync (Phase 1) using Supabase.
 *
 * - Hidden entirely until js/config.js has a Supabase URL + public key.
 * - Sign in with an emailed link (no password to remember) or with Google.
 * - On sign-in, this device's data and the account's data are MERGED
 *   (favorites/backgrounds combined; account settings win), then every change
 *   is saved to the account a moment later.
 * - The app itself never talks to Supabase: it only goes through
 *   window.SweetHymnsApp.getSyncData() / applySyncData().
 */
(function () {
  const cfg = window.SWEET_HYMNS_CONFIG || {};
  const $ = (id) => document.getElementById(id);

  // Merge rule: keep everything from both lists; the account's settings win,
  // except tempos, which combine per hymn (account wins on the same hymn).
  const union = (a, b) => [...new Set([...(a || []), ...(b || [])])];
  function merge(local, remote) {
    if (!remote) return local;
    const ls = local.settings || {};
    const rs = remote.settings || {};
    return {
      favorites: union(remote.favorites, local.favorites),
      saved_bgs: union(remote.saved_bgs, local.saved_bgs),
      settings: { ...ls, ...rs, tempos: { ...(ls.tempos || {}), ...(rs.tempos || {}) } },
    };
  }
  window.SweetHymnsAccount = { merge, enabled: !!(cfg.supabaseUrl && cfg.supabaseAnonKey) };

  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) return; // accounts not set up: stay invisible

  const SDK = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/dist/umd/supabase.min.js";
  const redirectTo = location.origin + location.pathname; // works on localhost and on GitHub Pages
  let sb = null;
  let user = null;
  let pulledFor = null; // user id whose data has been merged already
  let saveTimer = 0;

  // ---------- small helpers ----------
  function setStatus(text, kind = "") {
    const el = $("acctStatus");
    el.textContent = text;
    el.className = "acct-status " + kind;
  }
  function setSync(text) { $("acctSync").textContent = text; }

  // ---------- data ----------
  async function pull() {
    const { data, error } = await sb.from("user_data").select("favorites, saved_bgs, settings").eq("user_id", user.id).maybeSingle();
    if (error) throw error;
    const merged = merge(window.SweetHymnsApp.getSyncData(), data);
    window.SweetHymnsApp.applySyncData(merged);
    await push(); // store the merged result so every device agrees
  }

  async function push() {
    if (!user) return;
    setSync("saving…");
    const d = window.SweetHymnsApp.getSyncData();
    const { error } = await sb.from("user_data").upsert({
      user_id: user.id, favorites: d.favorites, saved_bgs: d.saved_bgs, settings: d.settings,
      updated_at: new Date().toISOString(),
    });
    setSync(error ? "couldn't save, will retry" : "synced ✓");
    if (error) { console.warn("Sync failed", error); schedulePush(5000); }
  }

  function schedulePush(ms = 900) {
    if (!user) return;
    clearTimeout(saveTimer);
    setSync("saving…");
    saveTimer = setTimeout(push, ms);
  }
  window.addEventListener("sweethymns:changed", () => schedulePush());
  window.addEventListener("online", () => schedulePush(300));

  // ---------- UI ----------
  function render() {
    $("acctBtn").hidden = false;
    $("acctBtn").classList.toggle("signed-in", !!user);
    $("acctBtn").title = user ? "Account: " + (user.email || "signed in") : "Sign in to sync";
    $("acctSignedOut").hidden = !!user;
    $("acctSignedIn").hidden = !user;
    $("googleBtn").hidden = !(cfg.providers && cfg.providers.google);
    $("acctOr").hidden = $("googleBtn").hidden;
    if (user) $("acctEmail").textContent = user.email || "your account";
  }

  function openPanel(open) {
    $("acctPanel").hidden = !open;
    $("acctBtn").setAttribute("aria-expanded", open);
    if (open && !user) setTimeout(() => $("acctEmailInput").focus(), 50);
  }
  $("acctBtn").onclick = (e) => { e.stopPropagation(); openPanel($("acctPanel").hidden); };
  $("acctPanel").addEventListener("click", (e) => e.stopPropagation());
  document.addEventListener("click", () => openPanel(false));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") openPanel(false); });

  $("acctForm").onsubmit = async (e) => {
    e.preventDefault();
    const email = $("acctEmailInput").value.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) return setStatus("Please enter a valid email address.", "error");
    $("acctSend").disabled = true;
    setStatus("Sending…");
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } });
    $("acctSend").disabled = false;
    if (error) setStatus(error.message, "error");
    else setStatus("Check your inbox and tap the link. You can close this tab.", "ok");
  };

  $("googleBtn").onclick = async () => {
    setStatus("Opening Google…");
    const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
    if (error) setStatus(error.message, "error");
  };

  async function signOut() {
    clearTimeout(saveTimer);
    await push(); // last save before leaving
    await sb.auth.signOut();
    // This device keeps its copy of favorites & settings.
  }
  $("signOutBtn").onclick = signOut;

  // For the Settings page (js/settings.js).
  let lastSync = "";
  const announce = () => window.dispatchEvent(new CustomEvent("sweethymns:account"));
  Object.assign(window.SweetHymnsAccount, {
    getUser: () => user,
    syncStatus: () => lastSync,
    syncNow: () => (user ? push() : Promise.resolve()),
    signOut: () => (user ? signOut() : Promise.resolve()),
    open: () => openPanel(true),
  });
  const _setSync = setSync;
  setSync = (text) => { _setSync(text); lastSync = text; announce(); };

  // ---------- start ----------
  const s = document.createElement("script");
  s.src = SDK;
  s.onerror = () => console.warn("Could not load the sign-in library (offline?)");
  s.onload = () => {
    sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
    sb.auth.onAuthStateChange((event, session) => {
      user = session ? session.user : null;
      render();
      announce();
      if (user && pulledFor !== user.id) {
        pulledFor = user.id;
        setSync("loading your data…");
        // Run outside the auth callback (recommended by Supabase).
        setTimeout(() => pull().catch((err) => { console.warn(err); setSync("offline, will sync later"); }), 0);
      }
      if (!user) { pulledFor = null; setSync(""); setStatus(""); }
    });
    render();
  };
  document.head.appendChild(s);
})();
