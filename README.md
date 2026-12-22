# Sweet Hymns: hymn practice

A small web app for learning SATB hymns. It shows the sheet music, plays it back,
and lets you isolate, focus or mute each voice.

## Run it

Python serves the folder (no install needed):

```powershell
python -m http.server 5173 --directory D:\Code\hymnal-practice
```

Then open http://localhost:5173. Opening `index.html` directly does **not** work,
because the browser blocks local scripts.

## What it does

- **Sheet music** drawn by OpenSheetMusicDisplay, with a cursor that follows playback.
- **Click a voice name on the score** (Soprano, Alto… or S, A… on later lines) to open
  an icon toolbar beside it: 🔍 Focus, 🎧 Solo, 🔇 Mute, 🔊 Volume (pop-up slider).
  The name turns the voice's color when focused or soloed, and grey when silent.
- **Voices** panel: per voice you get *Focus* (your part loud, others soft), *Solo*, *Mute*,
  volume, and *Staff* (show or hide that line on the score).
- **Transport**: play/pause (Space), back to start, seek bar, tempo 40–160,
  key shift ±7 semitones (audio only), loop bars A–B, one-bar count-in.
- **Open a MusicXML file** (`.musicxml` / `.xml`). Two-staff hymnal files are split
  into Soprano/Alto/Tenor/Bass automatically.
- Remembers your tempo per hymn and the last hymn you opened.
- **Library**: playable now: Old Hundredth (Doxology), Amazing Grace, Joyful Joyful We Adore Thee.
  Listed with sources + videos, waiting for a MusicXML score: In the Sweet By and By,
  It Is Well with My Soul, Blessed Assurance, He Leadeth Me, Nearer My God to Thee.
  Each hymn shows its sources (Hymnary.org, Open Hymnal…) and "hear it sung" video links.
- **Sung by the Gambrels** (from captions on their public Facebook reels, 2026-11-29):
  Nothing but the Blood, Count Your Blessings, Great Is Thy Faithfulness (public domain);
  Happy Am I (rights unclear); The Wise Man Built His House, Give Thanks, Sweet Beulah Land
  (copyrighted, so listed with links only, no score).
- **Layout**: the music column is always centered; the library is a drawer on the left edge
  that slides over the page (blurs it on big screens, dims it on phones).
- **Click anywhere on the music** to jump the player (cursor + progress bar) to that note.
- **Auto-scroll** (switch in the play bar, on by default) keeps the line being played in view.
- **Notes size** slider (50–200%) resizes the notes and words inside the score, not the
  section. Ctrl + scroll and Ctrl +/−/0 drive this slider instead of zooming the page.
- **♡ Favorite hymns**: heart next to the title or on any hymn in the library; favorites
  get their own group at the top of the library.
- **Saved backgrounds**: bookmark button saves the current photo; with 2+ saved, shuffle
  only cycles through your saved ones. Download button uses Unsplash's official download link.
- **Default background**: on for new visitors, showing Miroslav Hradel's field photo from a
  local copy (`img/default-bg.jpg`), which is also the fallback if Unsplash can't be reached.
  Each browser remembers its chosen photo (and it syncs when signed in).
- **Nature backgrounds**: the photo button in the top bar turns on a landscape photo from
  Unsplash (22 hand-picked, free-license photos in `js/backgrounds.js`, each credited to its
  photographer); the shuffle button next to it shows a different one.

## Settings, sharing & shortcuts

- **Settings page** (gear icon): appearance, backgrounds (with a saved-photos gallery),
  sheet music, practice & playback, account, about. Code: `js/settings.js`; every setting has
  a default in `PREF_DEFAULTS` (`js/app.js`) and syncs to the account when signed in.
- **Shareable links**: `…/sweet-hymns/#amazing-grace` opens that hymn; share button by the title.
- **Keyboard**: Space, ← →, Home, L, F, M, + −, `?` for the list.
- **Verse picker** on multi-verse hymns; **drag across bars** to loop them.
- **Word spacing** (Settings → Sheet music → "adjust on the music"): a slider that floats
  over the score. After every redraw the app checks neighbouring words; where they'd
  touch it widens just those bars (then, if needed, eases the overall spacing), so words
  never overlap.
- **Isolate 🎯** (voice strip / score toolbar / key `I`): hear only that voice and hide the
  other staves, so more of your line fits on screen.
- **Phones**: pinch the music to resize notes, swipe from the left edge for the library.

See **ROADMAP.md** for what's next.

## Accounts (optional, Phase 1)

Sign in with Google or an emailed link; favorites, saved backgrounds and settings sync
across devices (Supabase free tier). Off until `js/config.js` is filled in; see
**SETUP-ACCOUNTS.md**. Database rules are in `supabase/schema.sql`, the privacy page is
`privacy.html` (replace `[your contact email]` before going public).

## Files

| File | Job |
|---|---|
| `index.html` | Page layout |
| `styles.css` | Look: light = KlangFlow palette, dark = TEKAMOLO palette, liquid-glass panels, Outfit font. **All colors are tokens at the top** |
| `js/hymns.js` | Built-in library, written in a compact format, converted to MusicXML |
| `js/musicxml.js` | Reads MusicXML into per-voice notes for playback |
| `js/player.js` | Web Audio choir synth + scheduler (mute/solo/tempo/loop work live) |
| `js/app.js` | Ties it all together |

## Adding hymns

**Public domain only.** Roughly, that means text and tune published before 1930.
Modern arrangements are usually still under copyright.

1. Easiest: download a MusicXML file from the Open Hymnal Project or CPDL and use
   *Open a MusicXML file*.
2. Built-in: add an entry to `js/hymns.js` (see the Old Hundredth example).

## Known limits / next steps

- `.mxl` (compressed) files are not read yet. Export as uncompressed `.musicxml`.
- Repeats and 1st/2nd endings are not expanded in playback.
- Key shift changes the sound, not the printed notes.
- Ideas: more built-in hymns, click-a-bar-to-jump, multiple verses, mic pitch check,
  offline/PWA install.

## License

© 2026 Gethro Omilda. The code is under the [AGPL-3.0](LICENSE), with a credit term in [NOTICE](NOTICE).
The hymns are public domain, and the photos keep the Unsplash License.
