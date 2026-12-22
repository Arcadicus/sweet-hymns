/* Copyright (C) 2026 Gethro Omilda. SPDX-License-Identifier: AGPL-3.0-only. See LICENSE and NOTICE. */
/*
 * Playback engine (plain Web Audio, no dependencies).
 *
 * A look-ahead scheduler turns the parsed events into synth notes a little
 * ahead of time, so tempo, mute/solo, volume, loop and key changes all take
 * effect immediately while playing.
 */
(function () {
  const LOOKAHEAD = 0.12; // seconds of audio scheduled ahead
  const TICK_MS = 25;

  class Player {
    constructor() {
      this.ctx = null;
      this.song = null;
      this.bpm = 90;
      this.transpose = 0;
      this.loop = null; // { start, end } in quarters
      this.countIn = false;
      this.playing = false;
      this.anchorTime = 0; // ctx time where anchorPos plays
      this.anchorPos = 0; // quarter-note position
      this.scheduledTo = 0; // quarter position scheduled up to
      this.nextIndex = 0;
      this.pausedPos = 0;
      this.trackGains = [];
      this.trackState = []; // { volume, mute, solo }
      this.activeVoices = new Set();
      this.onEnd = null;
      this.timer = null;
      this.sound = "choir";        // "choir" | "piano" | "organ"
      this.metronome = false;      // click on every beat while playing
      this.startNoteTrack = null;  // play this voice's first note before starting
      this.nextBeat = 0;
    }

    ensureContext() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.8;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.ratio.value = 3;
      this.master.connect(comp).connect(this.ctx.destination);
      this.buildTrackGains();
    }

    load(song) {
      this.stop();
      this.song = song;
      this.bpm = song.tempo;
      this.pausedPos = 0;
      this.loop = null;
      this.trackState = song.tracks.map(() => ({ volume: 1, mute: false, solo: false }));
      if (this.ctx) this.buildTrackGains();
    }

    buildTrackGains() {
      this.trackGains.forEach((g) => g.disconnect());
      if (!this.song) return;
      this.trackGains = this.song.tracks.map(() => {
        const g = this.ctx.createGain();
        g.connect(this.master);
        return g;
      });
      this.applyMix();
    }

    effectiveGain(i) {
      const s = this.trackState[i];
      const anySolo = this.trackState.some((t) => t.solo);
      if (s.mute) return 0;
      if (anySolo && !s.solo) return 0;
      return s.volume;
    }

    applyMix() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.trackGains.forEach((g, i) => g.gain.setTargetAtTime(this.effectiveGain(i), now, 0.03));
    }

    setTrack(i, patch) {
      Object.assign(this.trackState[i], patch);
      this.applyMix();
    }

    // --- timing -------------------------------------------------------
    secPerQuarter() {
      return 60 / this.bpm;
    }

    position() {
      if (!this.playing) return this.pausedPos;
      const pos = this.anchorPos + (this.ctx.currentTime - this.anchorTime) / this.secPerQuarter();
      return Math.max(this.anchorPos < 0 ? pos : 0, pos);
    }

    timeAt(pos) {
      return this.anchorTime + (pos - this.anchorPos) * this.secPerQuarter();
    }

    setTempo(bpm) {
      if (this.playing) {
        const pos = this.position();
        this.anchorTime = this.ctx.currentTime;
        this.anchorPos = pos;
      }
      this.bpm = bpm;
    }

    setLoop(loop) {
      this.loop = loop;
      if (this.playing && loop) {
        const pos = this.position();
        if (pos < loop.start || pos >= loop.end) this.seek(loop.start);
      }
    }

    indexAt(pos) {
      const ev = this.song.events;
      let lo = 0, hi = ev.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (ev[mid].start < pos - 1e-6) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    }

    // --- transport ----------------------------------------------------
    async play() {
      if (!this.song || this.playing) return;
      this.ensureContext();
      if (this.ctx.state === "suspended") await this.ctx.resume();
      let start = this.pausedPos;
      if (start >= this.song.total - 1e-6) start = 0;
      if (this.loop && (start < this.loop.start || start >= this.loop.end)) start = this.loop.start;

      const lead = 0.06;
      let t0 = this.ctx.currentTime + lead;
      // "Play my starting note": sound your part's first note for a beat, then a short breath.
      if (this.startNoteTrack !== null && this.startNoteTrack !== undefined) {
        const first = this.song.events.find((e) => e.track === this.startNoteTrack && e.start >= start - 1e-6);
        if (first) {
          const len = this.secPerQuarter() * 1.4;
          this.note(first, t0, len);
          t0 += len + this.secPerQuarter() * 0.6;
        }
      }
      if (this.countIn) {
        const beats = Math.round(this.song.beatsPerBar) || 4;
        for (let b = 0; b < beats; b++) this.click(t0 + b * this.secPerQuarter(), b === 0);
        // Anchor so the count-in shows as negative position.
        this.anchorPos = start - beats;
        this.anchorTime = t0;
      } else {
        this.anchorPos = start;
        this.anchorTime = t0;
      }
      this.scheduledTo = start;
      this.nextIndex = this.indexAt(start);
      this.nextBeat = Math.ceil(start - 1e-6);
      this.playing = true;
      this.tick();
      this.timer = setInterval(() => this.tick(), TICK_MS);
    }

    pause() {
      if (!this.playing) return;
      this.pausedPos = Math.max(0, this.position());
      this.halt();
    }

    stop() {
      this.halt();
      this.pausedPos = this.loop ? this.loop.start : 0;
    }

    halt() {
      this.playing = false;
      clearInterval(this.timer);
      this.timer = null;
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.activeVoices.forEach((v) => {
        try {
          v.env.gain.cancelScheduledValues(now);
          v.env.gain.setTargetAtTime(0, now, 0.02);
          v.oscs.forEach((o) => o.stop(now + 0.15));
        } catch (e) { /* already stopped */ }
      });
      this.activeVoices.clear();
    }

    seek(pos) {
      pos = Math.max(0, Math.min(pos, this.song ? this.song.total : 0));
      if (this.playing) {
        this.halt();
        this.pausedPos = pos;
        const ci = this.countIn;
        this.countIn = false;
        this.play();
        this.countIn = ci;
      } else {
        this.pausedPos = pos;
      }
    }

    tick() {
      if (!this.playing) return;
      const horizon = this.ctx.currentTime + LOOKAHEAD;
      const ev = this.song.events;
      let guard = 0;
      while (guard++ < 8) {
        const endPos = this.loop ? this.loop.end : this.song.total;
        const horizonPos = this.anchorPos + (horizon - this.anchorTime) / this.secPerQuarter();
        const until = Math.min(horizonPos, endPos);

        while (this.nextIndex < ev.length && ev[this.nextIndex].start < until - 1e-6) {
          const e = ev[this.nextIndex++];
          if (e.start < this.scheduledTo - 1e-6) continue;
          let dur = e.dur;
          if (e.start + dur > endPos) dur = endPos - e.start;
          this.note(e, this.timeAt(e.start), dur * this.secPerQuarter());
        }
        // Metronome: a soft click on every beat (louder on the first beat of a bar).
        if (this.metronome) {
          const bpb = Math.round(this.song.beatsPerBar) || 4;
          const first = this.song.measures.length > 1 ? this.song.measures[1] % bpb : 0; // pickup bars
          while (this.nextBeat < until - 1e-6) {
            if (this.nextBeat >= this.scheduledTo - 1e-6) {
              this.click(this.timeAt(this.nextBeat), ((this.nextBeat - first) % bpb + bpb) % bpb === 0, 0.18);
            }
            this.nextBeat++;
          }
        }
        this.scheduledTo = Math.max(this.scheduledTo, until);

        if (horizonPos < endPos) break;
        // Reached the end of the loop or the piece within this window.
        const endTime = this.timeAt(endPos);
        if (this.loop) {
          this.anchorTime = endTime;
          this.anchorPos = this.loop.start;
          this.scheduledTo = this.loop.start;
          this.nextIndex = this.indexAt(this.loop.start);
          this.nextBeat = Math.ceil(this.loop.start - 1e-6);
          continue;
        }
        const wait = Math.max(0, (endTime - this.ctx.currentTime) * 1000);
        clearInterval(this.timer);
        this.timer = null;
        setTimeout(() => {
          if (!this.playing) return;
          this.playing = false;
          this.pausedPos = this.song.total;
          if (this.onEnd) this.onEnd();
        }, wait + 200);
        break;
      }
    }

    // --- sound --------------------------------------------------------
    note(e, when, dur) {
      const ctx = this.ctx;
      const midi = e.midi + this.transpose;
      const freq = 440 * Math.pow(2, (midi - 69) / 12);
      const out = this.trackGains[e.track];
      if (!out) return;
      when = Math.max(when, ctx.currentTime);

      // Three simple synthesized sounds (Settings → Practice & playback → Sound):
      //   choir: soft "ooh" (two detuned oscillators, gentle filter, vibrato)
      //   piano: bright attack that fades away
      //   organ: steady pipe-organ-like tone (fundamental + octave)
      const P = {
        choir: { t1: "sawtooth", t2: "triangle", m1: 0.35, m2: 0.65, oct: 1, detune: 7, vib: 0.004, peak: 0.16, attack: 0.05, release: 0.12, cutoff: 2.2, decay: false },
        piano: { t1: "triangle", t2: "sine", m1: 0.75, m2: 0.25, oct: 2, detune: 0, vib: 0, peak: 0.24, attack: 0.006, release: 0.18, cutoff: 4, decay: true },
        organ: { t1: "sine", t2: "sine", m1: 0.62, m2: 0.38, oct: 2, detune: 0, vib: 0.0012, peak: 0.15, attack: 0.025, release: 0.07, cutoff: 3, decay: false },
      }[this.sound] || null;
      const s = P || { t1: "sawtooth", t2: "triangle", m1: 0.35, m2: 0.65, oct: 1, detune: 7, vib: 0.004, peak: 0.16, attack: 0.05, release: 0.12, cutoff: 2.2, decay: false };

      const env = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = Math.min(6000, 900 + freq * s.cutoff);
      filter.Q.value = 0.7;

      const o1 = ctx.createOscillator();
      o1.type = s.t1;
      o1.frequency.value = freq;
      const o2 = ctx.createOscillator();
      o2.type = s.t2;
      o2.frequency.value = freq * s.oct;
      o2.detune.value = s.detune;

      const vib = ctx.createOscillator();
      vib.frequency.value = 5.2;
      const vibDepth = ctx.createGain();
      vibDepth.gain.value = 0;
      vibDepth.gain.setValueAtTime(0, when);
      vibDepth.gain.linearRampToValueAtTime(freq * s.vib, when + Math.min(0.5, dur * 0.6));
      vib.connect(vibDepth);
      vibDepth.connect(o1.frequency);
      vibDepth.connect(o2.frequency);

      const mix1 = ctx.createGain();
      mix1.gain.value = s.m1;
      const mix2 = ctx.createGain();
      mix2.gain.value = s.m2;
      o1.connect(mix1).connect(filter);
      o2.connect(mix2).connect(filter);
      filter.connect(env).connect(out);

      const peak = s.peak;
      const attack = s.attack;
      const release = s.release;
      const holdEnd = when + Math.max(attack, dur - 0.03);
      env.gain.setValueAtTime(0, when);
      env.gain.linearRampToValueAtTime(peak, when + attack);
      if (s.decay) {
        // piano: the note fades on its own while held
        env.gain.setTargetAtTime(peak * 0.12, when + attack, 0.45);
        env.gain.setTargetAtTime(0.0001, holdEnd, release / 3);
      } else {
        env.gain.setValueAtTime(peak * 0.92, holdEnd);
        env.gain.linearRampToValueAtTime(0, holdEnd + release);
      }

      const stopAt = holdEnd + release + 0.05;
      const voice = { env, oscs: [o1, o2, vib] };
      [o1, o2, vib].forEach((o) => { o.start(when); o.stop(stopAt); });
      this.activeVoices.add(voice);
      o1.onended = () => this.activeVoices.delete(voice);
    }

    click(when, accent, volume = 0.4) {
      const ctx = this.ctx;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = accent ? 1500 : 1000;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(accent ? volume : volume * 0.7, when + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.06);
      o.connect(g).connect(ctx.destination);
      o.start(when);
      o.stop(when + 0.08);
    }
  }

  window.HymnPlayer = Player;
})();
