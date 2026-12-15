// Media configuration for the Track Star app shell.
//
// Edit this file to point the app at different media. Nothing else needs to
// change — shell.js reads everything from here.

window.TrackStarMedia = (function () {
  'use strict';

  // ---------------------------------------------------------------------
  // Episodes (video)
  //
  // Only IDs verified against YouTube's oEmbed endpoint are listed. The
  // designs reference other episodes by name (Juanes, Tom Morello, LL Cool J,
  // Daniel Kaluuya, Jon Batiste); their real IDs were not found, so those
  // cards fall back to a verified episode rather than to a guessed ID, which
  // would silently play an unrelated video.
  //
  // To wire a specific episode: add "<name>": "<11-char youtube id>" to byName
  // using the lowercase name as it appears in the card's label.
  // ---------------------------------------------------------------------
  const EPISODES = [
    { id: 'WFRV9rLNq10', title: "Testing Frontman of the Killer's Music Knowledge" },
    { id: 'ahKJgniJuAo', title: "Testing Travis Barker's Music Knowledge" },
    { id: 'rOnC3WuxL9M', title: "Testing Brittany Howard's Music Knowledge" },
  ];

  // name (lowercase) -> youtube id. Add real IDs here as you get them.
  const byName = {
    'frontman of the killer': 'WFRV9rLNq10',
    'travis barker': 'ahKJgniJuAo',
    'brittany howard': 'rOnC3WuxL9M',
  };

  // Pick an episode for a card label such as
  // "Play along: Testing Juanes' Latin Music Knowledge".
  // Falls back to a real episode, chosen stably from the label so the same
  // card always opens the same video.
  function episodeFor(label) {
    const text = String(label || '').toLowerCase();
    for (const name in byName) {
      if (text.indexOf(name) !== -1) {
        const id = byName[name];
        return { id: id, exact: true };
      }
    }
    let hash = 0;
    for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
    return { id: EPISODES[hash % EPISODES.length].id, exact: false };
  }

  // ---------------------------------------------------------------------
  // Tracks (audio)
  //
  // Real 30-second previews come from Apple's public iTunes Search API, which
  // needs no key and sends CORS headers. A track is resolved by searching for
  // its title plus the artist, so the artist has to be worked out from the
  // page — these are the hints for pages where it is not next to the track.
  // ---------------------------------------------------------------------
  const artistByPage = {
    'Album.dc.html': 'The Oscar Peterson Trio',
    'Home.dc.html': 'Jon Batiste',
  };

  // Tracks whose title alone is ambiguous enough that search needs help.
  const artistByTrack = {
    'night train': 'The Oscar Peterson Trio',
    'home': 'Mac DeMarco',
    "what's going on": 'Marvin Gaye',
    'god only knows': 'The Beach Boys',
    'watching the detectives': 'Elvis Costello',
    'black cow': 'Steely Dan',
    "isn't she lovely": 'Stevie Wonder',
    'living for the city': 'Stevie Wonder',
    'ghost town': 'The Specials',
  };

  return {
    // Most records in these screens are mocked up as a pair of colours rather
    // than a cover image (src: null). With this on, the shell looks each one
    // up and fills in the real sleeve. Set to false to see the design's own
    // colour swatches instead.
    fillArtwork: true,

    EPISODES: EPISODES,
    episodeFor: episodeFor,
    artistByPage: artistByPage,
    artistByTrack: artistByTrack,
    // Where each navigation target lives.
    routes: {
      community: 'Main.dc.html',
      episodes: 'Home.dc.html',
      daily: 'Home.dc.html',
      home: 'Home.dc.html',
      album: 'Album.dc.html',
      rate: 'RateIt.dc.html',
    },
  };
})();
