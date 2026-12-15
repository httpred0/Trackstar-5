// Injects the app shell into the exported artboards.
//
// The four .dc.html files are the design export and are otherwise left exactly
// as Claude Design wrote them. This adds three tags to each <head> so the shell
// (navigation, music, video) loads alongside the design.
//
// Idempotent: run it again after re-exporting the project from Claude Design.
//
//   node app/apply-shell.js

const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PAGES = ['Main.dc.html', 'RateIt.dc.html', 'Album.dc.html', 'Home.dc.html'];

const MARKER = 'data-ts-shell';
const TAGS = [
  '<!-- App shell: navigation, music and video. Added by apply-shell.js. -->',
  '<link ' + MARKER + ' rel="stylesheet" href="./_shell/shell.css">',
  '<script ' + MARKER + ' src="./_shell/media.js"></script>',
  '<script ' + MARKER + ' src="./_shell/shell.js" defer></script>',
].join('\n');

let injected = 0;
let skipped = 0;

for (const page of PAGES) {
  const file = path.join(ROOT, page);
  if (!fs.existsSync(file)) {
    throw new Error('apply-shell: missing ' + page + ' — is the export complete?');
  }

  const html = fs.readFileSync(file, 'utf8');

  if (html.includes(MARKER)) {
    skipped++;
    console.log(page.padEnd(16), 'already has the shell');
    continue;
  }

  if (!html.includes('</head>')) {
    throw new Error('apply-shell: no </head> in ' + page);
  }

  fs.writeFileSync(file, html.replace('</head>', TAGS + '\n</head>'), 'utf8');
  injected++;
  console.log(page.padEnd(16), 'shell injected');
}

console.log('\n' + injected + ' injected, ' + skipped + ' already done');
