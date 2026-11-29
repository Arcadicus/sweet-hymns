/* App wiring: library, score, voice mixer, transport. */
(function () {
  const $ = (id) => document.getElementById(id);
  const VOICE_COLORS = {
    Soprano: "var(--v-soprano)", Alto: "var(--v-alto)", Tenor: "var(--v-tenor)", Bass: "var(--v-bass)",
  };
  const FOCUS_OTHERS = 0.22; // volume of the other voices in "Focus" mode

  // Keys that follow a signed-in user to other devices (see js/account.js).
  const STORE_PREFIX = "sweethymns:"; // every saved setting is stored as "sweethymns:<name>"
  const SYNCED = ["favorites", "savedBgs", "theme", "noteSize", "bgOn", "wide", "voicesOpen", "autoScroll"];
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
    renderLibrary($("search").value);
  }

  // ---------------- score ----------------
  function ensureOSMD() {
    if (osmd) return osmd;
    if (!window.opensheetmusicdisplay) throw new Error("The sheet-music library could not load. Check your internet connection and reload.");
    osmd = new window.opensheetmusicdisplay.OpenSheetMusicDisplay($("score"), {
      autoResize: true,
      backend: "svg",
      drawTitle: false,
      drawComposer: false,
      drawLyricist: false,
      drawPartNames: true,
      followCursor: false, // we do our own smooth auto-scroll (see autoScroll)
      cursorsOptions: [{ type: 0, color: "#1e9e62", alpha: 0.3, follow: false }],
    });
    // Give sung syllables room so words don't run together.
    const rules = osmd.EngravingRules;
    if (rules) {
      rules.HorizontalBetweenLyricsDistance = 0.8;
      rules.LyricsXPaddingFactorForLongLyrics = 1.3;
      rules.LyricOverlapAllowedIntoNextMeasure = false;
      // Same thin sans-serif as the rest of the app for lyrics and labels.
      rules.DefaultFontFamily = "Outfit";
      rules.LyricsHeight = 1.9;
    }
    return osmd;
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
    osmd.render();
    osmd.cursor.show();
    collectCursorStamps();
    syncCursor(player.position());
  }
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", rethemeScore);

  // Light / dark switch (overrides the system setting once used).
  $("themeToggle").onclick = () => {
    const next = isDark() ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    store.set("theme", next);
    rethemeScore();
  };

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
    const changed = osmd.zoom !== zoom || rules.PageLeftMargin !== margin;
    osmd.zoom = zoom;
    rules.PageLeftMargin = margin;
    return changed;
  }

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!osmd || !osmd.Sheet || !song) return;
      if (applyLayoutRules()) {
        osmd.render();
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
  }
  let cursorGeo = [];

  // ---------------- click on the music to jump there ----------------
  $("score").addEventListener("click", (e) => {
    if (!song || !cursorGeo.length) return;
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
    if (lineTop < topLimit || lineBottom > bottomLimit) {
      window.scrollTo({ top: window.scrollY + (lineTop - topLimit - 8), behavior: "smooth" });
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
      await osmd.load(song.xml);
      applyLayoutRules();
      applyScoreColors();
      hidden.clear();
      osmd.render();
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

  function setStaffVisible(instrumentIndex, visible) {
    if (!osmd || !osmd.Sheet) return;
    const inst = osmd.Sheet.Instruments[instrumentIndex];
    if (!inst) return;
    // Keep at least one staff on screen.
    const visibleCount = osmd.Sheet.Instruments.filter((i) => i.Visible).length;
    if (!visible && visibleCount <= 1) return false;
    inst.Visible = visible;
    if (visible) hidden.delete(instrumentIndex); else hidden.add(instrumentIndex);
    osmd.render();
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

  const ICONS = { focus: "🔍", solo: "🎧", mute: "🔇", volume: "🔊", eye: "👁" };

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
    const estW = 4 * 34 + 14 + (tracks.length > 1 ? 70 : 0);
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
  window.addEventListener("resize", scheduleDecorate);
  document.addEventListener("click", () => {
    if (openLabel) { openLabel = null; decorateLabels(); }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && openLabel) { openLabel = null; decorateLabels(); }
  });

  // ---------------- voice actions (shared by cards and score toolbar) ----------------
  function toggleSolo(id) {
    clearFocus();
    player.setTrack(id, { solo: !player.trackState[id].solo });
    refreshVoices();
  }
  function toggleMute(id) {
    player.setTrack(id, { mute: !player.trackState[id].mute });
    refreshVoices();
  }
  function toggleFocus(id) {
    if (focusTrack === id) clearFocus();
    else {
      focusTrack = id;
      song.tracks.forEach((o) => player.setTrack(o.id, { solo: false, volume: o.id === id ? 1 : FOCUS_OTHERS }));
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
          <button class="ico" data-act="solo" aria-pressed="false" title="Solo: only this voice" aria-label="Solo ${t.name}">${ICONS.solo}</button>
          <button class="ico" data-act="mute" aria-pressed="false" title="Mute this voice" aria-label="Mute ${t.name}">${ICONS.mute}</button>
          ${t.ownsInstrument ? `<button class="ico" data-act="eye" aria-pressed="true" title="Show or hide this staff" aria-label="Show ${t.name} staff">${ICONS.eye}</button>` : ""}
        </span>
        <input type="range" min="0" max="100" value="${Math.round(st.volume * 100)}" aria-label="${t.name} volume">`;
      card.querySelector(".voice-name").textContent = t.name;

      card.querySelector('[data-act="solo"]').onclick = () => toggleSolo(t.id);
      card.querySelector('[data-act="mute"]').onclick = () => toggleMute(t.id);
      card.querySelector('[data-act="focus"]').onclick = () => toggleFocus(t.id);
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
    renderLibrary($("search").value);
    renderVoices();
    await renderScore();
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
    focusTrack = null;
    song.tracks.forEach((t) => player.setTrack(t.id, { volume: 1, mute: false, solo: false }));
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
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => {
      if (!osmd || !osmd.Sheet || !song) return;
      if (applyLayoutRules()) {
        osmd.render();
        osmd.cursor.show();
        collectCursorStamps();
        syncCursor(player.position());
      }
    }, 90);
  }
  let noteTimer = 0;
  $("noteSize").oninput = (e) => setNoteSize(+e.target.value);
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
  let bgIndex = store.get("bgIndex", Math.floor(Math.random() * window.Backgrounds.count));
  let bgFront = "photoA";
  function showPhoto(i) {
    const p = window.Backgrounds.get(i);
    const img = new Image();
    img.onload = () => {
      const back = bgFront === "photoA" ? "photoB" : "photoA";
      $(back).style.backgroundImage = `url("${p.url}")`;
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
    img.src = p.url;
  }

  // Saved backgrounds (bookmark). Once you save 2 or more, shuffle only
  // cycles through your saved ones. Stored by Unsplash photo id.
  let savedBgs = store.get("savedBgs", []).filter((id) => window.Backgrounds.indexOf(id) >= 0);
  function currentBgId() { return window.Backgrounds.get(bgIndex).id; }
  function refreshBgSave() {
    const on = savedBgs.includes(currentBgId());
    $("bgSave").setAttribute("aria-pressed", on);
    $("bgSave").title = on ? "Saved: click to remove from your backgrounds" : "Save this background";
    $("bgShuffle").title = savedBgs.length >= 2 ? "Next of your saved backgrounds" : "Different photo";
  }
  $("bgSave").onclick = () => {
    const id = currentBgId();
    savedBgs = savedBgs.includes(id) ? savedBgs.filter((x) => x !== id) : [...savedBgs, id];
    store.set("savedBgs", savedBgs);
    refreshBgSave();
  };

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
    if (savedBgs.length >= 2) {
      // Step through your saved backgrounds in order.
      const pos = savedBgs.indexOf(currentBgId());
      bgIndex = window.Backgrounds.indexOf(savedBgs[(pos + 1) % savedBgs.length]);
    } else {
      bgIndex = (bgIndex + 1 + Math.floor(Math.random() * (window.Backgrounds.count - 1))) % window.Backgrounds.count;
    }
    store.set("bgIndex", bgIndex);
    showPhoto(bgIndex);
  };
  setBackground(store.get("bgOn", false));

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
    ["theme", "noteSize", "bgOn", "wide", "voicesOpen", "autoScroll"].forEach((k) => {
      const v = store.get(k, null);
      if (v !== null) settings[k] = v;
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
      if (s.theme === "light" || s.theme === "dark") {
        store.set("theme", s.theme);
        if (document.documentElement.dataset.theme !== s.theme) {
          document.documentElement.dataset.theme = s.theme;
          rethemeScore();
        }
      }
      if (typeof s.noteSize === "number") setNoteSize(s.noteSize);
      if (typeof s.wide === "boolean" && s.wide !== document.documentElement.classList.contains("wide")) setWide(s.wide);
      if (typeof s.voicesOpen === "boolean") setVoicesOpen(s.voicesOpen);
      if (typeof s.autoScroll === "boolean") setAutoScroll(s.autoScroll);
      if (typeof s.bgOn === "boolean" && s.bgOn !== document.body.classList.contains("has-photo")) setBackground(s.bgOn);
      if (song && s.tempos && s.tempos[song.id]) setTempo(s.tempos[song.id]);
      renderLibrary($("search").value);
      refreshFavBtn();
      refreshBgSave();
    } finally {
      applyingRemote = false;
    }
  }

  window.SweetHymnsApp = { getSyncData, applySyncData };

  // ---------------- start ----------------
  const last = store.get("last", library[0].id);
  openSong(library.find((s) => s.id === last) || library[0]);
  requestAnimationFrame(frame);
})();
