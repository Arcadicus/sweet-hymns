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

    // Name the tracks. Four tracks = treat as SATB, ordered high to low.
    const tracks = Array.from(trackMap.values()).map((t) => ({ ...t, avgMidi: t.sum / t.count }));
    const byPitch = [...tracks].sort((a, b) => b.avgMidi - a.avgMidi);
    const partTrackCount = {};
    tracks.forEach((t) => (partTrackCount[t.partIndex] = (partTrackCount[t.partIndex] || 0) + 1));
    byPitch.forEach((t, i) => {
      const generic = SATB.find((n) => t.partName.toLowerCase().startsWith(n.toLowerCase()));
      if (generic) t.name = generic;
      else if (tracks.length === 4) t.name = SATB[i];
      else t.name = partTrackCount[t.partIndex] > 1 ? `${t.partName} (voice ${t.voice})` : t.partName;
      // A track can be shown/hidden on the score only if it owns its whole staff group.
      t.ownsInstrument = partTrackCount[t.partIndex] === 1;
    });

    events.sort((a, b) => a.start - b.start || a.track - b.track);
    return { tracks, events, measures, total, tempo: tempo || 90, beatsPerBar };
  }

  window.MusicXMLParser = { parse };
})();
