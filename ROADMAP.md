# Sweet Hymns roadmap

Live at **https://arcadicus.github.io/sweet-hymns/**

## ✅ Done

**Core**
- Sheet music with a following highlight; click a note to jump; auto-scroll
- Four voices with Focus / Solo / Mute / volume, from the voice strip or the score's voice names
- Tempo, key shift, loop, count-in; notes size slider (Ctrl + scroll / pinch)
- 7 playable hymns (3 written for the app, 1 from Open Hymnal, 2 from Timeless Truths,
  plus the Doxology); Gambrel songs from their Facebook reel captions, with sources and videos
- MusicXML import, including hymnal-style shared staves split into 4 voices

**Look**
- Liquid-glass panels, warm light/dark themes, Barlow Semi Condensed font
- Nature photo backgrounds from Unsplash (default: Miroslav Hradel, stored locally as fallback)
- Rustic note-cross logo / favicon

**Accounts** (Supabase): email link + Google sign-in; favorites, saved photos, settings and tempos sync

**Settings & usability (Nov 30, 2026)**
- Settings page: Appearance (theme, accent color, glass, text size, reduce motion) ·
  Backgrounds (on/off, softness, shuffle source, **saved photos gallery** + browse all) ·
  Sheet music (notes size, default lyrics, voice names, highlight, auto-scroll position) ·
  Practice (My voice, focus level, count-in, starting note, sound: choir/piano/organ, metronome) ·
  Account (sync now, sign out, download my data, request deletion) · About
- Shareable hymn links (`…/sweet-hymns/#amazing-grace`) + share button
- First-visit welcome: "Which part do you sing?"
- Keyboard shortcuts (`?` shows the list)
- Verse picker for multi-verse hymns (chorus always shown)
- Drag across bars to loop them (phone: press and hold, then drag)
- Phone: pinch the music to resize notes, compact play bar, bigger tap targets, swipe the library
- Smart word spacing slider (live over the music, words never overlap) · Isolate 🎯 a voice
- Phone performance: no score redraws on address-bar resizes; Lite mode (no glass blur) automatic
  on phones/slower devices (Settings → Appearance → Performance)
- Random background photo each visit; Hradel's built-in photo if it doesn't load within 10 s

## 🔜 Next

| # | Item | Notes |
|---|---|---|
| 1 | **Better sound** | Recorded samples (choir/piano/organ) instead of synthesized; adds download size |
| 2 | **Install as an app (PWA)** | Home-screen icon; hymns you've opened work offline |
| 3 | **Search inside lyrics + tag filters** | "tempest-tossed" finds Count Your Blessings; filter by Gambrel, Catholic hymnals… |
| 4 | **Continue where you left off** | Remember position per hymn; "recently practiced" list |
| 5 | **Practice tracking** | Mark hymns "learned", practice time per hymn |
| 6 | **Play all verses** | Repeat the music once per verse, showing each verse's words in turn |
| 7 | **Compressed .mxl import** | MuseScore's default export format |

## 🌱 Later

- Print / save the sheet music as PDF
- Key shift that also changes the printed notes
- Tempo ramp: start slow, a little faster each loop
- Microphone pitch feedback
- More playable Gambrel hymns as they post new songs

## 📚 Phase 2: your own set lists
- Upload MusicXML / .mxl (playable) and PDFs (view only) to your account; private by default
- Build practice set lists; works with practice tracking
- Guide: turning a PDF into MusicXML with MuseScore / Audiveris

## 👥 Phase 3: community
- Choir groups with shared set lists; comments on hymns
- Facebook sign-in (needs a Facebook developer app + review)
- Google sign-in logo (120×120 PNG of the note-cross; triggers Google's brand review)
