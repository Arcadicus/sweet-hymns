/* Copyright (C) 2026 Gethro Omilda. SPDX-License-Identifier: AGPL-3.0-only. See LICENSE and NOTICE. */
/*
 * Minimal MusicXML -> playback parser.
 *
 * Produces:
 *   tracks:   [{ id, name, partIndex, voice, color, avgMidi }]
 *   events:   [{ track, midi, start, dur }]   (start/dur in quarter notes)
 *   measures: [startInQuarters, ...]          (one per measure)
 *   total:    length of the piece in quarter notes
 *   tempo, beatsPerBar
 *
 * Handles chords, backup/forward (several voices on one staff, as in
 * two-staff hymnals), ties, rests, grace notes (skipped) and pickup bars.
 * Repeats and voltas are not expanded yet.
 */
(function () {
  const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const SATB = ["Soprano", "Alto", "Tenor", "Bass"];

  function txt(el, sel) {
    const n = el.querySelector(sel);
    return n ? n.textContent.trim() : null;
  }

  function directChildren(el, tag) {
    return Array.from(el.children).filter((c) => c.tagName === tag);
  }

  /*
   * Hymnals print two voices per staff (soprano + alto, tenor + bass) and,
   * wherever they move together, write them as ONE chord on one stem, or as a
   * single note when both sing the same pitch. Untangle that so each singer
   * gets a complete line:
   *   - two notes on one stem      -> top note to the upper voice, bottom to the lower
   *   - one lone note, other voice
   *     not still holding a note   -> both voices sing it (unison)
   * A staff written entirely as chords (one voice) is split into two voices.
   */
  function splitSharedStaves(tracks, events) {
    const EPS = 1e-6;
    const parts = new Map();
    tracks.forEach((t) => {
      if (!parts.has(t.partIndex)) parts.set(t.partIndex, []);
      parts.get(t.partIndex).push(t);
    });

    parts.forEach((pts, partIndex) => {
      if (pts.length > 2) return;
      const ids = new Set(pts.map((t) => t.id));
      const mine = events.filter((e) => ids.has(e.track));
      const onsets = new Map();
      mine.forEach((e) => {
        const k = e.start.toFixed(4);
        if (!onsets.has(k)) onsets.set(k, []);
        onsets.get(k).push(e);
      });

      if (pts.length === 1) {
        // Only split a single-voice staff if it is mostly two-note chords.
        let chordy = 0;
        onsets.forEach((g) => { if (new Set(g.map((e) => e.midi)).size >= 2) chordy++; });
        if (chordy < onsets.size * 0.3) return;
        const t0 = pts[0];
        const extra = { id: tracks.length, key: t0.key + "|lower", partIndex, voice: t0.voice + "b", partName: t0.partName, partAbbr: t0.partAbbr, sum: 0, count: 0 };
        tracks.push(extra);
        pts = [t0, extra];
      }

      // Which voice is higher overall?
      const avg = (id) => {
        const n = mine.filter((e) => e.track === id);
        return n.length ? n.reduce((s, e) => s + e.midi, 0) / n.length : -1;
      };
      const [upper, lower] = avg(pts[0].id) >= avg(pts[1].id) ? [pts[0].id, pts[1].id] : [pts[1].id, pts[0].id];

      const out = [];
      const busyUntil = { [upper]: -1, [lower]: -1 };
      const add = (e, track) => {
        out.push({ track, midi: e.midi, start: e.start, dur: e.dur });
        busyUntil[track] = Math.max(busyUntil[track], e.start + e.dur);
      };
      [...onsets.keys()].sort((a, b) => a - b).forEach((k) => {
        const group = onsets.get(k).sort((a, b) => b.midi - a.midi); // high to low
        const tracksHere = new Set(group.map((e) => e.track));
        const s = group[0].start;
        if (tracksHere.size >= 2) {
          // Both voices wrote their own notes: keep the highest for upper, lowest for lower.
          const up = group.filter((e) => e.track === upper);
          const lo = group.filter((e) => e.track === lower);
          add(up[0], upper);
          add(lo[lo.length - 1], lower);
        } else if (group.length >= 2) {
          add(group[0], upper);                 // chord on one stem
          add(group[group.length - 1], lower);
        } else {
          const e = group[0];
          const other = e.track === upper ? lower : upper;
          add(e, e.track);
          if (busyUntil[other] <= s + EPS) add(e, other); // unison: both sing it
        }
      });

      // Replace this staff's events with the untangled ones.
      for (let i = events.length - 1; i >= 0; i--) if (ids.has(events[i].track)) events.splice(i, 1);
      events.push(...out);
    });
    events.sort((a, b) => a.start - b.start || a.track - b.track);
  }

  function parse(xmlString) {
    const doc = new DOMParser().parseFromString(xmlString, "application/xml");
    if (doc.querySelector("parsererror")) throw new Error("This file is not valid MusicXML.");
    const root = doc.querySelector("score-partwise");
    if (!root) throw new Error("Only 'partwise' MusicXML files are supported (the usual kind).");

    const partNames = {};
    const partAbbrs = {};
    doc.querySelectorAll("part-list > score-part").forEach((sp) => {
      partNames[sp.getAttribute("id")] = txt(sp, "part-name") || sp.getAttribute("id");
      partAbbrs[sp.getAttribute("id")] = txt(sp, "part-abbreviation") || "";
    });

    const trackMap = new Map(); // key -> track
    const events = [];
    let measures = [];
    let total = 0;
    let tempo = null;
    let beatsPerBar = 4;

    directChildren(root, "part").forEach((part, partIndex) => {
      const pid = part.getAttribute("id");
      let divisions = 1;
      let measureStart = 0;
      const partMeasures = [];
      const openTies = new Map(); // trackKey|midi -> event

      directChildren(part, "measure").forEach((measure) => {
        partMeasures.push(measureStart);
        let cursor = 0; // in quarters, relative to measure start
        let maxReached = 0;
        let lastNoteStart = 0;

        Array.from(measure.children).forEach((el) => {
          switch (el.tagName) {
            case "attributes": {
              const d = txt(el, "divisions");
              if (d) divisions = parseFloat(d);
              const b = txt(el, "time > beats");
              const bt = txt(el, "time > beat-type");
              if (b && bt && partIndex === 0 && partMeasures.length === 1) {
                beatsPerBar = (parseFloat(b) * 4) / parseFloat(bt);
              }
              break;
            }
            case "direction":
            case "sound": {
              const s = el.tagName === "sound" ? el : el.querySelector("sound");
              if (s && s.getAttribute("tempo") && tempo === null) tempo = parseFloat(s.getAttribute("tempo"));
              break;
            }
            case "backup":
              cursor -= parseFloat(txt(el, "duration") || 0) / divisions;
              break;
            case "forward":
              cursor += parseFloat(txt(el, "duration") || 0) / divisions;
              maxReached = Math.max(maxReached, cursor);
              break;
            case "note": {
              if (el.querySelector("grace")) break;
              const dur = parseFloat(txt(el, "duration") || 0) / divisions;
              const isChord = !!el.querySelector("chord");
              const start = isChord ? lastNoteStart : cursor;
              if (!isChord) {
                lastNoteStart = cursor;
                cursor += dur;
                maxReached = Math.max(maxReached, cursor);
              }
              const pitch = el.querySelector("pitch");
              if (!pitch || el.querySelector("rest")) break;

              const midi = (parseInt(txt(pitch, "octave"), 10) + 1) * 12 +
                STEP[txt(pitch, "step")] + parseFloat(txt(pitch, "alter") || 0);
              const voice = txt(el, "voice") || "1";
              const key = pid + "|" + voice;
              if (!trackMap.has(key)) {
                trackMap.set(key, { id: trackMap.size, key, partIndex, voice,
                  partName: partNames[pid] || pid, partAbbr: partAbbrs[pid] || "", sum: 0, count: 0 });
              }
              const track = trackMap.get(key);
              const absStart = measureStart + start;
              const ties = Array.from(el.querySelectorAll(":scope > tie")).map((t) => t.getAttribute("type"));
              const tieKey = key + "|" + midi;

              if (ties.includes("stop") && openTies.has(tieKey)) {
                const ev = openTies.get(tieKey);
                ev.dur = absStart + dur - ev.start;
                if (!ties.includes("start")) openTies.delete(tieKey);
              } else {
                const ev = { track: track.id, midi, start: absStart, dur };
                events.push(ev);
                track.sum += midi;
                track.count++;
                if (ties.includes("start")) openTies.set(tieKey, ev);
              }
              break;
            }
          }
        });
        measureStart += maxReached;
      });

      if (partIndex === 0) measures = partMeasures;
      total = Math.max(total, measureStart);
    });

    if (!events.length) throw new Error("No notes found in this file.");

    const tracks = Array.from(trackMap.values());
    splitSharedStaves(tracks, events);
    tracks.forEach((t) => {
      const mine = events.filter((e) => e.track === t.id);
      t.count = mine.length;
      t.avgMidi = mine.length ? mine.reduce((s, e) => s + e.midi, 0) / mine.length : 0;
    });
    // Name the tracks. Four tracks = treat as SATB, ordered high to low.
    const byPitch = [...tracks].sort((a, b) => b.avgMidi - a.avgMidi);
    const partTrackCount = {};
    tracks.forEach((t) => (partTrackCount[t.partIndex] = (partTrackCount[t.partIndex] || 0) + 1));
    byPitch.forEach((t, i) => {
      // A staff's own name ("Soprano") only names the voice if it's the staff's ONLY voice;
      // a staff called "Soprano" that also carries the alto line must not name both "Soprano".
      const generic = partTrackCount[t.partIndex] === 1 &&
        SATB.find((n) => t.partName.toLowerCase().startsWith(n.toLowerCase()));
      if (tracks.length === 4) t.name = SATB[i];
      else if (generic) t.name = generic;
      else t.name = partTrackCount[t.partIndex] > 1 ? `${t.partName} (voice ${t.voice})` : t.partName;
      // A track can be shown/hidden on the score only if it owns its whole staff group.
      t.ownsInstrument = partTrackCount[t.partIndex] === 1;
    });

    events.sort((a, b) => a.start - b.start || a.track - b.track);
    return { tracks, events, measures, total, tempo: tempo || 90, beatsPerBar };
  }

  window.MusicXMLParser = { parse };
})();
