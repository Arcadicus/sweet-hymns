/* Copyright (C) 2026 Gethro Omilda. SPDX-License-Identifier: AGPL-3.0-only. See LICENSE and NOTICE. */
/* App wiring: library, score, voice mixer, transport. */
(function () {
  const $ = (id) => document.getElementById(id);
  const VOICE_COLORS = {
    Soprano: "var(--v-soprano)", Alto: "var(--v-alto)", Tenor: "var(--v-tenor)", Bass: "var(--v-bass)",
  };
  // ---------------- preferences (everything on the Settings page) ----------------
  // One default per setting. Each is saved as "sweethymns:<name>" and, when
  // signed in, synced to the account. applyPref() puts a value into effect.
  const PREF_DEFAULTS = {
    // Appearance
    theme: "system", accent: "green", glass: 100, uiScale: 100, reduceMotion: false,
    // Backgrounds
    bgOn: true, veil: 100, shuffleFrom: "all", bgStart: "random",
    performance: "auto", // "auto" (lighter effects on phones/slower devices), "smooth", or "full"
    // Sheet music
    noteSize: 100, spacing: 100, lyricsDefault: "all", showVoiceNames: true, showCursor: true,
    autoScroll: true, scrollPos: "top",
    // Practice & playback
    myVoice: "", focusLevel: 22, countInDefault: false, startNote: false, sound: "choir", metronome: false,
    // Layout & first visit
    wide: false, voicesOpen: true, welcomed: false,
  };
  let focusOthers = 0.22; // volume of the other voices in "Focus" mode (set from focusLevel)

  // Keys that follow a signed-in user to other devices (see js/account.js).
  const STORE_PREFIX = "sweethymns:"; // every saved setting is stored as "sweethymns:<name>"
  const SYNCED = ["favorites", "savedBgs", ...Object.keys(PREF_DEFAULTS)];
  const isSynced = (k) => SYNCED.includes(k) || k.startsWith("tempo:");
  let applyingRemote = false;

  const store = {
    get(k, d) { try { const v = localStorage.getItem(STORE_PREFIX + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) {
      try { localStorage.setItem(STORE_PREFIX + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ }
      // Tell the account code something worth syncing changed.
      if (isSynced(k) && !applyingRemote) window.dispatchEvent(new CustomEvent("sweethymns:changed"));
    },
  };

  const pref = (k) => store.get(k, PREF_DEFAULTS[k]);
  // Lite mode: no frosted-glass blur (heavy for phone graphics chips). "auto" turns
  // it on for touch screens and devices with few processor cores or little memory.
  function liteWanted(v) {
    if (v === "smooth") return true;
    if (v === "full") return false;
    const touch = window.matchMedia("(pointer: coarse)").matches;
    const weak = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
    return touch || weak;
  }
  function setPref(k, v) {
    store.set(k, v);
    applyPref(k, v);
  }
  // Put one preference into effect (called on start, from Settings, and when an account syncs).
  function applyPref(k, v) {
    const root = document.documentElement;
    switch (k) {
      case "theme":
        if (v === "light" || v === "dark") root.dataset.theme = v; else delete root.dataset.theme;
        rethemeScore();
        break;
      case "accent":
        if (v && v !== "green") root.dataset.accent = v; else delete root.dataset.accent;
        rethemeScore(); // the cursor uses the accent color
        break;
      case "glass": root.style.setProperty("--glass-m", v / 100); break;
      case "veil": root.style.setProperty("--veil-m", v / 100); break;
      case "uiScale": root.style.setProperty("--ui-zoom", v / 100); break;
      case "reduceMotion": root.classList.toggle("reduce-motion", !!v); break;
      case "showCursor": root.classList.toggle("no-cursor", !v); break;
      case "showVoiceNames":
        if (osmd && osmd.Sheet && song) { osmd.setOptions({ drawPartNames: !!v }); rethemeScore(); }
        break;
      case "focusLevel":
        focusOthers = v / 100;
        if (song && focusTrack !== null) { const f = focusTrack; focusTrack = null; toggleFocus(f); }
        break;
      case "countInDefault": player.countIn = !!v; $("countBtn").setAttribute("aria-pressed", !!v); break;
      case "sound": player.sound = v; break;
      case "metronome": player.metronome = !!v; break;
      case "startNote": case "myVoice": updateStartNote(); break;
      case "shuffleFrom": refreshBgSave(); break;
      case "performance": root.classList.toggle("lite", liteWanted(v)); break;
      case "noteSize": setNoteSize(v, false); break;
      case "spacing": relayoutSoon(); if ($("tunerSlider")) { $("tunerSlider").value = v; $("tunerOut").textContent = v + "%"; } break;
      case "bgOn": if (v !== document.body.classList.contains("has-photo")) setBackground(v); break;
      case "wide": if (v !== root.classList.contains("wide")) setWide(v); break;
      case "voicesOpen": setVoicesOpen(v); break;
      case "autoScroll": setAutoScroll(v); break;
    }
    window.dispatchEvent(new CustomEvent("sweethymns:pref", { detail: { k, v } }));
  }

  const player = new window.HymnPlayer();
  let osmd = null;
  let song = null; // { id, title, subtitle, credits, xml, ...parsed }
  let cursorStamps = []; // cursor positions in quarters
  let cursorIndex = 0;
  let focusTrack = null;
  let noteScale = 1; // "notes" slider: size of symbols/lyrics inside the score
  const hidden = new Set(); // instrument indexes hidden on the score

  // ---------------- library ----------------
  const library = window.HymnLibrary.list.map((h) => ({
    id: h.id, title: h.title, subtitle: h.subtitle, credits: h.credits, tags: h.tags,
    sources: h.sources || [], videos: h.videos || [], noScore: !!h.noScore,
    gambrel: !!h.gambrel, rights: h.rights || "public",
    // Built-in hymns are either written in hymns.js (converted to MusicXML here)
    // or shipped as ready-made MusicXML files in scores/ (loaded on demand).
    getXml: h.noScore ? null
      : h.scoreFile ? () => fetch(h.scoreFile).then((r) => { if (!r.ok) throw new Error("Couldn't load " + h.scoreFile); return r.text(); })
      : () => window.HymnLibrary.toMusicXML(h),
  }));
  let currentId = null;

  // ---------------- favorite hymns (♡) ----------------
  // Saved in this browser for now; later this list syncs to the user's account.
  let favorites = store.get("favorites", []);
  const isFav = (id) => favorites.includes(id);
  function toggleFav(id) {
    favorites = isFav(id) ? favorites.filter((f) => f !== id) : [...favorites, id];
    store.set("favorites", favorites);
    renderLibrary($("search").value);
    refreshFavBtn();
  }
  function refreshFavBtn() {
    const entry = library.find((s) => s.id === currentId);
    const btn = $("favBtn");
    btn.hidden = !entry || !!entry.imported; // imported files aren't stored, so can't be favorites
    const on = !!entry && isFav(entry.id);
    btn.setAttribute("aria-pressed", on);
    btn.title = on ? "Remove from favorites" : "Add to favorites";
    btn.setAttribute("aria-label", on ? "Remove this hymn from favorites" : "Add this hymn to favorites");
    $("shareBtn").hidden = btn.hidden; // imported files have no shareable link either
  }
  $("favBtn").onclick = () => currentId && toggleFav(currentId);

  function renderLibrary(filter = "") {
    const q = filter.trim().toLowerCase();
    const list = $("songList");
    list.innerHTML = "";
    const items = library.filter((s) =>
      !q || [s.title, s.subtitle, ...(s.tags || [])].join(" ").toLowerCase().includes(q));
    if (!items.length) {
      list.innerHTML = '<li class="empty">No hymns match.</li>';
      return;
    }
    const groups = [
      ["♡ Favorites", favorites.map((id) => items.find((s) => s.id === id)).filter(Boolean)],
      ["Practice now", items.filter((s) => !s.noScore && !s.gambrel)],
      ["Sung by the Gambrels", items.filter((s) => s.gambrel).sort((a, b) => a.noScore - b.noScore)], // playable first
      ["Needs a score", items.filter((s) => s.noScore && !s.gambrel)],
    ];
    groups.forEach(([heading, group]) => {
      if (!group.length) return;
      const h = document.createElement("li");
      h.className = "group";
      h.textContent = heading;
      list.appendChild(h);
      group.forEach((s) => addItem(s));
    });
    function addItem(s) {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.innerHTML = `<span class="t"></span><span class="s"></span>`;
      b.querySelector(".t").textContent = s.title;
      b.querySelector(".s").textContent = s.subtitle || "";
      if (s.noScore) b.classList.add(s.rights === "public" ? "pending" : "locked");
      if (currentId === s.id) b.setAttribute("aria-current", "true");
      b.onclick = () => {
        openSong(s);
        setSidebar(false);
      };
      li.className = "song-row";
      li.appendChild(b);
      if (!s.imported) {
        const h = document.createElement("button");
        h.className = "heart small";
        h.setAttribute("aria-pressed", isFav(s.id));
        h.setAttribute("aria-label", (isFav(s.id) ? "Remove " : "Add ") + s.title + (isFav(s.id) ? " from favorites" : " to favorites"));
        h.title = isFav(s.id) ? "Remove from favorites" : "Add to favorites";
        h.innerHTML = $("favBtn").innerHTML;
        h.onclick = (e) => { e.stopPropagation(); toggleFav(s.id); };
        li.appendChild(h);
      }
      list.appendChild(li);
    }
  }

  function linkList(el, heading, links) {
    if (!links || !links.length) return;
    const row = document.createElement("div");
    row.className = "link-row";
    const h = document.createElement("span");
    h.className = "link-head";
    h.textContent = heading;
    row.appendChild(h);
    links.forEach((l) => {
      const a = document.createElement("a");
      a.href = l.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = l.label;
      row.appendChild(a);
    });
    el.appendChild(row);
  }

  function renderSongHead(entry) {
    currentId = entry.id;
    refreshFavBtn();
    $("songTitle").textContent = entry.title;
    $("songSubtitle").textContent = entry.subtitle || "";
    const credits = $("songCredits");
    credits.innerHTML = "";
    (entry.credits || []).forEach((c) => {
      const li = document.createElement("li");
      li.textContent = c;
      credits.appendChild(li);
    });
    const links = $("songLinks");
    links.innerHTML = "";
    linkList(links, "sources", entry.sources);
    linkList(links, "hear it sung", entry.videos);
    document.title = entry.title + " · Sweet Hymns";
  }

  // A hymn we list (with sources and videos) but have no built-in score for yet.
  function showNoScore(entry) {
    player.stop();
    song = null;
    currentId = entry.id;
    focusTrack = null;
    openLabel = null;
    document.body.classList.add("no-score");
    renderSongHead(entry);
    $("nowPlaying").textContent = "[needs a score]";
    $("voices").innerHTML = "";
    $("labelLayer").innerHTML = "";
    if (osmd) { try { osmd.clear(); } catch (e) { /* nothing drawn yet */ } }
    cursorStamps = [];
    const status = $("scoreStatus");
    status.className = "score-status empty-state";
    const gam = entry.gambrel ? "<p>Watch the Gambrels sing it with the first “hear it sung” link above.</p>" : "";
    if (entry.rights === "public") {
      status.innerHTML = `
        <div class="es-title">No built-in score yet</div>
        <p>This hymn is public domain, so free sheet music exists. Grab a <b>MusicXML</b> file from a source above
        (Open Hymnal or Hymnary.org), then open it here to practice every voice.</p>${gam}
        <button class="pill" id="esOpen">open a MusicXML file</button>`;
    } else {
      status.innerHTML = `
        <div class="es-title">${entry.rights === "copyrighted" ? "Still under copyright" : "Copyright status unclear"}</div>
        <p>So Sweet Hymns can't include its sheet music. If you buy or own a licensed score as MusicXML,
        you can still open it here for your own practice.</p>${gam}
        <button class="pill" id="esOpen">open a MusicXML file</button>`;
    }
    $("esOpen").onclick = () => $("fileInput").click();
    store.set("last", entry.id);
    setHash(entry);
    $("versePick").hidden = true;
    renderLibrary($("search").value);
  }

  // ---------------- score ----------------
  function ensureOSMD() {
    if (osmd) return osmd;
    if (!window.opensheetmusicdisplay) throw new Error("The sheet-music library could not load. Check your internet connection and reload.");
    osmd = new window.opensheetmusicdisplay.OpenSheetMusicDisplay($("score"), {
      autoResize: false, // we redraw ourselves, only when the WIDTH changes (phone address bars change the height while scrolling)
      backend: "svg",
      drawTitle: false,
      drawComposer: false,
      drawLyricist: false,
      drawPartNames: pref("showVoiceNames"),
      followCursor: false, // we do our own smooth auto-scroll (see autoScroll)
      cursorsOptions: [{ type: 0, color: "#1e9e62", alpha: 0.3, follow: false }],
    });
    // Give sung syllables room so words don't run together.
    const rules = osmd.EngravingRules;
    if (rules) {
      rules.HorizontalBetweenLyricsDistance = 0.55;
      rules.LyricsXPaddingFactorForLongLyrics = 1.12;
      rules.LyricOverlapAllowedIntoNextMeasure = false;
      // Same narrow, thin sans-serif as the rest of the app: more bars fit per line.
      rules.DefaultFontFamily = "Barlow Semi Condensed";
      rules.LyricsHeight = 1.9;
    }
    return osmd;
  }

  // ---------------- smart word spacing ----------------
  // Draw the score, then check every pair of neighbouring sung words. If any touch,
  // raise the minimum gap between words and redraw, until nothing touches. Only bars
  // with crowded words get wider; the rest keep the tight spacing you chose.
  const LYRIC_GAP = 0.55; // starting minimum gap between words (score units)
  function lyricCollisions() {
    const texts = [...document.querySelectorAll("#score svg text")];
    // Sung words are the most common text size and never italic; labels, bar
    // numbers and directions like "Refrain" differ, so they're left out.
    const sizes = new Map();
    texts.forEach((t) => { const f = t.getAttribute("font-size"); sizes.set(f, (sizes.get(f) || 0) + 1); });
    const lyricSize = [...sizes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const rows = new Map();
    texts.forEach((el) => {
      const s = el.textContent.trim();
      if (el.getAttribute("font-size") !== lyricSize || el.getAttribute("font-style") === "italic") return;
      if (!s || /^[-–—_]+$/.test(s) || /^\d+$/.test(s)) return;
      const r = el.getBoundingClientRect();
      if (!r.width) return;
      const k = Math.round(r.top / 2); // words on the same lyric line share a top edge
      if (!rows.has(k)) rows.set(k, []);
      rows.get(k).push(r);
    });
    let hits = 0;
    rows.forEach((row) => {
      row.sort((a, b) => a.left - b.left);
      // Words must keep at least a small visible gap (3px), not just avoid touching.
      for (let i = 1; i < row.length; i++) if (row[i].left < row[i - 1].right + 3) hits++;
    });
    return hits;
  }
  let effectiveSpacing = 100; // the spacing actually used after the no-overlap check
  function renderSettled() {
    const rules = osmd.EngravingRules;
    rules.HorizontalBetweenLyricsDistance = LYRIC_GAP;
    osmd.render();
    let eased = 0;
    for (let i = 0; i < 8 && lyricCollisions() > 0; i++) {
      if (rules.HorizontalBetweenLyricsDistance < 1.2) {
        rules.HorizontalBetweenLyricsDistance += 0.35;  // first: more room only where words crowd
      } else {
        rules.VoiceSpacingMultiplierVexflow *= 1.06;    // then: ease the overall spacing a little
        rules.VoiceSpacingAddendVexflow *= 1.06;
        eased++;
      }
      osmd.render();
    }
    effectiveSpacing = Math.round((rules.VoiceSpacingMultiplierVexflow / 0.85) * 100);
    const chosen = pref("spacing");
    $("tunerHint").textContent = eased && effectiveSpacing > chosen
      ? `This hymn's words need at least ${effectiveSpacing}% here, so that's what's shown.`
      : "";
  }

  // On wide screens, leave a gutter left of the voice names so their
  // icon toolbars can sit beside them. Returns true if anything changed.
  function isDark() {
    const t = document.documentElement.dataset.theme;
    if (t) return t === "dark";
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  }

  // Ink colors for the sheet music, read from the CSS tokens.
  function applyScoreColors() {
    const css = getComputedStyle(document.documentElement);
    const ink = css.getPropertyValue("--score-ink").trim() || "#1c1c1c";
    const cursor = css.getPropertyValue("--cursor").trim() || "#1e9e62";
    const o = {
      defaultColorMusic: ink, defaultColorNotehead: ink, defaultColorStem: ink, defaultColorRest: ink,
      defaultColorLabel: ink, defaultColorTitle: ink,
    };
    osmd.setOptions(o);
    const opts = osmd.cursor && osmd.cursor.CursorOptions;
    if (opts) { opts.color = cursor; opts.alpha = 1; }
  }

  function rethemeScore() {
    if (!osmd || !osmd.Sheet || !song) return;
    applyScoreColors();
    renderSettled();
    osmd.cursor.show();
    collectCursorStamps();
    syncCursor(player.position());
  }
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", rethemeScore);

  // Light / dark switch (overrides the system setting once used).
  $("themeToggle").onclick = () => setPref("theme", isDark() ? "light" : "dark");

  // Full-width music on big screens.
  function setWide(on) {
    document.documentElement.classList.toggle("wide", on);
    $("widthToggle").setAttribute("aria-pressed", on);
    store.set("wide", on);
    window.dispatchEvent(new Event("resize")); // let the score re-flow to the new width
  }
  $("widthToggle").onclick = () => setWide(!document.documentElement.classList.contains("wide"));
  $("widthToggle").setAttribute("aria-pressed", document.documentElement.classList.contains("wide"));

  function applyLayoutRules() {
    const w = $("score").clientWidth;
    const zoom = Math.round((w < 600 ? 0.72 : 1) * noteScale * 100) / 100;
    const margin = 3; // small left margin (score units, ~10px each); voice toolbars float outside the panel
    const rules = osmd.EngravingRules;
    // Word spacing (Settings → Sheet music): tightens the space between NOTES. The
    // sung words keep a fixed minimum gap (HorizontalBetweenLyricsDistance), so a bar
    // whose words would collide stops shrinking there while roomier bars keep tightening.
    const sp = pref("spacing") / 100;
    const mult = Math.round(0.85 * sp * 1000) / 1000;   // library defaults: 0.85 and 3.0
    const addend = Math.round(3.0 * sp * 1000) / 1000;
    const changed = osmd.zoom !== zoom || rules.PageLeftMargin !== margin ||
      rules.VoiceSpacingMultiplierVexflow !== mult || rules.VoiceSpacingAddendVexflow !== addend;
    osmd.zoom = zoom;
    rules.PageLeftMargin = margin;
    rules.VoiceSpacingMultiplierVexflow = mult;
    rules.VoiceSpacingAddendVexflow = addend;
    return changed;
  }

  let resizeTimer = 0;
  let lastLayoutW = window.innerWidth;
  window.addEventListener("resize", () => {
    if (window.innerWidth === lastLayoutW) return; // height-only change (phone address bar): nothing to redraw
    lastLayoutW = window.innerWidth;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!osmd || !osmd.Sheet || !song) return;
      // Redraw if the size settings changed or the drawing no longer fits the screen
      // (e.g. a phone was rotated or a window resized a lot).
      const svg = document.querySelector("#score svg");
      const misfit = svg && Math.abs(parseFloat(svg.getAttribute("width")) - $("score").clientWidth) > 40;
      if (applyLayoutRules() || misfit) {
        renderSettled();
        osmd.cursor.show();
        collectCursorStamps();
        syncCursor(player.position());
      }
    }, 150);
  });

  // Walk the cursor through the whole piece once, recording for every stop:
  // its time (in quarter notes) and where it sits on screen (relative to the
  // score), so we can map clicks -> time and time -> scroll position.
  function collectCursorStamps() {
    const c = osmd.cursor;
    c.reset();
    const stamps = [];
    const geo = [];
    const base = $("score").getBoundingClientRect();
    let guard = 0;
    while (!c.Iterator.EndReached && guard++ < 20000) {
      stamps.push(c.Iterator.currentTimeStamp.RealValue * 4);
      const el = c.cursorElement;
      const r = el && el.getBoundingClientRect();
      geo.push(r && r.height ? { x: r.left - base.left + r.width / 2, y: r.top - base.top, h: r.height } : null);
      c.next();
    }
    c.reset();
    cursorStamps = stamps;
    cursorGeo = geo;
    cursorIndex = 0;
    lastScrolledLine = -1;
    buildBarGeo();
    drawLoopRange();
  }
  let cursorGeo = [];
  let barGeo = []; // per bar: { y, h, left, right } on screen, relative to the score

  // Where each bar sits: from the note positions inside it; edges halfway to the neighbours.
  function buildBarGeo() {
    barGeo = [];
    if (!song) return;
    cursorGeo.forEach((g, i) => {
      if (!g) return;
      const m = measureAt(cursorStamps[i]);
      const b = barGeo[m] || (barGeo[m] = { y: g.y, h: g.h, minX: g.x, maxX: g.x });
      b.minX = Math.min(b.minX, g.x);
      b.maxX = Math.max(b.maxX, g.x);
    });
    for (let m = 0; m < barGeo.length; m++) {
      const b = barGeo[m];
      if (!b) continue;
      const prev = barGeo[m - 1], next = barGeo[m + 1];
      b.left = prev && prev.y === b.y ? (prev.maxX + b.minX) / 2 : b.minX - 26;
      b.right = next && next.y === b.y ? (b.maxX + next.minX) / 2 : b.maxX + 26;
    }
  }

  function barAtPoint(cx, cy) {
    let best = -1, bestDist = Infinity;
    barGeo.forEach((b, m) => {
      if (!b || cy < b.y - 16 || cy > b.y + b.h + 16) return;
      const d = cx < b.left ? b.left - cx : cx > b.right ? cx - b.right : 0;
      if (d < bestDist) { bestDist = d; best = m; }
    });
    return best;
  }

  // Shade bars a..b (0-based) on the score, merging neighbours on the same line.
  function shadeBars(a, b, cls) {
    const layer = $("loopLayer");
    layer.querySelectorAll("." + cls).forEach((n) => n.remove());
    if (a < 0 || b < 0) return;
    const base = $("score").getBoundingClientRect();
    const lb = layer.getBoundingClientRect();
    const dx = base.left - lb.left, dy = base.top - lb.top;
    let run = null;
    const flush = () => {
      if (!run) return;
      const d = document.createElement("div");
      d.className = cls;
      d.style.cssText = `left:${run.left + dx}px;top:${run.y + dy - 6}px;width:${run.right - run.left}px;height:${run.h + 12}px`;
      layer.appendChild(d);
      run = null;
    };
    for (let m = Math.min(a, b); m <= Math.max(a, b); m++) {
      const g = barGeo[m];
      if (!g) continue;
      if (run && run.y === g.y) run.right = g.right;
      else { flush(); run = { y: g.y, h: g.h, left: g.left, right: g.right }; }
    }
    flush();
  }

  function drawLoopRange() {
    const on = song && $("loopBtn").getAttribute("aria-pressed") === "true";
    if (!on) return shadeBars(-1, -1, "loop-range");
    shadeBars(+$("loopFrom").value - 1, +$("loopTo").value - 1, "loop-range");
  }

  // Drag across bars to loop them. Mouse/pen: just drag. Touch: press and hold, then drag
  // (a quick swipe still scrolls the page as usual).
  let sel = null;            // { startBar, endBar, x, y, active, timer, pointerId }
  let suppressClick = false;
  function selPoint(e) {
    const base = $("score").getBoundingClientRect();
    return { cx: e.clientX - base.left, cy: e.clientY - base.top };
  }
  $("score").addEventListener("pointerdown", (e) => {
    if (!song || !barGeo.length || e.button !== 0) return;
    const { cx, cy } = selPoint(e);
    const bar = barAtPoint(cx, cy);
    if (bar < 0) return;
    sel = { startBar: bar, endBar: bar, x: e.clientX, y: e.clientY, active: false, pointerId: e.pointerId, touch: e.pointerType === "touch" };
    if (sel.touch) {
      sel.timer = setTimeout(() => {
        if (!sel) return;
        sel.active = true;
        shadeBars(sel.startBar, sel.endBar, "loop-select");
        if (navigator.vibrate) navigator.vibrate(12);
      }, 380);
    }
  });
  $("score").addEventListener("pointermove", (e) => {
    if (!sel || e.pointerId !== sel.pointerId) return;
    const moved = Math.hypot(e.clientX - sel.x, e.clientY - sel.y);
    if (!sel.active) {
      if (sel.touch) { if (moved > 10) { clearTimeout(sel.timer); sel = null; } return; } // it's a scroll
      if (moved < 8) return;
      sel.active = true;
      try { $("score").setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    const { cx, cy } = selPoint(e);
    const bar = barAtPoint(cx, cy);
    if (bar >= 0) sel.endBar = bar;
    shadeBars(sel.startBar, sel.endBar, "loop-select");
  });
  const endSel = () => {
    if (!sel) return;
    clearTimeout(sel.timer);
    if (sel.active) {
      shadeBars(-1, -1, "loop-select");
      setLoopBars(Math.min(sel.startBar, sel.endBar) + 1, Math.max(sel.startBar, sel.endBar) + 1);
      suppressClick = true;
      setTimeout(() => (suppressClick = false), 0);
    }
    sel = null;
  };
  $("score").addEventListener("pointerup", endSel);
  $("score").addEventListener("pointercancel", () => { if (sel) { clearTimeout(sel.timer); shadeBars(-1, -1, "loop-select"); sel = null; } });
  // While a touch selection is active, stop the page from scrolling.
  $("score").addEventListener("touchmove", (e) => { if (sel && sel.active) e.preventDefault(); }, { passive: false });

  function setLoopBars(from, to) {
    $("loopFrom").value = from;
    $("loopTo").value = to;
    $("loopBtn").setAttribute("aria-pressed", "true");
    updateLoop();
    if (!player.playing) player.seek(barStart(from));
    toast(from === to ? `Looping bar ${from}` : `Looping bars ${from}–${to}`);
  }

  // ---------------- click on the music to jump there ----------------
  $("score").addEventListener("click", (e) => {
    if (!song || !cursorGeo.length || suppressClick) return;
    if (window.getSelection && String(window.getSelection())) return; // user was selecting text
    const base = $("score").getBoundingClientRect();
    const cx = e.clientX - base.left;
    const cy = e.clientY - base.top;
    // Stops on the line (system) that was clicked…
    const onLine = [];
    cursorGeo.forEach((g, i) => { if (g && cy >= g.y - 14 && cy <= g.y + g.h + 14) onLine.push(i); });
    if (!onLine.length) return;
    // …then the note at or just left of the click (or the first one on the line).
    let pick = onLine[0];
    onLine.forEach((i) => { if (cursorGeo[i].x - 12 <= cx) pick = i; });
    player.seek(cursorStamps[pick]);
    syncCursor(cursorStamps[pick]);
  });

  // ---------------- auto-scroll ----------------
  // While playing, keep the line being sung comfortably in view.
  let autoScroll = store.get("autoScroll", true);
  let lastScrolledLine = -1;
  function setAutoScroll(on) {
    autoScroll = on;
    $("scrollBtn").setAttribute("aria-pressed", on);
    store.set("autoScroll", on);
  }
  $("scrollBtn").onclick = () => setAutoScroll(!autoScroll);
  setAutoScroll(autoScroll);

  function followMusic() {
    if (!autoScroll || !player.playing) return;
    const g = cursorGeo[cursorIndex];
    if (!g || g.y === lastScrolledLine) return;
    lastScrolledLine = g.y;
    const base = $("score").getBoundingClientRect();
    const lineTop = base.top + g.y;                    // on screen, right now
    const lineBottom = lineTop + g.h;
    const topLimit = $("topbar").getBoundingClientRect().bottom + 12;
    const bottomLimit = $("transport").getBoundingClientRect().top - 12;
    const behavior = pref("reduceMotion") ? "auto" : "smooth";
    const where = pref("scrollPos"); // "top" (only when needed), "third", or "center"
    if (where === "top") {
      if (lineTop < topLimit || lineBottom > bottomLimit) {
        window.scrollTo({ top: window.scrollY + (lineTop - topLimit - 8), behavior });
      }
    } else {
      // Keep the current line at a fixed spot between the top bar and the play bar.
      const frac = where === "center" ? 0.5 : 0.33;
      const target = topLimit + (bottomLimit - topLimit) * frac - g.h / 2;
      window.scrollTo({ top: Math.max(0, window.scrollY + (lineTop - target)), behavior });
    }
  }

  function syncCursor(pos) {
    if (!osmd || !cursorStamps.length) return;
    // Last cursor stop at or before the current position.
    let lo = 0, hi = cursorStamps.length - 1, target = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (cursorStamps[mid] <= pos + 1e-4) { target = mid; lo = mid + 1; } else hi = mid - 1;
    }
    if (target === cursorIndex) return;
    if (target < cursorIndex) { osmd.cursor.reset(); cursorIndex = 0; }
    while (cursorIndex < target) { osmd.cursor.next(); cursorIndex++; }
  }

  async function renderScore() {
    const status = $("scoreStatus");
    status.className = "score-status";
    status.textContent = "Drawing the score…";
    try {
      ensureOSMD();
      await osmd.load(song.displayXml || song.xml); // displayXml = only the chosen verse's words
      applyLayoutRules();
      applyScoreColors();
      hidden.clear();
      renderSettled();
      osmd.cursor.show();
      collectCursorStamps();
      syncCursor(player.position());
      status.textContent = "";
    } catch (e) {
      console.error(e);
      status.className = "score-status error";
      status.textContent = e.message || "Could not draw this score.";
    }
  }

  // ---------------- verse picker ----------------
  // Hymnals print every verse under the same notes. Find the verse lines in the
  // MusicXML; lines that never share a bar with another (a chorus or refrain
  // written once) are always kept, whichever verse is chosen.
  function analyzeVerses(xml) {
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    const bars = new Map(); // lyric line number -> set of bar indexes it appears in
    doc.querySelectorAll("part").forEach((part) => {
      Array.from(part.querySelectorAll(":scope > measure")).forEach((m, mi) => {
        m.querySelectorAll("lyric").forEach((l) => {
          const n = l.getAttribute("number") || "1";
          if (!bars.has(n)) bars.set(n, new Set());
          bars.get(n).add(mi);
        });
      });
    });
    const nums = [...bars.keys()];
    // Verses run under the same bars. Find the biggest group of lines whose bars
    // (nearly) match; everything else (chorus, echoes, footnotes) is always shown.
    const similar = (a, b) => {
      const A = bars.get(a), B = bars.get(b);
      let both = 0; A.forEach((x) => { if (B.has(x)) both++; });
      return both / (A.size + B.size - both) >= 0.8; // 80% the same bars
    };
    let verses = [];
    nums.forEach((n) => {
      const group = nums.filter((o) => similar(n, o));
      if (group.length > verses.length) verses = group;
    });
    if (verses.length < 2) verses = [];
    const always = nums.filter((n) => !verses.includes(n));
    const order = (s) => { const d = String(s).match(/\d+(?!.*\d)/); return d ? +d[0] : 0; };
    verses.sort((a, b) => order(a) - order(b) || String(a).localeCompare(String(b)));
    return { verses, always };
  }

  function filterVerse(xml, keep) {
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    doc.querySelectorAll("lyric").forEach((l) => {
      if (!keep.has(l.getAttribute("number") || "1")) l.remove();
    });
    return new XMLSerializer().serializeToString(doc);
  }

  function chosenVerse() {
    const saved = store.get("verse:" + song.id, null);
    if (saved !== null) return saved;
    return pref("lyricsDefault") === "first" && song.verseInfo.verses.length ? song.verseInfo.verses[0] : "all";
  }

  function prepareVerses() {
    song.verseInfo = analyzeVerses(song.xml);
    const { verses, always } = song.verseInfo;
    const pick = $("verseSelect");
    $("versePick").hidden = verses.length < 2;
    pick.innerHTML = "";
    if (verses.length < 2) { song.displayXml = null; return; }
    const add = (value, label) => { const o = document.createElement("option"); o.value = value; o.textContent = label; pick.appendChild(o); };
    add("all", "All verses");
    verses.forEach((n, i) => add(n, "Verse " + (i + 1)));
    let v = chosenVerse();
    if (v !== "all" && !verses.includes(v)) v = "all";
    pick.value = v;
    song.displayXml = v === "all" ? null : filterVerse(song.xml, new Set([v, ...always]));
  }

  $("verseSelect").onchange = (e) => {
    if (!song) return;
    store.set("verse:" + song.id, e.target.value);
    prepareVerses();
    renderScore();
  };

  function setStaffVisible(instrumentIndex, visible) {
    if (!osmd || !osmd.Sheet) return;
    const inst = osmd.Sheet.Instruments[instrumentIndex];
    if (!inst) return;
    // Keep at least one staff on screen.
    const visibleCount = osmd.Sheet.Instruments.filter((i) => i.Visible).length;
    if (!visible && visibleCount <= 1) return false;
    inst.Visible = visible;
    if (visible) hidden.delete(instrumentIndex); else hidden.add(instrumentIndex);
    renderSettled();
    osmd.cursor.show();
    collectCursorStamps();
    syncCursor(player.position());
    return true;
  }

  // ---------------- clickable voice names on the score ----------------
  // The score library draws "Soprano", "Alto"… (and "S", "A"… on later lines)
  // as SVG text. We lay invisible buttons over them; clicking one opens a
  // small icon toolbar next to it. Redone every time the score redraws.
  let openLabel = null; // { partIndex, n } -> which label instance has its toolbar open
  let labelRaf = 0;

  function trackColor(t) { return VOICE_COLORS[t.name] || "var(--v-other)"; }

  function findLabelTexts() {
    const score = $("score");
    const leftLimit = score.getBoundingClientRect().left + score.clientWidth * 0.25;
    const byText = new Map(); // label text -> partIndex
    song.tracks.forEach((t) => {
      if (t.partName) byText.set(t.partName.trim(), t.partIndex);
      if (t.partAbbr) byText.set(t.partAbbr.trim(), t.partIndex);
    });
    const counts = {};
    const found = [];
    score.querySelectorAll("svg text").forEach((el) => {
      const s = el.textContent.trim();
      if (!byText.has(s)) return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.left > leftLimit) return; // lyrics etc. sit right of the staff
      const partIndex = byText.get(s);
      counts[partIndex] = (counts[partIndex] || 0) + 1;
      found.push({ el, partIndex, n: counts[partIndex], rect: r });
    });
    return found;
  }

  function decorateLabels() {
    const layer = $("labelLayer");
    layer.innerHTML = "";
    if (!song || !osmd) return;
    const base = layer.getBoundingClientRect();
    findLabelTexts().forEach(({ el, partIndex, n, rect }) => {
      const tracks = orderedTracks().filter((t) => t.partIndex === partIndex);
      if (!tracks.length) return;
      const x = rect.left - base.left;
      const y = rect.top - base.top;

      const btn = document.createElement("button");
      btn.className = "score-label";
      btn.style.cssText = `left:${x - 4}px;top:${y - 2}px;width:${rect.width + 8}px;height:${rect.height + 4}px;`;
      btn.style.setProperty("--c", trackColor(tracks[0]));
      btn.setAttribute("aria-label", `${tracks.map((t) => t.name).join(" and ")} options`);
      btn.dataset.part = partIndex;
      const isOpen = openLabel && openLabel.partIndex === partIndex && openLabel.n === n;
      btn.setAttribute("aria-expanded", !!isOpen);
      btn.onclick = (e) => {
        e.stopPropagation();
        openLabel = isOpen ? null : { partIndex, n };
        decorateLabels();
      };
      btn._svgText = el;
      layer.appendChild(btn);

      if (isOpen) layer.appendChild(buildToolbar(tracks, x, y, rect));
    });
    refreshLabelTools();
  }

  const ICONS = { focus: "🔍", isolate: "🎯", solo: "🎧", mute: "🔇", volume: "🔊", eye: "👁" };

  function buildToolbar(tracks, x, y, rect) {
    const bar = document.createElement("div");
    bar.className = "label-tools";
    bar.addEventListener("click", (e) => e.stopPropagation());
    tracks.forEach((t) => {
      const row = document.createElement("div");
      row.className = "tool-row";
      row.style.setProperty("--c", trackColor(t));
      row.dataset.track = t.id;
      row.innerHTML = `
        ${tracks.length > 1 ? `<span class="tool-name"></span>` : ""}
        <button class="tool" data-act="focus" title="Focus: this voice loud, others soft" aria-label="Focus ${t.name}">${ICONS.focus}</button>
        <button class="tool" data-act="isolate" title="Isolate: only this voice, other staves hidden" aria-label="Isolate ${t.name}">${ICONS.isolate}</button>
        <button class="tool" data-act="solo" title="Solo: only this voice" aria-label="Solo ${t.name}">${ICONS.solo}</button>
        <button class="tool" data-act="mute" title="Mute this voice" aria-label="Mute ${t.name}">${ICONS.mute}</button>
        <span class="vol-wrap">
          <button class="tool" data-act="volume" title="Volume" aria-label="${t.name} volume" aria-expanded="false">${ICONS.volume}</button>
          <span class="vol-pop" hidden>
            <input type="range" min="0" max="100" aria-label="${t.name} volume">
            <output></output>
          </span>
        </span>`;
      const nm = row.querySelector(".tool-name");
      if (nm) nm.textContent = t.name;
      row.querySelector('[data-act="focus"]').onclick = () => toggleFocus(t.id);
      row.querySelector('[data-act="isolate"]').onclick = () => toggleIsolate(t.id);
      row.querySelector('[data-act="solo"]').onclick = () => toggleSolo(t.id);
      row.querySelector('[data-act="mute"]').onclick = () => toggleMute(t.id);
      const volBtn = row.querySelector('[data-act="volume"]');
      const pop = row.querySelector(".vol-pop");
      volBtn.onclick = () => {
        const show = pop.hidden;
        bar.querySelectorAll(".vol-pop").forEach((p) => (p.hidden = true));
        bar.querySelectorAll('[data-act="volume"]').forEach((b) => b.setAttribute("aria-expanded", "false"));
        pop.hidden = !show;
        volBtn.setAttribute("aria-expanded", show);
      };
      pop.querySelector("input").oninput = (e) => setVolume(t.id, e.target.value / 100);
      bar.appendChild(row);
    });

    // Place it left of the name, even outside the panel, when the screen has
    // room there; otherwise just above the name.
    const layerW = $("labelLayer").clientWidth;
    const estW = 5 * 34 + 14 + (tracks.length > 1 ? 70 : 0);
    const estH = tracks.length * 36 + 8;
    if (rect.left - estW - 8 >= 4) {
      bar.style.left = `${x - estW - 8}px`;
      bar.style.top = `${y + rect.height / 2 - estH / 2}px`;
    } else {
      bar.style.left = `${Math.max(4, Math.min(x - 4, layerW - estW - 4))}px`;
      bar.style.top = `${Math.max(4, y - estH - 6)}px`;
    }
    return bar;
  }

  function refreshLabelTools() {
    if (!song) return;
    const anySolo = player.trackState.some((s) => s.solo);
    document.querySelectorAll(".score-label").forEach((btn) => {
      const tracks = song.tracks.filter((t) => t.partIndex === +btn.dataset.part);
      const silent = tracks.every((t) => player.effectiveGain(t.id) === 0);
      const highlighted = tracks.some((t) => focusTrack === t.id || player.trackState[t.id].solo);
      const el = btn._svgText;
      if (el) {
        el.style.fill = silent ? "var(--score-dim)" : highlighted ? trackColor(tracks[0]) : "";
        el.style.fontWeight = highlighted ? "600" : "";
      }
      btn.classList.toggle("dim", silent);
    });
    document.querySelectorAll(".tool-row").forEach((row) => {
      const id = +row.dataset.track;
      const st = player.trackState[id];
      row.querySelector('[data-act="focus"]').setAttribute("aria-pressed", focusTrack === id);
      row.querySelector('[data-act="isolate"]').setAttribute("aria-pressed", isolateTrack === id);
      row.querySelector('[data-act="solo"]').setAttribute("aria-pressed", st.solo);
      row.querySelector('[data-act="mute"]').setAttribute("aria-pressed", st.mute);
      const v = Math.round(st.volume * 100);
      row.querySelector(".vol-pop input").value = v;
      row.querySelector(".vol-pop output").textContent = v;
      row.querySelector('[data-act="volume"]').textContent = st.mute || v === 0 ? "🔈" : ICONS.volume;
    });
  }

  let refreshingGeo = false;
  function scheduleDecorate() {
    if (refreshingGeo) return; // ignore DOM changes caused by our own refresh
    // setTimeout (not requestAnimationFrame) so this also runs in background tabs.
    clearTimeout(labelRaf);
    labelRaf = setTimeout(() => {
      // Note positions change whenever the score redraws: re-measure them.
      if (osmd && osmd.Sheet && song && osmd.cursor && osmd.cursor.cursorElement) {
        refreshingGeo = true;
        try {
          collectCursorStamps();
          syncCursor(player.position());
        } finally {
          setTimeout(() => (refreshingGeo = false), 0);
        }
      }
      decorateLabels();
    }, 30);
  }
  // The score library redraws on resize; re-place the buttons when it does.
  new MutationObserver(scheduleDecorate).observe($("score"), { childList: true, subtree: true });
  let lastW = window.innerWidth;
  window.addEventListener("resize", () => { if (window.innerWidth !== lastW) { lastW = window.innerWidth; scheduleDecorate(); } });
  document.addEventListener("click", () => {
    if (openLabel) { openLabel = null; decorateLabels(); }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && openLabel) { openLabel = null; decorateLabels(); }
  });

  // ---------------- voice actions (shared by cards and score toolbar) ----------------
  function toggleSolo(id) {
    clearIsolate();
    clearFocus();
    player.setTrack(id, { solo: !player.trackState[id].solo });
    refreshVoices();
  }
  function toggleMute(id) {
    player.setTrack(id, { mute: !player.trackState[id].mute });
    refreshVoices();
  }

  // Isolate 🎯: hear only this voice AND hide every other staff, so more of your
  // line fits on screen. If two voices share a staff (hymnal style), that staff stays.
  let isolateTrack = null;
  function showOnlyStaff(partIndex) {
    if (!osmd || !osmd.Sheet) return;
    hidden.clear();
    osmd.Sheet.Instruments.forEach((inst, i) => {
      inst.Visible = partIndex === null || i === partIndex;
      if (!inst.Visible) hidden.add(i);
    });
    rethemeScore(); // redraws and re-measures the score
  }
  function clearIsolate() {
    if (isolateTrack === null) return;
    const id = isolateTrack;
    isolateTrack = null;
    player.setTrack(id, { solo: false });
    showOnlyStaff(null);
  }
  function toggleIsolate(id) {
    if (isolateTrack === id) { clearIsolate(); refreshVoices(); return; }
    clearIsolate();
    clearFocus();
    song.tracks.forEach((o) => player.setTrack(o.id, { solo: o.id === id, mute: false }));
    isolateTrack = id;
    const t = song.tracks[id];
    showOnlyStaff(t.partIndex);
    refreshVoices();
    const sharers = song.tracks.filter((o) => o.partIndex === t.partIndex)
      .sort((a, b) => b.avgMidi - a.avgMidi).map((o) => o.name); // e.g. "Tenor/Bass"
    toast(sharers.length > 1 ? `Hearing ${t.name} only · showing the ${sharers.join("/")} staff` : `Hearing and showing ${t.name} only`);
  }

  function toggleFocus(id) {
    clearIsolate();
    if (focusTrack === id) clearFocus();
    else {
      focusTrack = id;
      song.tracks.forEach((o) => player.setTrack(o.id, { solo: false, volume: o.id === id ? 1 : focusOthers }));
    }
    refreshVoices();
  }
  function setVolume(id, v) {
    focusTrack = null;
    player.setTrack(id, { volume: v });
    refreshVoices();
  }

  // ---------------- voices ----------------
  function orderedTracks() {
    return [...song.tracks].sort((a, b) => b.avgMidi - a.avgMidi);
  }

  function renderVoices() {
    const wrap = $("voices");
    wrap.innerHTML = "";
    orderedTracks().forEach((t) => {
      const st = player.trackState[t.id];
      const card = document.createElement("div");
      card.className = "voice";
      card.style.setProperty("--c", VOICE_COLORS[t.name] || "var(--v-other)");
      card.dataset.track = t.id;
      card.innerHTML = `
        <span class="dot"></span>
        <span class="voice-name"></span>
        <span class="voice-btns">
          <button class="ico" data-act="focus" aria-pressed="false" title="Focus: this voice loud, others soft" aria-label="Focus ${t.name}">${ICONS.focus}</button>
          <button class="ico" data-act="isolate" aria-pressed="false" title="Isolate: only this voice, other staves hidden" aria-label="Isolate ${t.name}">${ICONS.isolate}</button>
          <button class="ico" data-act="solo" aria-pressed="false" title="Solo: only this voice" aria-label="Solo ${t.name}">${ICONS.solo}</button>
          <button class="ico" data-act="mute" aria-pressed="false" title="Mute this voice" aria-label="Mute ${t.name}">${ICONS.mute}</button>
          ${t.ownsInstrument ? `<button class="ico" data-act="eye" aria-pressed="true" title="Show or hide this staff" aria-label="Show ${t.name} staff">${ICONS.eye}</button>` : ""}
        </span>
        <input type="range" min="0" max="100" value="${Math.round(st.volume * 100)}" aria-label="${t.name} volume">`;
      card.querySelector(".voice-name").textContent = t.name;

      card.querySelector('[data-act="solo"]').onclick = () => toggleSolo(t.id);
      card.querySelector('[data-act="mute"]').onclick = () => toggleMute(t.id);
      card.querySelector('[data-act="focus"]').onclick = () => toggleFocus(t.id);
      card.querySelector('[data-act="isolate"]').onclick = () => toggleIsolate(t.id);
      card.querySelector("input").oninput = (e) => setVolume(t.id, e.target.value / 100);
      const eye = card.querySelector('[data-act="eye"]');
      if (eye) {
        eye.onclick = () => {
          const show = hidden.has(t.partIndex);
          if (setStaffVisible(t.partIndex, show) !== false) refreshVoices();
        };
      }
      wrap.appendChild(card);
    });
    refreshVoices();
  }

  function clearFocus() {
    if (focusTrack === null) return;
    focusTrack = null;
    song.tracks.forEach((o) => player.setTrack(o.id, { volume: 1 }));
  }

  function refreshVoices() {
    document.querySelectorAll(".voice").forEach((card) => {
      const id = +card.dataset.track;
      const st = player.trackState[id];
      const t = song.tracks[id];
      card.querySelector('[data-act="solo"]').setAttribute("aria-pressed", st.solo);
      card.querySelector('[data-act="mute"]').setAttribute("aria-pressed", st.mute);
      card.querySelector('[data-act="focus"]').setAttribute("aria-pressed", focusTrack === id);
      card.querySelector('[data-act="isolate"]').setAttribute("aria-pressed", isolateTrack === id);
      card.querySelector("input").value = Math.round(st.volume * 100);
      const eye = card.querySelector('[data-act="eye"]');
      if (eye) eye.setAttribute("aria-pressed", !hidden.has(t.partIndex));
      card.classList.toggle("silent", player.effectiveGain(id) === 0);
    });
    refreshLabelTools();
  }

  // ---------------- transport ----------------
  function measureAt(pos) {
    const m = song.measures;
    let lo = 0, hi = m.length - 1, ans = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (m[mid] <= pos + 1e-6) { ans = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return ans;
  }

  function barStart(n) { return song.measures[Math.max(0, Math.min(n - 1, song.measures.length - 1))]; }
  function barEnd(n) { return n >= song.measures.length ? song.total : song.measures[n]; }

  function updateLoop() {
    if (!song) return;
    const on = $("loopBtn").getAttribute("aria-pressed") === "true";
    const max = song.measures.length;
    let from = Math.max(1, Math.min(max, parseInt($("loopFrom").value, 10) || 1));
    let to = Math.max(from, Math.min(max, parseInt($("loopTo").value, 10) || from));
    $("loopFrom").value = from;
    $("loopTo").value = to;
    player.setLoop(on ? { start: barStart(from), end: barEnd(to) } : null);
    drawLoopRange();
  }

  function setTempo(bpm) {
    if (!song) return;
    player.setTempo(bpm);
    $("tempo").value = bpm;
    $("tempoOut").textContent = bpm;
    store.set("tempo:" + song.id, bpm);
  }

  let dragging = false;
  function frame() {
    if (song) {
      const pos = player.position();
      const shown = Math.max(0, pos);
      if (!dragging) $("progress").value = Math.round((shown / song.total) * 1000);
      $("posLabel").textContent = pos < 0
        ? `count-in ${Math.ceil(-pos)}…`
        : `bar ${measureAt(shown) + 1} / ${song.measures.length}`;
      syncCursor(shown);
      followMusic();
      $("playBtn").classList.toggle("playing", player.playing);
      $("playBtn").setAttribute("aria-label", player.playing ? "Pause" : "Play");
    }
    requestAnimationFrame(frame);
  }

  function togglePlay() {
    if (!song) return;
    if (player.playing) player.pause(); else player.play();
  }

  // ---------------- open a song ----------------
  async function openSong(entry) {
    if (entry.noScore) return showNoScore(entry);
    document.body.classList.remove("no-score");
    let xml;
    try {
      xml = entry.xml || (await entry.getXml()); // may be a file fetched from scores/
      const parsed = window.MusicXMLParser.parse(xml);
      song = { ...entry, ...parsed, xml };
      isolateTrack = null; // a new score starts with every staff showing
    } catch (e) {
      console.error(e);
      $("scoreStatus").className = "score-status error";
      $("scoreStatus").textContent = e.message;
      return;
    }
    focusTrack = null;
    openLabel = null;
    currentId = song.id;
    player.load(song);
    renderSongHead(song);
    $("nowPlaying").textContent =
      `[${song.tracks.length} voices] [${song.measures.length} bars] [♩ ${Math.round(song.tempo)}]`;
    setTempo(store.get("tempo:" + song.id, Math.round(song.tempo)));
    $("loopFrom").max = $("loopTo").max = song.measures.length;
    $("loopFrom").value = 1;
    $("loopTo").value = Math.min(2, song.measures.length);
    $("loopBtn").setAttribute("aria-pressed", "false");
    if (!entry.imported) store.set("last", song.id);
    setHash(entry);
    renderLibrary($("search").value);
    renderVoices();
    applyMyVoice();
    prepareVerses();
    await renderScore();
  }

  // ---------------- "My voice": focus your own part on every hymn ----------------
  function myVoiceTrack() {
    const v = pref("myVoice");
    return song && v ? song.tracks.find((t) => t.name === v) : null;
  }
  function applyMyVoice() {
    const t = myVoiceTrack();
    if (t && focusTrack !== t.id) toggleFocus(t.id);
    updateStartNote();
  }
  // "Play my starting note" before the count-in: your part's note, or the melody's.
  function updateStartNote() {
    if (!song) return;
    const t = myVoiceTrack() || [...song.tracks].sort((a, b) => b.avgMidi - a.avgMidi)[0];
    player.startNoteTrack = pref("startNote") && t ? t.id : null;
  }

  // ---------------- shareable links: …/sweet-hymns/#amazing-grace ----------------
  function setHash(entry) {
    if (entry.imported) return;
    const want = "#" + entry.id;
    if (location.hash !== want) history.replaceState(null, "", want);
  }
  function hymnFromHash() {
    const id = decodeURIComponent(location.hash.slice(1));
    return id ? library.find((s) => s.id === id) : null;
  }
  window.addEventListener("hashchange", () => {
    const e = hymnFromHash();
    if (e && e.id !== currentId) openSong(e);
  });
  $("shareBtn").onclick = async () => {
    const entry = library.find((s) => s.id === currentId);
    if (!entry || entry.imported) return;
    const url = location.origin + location.pathname + "#" + entry.id;
    const title = entry.title + " · Sweet Hymns";
    if (navigator.share) {
      try { await navigator.share({ title, text: "Practice " + entry.title + " with all four voices", url }); return; }
      catch (e) { if (e.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); toast("Link copied: " + url); }
    catch (e) { prompt("Copy this link:", url); }
  };

  // ---------------- small message at the bottom ----------------
  let toastTimer = 0;
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
  }

  async function importFile(file) {
    if (/\.mxl$/i.test(file.name)) {
      $("scoreStatus").className = "score-status error";
      $("scoreStatus").textContent = "Compressed .mxl files aren't supported yet. In MuseScore, use File → Export → MusicXML (uncompressed .musicxml).";
      return;
    }
    const xml = await file.text();
    const name = file.name.replace(/\.(musicxml|xml)$/i, "");
    let title = name;
    try {
      const d = new DOMParser().parseFromString(xml, "application/xml");
      const wt = d.querySelector("work-title") || d.querySelector("movement-title");
      if (wt && wt.textContent.trim()) title = wt.textContent.trim();
    } catch (e) { /* keep filename */ }
    const entry = { id: "file:" + name, title, subtitle: "Opened from " + file.name, credits: [], tags: ["Imported"], xml, imported: true };
    const existing = library.findIndex((s) => s.id === entry.id);
    if (existing >= 0) library[existing] = entry; else library.push(entry);
    openSong(entry);
  }

  // ---------------- events ----------------
  $("playBtn").onclick = togglePlay;
  $("stopBtn").onclick = () => player.stop();
  player.onEnd = () => player.stop();

  $("progress").addEventListener("pointerdown", () => (dragging = true));
  $("progress").addEventListener("change", (e) => {
    dragging = false;
    if (song) player.seek((e.target.value / 1000) * song.total);
  });
  $("tempo").oninput = (e) => setTempo(+e.target.value);
  const setKey = (d) => {
    player.transpose = Math.max(-7, Math.min(7, player.transpose + d));
    $("keyOut").textContent = (player.transpose > 0 ? "+" : "") + player.transpose;
  };
  $("keyDown").onclick = () => setKey(-1);
  $("keyUp").onclick = () => setKey(1);
  $("loopBtn").onclick = (e) => {
    if (!song) return;
    const on = e.currentTarget.getAttribute("aria-pressed") !== "true";
    e.currentTarget.setAttribute("aria-pressed", on);
    if (on && !player.playing) {
      // Jump to the start of the loop so pressing play starts there.
      updateLoop();
      player.seek(barStart(+$("loopFrom").value));
    } else updateLoop();
  };
  $("loopFrom").onchange = updateLoop;
  $("loopTo").onchange = updateLoop;
  $("countBtn").onclick = (e) => {
    player.countIn = e.currentTarget.getAttribute("aria-pressed") !== "true";
    e.currentTarget.setAttribute("aria-pressed", player.countIn);
  };
  $("resetMix").onclick = () => {
    if (!song) return;
    clearIsolate();
    focusTrack = null;
    song.tracks.forEach((t) => player.setTrack(t.id, { volume: 1, mute: false, solo: false }));
    if (hidden.size) showOnlyStaff(null); // bring back any staves hidden with 👁
    refreshVoices();
  };
  $("search").oninput = (e) => renderLibrary(e.target.value);
  $("fileInput").onchange = (e) => {
    const f = e.target.files[0];
    if (f) importFile(f);
    e.target.value = "";
  };
  // Library drawer: anchored to the left edge, slides over the page.
  // The music never moves; a scrim behind the drawer blurs (wide screens)
  // or dims (small screens) the page, and closes the drawer when tapped.
  function setSidebar(open) {
    document.body.classList.toggle("drawer-open", open);
    $("scrim").hidden = !open;
    $("libraryToggle").setAttribute("aria-expanded", open);
    if (open) setTimeout(() => $("search").focus({ preventScroll: true }), 220);
  }
  const sidebarOpen = () => document.body.classList.contains("drawer-open");
  $("libraryToggle").onclick = () => setSidebar(!sidebarOpen());
  $("sidebarClose").onclick = () => setSidebar(false);
  $("scrim").onclick = () => setSidebar(false);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && sidebarOpen()) setSidebar(false); });

  // ---------------- notes size (and browser zoom keys) ----------------
  // Ctrl + scroll / Ctrl +/−/0 resize the notes inside the score instead of
  // zooming the whole page, so the layout keeps its size.
  function setNoteSize(pct, persist = true) {
    pct = Math.max(50, Math.min(200, Math.round(pct / 5) * 5));
    noteScale = pct / 100;
    $("noteSize").value = pct;
    $("noteSizeOut").textContent = pct + "%";
    if (persist) store.set("noteSize", pct);
    relayoutSoon();
  }
  // Redraw the score shortly after a size/spacing change (many slider steps -> one redraw).
  function relayoutSoon() {
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => {
      if (!osmd || !osmd.Sheet || !song) return;
      // Redraw if the size settings changed or the drawing no longer fits the screen
      // (e.g. a phone was rotated or a window resized a lot).
      const svg = document.querySelector("#score svg");
      const misfit = svg && Math.abs(parseFloat(svg.getAttribute("width")) - $("score").clientWidth) > 40;
      if (applyLayoutRules() || misfit) {
        renderSettled();
        osmd.cursor.show();
        collectCursorStamps();
        syncCursor(player.position());
      }
    }, 90);
  }
  let noteTimer = 0;
  $("noteSize").oninput = (e) => setNoteSize(+e.target.value);

  // ---------------- word spacing tuner (floats over the music) ----------------
  function openTuner() {
    const v = pref("spacing");
    $("tunerSlider").value = v;
    $("tunerOut").textContent = v + "%";
    $("tuner").hidden = false;
    // Bring the music into view so the change can be seen as you slide.
    const card = document.querySelector(".score-card");
    const top = card.getBoundingClientRect().top + window.scrollY - $("topbar").getBoundingClientRect().bottom - 12;
    window.scrollTo({ top: Math.max(0, top), behavior: pref("reduceMotion") ? "auto" : "smooth" });
    setTimeout(() => $("tunerSlider").focus(), 50);
  }
  const setSpacing = (v) => setPref("spacing", Math.max(55, Math.min(130, v)));
  $("tunerSlider").oninput = (e) => setSpacing(+e.target.value);
  $("tunerLess").onclick = () => setSpacing(pref("spacing") - 5);
  $("tunerMore").onclick = () => setSpacing(pref("spacing") + 5);
  $("tunerReset").onclick = () => setSpacing(100);
  $("tunerDone").onclick = () => { $("tuner").hidden = true; toast("Word spacing " + pref("spacing") + "% saved"); };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("tuner").hidden) $("tuner").hidden = true; });
  window.addEventListener("wheel", (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault(); // stop the browser's page zoom
    setNoteSize(noteScale * 100 + (e.deltaY < 0 ? 5 : -5));
  }, { passive: false });
  document.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    if (e.key === "=" || e.key === "+") { e.preventDefault(); setNoteSize(noteScale * 100 + 10); }
    else if (e.key === "-" || e.key === "_") { e.preventDefault(); setNoteSize(noteScale * 100 - 10); }
    else if (e.key === "0") { e.preventDefault(); setNoteSize(100); }
  });
  setNoteSize(store.get("noteSize", 100), false);

  // ---------------- nature photo background ----------------
  // Two layers cross-fade; the next photo is fully loaded before it shows.
  // Each visit starts on a random photo (Settings → Backgrounds can switch to
  // "my last photo"). If it can't load within 10 seconds, the bundled photo
  // by Miroslav Hradel shows instead.
  const randomBg = () => Math.floor(Math.random() * window.Backgrounds.count);
  let bgIndex = pref("bgStart") === "keep" ? store.get("bgIndex", randomBg()) : randomBg();
  let bgFront = "photoA";
  let bgLoadToken = 0; // only the most recent request may show its photo
  const BG_TIMEOUT_MS = 10000;
  function showPhoto(i) {
    const p = window.Backgrounds.get(i);
    const token = ++bgLoadToken;
    const img = new Image();
    // The default photo loads from our own copy; others from Unsplash. If one fails
    // or takes over 10 s (offline, slow connection, Unsplash down), use our copy instead.
    let src = p.local || p.url;
    let creditFrom = p;
    const fallBack = () => {
      if (token !== bgLoadToken || src === window.Backgrounds.localDefault) return;
      src = window.Backgrounds.localDefault;
      creditFrom = window.Backgrounds.get(window.Backgrounds.defaultIndex);
      bgIndex = window.Backgrounds.defaultIndex; // so "save" and the gallery point at the photo shown
      img.src = src;
    };
    const timer = setTimeout(fallBack, BG_TIMEOUT_MS);
    img.onerror = () => { clearTimeout(timer); fallBack(); };
    img.onload = () => {
      clearTimeout(timer);
      if (token !== bgLoadToken) return; // a newer photo was requested meanwhile
      const p = creditFrom; // credit whoever's photo actually loaded
      const back = bgFront === "photoA" ? "photoB" : "photoA";
      $(back).style.backgroundImage = `url("${src}")`;
      $(back).classList.add("on");
      $(bgFront).classList.remove("on");
      bgFront = back;
      $("creditName").textContent = p.name;
      $("creditName").href = p.profile;
      $("creditSite").href = p.unsplash;
      $("photoCredit").title = "View this photo on Unsplash";
      $("photoCredit").hidden = false;
      $("bgDownload").href = p.download;
      refreshBgSave();
    };
    img.src = src;
  }

  // Saved backgrounds (bookmark). Once you save 2 or more, shuffle only
  // cycles through your saved ones. Stored by Unsplash photo id.
  let savedBgs = store.get("savedBgs", []).filter((id) => window.Backgrounds.indexOf(id) >= 0);
  function currentBgId() { return window.Backgrounds.get(bgIndex).id; }
  function refreshBgSave() {
    const on = savedBgs.includes(currentBgId());
    $("bgSave").setAttribute("aria-pressed", on);
    $("bgSave").title = on ? "Saved: click to remove from your backgrounds" : "Save this background";
    $("bgShuffle").title = shuffleSavedOnly() ? "Next of your saved backgrounds" : "Different photo";
  }
  // "Shuffle through my saved photos" only works once there are two to alternate between.
  const shuffleSavedOnly = () => pref("shuffleFrom") === "saved" && savedBgs.length >= 2;
  function setBgById(id) {
    const i = window.Backgrounds.indexOf(id);
    if (i < 0) return;
    bgIndex = i;
    store.set("bgIndex", bgIndex);
    if (!document.body.classList.contains("has-photo")) setPref("bgOn", true);
    else showPhoto(bgIndex);
  }
  function toggleSavedBg(id) {
    savedBgs = savedBgs.includes(id) ? savedBgs.filter((x) => x !== id) : [...savedBgs, id];
    store.set("savedBgs", savedBgs);
    refreshBgSave();
    window.dispatchEvent(new CustomEvent("sweethymns:pref", { detail: { k: "savedBgs", v: savedBgs } }));
  }
  $("bgSave").onclick = () => toggleSavedBg(currentBgId());

  function setBackground(on) {
    document.body.classList.toggle("has-photo", on);
    $("bgToggle").setAttribute("aria-pressed", on);
    $("bgShuffle").hidden = !on;
    $("bgSave").hidden = !on;
    $("bgDownload").hidden = !on;
    store.set("bgOn", on);
    if (on) showPhoto(bgIndex);
    else {
      $("photoCredit").hidden = true;
      $("photoA").classList.remove("on");
      $("photoB").classList.remove("on");
    }
  }
  $("bgToggle").onclick = () => setBackground(!document.body.classList.contains("has-photo"));
  $("bgShuffle").onclick = () => {
    if (shuffleSavedOnly()) {
      // Step through your saved backgrounds in order.
      const pos = savedBgs.indexOf(currentBgId());
      bgIndex = window.Backgrounds.indexOf(savedBgs[(pos + 1) % savedBgs.length]);
    } else {
      bgIndex = (bgIndex + 1 + Math.floor(Math.random() * (window.Backgrounds.count - 1))) % window.Backgrounds.count;
    }
    store.set("bgIndex", bgIndex);
    showPhoto(bgIndex);
  };
  setBackground(pref("bgOn")); // photo background is on unless the visitor turned it off

  // Voices strip collapse.
  function setVoicesOpen(open) {
    $("mixer").classList.toggle("collapsed", !open);
    $("voicesToggle").setAttribute("aria-expanded", open);
    store.set("voicesOpen", open);
  }
  $("voicesToggle").onclick = () => setVoicesOpen($("mixer").classList.contains("collapsed"));
  setVoicesOpen(store.get("voicesOpen", true));
  document.addEventListener("keydown", (e) => {
    if (e.code === "Space" && !/INPUT|TEXTAREA|BUTTON|SELECT/.test(document.activeElement.tagName)) {
      e.preventDefault();
      togglePlay();
    }
  });

  // ---------------- account sync bridge ----------------
  // js/account.js reads and writes the user's data only through these two
  // functions, so the app works the same with or without accounts.
  function getSyncData() {
    const settings = {};
    Object.keys(PREF_DEFAULTS).forEach((k) => {
      const v = store.get(k, null);
      if (v !== null) settings[k] = v; // only what the person actually set
    });
    const tempos = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(STORE_PREFIX + "tempo:")) tempos[key.slice((STORE_PREFIX + "tempo:").length)] = JSON.parse(localStorage.getItem(key));
      }
    } catch (e) { /* storage unavailable */ }
    settings.tempos = tempos;
    return { favorites: [...favorites], saved_bgs: [...savedBgs], settings };
  }

  function applySyncData(d) {
    applyingRemote = true;
    try {
      favorites = Array.isArray(d.favorites) ? d.favorites : favorites;
      store.set("favorites", favorites);
      savedBgs = (Array.isArray(d.saved_bgs) ? d.saved_bgs : savedBgs).filter((id) => window.Backgrounds.indexOf(id) >= 0);
      store.set("savedBgs", savedBgs);
      const s = d.settings || {};
      Object.entries(s.tempos || {}).forEach(([id, bpm]) => store.set("tempo:" + id, bpm));
      // Every known setting from the account: save it here and put it into effect.
      Object.keys(PREF_DEFAULTS).forEach((k) => {
        if (!(k in s) || s[k] === null) return;
        if (JSON.stringify(store.get(k, null)) === JSON.stringify(s[k])) return;
        setPref(k, s[k]);
      });
      if (song && s.tempos && s.tempos[song.id]) setTempo(s.tempos[song.id]);
      renderLibrary($("search").value);
      refreshFavBtn();
      refreshBgSave();
    } finally {
      applyingRemote = false;
    }
  }

  // Public doors for js/account.js and js/settings.js.
  window.SweetHymnsApp = {
    getSyncData, applySyncData,
    prefs: { get: pref, set: setPref, defaults: PREF_DEFAULTS },
    backgrounds: {
      saved: () => [...savedBgs],
      currentId: () => currentBgId(),
      toggleSaved: toggleSavedBg,
      use: setBgById,
    },
    toast,
    openHelp: () => openModal("helpModal"),
    openTuner,
  };

  // ---------------- dialogs: welcome & keyboard help ----------------
  function openModal(id) {
    $(id).hidden = false;
    document.body.classList.add("modal-open");
    const first = $(id).querySelector("button, select, input");
    if (first) setTimeout(() => first.focus(), 30);
  }
  function closeModal(id) {
    $(id).hidden = true;
    if (!document.querySelector(".modal:not([hidden])")) document.body.classList.remove("modal-open");
  }
  document.querySelectorAll(".modal").forEach((m) => {
    m.addEventListener("click", (e) => { if (e.target === m || e.target.closest("[data-close]")) closeModal(m.id); });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    document.querySelectorAll(".modal:not([hidden])").forEach((m) => {
      if (m.id === "welcome") setPref("welcomed", true);
      closeModal(m.id);
    });
  });

  // First visit: "Which part do you sing?"
  $("welcome").querySelectorAll("[data-voice]").forEach((b) => {
    b.onclick = () => {
      setPref("myVoice", b.dataset.voice);
      setPref("welcomed", true);
      closeModal("welcome");
      if (song) {
        if (b.dataset.voice) { focusTrack = null; applyMyVoice(); refreshVoices(); toast(`Focusing on ${b.dataset.voice}. Change it anytime in Settings.`); }
      }
    };
  });

  // ---------------- keyboard shortcuts ----------------
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    if (document.body.classList.contains("modal-open") || document.body.classList.contains("settings-open")) return;
    if (!song) { if (e.key === "?") openModal("helpModal"); return; }
    const pos = Math.max(0, player.position());
    const bar = measureAt(pos);
    let handled = true;
    switch (e.key) {
      case "ArrowRight": player.seek(barStart(Math.min(song.measures.length, bar + 2))); break;
      case "ArrowLeft":
        // First press goes to the start of this bar; again goes to the previous bar.
        player.seek(pos - barStart(bar + 1) > 0.3 ? barStart(bar + 1) : barStart(Math.max(1, bar))); break;
      case "Home": player.seek(0); break;
      case "l": case "L": $("loopBtn").click(); toast($("loopBtn").getAttribute("aria-pressed") === "true" ? "Loop on" : "Loop off"); break;
      case "m": case "M": {
        const t = myVoiceTrack() || (focusTrack !== null && song.tracks[focusTrack]);
        if (!t) { toast("Choose your voice in Settings first"); break; }
        toggleMute(t.id); toast(player.trackState[t.id].mute ? `${t.name} muted: sing along!` : `${t.name} back on`); break;
      }
      case "f": case "F": {
        const t = myVoiceTrack();
        if (!t) { toast("Choose your voice in Settings first"); break; }
        toggleFocus(t.id); break;
      }
      case "i": case "I": {
        const t = myVoiceTrack();
        if (!t) { toast("Choose your voice in Settings first"); break; }
        toggleIsolate(t.id); break;
      }
      case "+": case "=": setTempo(Math.min(160, +$("tempo").value + 5)); toast("Tempo " + $("tempo").value); break;
      case "-": case "_": setTempo(Math.max(40, +$("tempo").value - 5)); toast("Tempo " + $("tempo").value); break;
      case "?": openModal("helpModal"); break;
      default: handled = false;
    }
    if (handled) e.preventDefault();
  });
  $("helpBtn").onclick = () => openModal("helpModal");

  // ---------------- phone: pinch the music to resize the notes ----------------
  // Two fingers on the sheet music change the notes size (like Ctrl + scroll on a
  // computer) instead of zooming the whole page.
  let pinch = null;
  const pinchDist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const card = document.querySelector(".score-card");
  card.addEventListener("touchstart", (e) => {
    if (e.touches.length !== 2) return;
    e.preventDefault();
    const r = $("score").getBoundingClientRect();
    const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left;
    const my = (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top;
    pinch = { d0: pinchDist(e.touches), start: noteScale * 100, ratio: 1 };
    $("score").style.transformOrigin = `${mx}px ${my}px`;
  }, { passive: false });
  card.addEventListener("touchmove", (e) => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    const limit = (r) => Math.max(50 / pinch.start, Math.min(200 / pinch.start, r));
    pinch.ratio = limit(pinchDist(e.touches) / pinch.d0);
    $("score").style.transform = `scale(${pinch.ratio})`; // quick preview while pinching
  }, { passive: false });
  const endPinch = () => {
    if (!pinch) return;
    $("score").style.transform = "";
    setNoteSize(pinch.start * pinch.ratio);
    toast("Notes " + Math.round(noteScale * 100) + "%");
    pinch = null;
  };
  card.addEventListener("touchend", (e) => { if (e.touches.length < 2) endPinch(); });
  card.addEventListener("touchcancel", endPinch);
  // Safari's own pinch gesture: block it on the music only.
  ["gesturestart", "gesturechange"].forEach((ev) => card.addEventListener(ev, (e) => e.preventDefault()));

  // ---------------- phone: swipe the library open / closed ----------------
  let swipe = null;
  document.addEventListener("touchstart", (e) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    const fromEdge = t.clientX < 24 && !sidebarOpen();
    const onDrawer = sidebarOpen() && e.target instanceof Element && e.target.closest("#sidebar, #scrim");
    if (fromEdge || onDrawer) swipe = { x: t.clientX, y: t.clientY, open: fromEdge };
  }, { passive: true });
  document.addEventListener("touchend", (e) => {
    if (!swipe) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - swipe.x, dy = Math.abs(t.clientY - swipe.y);
    if (dy < 60) {
      if (swipe.open && dx > 60) setSidebar(true);
      if (!swipe.open && dx < -60) setSidebar(false);
    }
    swipe = null;
  }, { passive: true });

  // ---------------- phone: tuck the extra playback controls away ----------------
  $("moreBtn").onclick = () => {
    const open = $("transport").classList.toggle("expanded");
    $("moreBtn").setAttribute("aria-expanded", open);
  };

  // ---------------- start ----------------
  focusOthers = pref("focusLevel") / 100;
  ["accent", "glass", "veil", "uiScale", "reduceMotion", "performance", "showCursor", "countInDefault", "sound", "metronome"]
    .forEach((k) => applyPref(k, pref(k)));
  const last = store.get("last", library[0].id);
  openSong(hymnFromHash() || library.find((s) => s.id === last) || library[0]);
  requestAnimationFrame(frame);
  if (!pref("welcomed")) setTimeout(() => openModal("welcome"), 600);
})();
