// App shell for the exported Track Star design.
//
// The four .dc.html artboards are the design, exported as-is: each one boots
// React, the dc-runtime and the Track Star design system, and renders a single
// static screen. This file turns those four screens into something you can
// actually use, without editing the design itself:
//
//   * navigation  - the navbar, the logo and the obvious call-to-action
//                   buttons move between the four screens
//   * music       - every "Play ..." control plays the real recording, via
//                   Apple's public iTunes Search API (30-second previews, no
//                   API key, CORS-enabled). The player survives navigation.
//   * video       - every "Play along" / "Watch" control opens a real
//                   Track Star episode in a lightbox.
//
// Everything is wired through one delegated listener on the document, because
// the design system re-renders its React tree and would discard any listener
// bound directly to a node.

(function () {
  'use strict';

  const CONFIG = window.TrackStarMedia;
  if (!CONFIG) return;

  const STORAGE_KEY = 'trackstar.player';
  const CACHE_KEY = 'trackstar.itunes';

  // =====================================================================
  // Small helpers
  // =====================================================================

  const labelOf = (el) =>
    (el.getAttribute && el.getAttribute('aria-label')) ||
    (el.textContent || '').replace(/\s+/g, ' ').trim();

  const currentPage = () => {
    const parts = location.pathname.split('/');
    return parts[parts.length - 1] || 'Home.dc.html';
  };

  const go = (page) => {
    if (page && page !== currentPage()) location.href = './' + page;
  };

  // The album title the current screen is about, used when a control says
  // only "Play all" or "Play the preview".
  const pageAlbum = () => {
    const h1 = document.querySelector('h1');
    return h1 ? h1.textContent.trim() : '';
  };

  const pageArtist = () => CONFIG.artistByPage[currentPage()] || '';

  // =====================================================================
  // iTunes lookup -> a real preview URL
  // =====================================================================

  const readCache = () => {
    try {
      return JSON.parse(sessionStorage.getItem(CACHE_KEY) || '{}');
    } catch (e) {
      return {};
    }
  };

  const writeCache = (cache) => {
    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify(cache));
    } catch (e) {
      /* storage full or unavailable: the lookup just repeats next time */
    }
  };

  async function resolveTrack(title, artist) {
    const term = [title, artist].filter(Boolean).join(' ').trim();
    if (!term) return null;

    const cache = readCache();
    if (cache[term]) return cache[term];

    const url =
      'https://itunes.apple.com/search?media=music&entity=song&limit=5&term=' +
      encodeURIComponent(term);

    let data;
    try {
      const response = await fetch(url);
      if (!response.ok) return null;
      data = await response.json();
    } catch (e) {
      return null;
    }

    const hit = (data.results || []).find((r) => r.previewUrl);
    if (!hit) return null;

    const track = {
      title: hit.trackName,
      artist: hit.artistName,
      src: hit.previewUrl,
      // artworkUrl100 is a thumbnail; ask the CDN for a sharper one
      art: (hit.artworkUrl100 || '').replace('100x100', '200x200'),
    };

    cache[term] = track;
    writeCache(cache);
    return track;
  }

  // =====================================================================
  // Player
  // =====================================================================

  const ICON_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>';
  const ICON_PAUSE =
    '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="5.5" width="3.6" height="13" rx="1.1"/><rect x="13.9" y="5.5" width="3.6" height="13" rx="1.1"/></svg>';
  const ICON_WAIT =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 3.5a8.5 8.5 0 1 1-8.5 8.5"><animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="0.8s" repeatCount="indefinite"/></path></svg>';

  const audio = new Audio();
  audio.preload = 'none';

  let player = null;
  let currentTrack = null;

  function buildPlayer() {
    const el = document.createElement('div');
    el.className = 'ts-player';
    el.setAttribute('data-open', 'false');
    el.innerHTML =
      '<img class="ts-player__art" alt="" />' +
      '<div class="ts-player__meta">' +
      '<span class="ts-player__title"></span>' +
      '<span class="ts-player__artist"></span>' +
      '</div>' +
      '<span class="ts-player__note">preview 30s</span>' +
      '<button class="ts-player__btn" type="button" aria-label="Play or pause">' +
      ICON_PLAY +
      '</button>' +
      '<button class="ts-player__close" type="button" aria-label="Close player">&times;</button>' +
      '<div class="ts-player__bar"><div class="ts-player__fill"></div></div>';
    document.body.appendChild(el);

    el.querySelector('.ts-player__btn').addEventListener('click', toggle);
    el.querySelector('.ts-player__close').addEventListener('click', stop);
    return el;
  }

  const ui = () => {
    if (!player) player = buildPlayer();
    return {
      root: player,
      art: player.querySelector('.ts-player__art'),
      title: player.querySelector('.ts-player__title'),
      artist: player.querySelector('.ts-player__artist'),
      btn: player.querySelector('.ts-player__btn'),
      fill: player.querySelector('.ts-player__fill'),
    };
  };

  function paint(state) {
    const el = ui();
    el.btn.innerHTML =
      state === 'loading' ? ICON_WAIT : state === 'playing' ? ICON_PAUSE : ICON_PLAY;
  }

  function show(track, state) {
    const el = ui();
    el.root.setAttribute('data-open', 'true');
    el.title.textContent = track.title || '';
    el.artist.textContent = track.artist || '';
    if (track.art) el.art.src = track.art;
    paint(state || 'paused');
  }

  function persist() {
    if (!currentTrack) {
      sessionStorage.removeItem(STORAGE_KEY);
      return;
    }
    try {
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          track: currentTrack,
          time: audio.currentTime || 0,
          playing: !audio.paused,
        })
      );
    } catch (e) {
      /* ignore */
    }
  }

  async function playTrack(title, artist) {
    const pending = { title: title, artist: artist || '' };
    currentTrack = pending;
    show(pending, 'loading');

    const track = await resolveTrack(title, artist);
    if (!track) {
      // Nothing matched. Say so in the bar rather than failing silently.
      show({ title: title, artist: 'Preview not found' }, 'paused');
      currentTrack = null;
      return;
    }

    currentTrack = track;
    show(track, 'loading');
    audio.src = track.src;
    audio.currentTime = 0;
    try {
      await audio.play();
    } catch (e) {
      paint('paused');
    }
  }

  function toggle() {
    if (!currentTrack) return;
    if (audio.paused) {
      audio.play().catch(() => paint('paused'));
    } else {
      audio.pause();
    }
  }

  function stop() {
    audio.pause();
    currentTrack = null;
    ui().root.setAttribute('data-open', 'false');
    sessionStorage.removeItem(STORAGE_KEY);
  }

  audio.addEventListener('playing', () => {
    paint('playing');
    persist();
  });
  audio.addEventListener('pause', () => {
    paint('paused');
    persist();
  });
  audio.addEventListener('ended', () => {
    paint('paused');
    ui().fill.style.width = '100%';
  });
  audio.addEventListener('timeupdate', () => {
    if (!audio.duration) return;
    ui().fill.style.width = ((audio.currentTime / audio.duration) * 100).toFixed(1) + '%';
  });
  window.addEventListener('pagehide', persist);

  // Carry the player across a navigation.
  function restore() {
    let saved;
    try {
      saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
    } catch (e) {
      return;
    }
    if (!saved || !saved.track || !saved.track.src) return;

    currentTrack = saved.track;
    show(saved.track, 'paused');
    audio.src = saved.track.src;
    audio.currentTime = saved.time || 0;
    if (saved.playing) {
      // Allowed when the navigation itself came from a click; if the browser
      // refuses, the bar simply shows as paused and one tap resumes it.
      audio.play().catch(() => paint('paused'));
    }
  }

  // =====================================================================
  // Artwork filler
  //
  // Most of the cover art in these screens is not an image. The design only
  // carries 30 uploaded covers, and every other record is mocked up as a pair
  // of colours — `{ title: 'Revolver', artist: 'The Beatles', src: null,
  // colors: ['#e9e4d8', '#9a948a'] }` — which the design system renders as a
  // flat gradient. On Home that is 36 colour swatches against 9 real covers.
  //
  // Since the same iTunes lookup that gives us audio also gives us artwork,
  // every one of those swatches can be filled with the real sleeve.
  //
  // Found by signature: the design system marks art slots with `bg-cover`, and
  // an unfilled one has a gradient background and no url(). The decorative
  // vinyl discs use a repeating-radial-gradient and are left alone.
  // =====================================================================

  const ART_CACHE_KEY = 'trackstar.artwork';

  // Artwork is worth keeping across sessions: it never changes, and it keeps
  // the lookup well clear of Apple's rate limit on a reload.
  function artCache() {
    try {
      return JSON.parse(localStorage.getItem(ART_CACHE_KEY) || '{}');
    } catch (e) {
      return {};
    }
  }

  function rememberArt(term, url) {
    try {
      const cache = artCache();
      cache[term] = url;
      localStorage.setItem(ART_CACHE_KEY, JSON.stringify(cache));
    } catch (e) {
      /* ignore */
    }
  }

  // iTunes ranks loosely: searching "The Dark Side of the Moon Pink Floyd"
  // returns "Dark Side of the Moon - Single" by an unrelated artist first.
  // Taking the top result would put a stranger's sleeve on a famous record,
  // which is worse than the design's colour swatch — so a candidate has to
  // match the artist we asked for, and otherwise we keep the swatch.
  const norm = (s) =>
    String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/^the\s+/, '')
      .replace(/[^a-z0-9 ]/g, '')
      .trim();

  function pickResult(results, title, artist) {
    if (!results.length) return null;

    const wantArtist = norm(artist);
    const wantTitle = norm(title);

    if (wantArtist) {
      const byArtist = results.find((r) => {
        const got = norm(r.artistName);
        return got && (got === wantArtist || got.includes(wantArtist) || wantArtist.includes(got));
      });
      return byArtist || null;
    }

    // No artist to check against (a mosaic tile, say): require the record's
    // own name to line up instead.
    return (
      results.find((r) => {
        const got = norm(r.collectionName || r.trackName);
        return got && (got.includes(wantTitle) || wantTitle.includes(got));
      }) || null
    );
  }

  async function lookupArtwork(title, artist, entity) {
    const query = [title, artist].filter(Boolean).join(' ').trim();
    if (!query) return null;

    // The entity belongs in the key: an album miss must not be read back as
    // the answer for the song lookup that follows it.
    const term = (entity || 'album') + ':' + query;

    const cache = artCache();
    if (Object.prototype.hasOwnProperty.call(cache, term)) return cache[term];

    const url =
      'https://itunes.apple.com/search?limit=8&media=music&entity=' +
      (entity || 'album') +
      '&term=' +
      encodeURIComponent(query);

    let art = null;
    try {
      const response = await fetch(url);
      if (response.ok) {
        const data = await response.json();
        const hit = pickResult(data.results || [], title, artist);
        // 100px is the thumbnail the API returns; the CDN serves any size.
        if (hit && hit.artworkUrl100) art = hit.artworkUrl100.replace('100x100', '600x600');
      }
    } catch (e) {
      return null;
    }

    // Cache misses too, so a record with no match is not looked up again.
    rememberArt(term, art);
    return art;
  }

  const isUnfilled = (el) => {
    const bg = getComputedStyle(el).backgroundImage || '';
    return bg.indexOf('linear-gradient') !== -1 && bg.indexOf('url(') === -1;
  };

  // The screens use two different row shapes for a record:
  //
  //   track row  <b>In Walked Bud</b> <small>Thelonious Monk</small>
  //   chart row  <span>1</span> <span>Revolver</span> <span>The Beatles</span>
  //              <b>9.1</b> <small>/ 10</small>
  //
  // So rather than trusting particular tags, read the row's leaf texts in
  // order and drop the ones that are not a name: ranks, track numbers, scores,
  // the "/ 10" suffix, dates and button labels. What is left is title, artist.
  const NOT_A_NAME = [
    /^\d{1,3}$/, // rank or track number
    /^\d+([.,]\d+)?$/, // score
    /^\/\s*\d+$/, // the "/ 10" after a score
    /^(play|watch|open|rate|save|share|like|reply|send|made a list|reviewed|pinned)\b/i,
    /^\w{3}\s+\d{1,2}$/, // "Oct 21"
    /^\d+[smhdw]\s*(ago)?$/i, // "44m ago", "3w"
    /^\d+(mo|yr)\b/i,
  ];

  const isName = (text) => text.length > 1 && !NOT_A_NAME.some((re) => re.test(text));

  function describeSlot(el) {
    let node = el;
    for (let i = 0; i < 6 && node.parentElement; i++) {
      node = node.parentElement;

      const names = [...node.querySelectorAll('*')]
        .filter((n) => n.children.length === 0)
        // Section labels ("ALBUM", "THE SONGS", "FEATURED EPISODE") are set in
        // uppercase by the design system. Without dropping them, the Album
        // page reads its "ALBUM" eyebrow as the record's title and searches
        // for "Album Night Train", which matches nothing sensible.
        .filter((n) => getComputedStyle(n).textTransform !== 'uppercase')
        .map((n) => n.textContent.trim())
        .filter(Boolean)
        .filter(isName)
        // the artist line can carry a year: "The Flaming Lips · 1999"
        .map((t) => t.split('·')[0].trim())
        .filter(Boolean);

      // Two to four names means a row or a card. More than that and we have
      // climbed past it into a list of them.
      if (names.length >= 2 && names.length <= 4) {
        return { title: names[0], artist: names[1] };
      }
      if (names.length > 4) break;
    }
    // Mosaic tiles have no text of their own; the component puts the record
    // name in the slot's own title/aria-label.
    const alt = el.getAttribute('title') || el.getAttribute('aria-label') || '';
    return alt ? { title: alt.trim(), artist: '' } : null;
  }

  let filling = false;

  async function fillArtwork() {
    if (filling) return;
    filling = true;

    try {
      const slots = [...document.querySelectorAll('.bg-cover')].filter(
        (el) => !el.hasAttribute('data-ts-art') && isUnfilled(el)
      );

      for (const el of slots) {
        // Mark first: a React re-render during the await must not queue it twice.
        el.setAttribute('data-ts-art', 'pending');

        const info = describeSlot(el);
        if (!info || !info.title) {
          el.setAttribute('data-ts-art', 'skip');
          continue;
        }

        // Prefer the album sleeve; fall back to the single's artwork for
        // tracks that are not on an album iTunes can match by that name.
        let art = await lookupArtwork(info.title, info.artist, 'album');
        if (!art) art = await lookupArtwork(info.title, info.artist, 'song');

        if (art) {
          el.style.backgroundImage = 'url("' + art + '")';
          el.style.backgroundSize = 'cover';
          el.style.backgroundPosition = 'center';
          el.setAttribute('data-ts-art', 'filled');
        } else {
          el.setAttribute('data-ts-art', 'none');
        }

        // Stay polite with Apple's endpoint.
        await new Promise((r) => setTimeout(r, 120));
      }
    } finally {
      filling = false;
    }
  }

  // =====================================================================
  // Episode tile footer
  //
  // The tile footer is a flex row of [title + date][Play along]. The button is
  // shrink-0 at ~111px, and in the three-up grid a tile is only ~161px wide,
  // so the title is squeezed into a ~40px column — one word per line, with the
  // button sitting on top of it.
  //
  // Marked here rather than matched in CSS because the design system's class
  // names (`mt-2 flex items-center gap-3`) are generic enough to hit other
  // rows. The stacking itself is done in shell.css.
  // =====================================================================

  function markTileFooters() {
    const buttons = [...document.querySelectorAll('button')].filter((b) =>
      /^(play along|watch)$/i.test((b.textContent || '').trim())
    );

    for (const button of buttons) {
      const row = button.parentElement;
      if (!row || row.hasAttribute('data-ts-tilefoot')) continue;
      // the footer is the row holding the text block and this button
      if (getComputedStyle(row).display !== 'flex' || row.children.length !== 2) continue;
      row.setAttribute('data-ts-tilefoot', '');
    }
  }

  // The design system re-renders on interaction, so new art slots and tiles
  // appear over time. Watch for them, debounced.
  let fillTimer = null;
  function scheduleFill() {
    clearTimeout(fillTimer);
    fillTimer = setTimeout(() => {
      markTileFooters();
      if (CONFIG.fillArtwork !== false) fillArtwork();
    }, 350);
  }

  // =====================================================================
  // Video lightbox
  // =====================================================================

  let light = null;

  function buildLight() {
    const el = document.createElement('div');
    el.className = 'ts-light';
    el.setAttribute('data-open', 'false');
    el.innerHTML =
      '<div class="ts-light__box">' +
      '<div class="ts-light__frame"></div>' +
      '<div class="ts-light__foot">' +
      '<div class="ts-light__title"></div>' +
      '<button class="ts-light__close" type="button">Close</button>' +
      '</div>' +
      '</div>';
    document.body.appendChild(el);

    el.addEventListener('click', (event) => {
      if (event.target === el || event.target.closest('.ts-light__close')) closeLight();
    });
    return el;
  }

  const escapeHtml = (s) =>
    String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // Ask YouTube what this video actually is. Used so the lightbox never claims
  // to be playing an episode it is not: the designs name episodes whose real
  // IDs are unknown, and those cards fall back to a different real episode.
  async function realTitle(videoId) {
    try {
      const response = await fetch(
        'https://www.youtube.com/oembed?format=json&url=' +
          encodeURIComponent('https://www.youtube.com/watch?v=' + videoId)
      );
      if (!response.ok) return null;
      const data = await response.json();
      return data.title || null;
    } catch (e) {
      return null;
    }
  }

  async function openLight(videoId, heading, exact) {
    if (!light) light = buildLight();
    audio.pause();

    light.querySelector('.ts-light__frame').innerHTML =
      '<iframe src="https://www.youtube-nocookie.com/embed/' +
      encodeURIComponent(videoId) +
      '?autoplay=1&rel=0" title="Track Star episode" allow="accelerometer; autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>';

    const titleEl = light.querySelector('.ts-light__title');
    titleEl.innerHTML =
      '<div>' + escapeHtml(heading) + '</div>' +
      '<div class="ts-light__sub">Track Star on YouTube</div>';

    light.setAttribute('data-open', 'true');
    document.documentElement.style.overflow = 'hidden';

    if (!exact) {
      const actual = await realTitle(videoId);
      const sub = titleEl.querySelector('.ts-light__sub');
      if (actual && sub) {
        sub.textContent =
          'Now playing: ' + actual + ' — map this card’s episode in _shell/media.js';
      }
    }
  }

  function closeLight() {
    if (!light) return;
    light.setAttribute('data-open', 'false');
    light.querySelector('.ts-light__frame').innerHTML = '';
    document.documentElement.style.overflow = '';
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeLight();
  });

  // =====================================================================
  // Click routing
  // =====================================================================

  // Returns { kind, ... } for a control, or null to let the click through.
  function classify(el) {
    const label = labelOf(el);
    if (!label) return null;
    const lower = label.toLowerCase();

    // --- video -------------------------------------------------------
    if (/^play along/.test(lower) || /^watch( the episode)?$/.test(lower)) {
      return { kind: 'video', label: label };
    }

    // --- navigation ---------------------------------------------------
    const routes = CONFIG.routes;
    if (lower === 'community' || lower === 'open community') {
      return { kind: 'nav', page: routes.community };
    }
    if (lower === 'episodes' || lower === 'see all 250 episodes') {
      return { kind: 'nav', page: routes.episodes };
    }
    if (lower === 'daily track') return { kind: 'nav', page: routes.daily };
    if (lower === 'track star') return { kind: 'nav', page: routes.home };
    if (/^rate (this|the) album$/.test(lower)) return { kind: 'nav', page: routes.rate };

    // --- audio ---------------------------------------------------------
    // "Play all" / "Play the preview" name no record, so read the one next to
    // the button. Falling back to the page heading is only right on Album,
    // where the <h1> is the record; on Home the <h1> is the episode's guest,
    // so the heading alone would play the wrong thing.
    if (/^(play all|play the preview|play preview)$/.test(lower)) {
      const near = describeSlot(el);
      if (near && near.title) {
        return { kind: 'audio', title: near.title, artist: near.artist };
      }
      return { kind: 'audio', title: pageAlbum(), artist: pageArtist() };
    }

    // Only controls that explicitly say "Play <track>" are taken over. The
    // composer's quick picks look similar but carry no aria-label, and they
    // already do something useful in the design — they load the album into the
    // review form — so they are deliberately left alone.
    const play = /^play\s+(.+)$/i.exec(label);
    if (play) {
      const title = play[1].trim();
      // The row itself names the artist, and that beats any page-level guess:
      // on Home a track list runs across many artists, so assuming the page's
      // artist turned "Play Blue Skies" (Ella Fitzgerald) into a Jon Batiste
      // record. Only fall back to the hints when the row says nothing.
      const near = describeSlot(el);
      const rowArtist = near && near.title.toLowerCase() === title.toLowerCase() ? near.artist : '';
      const hint = CONFIG.artistByTrack[title.toLowerCase()];
      return { kind: 'audio', title: title, artist: rowArtist || hint || pageArtist() };
    }

    return null;
  }

  document.addEventListener(
    'click',
    (event) => {
      // Ignore clicks on the shell's own chrome.
      if (event.target.closest('.ts-player') || event.target.closest('.ts-light')) return;

      const el = event.target.closest('button, a, [role="button"]');
      if (!el) return;

      const action = classify(el);
      if (!action) return;

      event.preventDefault();
      event.stopPropagation();

      if (action.kind === 'nav') {
        go(action.page);
      } else if (action.kind === 'video') {
        const pick = CONFIG.episodeFor(action.label);
        const heading = action.label.replace(/^play along:\s*/i, '').trim() || 'Track Star';
        openLight(pick.id, heading, pick.exact);
      } else if (action.kind === 'audio') {
        playTrack(action.title, action.artist);
      }
    },
    true
  );

  // =====================================================================

  function start() {
    restore();
    scheduleFill();
    new MutationObserver(scheduleFill).observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
