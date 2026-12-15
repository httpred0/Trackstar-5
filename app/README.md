# Track Star — app

The four-screen Track Star app, running as real HTML with working images,
music and video.

```bash
node ../serve.js
```

Then open <http://localhost:4173/app/>.

## What this is

`Main`, `RateIt`, `Album` and `Home` are the artboards of the
[Claude Design canvas](https://claude.ai/artifact/67r6qNdCJB4Vm774TEWcVS),
exported whole. Each one boots React, the dc-runtime and the Track Star
design system (73 components, 158 exports) and renders one static screen.

Everything under `_shell/` is added on top. The exported files themselves are
untouched apart from three tags in each `<head>`, injected by `apply-shell.js`.

| Path | What it is |
| --- | --- |
| `*.dc.html` | The design export. **Source of truth** — re-export to update. |
| `_runtime/`, `ds/`, `assets/` | React, the design system bundle, the 30 uploaded images. From the export. |
| `_shell/media.js` | Media configuration — episode IDs and artist hints. **Edit this.** |
| `_shell/shell.js`, `_shell/shell.css` | Navigation, player and lightbox. |
| `apply-shell.js` | Injects the shell into the artboards. Idempotent. |

## Re-exporting

Export the project again from Claude Design, replace the files, then:

```bash
node app/apply-shell.js
```

It skips files that already carry the shell, so it is safe to re-run.

## How the three features work

**Navigation.** The artboards are four separate documents, so the navbar, the
logo and the obvious call-to-action buttons are wired to move between them —
Episodes and Daily Track go to `Home`, Community to `Main`, "Rate this album"
to `RateIt`.

**Music is real.** Every control labelled `Play <track>` resolves that
recording through Apple's public iTunes Search API — no key, CORS enabled —
and plays the real 30-second preview, with the real cover art, in a player
bar that survives navigation (it is kept in `sessionStorage` and resumes on
the next screen). Lookups are cached per session.

The composer's quick picks are deliberately **not** intercepted: they carry no
`aria-label` and already do something useful in the design — they load the
album into the review form.

**Video is real.** Every `Play along` / `Watch` control opens a genuine Track
Star episode on YouTube in a lightbox, which pauses the music and stops
playback when closed.

**The missing cover art is filled in.** Most records in these screens are not
images. The design carries 30 uploaded covers and mocks up everything else as
a pair of colours, which the design system renders as a flat gradient:

```js
{ rank: 1, title: 'Revolver', artist: 'The Beatles', score: 9.1,
  src: null, colors: ['#e9e4d8', '#9a948a'] }
```

On `Home` that was 12 colour swatches against 9 real covers — the chart, the
track list and the review cards all showed blank blocks. The shell finds those
slots (the design system marks them `bg-cover`; an unfilled one has a gradient
and no `url()`) reads the record's title and artist from the row, and fills in
the real sleeve from the same iTunes lookup that serves the audio. Results are
cached in `localStorage`, so it costs nothing on a reload.

`Main` and `Album` turned out to need none of this: all 11 and 14 of their art
slots already had real covers from the export.

Set `fillArtwork: false` in `_shell/media.js` to see the design's own colour
swatches instead.

### Why it checks the artist

iTunes ranks loosely. Searching *"The Dark Side of the Moon Pink Floyd"* with
`limit=1` returns **"Dark Side of the Moon - Single" by Jacob Stelly**, and
*"Yankee Hotel Foxtrot Wilco"* returns a single by "This Is a Collective".
Putting a stranger's sleeve on a famous record is worse than the colour
swatch, so a result is only accepted when its artist matches the one on the
row; otherwise the swatch stays. The album search is tried first and the
single is the fallback, which is how "Redbeans" and "You Go To My Head" get
their art.

Two row shapes exist and both are read, which is why the extraction goes by
leaf text rather than by tag:

```
track row   <b>In Walked Bud</b> <small>Thelonious Monk</small>
chart row   <span>1</span> <span>Revolver</span> <span>The Beatles</span>
            <b>9.1</b> <small>/ 10</small>
```

Ranks, scores, the `/ 10` suffix, dates and button labels are discarded; what
is left is the title and the artist. Reading the chart row by tag instead
would take `9.1` as the title and `/ 10` as the artist.

Section labels are dropped too, by their uppercase `text-transform` rather
than by a word list — otherwise the Album page reads its own `ALBUM` eyebrow
as the record and searches for "Album Night Train".

The same row reading decides **which recording plays**, and that matters more
than it sounds. Taking the artist from the page instead of the row made
`Play Blue Skies` on Home — an Ella Fitzgerald track in a list that runs
across many artists — resolve to a Jon Batiste record, because Home's `<h1>`
is the episode's guest, not an artist credit. The row wins; the page is only
a last resort.

## The one honest gap: episode IDs

The designs name episodes — Juanes, Tom Morello, LL Cool J, Daniel Kaluuya,
Jon Batiste — whose real YouTube IDs could not be found. Rather than guess an
ID, which would silently play an unrelated video, those cards fall back to a
verified episode **and the lightbox says which one it is actually playing**:

> Now playing: Testing Brittany Howard's Music Knowledge — map this card's
> episode in `_shell/media.js`

Three IDs are verified against YouTube's oEmbed endpoint and used as the
fallback pool:

| Episode | ID |
| --- | --- |
| Testing Frontman of the Killer's Music Knowledge | `WFRV9rLNq10` |
| Testing Travis Barker's Music Knowledge | `ahKJgniJuAo` |
| Testing Brittany Howard's Music Knowledge | `rOnC3WuxL9M` |

To wire a card to its real episode, add the id to `byName` in
`_shell/media.js` using the lowercase name as it appears on the card:

```js
const byName = {
  juanes: 'xxxxxxxxxxx',
  // ...
};
```

The card then plays that episode and the "now playing" note disappears.

## Requires network

The music and the video come from Apple and YouTube at runtime. The images,
the design system and the screens themselves are all local and work offline.
