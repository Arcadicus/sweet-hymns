/* Copyright (C) 2026 Gethro Omilda. SPDX-License-Identifier: AGPL-3.0-only. See LICENSE and NOTICE. */
/*
 * Built-in hymn library.
 *
 * Each playable hymn is written in a compact format and turned into MusicXML
 * at load time, so every song (built-in or imported) goes through one pipeline:
 *   MusicXML  ->  OpenSheetMusicDisplay (sheet music)
 *   MusicXML  ->  musicxml.js parser     (playback events per voice)
 *
 * Only public-domain texts and tunes belong here. Melodies follow the
 * traditional public-domain hymnal versions; the four-part harmonies are
 * written for this app.
 *
 * Note format: "G4/2" = pitch G4 lasting 2 quarter-beats; "F#4/1", "Bb3/0.5".
 * Rests: "r/1".
 * Lyrics: one token per sung syllable of the FIRST part (usually Soprano).
 *   "bless-" continues into the next syllable; "_" = held note, no new syllable.
 *   Lower parts get each syllable on whichever note starts at the same moment.
 *
 * Entries with `noScore: true` have sources and videos but no built-in score
 * yet: open a MusicXML file of them from the links to practice.
 */
(function () {
  const yt = (q) => "https://www.youtube.com/results?search_query=" + encodeURIComponent(q);

  const HYMNS = [
    {
      id: "old-hundredth",
      title: "Old Hundredth (Doxology)",
      subtitle: "Praise God, from whom all blessings flow",
      credits: [
        "Text: Thomas Ken, 1674 (public domain)",
        "Tune: OLD HUNDREDTH, Genevan Psalter, 1551 (public domain)",
        "SATB harmony: arranged for this app",
      ],
      sources: [
        { label: "Hymnary.org: this hymn in published hymnals", url: "https://hymnary.org/hymn/PsH/637" },
        { label: "GodTube: hymn history & lyrics", url: "https://www.godtube.com/popular-hymns/praise-god-from-whom-all-blessings-flow/" },
      ],
      videos: [
        { label: "2 teens sing the Doxology in a cathedral (GodTube)", url: "https://www.godtube.com/watch/?v=YYZZGLNX" },
        { label: "More versions on YouTube", url: yt("Doxology Old Hundredth a cappella family") },
      ],
      tags: ["Doxology", "Praise", "In Catholic hymnals"],
      tempo: 84,
      key: 1,
      time: [4, 4],
      fermatas: [7, 15, 23, 31],
      lyrics:
        "Praise God from whom all bless- ings flow; " +
        "Praise him, all crea- tures here be- low; " +
        "Praise him a- bove, ye heav'n- ly host: " +
        "Praise Fa- ther, Son, and Ho- ly Ghost.",
      parts: {
        Soprano:
          "G4/2 G4/1 F#4/1 E4/1 D4/1 G4/1 A4/1 B4/2 " +
          "B4/2 B4/1 B4/1 A4/1 G4/1 C5/1 B4/1 A4/2 " +
          "G4/2 A4/1 B4/1 A4/1 G4/1 E4/1 F#4/1 G4/2 " +
          "D5/2 B4/1 G4/1 A4/1 C5/1 B4/1 A4/1 G4/2",
        Alto:
          "D4/2 E4/1 D4/1 B3/1 B3/1 D4/1 D4/1 D4/2 " +
          "G4/2 G4/1 G4/1 F#4/1 E4/1 E4/1 D4/1 D4/2 " +
          "D4/2 D4/1 D4/1 D4/1 E4/1 C4/1 D4/1 D4/2 " +
          "G4/2 G4/1 E4/1 F#4/1 E4/1 D4/1 C4/1 B3/2",
        Tenor:
          "B3/2 B3/1 A3/1 G3/1 G3/1 B3/1 F#3/1 G3/2 " +
          "D4/2 E4/1 D4/1 D4/1 B3/1 G3/1 G3/1 F#3/2 " +
          "B3/2 A3/1 G3/1 F#3/1 B3/1 G3/1 A3/1 B3/2 " +
          "B3/2 E4/1 C4/1 D4/1 A3/1 G3/1 F#3/1 G3/2",
        Bass:
          "G2/2 E3/1 D3/1 E3/1 G2/1 G3/1 D3/1 G2/2 " +
          "G3/2 E3/1 B2/1 D3/1 E3/1 C3/1 D3/1 D3/2 " +
          "G2/2 F#2/1 G2/1 D3/1 E3/1 C3/1 D3/1 G2/2 " +
          "G3/2 E3/1 C3/1 D3/1 A2/1 D3/1 D3/1 G2/2",
      },
    },

    {
      id: "amazing-grace",
      title: "Amazing Grace",
      subtitle: "Amazing grace! how sweet the sound",
      credits: [
        "Text: John Newton, 1779 (public domain)",
        "Tune: NEW BRITAIN, American folk melody, 1829 (public domain)",
        "SATB harmony: arranged for this app",
      ],
      sources: [
        { label: "Hymnary.org: text, history & hymnals", url: "https://hymnary.org/text/amazing_grace_how_sweet_the_sound" },
        { label: "Open Hymnal Project: free scores", url: "https://openhymnal.org/" },
      ],
      videos: [
        { label: "Anthem Lights, a cappella (GodTube)", url: "https://www.godtube.com/watch/?v=GWL7PWNX" },
        { label: "Dad Harmony, a cappella (GodTube)", url: "https://www.godtube.com/watch/?v=GWL76WNX" },
        { label: "More versions on YouTube", url: yt("Amazing Grace a cappella family harmony") },
      ],
      tags: ["Grace", "Testimony", "In Catholic hymnals"],
      tempo: 80,
      key: 1,
      time: [3, 4],
      pickup: 1,
      lyrics:
        "A- maz- ing _ grace! how sweet the sound that saved a _ wretch like me! " +
        "I once was _ lost, but now am found, was blind, but _ now I see.",
      parts: {
        Soprano:
          "D4/1 G4/2 B4/0.5 G4/0.5 B4/2 A4/1 G4/2 E4/1 D4/2 D4/1 " +
          "G4/2 B4/0.5 G4/0.5 B4/2 A4/1 D5/2 B4/1 D5/2 B4/0.5 G4/0.5 " +
          "B4/2 A4/1 G4/2 E4/1 D4/2 D4/1 G4/2 B4/0.5 G4/0.5 B4/2 A4/1 G4/3",
        Alto:
          "B3/1 D4/2 D4/1 G4/2 F#4/1 E4/2 C4/1 B3/2 B3/1 " +
          "D4/2 E4/1 G4/2 F#4/1 G4/2 G4/1 G4/2 D4/1 " +
          "G4/2 F#4/1 E4/2 C4/1 B3/2 B3/1 D4/2 E4/1 G4/2 F#4/1 D4/3",
        Tenor:
          "G3/1 B3/2 G3/1 D4/2 D4/1 C4/2 G3/1 G3/2 G3/1 " +
          "B3/2 B3/1 D4/2 D4/1 B3/2 D4/1 B3/2 G3/1 " +
          "D4/2 D4/1 C4/2 G3/1 G3/2 G3/1 B3/2 B3/1 D4/2 C4/1 B3/3",
        Bass:
          "G2/1 G2/2 B2/1 G3/2 D3/1 C3/2 C3/1 G2/2 B2/1 " +
          "G2/2 E3/1 D3/2 D3/1 G2/2 G3/1 G2/2 B2/1 " +
          "G3/2 D3/1 C3/2 C3/1 G2/2 B2/1 G2/2 E3/1 D3/2 D3/1 G2/3",
      },
    },

    {
      id: "joyful-joyful",
      title: "Joyful, Joyful, We Adore Thee",
      subtitle: "Joyful, joyful, we adore thee, God of glory, Lord of love",
      credits: [
        "Text: Henry van Dyke, 1907 (public domain)",
        "Tune: HYMN TO JOY, Ludwig van Beethoven, 1824 (public domain)",
        "SATB harmony: arranged for this app",
      ],
      sources: [
        { label: "Hymnary.org: text, history & hymnals", url: "https://hymnary.org/text/joyful_joyful_we_adore_thee" },
        { label: "Hymnology Archive: the story of this hymn", url: "https://www.hymnologyarchive.com/joyful-joyful-we-adore-thee" },
      ],
      videos: [
        { label: "Flashmob version (YouTube)", url: "https://youtu.be/kbJcQYVtZMo" },
        { label: "More versions on YouTube", url: yt("Joyful Joyful We Adore Thee hymn choir") },
      ],
      tags: ["Praise", "Joy", "In Catholic hymnals"],
      tempo: 104,
      key: 2,
      time: [4, 4],
      lyrics:
        "Joy- ful, joy- ful, we a- dore thee, God of glo- ry, Lord of love; " +
        "Hearts un- fold like flowers be- fore thee, op'- ning to the sun a- bove. " +
        "Melt the clouds of sin and _ sad- ness; drive the _ dark of doubt a- way; " +
        "Giv- er of im- mor- tal glad- ness, fill us with the light of day!",
      parts: {
        Soprano:
          "F#4/1 F#4/1 G4/1 A4/1 A4/1 G4/1 F#4/1 E4/1 D4/1 D4/1 E4/1 F#4/1 F#4/1.5 E4/0.5 E4/2 " +
          "F#4/1 F#4/1 G4/1 A4/1 A4/1 G4/1 F#4/1 E4/1 D4/1 D4/1 E4/1 F#4/1 E4/1.5 D4/0.5 D4/2 " +
          "E4/1 E4/1 F#4/1 D4/1 E4/1 F#4/0.5 G4/0.5 F#4/1 D4/1 E4/1 F#4/0.5 G4/0.5 F#4/1 E4/1 D4/1 E4/1 A3/2 " +
          "F#4/1 F#4/1 G4/1 A4/1 A4/1 G4/1 F#4/1 E4/1 D4/1 D4/1 E4/1 F#4/1 E4/1.5 D4/0.5 D4/2",
        Alto:
          "D4/1 D4/1 E4/1 F#4/1 F#4/1 E4/1 D4/1 C#4/1 A3/1 B3/1 C#4/1 D4/1 D4/1.5 C#4/0.5 C#4/2 " +
          "D4/1 D4/1 E4/1 F#4/1 F#4/1 E4/1 D4/1 C#4/1 A3/1 B3/1 C#4/1 D4/1 C#4/1.5 A3/0.5 A3/2 " +
          "C#4/1 C#4/1 D4/1 B3/1 C#4/1 D4/1 D4/1 B3/1 C#4/1 D4/1 D4/1 C#4/1 A3/1 A3/1 A3/2 " +
          "D4/1 D4/1 E4/1 F#4/1 F#4/1 E4/1 D4/1 C#4/1 A3/1 B3/1 C#4/1 D4/1 C#4/1.5 A3/0.5 A3/2",
        Tenor:
          "A3/1 A3/1 B3/1 A3/1 D4/1 B3/1 A3/1 A3/1 F#3/1 F#3/1 A3/1 A3/1 A3/1.5 A3/0.5 A3/2 " +
          "A3/1 A3/1 B3/1 A3/1 D4/1 B3/1 A3/1 A3/1 F#3/1 F#3/1 A3/1 A3/1 A3/1.5 F#3/0.5 F#3/2 " +
          "A3/1 A3/1 A3/1 F#3/1 A3/1 A3/1 A3/1 F#3/1 A3/1 A3/1 A3/1 A3/1 F#3/1 G3/1 E3/2 " +
          "A3/1 A3/1 B3/1 A3/1 D4/1 B3/1 A3/1 A3/1 F#3/1 F#3/1 A3/1 A3/1 A3/1.5 F#3/0.5 F#3/2",
        Bass:
          "D3/1 F#3/1 E3/1 D3/1 D3/1 E3/1 F#3/1 A2/1 D3/1 B2/1 A2/1 D3/1 D3/1.5 A2/0.5 A2/2 " +
          "D3/1 F#3/1 E3/1 D3/1 D3/1 E3/1 F#3/1 A2/1 D3/1 B2/1 A2/1 D3/1 A2/1.5 D3/0.5 D3/2 " +
          "A2/1 A2/1 D3/1 B2/1 A2/1 D3/1 D3/1 B2/1 A2/1 D3/1 D3/1 A2/1 D3/1 C#3/1 A2/2 " +
          "D3/1 F#3/1 E3/1 D3/1 D3/1 E3/1 F#3/1 A2/1 D3/1 B2/1 A2/1 D3/1 A2/1.5 D3/0.5 D3/2",
      },
    },

    // ---- Sung by The Singing Gambrel Homestead (from their public Facebook reel captions) ----
    {
      id: "nothing-but-the-blood",
      scoreFile: "scores/nothing-but-the-blood.musicxml",
      gambrel: true,
      title: "Nothing but the Blood",
      subtitle: "What can wash away my sin?",
      credits: [
        "Words & music: Robert Lowry, 1876 (public domain)",
        "Four-part score: Timeless Truths Free Online Library",
      ],
      sources: [
        { label: "Timeless Truths: this score (PDF, MIDI, MusicXML)", url: "https://library.timelesstruths.org/music/Nothing_but_the_Blood/" },
        { label: "Hymnary.org: search this hymn", url: "https://hymnary.org/search?qu=%22nothing%20but%20the%20blood%22" },
      ],
      videos: [
        { label: "The Singing Gambrel Homestead (Facebook reel)", url: "https://www.facebook.com/reel/1627668505506552/" },
        { label: "More versions on YouTube", url: yt("Nothing but the Blood of Jesus a cappella family") },
      ],
      tags: ["Gambrel", "Gospel", "Redemption"],
    },
    {
      id: "count-your-blessings",
      scoreFile: "scores/count-your-blessings.musicxml",
      gambrel: true,
      title: "Count Your Blessings",
      subtitle: "When upon life's billows you are tempest-tossed",
      credits: [
        "Text: Johnson Oatman Jr., 1897 · Tune: BLESSINGS, Edwin O. Excell, 1897 (public domain)",
        "Four-part score: Timeless Truths Free Online Library",
      ],
      sources: [
        { label: "Timeless Truths: this score (PDF, MIDI, MusicXML)", url: "https://library.timelesstruths.org/music/Count_Your_Blessings/" },
        { label: "Hymnary.org: search this hymn", url: "https://hymnary.org/search?qu=%22count%20your%20blessings%22" },
      ],
      videos: [
        { label: "The Singing Gambrel Homestead (Facebook reel)", url: "https://www.facebook.com/reel/1886838902346026/" },
        { label: "More versions on YouTube", url: yt("Count Your Blessings hymn a cappella family") },
      ],
      tags: ["Gambrel", "Thanksgiving", "Gospel"],
    },
    {
      id: "great-is-thy-faithfulness",
      gambrel: true,
      title: "Great Is Thy Faithfulness",
      subtitle: "Great is thy faithfulness, O God my Father",
      credits: [
        "Text: Thomas O. Chisholm, 1923 · Tune & four-part setting: FAITHFULNESS, William M. Runyan, 1923",
        "Public domain in the US (published 1923); may still be protected in some other countries",
        "Transcribed from the Open Hymnal Project (2025 ed.), after Victorious Revival Songs, 1925",
      ],
      sources: [
        { label: "Open Hymnal Project: this score (PDF, MIDI, ABC)", url: "http://openhymnal.org/Lyrics/Great_Is_Thy_Faithfulness-Faithfulness_Runyan.html" },
        { label: "Hymnary.org: search this hymn", url: "https://hymnary.org/search?qu=%22great%20is%20thy%20faithfulness%22" },
      ],
      videos: [
        { label: "The Singing Gambrel Homestead (Facebook reel)", url: "https://www.facebook.com/reel/2080569955930106/" },
        { label: "More versions on YouTube", url: yt("Great Is Thy Faithfulness a cappella family") },
      ],
      tags: ["Gambrel", "Faithfulness", "In Catholic hymnals"],
      tempo: 96,
      key: -3, // E-flat major
      time: [3, 4],
      fermatas: [81],
      lyrics:
        // Verse 1
        "Great is Thy faith- ful- ness, O God my Fa- ther; There is no " +
        "sha- dow of turn- ing with Thee; Thou chan- gest not, Thy com- " +
        "pas- sions, they fail not; As Thou hast been, Thou for- ev- er will be. " +
        // Refrain
        "Great is Thy faith- ful- ness! Great is Thy faith- ful- ness! " +
        "Mor- ning by mor- ning new mer- cies I see. " +
        "All I have nee- ded Thy hand hath pro- vi- ded; " +
        "Great is Thy faith- ful- ness, Lord, un- to me!",
      parts: {
        Soprano:
          "G4/1 G4/1 G4/1 G4/1.5 F4/0.5 F4/1 Ab4/1 Ab4/1 Ab4/1 Ab4/1 G4/2 C5/1 D5/1 C5/1 " +
          "Bb4/1.5 Ab4/0.5 G4/1 F4/1 G4/1 A4/1 Bb4/3 Bb4/1 C5/1 D5/1 Eb5/1.5 D5/0.5 C5/1 " +
          "Bb4/1 Ab4/1 G4/1 G4/1 F4/2 C5/1 D5/1 Eb5/1 Eb5/1.5 Bb4/0.5 Bb4/1 G4/1 G4/1 F4/1 Eb4/3 " +
          "Bb4/1 Bb4/1 F4/1 Ab4/0.75 G4/0.25 G4/2 C5/1 C5/1 G4/1 Bb4/0.75 Ab4/0.25 Ab4/2 " +
          "Bb4/1 C5/1 D5/1 Eb5/1 Bb4/1 C5/1 D5/1 Eb5/1 C5/1 Bb4/3 " +
          "Bb4/1 C5/1 D5/1 Eb5/1.5 D5/0.5 C5/1 Bb4/1 Ab4/1 G4/1 G4/1 F4/1 r/1 " +
          "C5/1 D5/1 Eb5/1 Eb5/1.5 Bb4/0.5 Bb4/1 G4/1 Ab4/1 D4/1 Eb4/3",
        Alto:
          "Eb4/1 Eb4/1 Eb4/1 Eb4/1.5 Eb4/0.5 Eb4/1 D4/1 Eb4/1 F4/1 Eb4/1 Eb4/2 Eb4/1 Eb4/1 Eb4/1 " +
          "Eb4/1.5 D4/0.5 Eb4/1 F4/1 E4/1 Eb4/1 D4/3 Ab4/1 Ab4/1 Ab4/1 G4/1.5 Bb4/0.5 Ab4/1 " +
          "G4/1 F4/1 Eb4/1 Eb4/1 Eb4/2 F#4/1 F#4/1 F#4/1 G4/1.5 G4/0.5 G4/1 Eb4/1 D4/1 Bb3/1 Bb3/3 " +
          "D4/1 D4/1 D4/1 Eb4/0.75 Eb4/0.25 Eb4/2 E4/1 E4/1 E4/1 F4/0.75 F4/0.25 F4/2 " +
          "Ab4/1 Ab4/1 Ab4/1 G4/1 G4/1 Gb4/1 F4/1 G4/1 Eb4/1 D4/3 " +
          "Ab4/1 Ab4/1 Ab4/1 G4/1.5 Bb4/0.5 Ab4/1 G4/1 F4/1 Eb4/1 Eb4/1 Eb4/1 r/1 " +
          "F#4/1 F#4/1 F#4/1 G4/1.5 G4/0.5 G4/1 Eb4/1 D4/1 Bb3/1 Bb3/3",
        Tenor:
          "Bb3/1 Bb3/1 B3/1 C4/1.5 C4/0.5 C4/1 Bb3/1 C4/1 D4/1 C4/1 Bb3/2 Ab3/1 Bb3/1 Ab3/1 " +
          "Bb3/1.5 Bb3/0.5 Bb3/1 A3/1 Bb3/1 C4/1 Bb3/3 D4/1 D4/1 Bb3/1 Bb3/1.5 C4/0.5 D4/1 " +
          "Eb4/1 C4/1 Bb3/1 C4/1 C4/2 Eb4/1 D4/1 C4/1 Bb3/1.5 Eb4/0.5 Eb4/1 C4/1 Bb3/1 Ab3/1 G3/3 " +
          "F3/1 F3/1 Bb3/1 C4/0.75 Bb3/0.25 Bb3/2 Bb3/1 G3/1 C4/1 Db4/0.75 C4/0.25 C4/2 " +
          "D4/1 D4/1 Bb3/1 Bb3/1 Bb3/1 Bb3/1 Bb3/1 Bb3/1 A3/1 Bb3/3 " +
          "D4/1 D4/1 Bb3/1 Bb3/1.5 C4/0.5 D4/1 Eb4/1 C4/1 Bb3/1 C4/1 C4/1 r/1 " +
          "Eb4/1 D4/1 C4/1 Bb3/1.5 Eb4/0.5 Eb4/1 Bb3/1 F3/1 Ab3/1 G3/3",
        Bass:
          "Eb3/1 Eb3/1 Eb3/1 Ab2/1.5 Ab2/0.5 Ab2/1 Bb2/1 Bb2/1 Bb2/1 Eb3/1 Eb3/2 Ab3/1 Ab3/1 Ab3/1 " +
          "G3/1.5 F3/0.5 Eb3/1 C3/1 C3/1 F3/1 Bb2/3 Bb3/1 Bb3/1 Bb3/1 Eb3/1.5 Eb3/0.5 Eb3/1 " +
          "Eb3/1 F3/1 G3/1 Ab3/1 Ab3/2 A3/1 A3/1 A3/1 Bb3/1.5 Bb3/0.5 Bb3/1 Bb2/1 Bb2/1 Bb2/1 Eb3/3 " +
          "Bb2/1 Bb2/1 Bb2/1 Eb3/0.75 Eb3/0.25 Eb3/2 C3/1 C3/1 C3/1 F3/0.75 F3/0.25 F3/2 " +
          "Bb2/1 Bb2/1 Bb2/1 Eb3/1 Eb3/1 Eb3/1 F3/1 F3/1 F3/1 Bb2/3 " +
          "Bb3/1 Bb3/1 Bb3/1 Eb3/1.5 Eb3/0.5 Eb3/1 Eb3/1 F3/1 G3/1 Ab3/1 Ab3/1 r/1 " +
          "A3/1 A3/1 A3/1 Bb3/1.5 Bb3/0.5 Bb3/1 Bb2/1 Bb2/1 Bb2/1 Eb3/3",
      },
    },
    {
      id: "happy-am-i",
      noScore: true,
      gambrel: true,
      rights: "unclear",
      title: "Happy Am I",
      subtitle: "…leading me on, to a life ending never",
      credits: ["Author and date not confirmed, so copyright status is unclear"],
      sources: [
        { label: "Hymnary.org: search this song", url: "https://hymnary.org/search?qu=%22happy%20am%20i%22" },
      ],
      videos: [
        { label: "The Singing Gambrel Homestead (Facebook reel)", url: "https://www.facebook.com/reel/1414501290751978/" },
      ],
      tags: ["Gambrel", "Joy"],
    },
    {
      id: "wise-man",
      noScore: true,
      gambrel: true,
      rights: "copyrighted",
      title: "The Wise Man Built His House",
      subtitle: "The wise man built his house upon the rock",
      credits: ["Children's song based on Matthew 7:24–27, still under copyright"],
      sources: [
        { label: "Hymnary.org: search this song", url: "https://hymnary.org/search?qu=%22wise%20man%20built%20his%20house%22" },
      ],
      videos: [
        { label: "The Singing Gambrel Homestead (Facebook reel)", url: "https://www.facebook.com/reel/2228022904589747/" },
      ],
      tags: ["Gambrel", "Children"],
    },
    {
      id: "give-thanks",
      noScore: true,
      gambrel: true,
      rights: "copyrighted",
      title: "Give Thanks",
      subtitle: "Give thanks with a grateful heart",
      credits: ["Henry Smith, 1978, still under copyright"],
      sources: [],
      videos: [
        { label: "The Singing Gambrel Homestead (Facebook reel)", url: "https://www.facebook.com/reel/1185978854102936/" },
      ],
      tags: ["Gambrel", "Thanksgiving", "Worship"],
    },
    {
      id: "sweet-beulah-land",
      noScore: true,
      gambrel: true,
      rights: "copyrighted",
      title: "Sweet Beulah Land",
      subtitle: "Southern gospel song about heaven",
      credits: ["Squire Parsons, 1979, still under copyright"],
      sources: [],
      videos: [
        { label: "The Singing Gambrel Homestead (Facebook reel)", url: "https://www.facebook.com/reel/1586176236055439/" },
      ],
      tags: ["Gambrel", "Heaven", "Southern gospel"],
    },

    // ---- Listed with sources & videos; open a MusicXML score to practice ----
    {
      id: "sweet-by-and-by",
      noScore: true,
      title: "In the Sweet By and By",
      subtitle: "There's a land that is fairer than day",
      credits: ["Text: S. Fillmore Bennett, 1868 (public domain)", "Tune: Joseph P. Webster, 1868 (public domain)"],
      sources: [
        { label: "Hymnary.org: search this hymn", url: "https://hymnary.org/search?qu=%22sweet%20by%20and%20by%22" },
        { label: "Open Hymnal Project: free scores", url: "https://openhymnal.org/" },
      ],
      videos: [
        { label: "A large family sings it (GodTube)", url: "https://www.godtube.com/watch/?v=GWPDGGNX" },
        { label: "More versions on YouTube", url: yt("In the Sweet By and By family a cappella") },
      ],
      tags: ["Heaven", "Gospel"],
    },
    {
      id: "it-is-well",
      noScore: true,
      title: "It Is Well with My Soul",
      subtitle: "When peace, like a river, attendeth my way",
      credits: ["Text: Horatio G. Spafford, 1873 (public domain)", "Tune: VILLE DU HAVRE, Philip P. Bliss, 1876 (public domain)"],
      sources: [
        { label: "Hymnary.org: text, history & hymnals", url: "https://hymnary.org/text/when_peace_like_a_river_attendeth_my_way" },
        { label: "Open Hymnal Project: free scores", url: "https://openhymnal.org/" },
      ],
      videos: [
        { label: "Anthem Lights, a cappella (GodTube)", url: "https://www.godtube.com/watch/?v=GKZDGLNX" },
        { label: "More versions on YouTube", url: yt("It Is Well With My Soul a cappella family") },
      ],
      tags: ["Peace", "Trust"],
    },
    {
      id: "blessed-assurance",
      noScore: true,
      title: "Blessed Assurance",
      subtitle: "Blessed assurance, Jesus is mine",
      credits: ["Text: Fanny J. Crosby, 1873 (public domain)", "Tune: ASSURANCE, Phoebe P. Knapp, 1873 (public domain)"],
      sources: [
        { label: "Hymnary.org: text, history & hymnals", url: "https://hymnary.org/text/blessed_assurance_jesus_is_mine" },
        { label: "Open Hymnal Project: free scores", url: "https://openhymnal.org/" },
      ],
      videos: [
        { label: "Chris Rupp & the Ball Brothers, a cappella (GodTube)", url: "https://www.godtube.com/watch/?v=YZL6ZPNX" },
        { label: "More versions on YouTube", url: yt("Blessed Assurance a cappella family") },
      ],
      tags: ["Testimony", "Gospel"],
    },
    {
      id: "he-leadeth-me",
      noScore: true,
      title: "He Leadeth Me",
      subtitle: "He leadeth me, O blessed thought",
      credits: ["Text: Joseph H. Gilmore, 1862 (public domain)", "Tune: HE LEADETH ME, William B. Bradbury, 1864 (public domain)"],
      sources: [
        { label: "Hymnary.org: text, history & hymnals", url: "https://hymnary.org/text/he_leadeth_me_o_blessed_thought" },
        { label: "Open Hymnal Project: free scores", url: "https://openhymnal.org/" },
      ],
      videos: [
        { label: "A cappella version (GodTube)", url: "https://www.godtube.com/watch/?v=GWPZGPNX" },
        { label: "More versions on YouTube", url: yt("He Leadeth Me hymn a cappella") },
      ],
      tags: ["Guidance", "Trust"],
    },
    {
      id: "nearer-my-god",
      noScore: true,
      title: "Nearer, My God, to Thee",
      subtitle: "Nearer, my God, to thee, nearer to thee",
      credits: ["Text: Sarah F. Adams, 1841 (public domain)", "Tune: BETHANY, Lowell Mason, 1856 (public domain)"],
      sources: [
        { label: "Hymnary.org: search this hymn", url: "https://hymnary.org/search?qu=%22nearer%20my%20god%20to%20thee%22" },
        { label: "Open Hymnal Project: free scores", url: "https://openhymnal.org/" },
      ],
      videos: [
        { label: "Boys choir (GodTube)", url: "https://www.godtube.com/watch/?v=E1MBBJNU" },
        { label: "More versions on YouTube", url: yt("Nearer My God to Thee a cappella") },
      ],
      tags: ["Devotion", "In Catholic hymnals"],
    },
  ];

  const CLEFS = {
    Soprano: { sign: "G", line: 2, octave: 0 },
    Alto: { sign: "G", line: 2, octave: 0 },
    Tenor: { sign: "G", line: 2, octave: -1 }, // treble clef, sung an octave lower
    Bass: { sign: "F", line: 4, octave: 0 },
  };

  const NOTE_TYPES = { 0.25: ["16th", 0], 0.5: ["eighth", 0], 0.75: ["eighth", 1], 1: ["quarter", 0], 1.5: ["quarter", 1], 2: ["half", 0], 3: ["half", 1], 4: ["whole", 0] };

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function parseNote(token) {
    const [p, d] = token.split("/");
    const dur = parseFloat(d);
    if (!NOTE_TYPES[dur]) throw new Error("Unsupported length: " + token);
    if (p === "r") return { rest: true, dur };
    const m = /^([A-G])(#|b)?(\d)$/.exec(p);
    if (!m) throw new Error("Bad note: " + token);
    return { step: m[1], alter: m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0, octave: +m[3], dur };
  }

  // Turn the lyric string into syllables keyed by start time (from the first part).
  function syllablesByTime(lyrics, firstPartNotes, id) {
    const tokens = lyrics.trim().split(/\s+/);
    const sung = firstPartNotes.filter((n) => !n.rest).length;
    if (sung !== tokens.length) {
      // One token per sung note, or the words drift out of place.
      console.warn(`Sweet Hymns: "${id}" has ${sung} melody notes but ${tokens.length} lyric syllables.`);
    }
    const map = new Map();
    let t = 0, ti = 0, prevContinues = false;
    firstPartNotes.forEach((n) => {
      if (!n.rest && ti < tokens.length) {
        const tok = tokens[ti++];
        if (tok !== "_") {
          const continues = tok.endsWith("-");
          const text = continues ? tok.slice(0, -1) : tok;
          let syllabic = "single";
          if (prevContinues && continues) syllabic = "middle";
          else if (prevContinues) syllabic = "end";
          else if (continues) syllabic = "begin";
          prevContinues = continues;
          map.set(t.toFixed(3), { text, syllabic });
        }
      }
      t += n.dur;
    });
    return map;
  }

  function toMusicXML(h) {
    const [beats, beatType] = h.time;
    const fullBar = (beats * 4) / beatType;
    const divisions = 4; // sixteenth-note resolution
    const partNames = Object.keys(h.parts);
    const allNotes = partNames.map((n) => h.parts[n].trim().split(/\s+/).map(parseNote));
    const syllables = syllablesByTime(h.lyrics, allNotes[0], h.id);

    let partList = '<part-list><part-group type="start" number="1"><group-symbol>bracket</group-symbol></part-group>';
    partNames.forEach((name, i) => {
      partList += `<score-part id="P${i + 1}"><part-name>${esc(name)}</part-name>` +
        `<part-abbreviation>${esc(name[0])}</part-abbreviation></score-part>`;
    });
    partList += '<part-group type="stop" number="1"/></part-list>';

    let partsXml = "";
    partNames.forEach((name, pi) => {
      const notes = allNotes[pi];
      const clef = CLEFS[name] || CLEFS.Soprano;
      let xml = `<part id="P${pi + 1}">`;
      let measureNo = h.pickup ? 0 : 1;
      let capacity = h.pickup || fullBar;
      let filled = 0;
      let t = 0;
      const open = () => {
        const implicit = measureNo === 0 ? ' implicit="yes"' : "";
        xml += `<measure number="${measureNo}"${implicit}>`;
        if (measureNo === (h.pickup ? 0 : 1)) {
          xml += `<attributes><divisions>${divisions}</divisions><key><fifths>${h.key}</fifths></key>` +
            `<time><beats>${beats}</beats><beat-type>${beatType}</beat-type></time>` +
            `<clef><sign>${clef.sign}</sign><line>${clef.line}</line>` +
            (clef.octave ? `<clef-octave-change>${clef.octave}</clef-octave-change>` : "") +
            `</clef></attributes>`;
          if (pi === 0) {
            xml += `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit>` +
              `<per-minute>${h.tempo}</per-minute></metronome></direction-type><sound tempo="${h.tempo}"/></direction>`;
          }
        }
      };
      open();
      notes.forEach((n, ni) => {
        if (filled + n.dur > capacity + 1e-9) {
          throw new Error(`${h.id} ${name}: note ${ni + 1} crosses a barline`);
        }
        const [type, dotted] = NOTE_TYPES[n.dur];
        xml += "<note>";
        if (n.rest) xml += "<rest/>";
        else xml += `<pitch><step>${n.step}</step>${n.alter ? `<alter>${n.alter}</alter>` : ""}<octave>${n.octave}</octave></pitch>`;
        xml += `<duration>${n.dur * divisions}</duration><voice>1</voice><type>${type}</type>${dotted ? "<dot/>" : ""}`;
        if (pi === 0 && h.fermatas && h.fermatas.includes(ni)) {
          xml += `<notations><fermata type="upright"/></notations>`;
        }
        const s = !n.rest && syllables.get(t.toFixed(3));
        if (s) xml += `<lyric number="1"><syllabic>${s.syllabic}</syllabic><text>${esc(s.text)}</text></lyric>`;
        xml += "</note>";
        filled += n.dur;
        t += n.dur;
        const last = ni === notes.length - 1;
        if (filled >= capacity - 1e-9 || last) {
          if (last) xml += '<barline location="right"><bar-style>light-heavy</bar-style></barline>';
          xml += "</measure>";
          filled = 0;
          capacity = fullBar;
          measureNo++;
          if (!last) open();
        }
      });
      xml += "</part>";
      partsXml += xml;
    });

    return '<?xml version="1.0" encoding="UTF-8"?>' +
      '<score-partwise version="3.1">' +
      `<work><work-title>${esc(h.title)}</work-title></work>` +
      `<identification><creator type="composer">${esc(h.credits[1] || "")}</creator>` +
      `<creator type="lyricist">${esc(h.credits[0] || "")}</creator></identification>` +
      partList + partsXml + "</score-partwise>";
  }

  window.HymnLibrary = {
    list: HYMNS,
    toMusicXML,
  };
})();
