/* Copyright (C) 2026 Gethro Omilda. SPDX-License-Identifier: AGPL-3.0-only. See LICENSE and NOTICE. */
/*
 * Settings page. Every control reads and writes through
 * window.SweetHymnsApp.prefs (see app.js), so changes apply instantly,
 * are remembered in this browser and, when signed in, sync to the account.
 */
(function () {
  const $ = (id) => document.getElementById(id);
  const App = window.SweetHymnsApp;
  const Acct = window.SweetHymnsAccount || { enabled: false };
  const P = App.prefs;
  const VERSION = "1.1 · November 2026";

  // ---------- tiny DOM helpers ----------
  function el(tag, attrs = {}, ...kids) {
    const n = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => {
      if (k === "class") n.className = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else if (v !== false && v !== null && v !== undefined) n.setAttribute(k, v === true ? "" : v);
    });
    kids.flat().forEach((k) => n.append(k instanceof Node ? k : document.createTextNode(String(k))));
    return n;
  }
  const refreshers = []; // functions that re-read their value (when a pref changes elsewhere)

  function row(label, hint, control) {
    return el("div", { class: "set-row" },
      el("div", { class: "set-label" }, el("span", {}, label), hint ? el("small", {}, hint) : ""),
      el("div", { class: "set-control" }, control));
  }

  function toggle(key, label) {
    const b = el("button", { class: "switch", role: "switch", "aria-label": label, type: "button" }, el("span"));
    const sync = () => b.setAttribute("aria-checked", !!P.get(key));
    b.onclick = () => { P.set(key, !P.get(key)); sync(); };
    refreshers.push(sync); sync();
    return b;
  }

  function segmented(key, options, label) {
    const g = el("div", { class: "seg", role: "radiogroup", "aria-label": label });
    const sync = () => g.querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", b.dataset.v === String(P.get(key))));
    options.forEach(([v, text]) => {
      g.append(el("button", { type: "button", role: "radio", "data-v": v, onclick: () => { P.set(key, v); sync(); } }, text));
    });
    refreshers.push(sync); sync();
    return g;
  }

  function slider(key, min, max, step, fmt, label) {
    const out = el("output");
    const input = el("input", { type: "range", min, max, step, "aria-label": label });
    const sync = () => { input.value = P.get(key); out.textContent = fmt(+input.value); };
    input.oninput = () => { out.textContent = fmt(+input.value); P.set(key, +input.value); };
    refreshers.push(sync); sync();
    return el("div", { class: "slider" }, input, out);
  }

  function swatches(key, options, label) {
    const g = el("div", { class: "swatches", role: "radiogroup", "aria-label": label });
    const sync = () => g.querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", b.dataset.v === P.get(key)));
    options.forEach(([v, name, color]) => {
      g.append(el("button", { type: "button", role: "radio", "data-v": v, title: name, "aria-label": name, style: `--sw:${color}`, onclick: () => { P.set(key, v); sync(); } }, el("span", {}, name)));
    });
    refreshers.push(sync); sync();
    return g;
  }

  // Word spacing is adjusted live on top of the music, so you can see the effect.
  function spacingButton() {
    const val = el("span", { class: "sync-state" });
    const sync = () => (val.textContent = P.get("spacing") + "%");
    refreshers.push(sync); sync();
    return el("div", { class: "slider" }, val,
      el("button", { class: "pill accent", type: "button", onclick: () => { closeSettings(); App.openTuner(); } }, "adjust on the music"));
  }

  // ---------- backgrounds gallery ----------
  const B = window.Backgrounds;
  function photo(i) { return B.get(i); }
  function thumbUrl(p) {
    return p.local || `https://images.unsplash.com/photo-${p.id}?auto=format&fit=crop&w=360&h=230&q=60`;
  }
  function photoCard(p, mode) {
    const saved = App.backgrounds.saved().includes(p.id);
    const current = App.backgrounds.currentId() === p.id && document.body.classList.contains("has-photo");
    return el("figure", { class: "ph" + (current ? " current" : "") },
      el("button", { class: "ph-img", type: "button", title: "Use as background", "aria-label": "Use this photo by " + p.name + " as the background", onclick: () => { App.backgrounds.use(p.id); renderPhotos(); } },
        el("img", { src: thumbUrl(p), alt: "", loading: "lazy" }),
        current ? el("span", { class: "ph-badge" }, "in use") : ""),
      el("figcaption", {},
        el("a", { href: p.profile, target: "_blank", rel: "noopener noreferrer" }, p.name),
        el("span", { class: "ph-actions" },
          mode === "saved"
            ? el("a", { class: "mini", href: p.download, target: "_blank", rel: "noopener noreferrer", title: "Download from Unsplash", "aria-label": "Download this photo" }, "↓")
            : "",
          el("button", {
            class: "mini" + (saved ? " on" : ""), type: "button",
            title: saved ? "Remove from saved" : "Save this photo",
            "aria-label": saved ? "Remove from saved photos" : "Save this photo",
            onclick: () => { App.backgrounds.toggleSaved(p.id); renderPhotos(); },
          }, saved ? (mode === "saved" ? "✕" : "★") : "☆"))));
  }

  function renderPhotos() {
    const savedIds = App.backgrounds.saved();
    const savedBox = $("savedPhotos");
    const allBox = $("allPhotos");
    if (!savedBox) return;
    savedBox.innerHTML = "";
    if (!savedIds.length) {
      savedBox.append(el("p", { class: "empty-note" }, "No saved photos yet. Tap ☆ on a photo below, or the bookmark in the top bar while a photo is showing."));
    } else {
      savedIds.forEach((id) => savedBox.append(photoCard(photo(B.indexOf(id)), "saved")));
    }
    allBox.innerHTML = "";
    for (let i = 0; i < B.count; i++) allBox.append(photoCard(photo(i), "all"));
  }

  // ---------- account ----------
  function renderAccount() {
    const box = $("acctSettings");
    if (!box) return;
    box.innerHTML = "";
    if (!Acct.enabled) {
      box.append(el("p", { class: "empty-note" }, "Accounts aren't switched on for this copy of Sweet Hymns. Everything is saved in this browser."));
    } else {
      const user = Acct.getUser && Acct.getUser();
      if (user) {
        box.append(row("Signed in", user.email || "", el("span", { class: "sync-state" }, "sync: " + (Acct.syncStatus() || "–"))));
        box.append(row("Sync now", "Saves this device's favorites and settings to your account.",
          el("button", { class: "pill", type: "button", onclick: async (e) => { e.target.disabled = true; await Acct.syncNow(); e.target.disabled = false; App.toast("Synced"); } }, "sync now")));
        box.append(row("Sign out", "This device keeps its copy of your settings.",
          el("button", { class: "pill", type: "button", onclick: () => Acct.signOut() }, "sign out")));
      } else {
        box.append(row("Not signed in", "Sign in to keep favorites and settings on every device.",
          el("button", { class: "pill accent", type: "button", onclick: () => { closeSettings(); setTimeout(() => Acct.open(), 60); } }, "sign in")));
      }
    }
    box.append(row("Download my data", "Favorites, saved photos and settings as a file.",
      el("button", { class: "pill", type: "button", onclick: downloadData }, "download")));
    if (Acct.enabled) {
      box.append(row("Delete my account", "Email us from the address you signed in with.",
        el("a", { class: "pill", href: "mailto:sweethymns.app@gmail.com?subject=" + encodeURIComponent("Please delete my Sweet Hymns account") }, "request deletion")));
    }
  }

  function downloadData() {
    const data = { app: "Sweet Hymns", exported: new Date().toISOString(), ...App.getSyncData() };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = el("a", { href: URL.createObjectURL(blob), download: "sweet-hymns-my-data.json" });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function resetAll() {
    if (!confirm("Reset all settings to their defaults? Your favorite hymns and saved photos are kept.")) return;
    Object.entries(P.defaults).forEach(([k, v]) => { if (k !== "welcomed") P.set(k, v); });
    refreshers.forEach((f) => f());
    App.toast("Settings reset");
  }

  // ---------- build the page ----------
  const sections = [
    ["appearance", "Appearance", () => [
      row("Theme", "", segmented("theme", [["system", "match device"], ["light", "light"], ["dark", "dark"]], "Theme")),
      row("Accent color", "Buttons, progress bar and the playing-note highlight.", swatches("accent", [
        ["green", "Meadow", "#1e9e62"], ["orange", "Rustic", "#b85a2a"], ["blue", "Sky", "#3a7fc2"], ["plum", "Plum", "#8a5aa6"],
      ], "Accent color")),
      row("Glass", "Lower is more see-through.", slider("glass", 40, 180, 5, (v) => v + "%", "Glass")),
      row("Interface text size", "Menus and controls (the music has its own size below).", slider("uiScale", 90, 125, 5, (v) => v + "%", "Interface text size")),
      row("Reduce motion", "Fewer animations and instant scrolling.", toggle("reduceMotion", "Reduce motion")),
      row("Performance", "Smooth turns off the frosted-glass blur, which is heavy on phones. Auto does this on phones and slower devices.",
        segmented("performance", [["auto", "auto"], ["smooth", "smooth"], ["full", "full effects"]], "Performance")),
    ]],
    ["backgrounds", "Backgrounds", () => [
      row("Photo background", "Landscape and nature photos from Unsplash.", toggle("bgOn", "Photo background")),
      row("Photo softness", "How much the photo is softened behind the panels.", slider("veil", 0, 220, 10, (v) => v + "%", "Photo softness")),
      row("Each visit shows", "If a photo takes over 10 seconds to load, Miroslav Hradel's field photo (built in) shows instead.",
        segmented("bgStart", [["random", "a random photo"], ["keep", "my last photo"]], "Photo on each visit")),
      row("Shuffle button goes through", "Saved photos only works once you've saved two or more.", segmented("shuffleFrom", [["all", "all photos"], ["saved", "my saved photos"]], "Shuffle source")),
      el("h4", { class: "set-sub" }, "My saved photos"),
      el("div", { class: "ph-grid", id: "savedPhotos" }),
      el("details", { class: "browse" },
        el("summary", {}, "Browse all photos"),
        el("div", { class: "ph-grid", id: "allPhotos" })),
    ]],
    ["sheet", "Sheet music", () => [
      row("Notes size", "Also: Ctrl + scroll on a computer, pinch on a phone.", slider("noteSize", 50, 200, 5, (v) => v + "%", "Notes size")),
      row("Word spacing", "Tighter fits more bars per line; words never overlap.", spacingButton()),
      row("Lyrics on multi-verse hymns", "You can still pick a verse on each hymn.", segmented("lyricsDefault", [["all", "all verses"], ["first", "first verse"]], "Lyrics")),
      row("Voice names on the score", "Soprano, Alto… at the start of each line.", toggle("showVoiceNames", "Voice names")),
      row("Playing-note highlight", "The colored bar that follows the music.", toggle("showCursor", "Highlight")),
      row("Auto-scroll", "Keep the line being played in view.", toggle("autoScroll", "Auto-scroll")),
      row("Keep the playing line", "", segmented("scrollPos", [["top", "in view"], ["third", "upper third"], ["center", "centered"]], "Scroll position")),
    ]],
    ["practice", "Practice & playback", () => [
      row("My voice", "Brought forward automatically on every hymn.", segmented("myVoice", [["", "none"], ["Soprano", "S"], ["Alto", "A"], ["Tenor", "T"], ["Bass", "B"]], "My voice")),
      row("Other voices in Focus mode", "How loud the other parts are while you focus on one.", slider("focusLevel", 0, 60, 2, (v) => v + "%", "Focus level")),
      row("Count-in", "One bar of clicks before playing.", toggle("countInDefault", "Count-in")),
      row("Play my starting note", "Hear your first note before the music begins.", toggle("startNote", "Starting note")),
      row("Sound", "", segmented("sound", [["choir", "choir ooh"], ["piano", "piano"], ["organ", "organ"]], "Sound")),
      row("Metronome", "A soft click on every beat while playing.", toggle("metronome", "Metronome")),
    ]],
    ["account", "Account", () => [el("div", { id: "acctSettings" })]],
    ["about", "About", () => [
      el("p", { class: "about-text" }, "Sweet Hymns is a free practice room for old church hymns. Public-domain hymns only; each hymn lists its sources. Background photos from Unsplash, credited to each photographer."),
      row("Version", "", el("span", {}, VERSION)),
      row("Keyboard shortcuts", "", el("button", { class: "pill", type: "button", onclick: () => { closeSettings(); App.openHelp(); } }, "show")),
      row("Privacy", "", el("a", { class: "pill", href: "privacy.html", target: "_blank", rel: "noopener" }, "read")),
      row("Support this free tool", "", el("a", { class: "pill", href: "https://ko-fi.com/arcadicus", target: "_blank", rel: "noopener noreferrer" }, "☕ ko-fi")),
      row("Reset settings", "Favorite hymns and saved photos are kept.", el("button", { class: "pill", type: "button", onclick: resetAll }, "reset")),
    ]],
  ];

  let built = false;
  function build() {
    const nav = $("settingsNav");
    const body = $("settingsBody");
    sections.forEach(([id, title, make]) => {
      nav.append(el("a", { href: "#set-" + id, "data-sec": id, onclick: (e) => { e.preventDefault(); $("set-" + id).scrollIntoView({ behavior: document.documentElement.classList.contains("reduce-motion") ? "auto" : "smooth", block: "start" }); } }, title));
      body.append(el("section", { class: "set-section", id: "set-" + id, "aria-labelledby": "set-h-" + id },
        el("h3", { id: "set-h-" + id }, title), make()));
    });
    // Highlight the section you're reading in the side menu.
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) nav.querySelectorAll("a").forEach((a) => a.classList.toggle("active", "set-" + a.dataset.sec === en.target.id));
      });
    }, { root: body, rootMargin: "0px 0px -70% 0px" });
    body.querySelectorAll(".set-section").forEach((s) => spy.observe(s));
    built = true;
  }

  function openSettings() {
    if (!built) build();
    refreshers.forEach((f) => f());
    renderPhotos();
    renderAccount();
    $("settingsView").hidden = false;
    document.body.classList.add("settings-open");
    $("settingsBtn").setAttribute("aria-expanded", "true");
    setTimeout(() => $("settingsClose").focus(), 30);
  }
  function closeSettings() {
    $("settingsView").hidden = true;
    document.body.classList.remove("settings-open");
    $("settingsBtn").setAttribute("aria-expanded", "false");
  }

  $("settingsBtn").onclick = openSettings;
  $("settingsClose").onclick = closeSettings;
  $("settingsView").addEventListener("click", (e) => { if (e.target === $("settingsView")) closeSettings(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("settingsView").hidden) closeSettings(); });

  // Keep the page in step when a setting changes elsewhere (top-bar buttons, account sync…).
  window.addEventListener("sweethymns:pref", (e) => {
    if ($("settingsView").hidden) return;
    refreshers.forEach((f) => f());
    if (["savedBgs", "bgOn"].includes(e.detail.k)) renderPhotos();
  });
  window.addEventListener("sweethymns:account", () => { if (!$("settingsView").hidden) renderAccount(); });
})();
