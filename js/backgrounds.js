/* Copyright (C) 2026 Gethro Omilda. SPDX-License-Identifier: AGPL-3.0-only. See LICENSE and NOTICE. */
/*
 * Landscape & nature backgrounds from Unsplash (free Unsplash License).
 * Picked from unsplash.com search results ("mountain landscape", "forest meadow").
 * Images are hotlinked from Unsplash's CDN and every photo is credited to its
 * photographer, as the Unsplash guidelines ask.
 *
 * Format: [photo id, photographer, profile handle, photo page slug]
 */
(function () {
  const PHOTOS = [
    ["1465056836041-7f43ac27dcb5", "Tobias Keller", "tokeller", "landscape-photography-of-lake-and-mountain-73F4pKoUkM0"],
    ["1500964757637-c85e8a162699", "simon", "simon_berger", "landscape-photography-of-mountains-twukN12EN7c"],
    ["1604223190546-a43e4c7f29d7", "Sven Pieren", "sven_pieren", "mountain-ridges-under-warm-sky-ibikgDapcp4"],
    ["1601281426795-9fedf41df8d1", "Shafagh Faridifar", "shafagh58", "green-grass-field-near-green-trees-and-mountains-during-daytime-6yPiMRZzFH0"],
    ["1444927714506-8492d94b4e3d", "Paul Earle", "paulearlephotography", "mountain-dew-during-sunrise-xJ2tjuUHD9M"],
    ["1516825994218-b2d93290b0fd", "Jacek Dylag", "dylu", "a-scenic-view-of-a-mountain-range-with-green-mountains-in-the-background-v1nLZZfQ-d8"],
    ["1604428803896-c1e5151d4128", "Hendrik Kespohl", "hendrikkay", "green-trees-and-snow-covered-mountains-during-daytime-1YQDhLtB9yU"],
    ["1466854076813-4aa9ac0fc347", "Štefan Štefančík", "cikstefan", "landscape-photography-of-mountain-ranges-under-purple-and-pink-skies--g7axSVst6Y"],
    ["1612441804231-77a36b284856", "Simon Lohmann", "slohmann", "green-mountains-under-blue-sky-during-daytime-I_n_b44cqhk"],
    ["1552152370-fb05b25ff17d", "Alessio Soggetti", "asoggetti", "view-of-mountain-PdGBci-4jR8"],
    ["1610552050890-fe99536c2615", "lucas wesney", "wesnext", "green-grass-field-and-mountains-under-white-clouds-and-blue-sky-during-daytime-s-y2HJElONo"],
    ["1498429089284-41f8cf3ffd39", "Aniket Deole", "anik3t", "granite-cliffs-and-waterfall-in-yosemite-M6XC789HLe8"],
    ["1495710388177-22c73fa5f84e", "Etienne Delorieux", "etiennedelorieux", "green-grass-field-in-the-mountain-U8FEzONZCsg"],
    ["1561554593-a7bb7729e281", "Abbie Parks", "ioannemos", "purple-flower-lot-during-daytime-wyih6AT9_2c"],
    ["1653834510539-f7b5675de5ca", "Eugene", "eugenegrunge", "a-grassy-field-with-a-small-house-in-the-middle-of-it-GYwgi2KVWUA"],
    ["1729110828359-7e254623f317", "nedimshoots", "nedimshoots", "two-wooden-benches-sitting-on-top-of-a-lush-green-field-YhmtJLACFN8"],
    ["1725725409673-b4ef37a8b88d", "Martin Lednár", "martin_lednar", "a-field-with-tall-grass-and-trees-in-the-background-BLtQw9iuJeQ"],
    ["1690641066683-8f1a3ab47233", "Miroslav Hradel", "mhradel", "a-grassy-field-with-trees-in-the-distance-BxxMBnwLsEM"],
    ["1610720752136-77f3801c62fe", "Immo Wegmann", "tinkerman", "green-grass-field-with-trees-during-daytime-PKAWeJIwrPE"],
    ["1589310099942-bb4f946ce11a", "Christina Brinza", "cbrin", "green-grass-field-and-green-trees-under-blue-sky-during-daytime-fA2AbDSwEMo"],
    ["1633832204603-4430cc83196b", "Jeremy Boley", "jeremyboley", "a-grassy-field-with-trees-in-the-background-FONwvqomrrE"],
    ["1657122004264-a67315363633", "Shujaat Muzaffar", "frizcon", "a-stream-in-a-forest-oUpqkzswEcI"],
  ];

  const UTM = "?utm_source=sweet_hymns&utm_medium=referral";

  // The default background (Miroslav Hradel, "a grassy field with trees in the distance")
  // ships with the site in img/, so it shows instantly and works even if Unsplash is unreachable.
  const DEFAULT_ID = "1690641066683-8f1a3ab47233";
  const LOCAL_DEFAULT = "img/default-bg.jpg";

  window.Backgrounds = {
    count: PHOTOS.length,
    indexOf(id) { return PHOTOS.findIndex((p) => p[0] === id); },
    defaultIndex: PHOTOS.findIndex((p) => p[0] === DEFAULT_ID),
    localDefault: LOCAL_DEFAULT,
    get(i) {
      const [id, name, handle, slug] = PHOTOS[((i % PHOTOS.length) + PHOTOS.length) % PHOTOS.length];
      const w = Math.min(2400, Math.round(window.innerWidth * (window.devicePixelRatio || 1)));
      return {
        id,
        isDefault: id === DEFAULT_ID,
        local: id === DEFAULT_ID ? LOCAL_DEFAULT : null,
        // Unsplash's own download link: full-size file, and it counts the download for the photographer.
        download: `https://unsplash.com/photos/${slug}/download?force=true`,
        url: `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=72`,
        name,
        profile: `https://unsplash.com/@${handle}${UTM}`,
        page: `https://unsplash.com/photos/${slug}${UTM}`,
        unsplash: `https://unsplash.com/${UTM}`,
      };
    },
  };
})();
