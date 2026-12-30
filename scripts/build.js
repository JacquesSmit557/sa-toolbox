/*
  Makes everything that comes from catalogue.json: the front page, the downloads,
  the site map, the list of changes and the table in the README.

    node scripts/build.js            writes the files
    node scripts/build.js --check    only says which files are out of date
*/
'use strict';
const fs = require('fs');
const path = require('path');
const zip = require('./zip.js');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const book = JSON.parse(read('catalogue.json'));

const safe = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const longDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return d + ' ' + MONTHS[m - 1] + ' ' + y; };
const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];

function filesIn(folder, inside = '') {
  return fs.readdirSync(path.join(root, folder, inside)).sort().flatMap((name) => {
    const at = inside ? inside + '/' + name : name;
    if (name === '__pycache__') return [];
    return fs.statSync(path.join(root, folder, at)).isDirectory() ? filesIn(folder, at)
      : [{ name: folder + '/' + at, bytes: fs.readFileSync(path.join(root, folder, at)) }];
  });
}

const packs = book.tools.map((tool) => ({ tool, bytes: zip(filesIn(tool.folder), tool.updated) }));
const sizeOf = (bytes) => (bytes.length < 1e6 ? Math.ceil(bytes.length / 1000) + ' KB' : (bytes.length / 1e6).toFixed(1) + ' MB');

const drawer = ({ tool, bytes }) => `      <li class="drawer" style="--accent:${safe(tool.accent)}">
        <article class="label">
          <div class="emblem">${read('emblems/' + tool.folder + '.svg').trim()}</div>
          <div class="words">
            <h3>${safe(tool.name)}</h3>
            <p>${safe(tool.line)}</p>
            <p class="who">${safe(tool.for)}</p>
          </div>
          <div class="acts">
            <a class="open" href="${tool.folder}/index.html" aria-label="Open ${safe(tool.name)}">Open</a>
            <a class="take" href="downloads/${tool.folder}.zip" download aria-label="Download ${sizeOf(bytes)}: ${safe(tool.name)}">Download <span>${sizeOf(bytes)}</span></a>
          </div>
        </article>
        <span class="pull" aria-hidden="true"></span>
      </li>`;

const change = (c) => `      <li>
        <p class="when"><time datetime="${c.date}">${longDate(c.date)}</time></p>
        <div><h3>${safe(c.title)}</h3>
        <p>${safe(c.text)}</p></div>
      </li>`;

const count = COUNT[book.tools.length] || String(book.tools.length);
const about = 'Free tools for everyday South African admin. Check a scam message, track expiry dates, price WhatsApp and clean a contact list. No account.';

const home = `<!doctype html>
<html lang="en-ZA">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline' file:; img-src 'self' data: file:; base-uri 'none'; form-action 'none'">
<title>SA Toolbox: free tools for everyday South African admin</title>
<meta name="description" content="${safe(about)}">
<link rel="canonical" href="${book.address}">
<meta property="og:type" content="website">
<meta property="og:url" content="${book.address}">
<meta property="og:title" content="SA Toolbox">
<meta property="og:description" content="Free tools for everyday South African admin. Open one and use it. No account.">
<meta property="og:image" content="${book.address}share.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="A steel parts cabinet. Each drawer label is a free tool.">
<meta name="twitter:card" content="summary_large_image">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#d5dcda" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0d1416" media="(prefers-color-scheme: dark)">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cpath fill='%23204a4f' d='M2 3h28v26H2z'/%3E%3Cpath fill='%23fdfbf0' d='M6 7h20v9H6z'/%3E%3Cpath fill='%23e0a83a' d='M10 20h12v2a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4z'/%3E%3C/svg%3E">
<link rel="stylesheet" href="css/home.css">
</head>
<body>
<a class="skip" href="#tools">Skip to the tools</a>

<header class="top">
  <h1>SA Toolbox</h1>
  <p>Free tools for everyday South African admin. Open one and use it. There is no account, and what you type into a page stays on your device.</p>
</header>

<main>
  <section class="cabinet" id="tools" tabindex="-1" aria-labelledby="tools-title">
    <h2 id="tools-title">${count} ${book.tools.length === 1 ? 'tool' : 'tools'} in the box</h2>
    <ul class="drawers">
${packs.map(drawer).join('\n')}
      <li class="drawer spare">
        <div class="label">
          <div class="words">
            <h3>This drawer is empty</h3>
            <p>What job do you do by hand every month that a page like these could do for you?</p>
          </div>
          <div class="acts"><a class="open" href="${book.repository}/issues/new?template=tool-idea.yml">Ask for a tool</a></div>
        </div>
        <span class="pull" aria-hidden="true"></span>
      </li>
    </ul>
  </section>

  <div class="bench">
    <section aria-labelledby="keep-title">
      <h2 id="keep-title">Keep your own copy</h2>
      <ol class="steps">
        <li><b>Download</b> the tool you want.</li>
        <li><b>Unzip</b> the file.</li>
        <li><b>Open</b> the page called index.html in any browser.</li>
      </ol>
      <p>It works without internet from then on. You may use it, change it and share it, for paid work too.</p>
    </section>

    <section aria-labelledby="changes-title">
      <h2 id="changes-title">What changed</h2>
      <ol class="changes">
${book.changes.slice(0, 4).map(change).join('\n')}
      </ol>
      <p><a href="${book.repository}/blob/main/CHANGELOG.md">All changes</a></p>
    </section>
  </div>
</main>

<footer class="foot">
  <p>Made in South Africa by <a href="https://github.com/JacquesSmit557">JacquesSmit557</a>. <a href="${book.repository}">See the code</a>. <a href="${book.repository}/issues/new?template=problem.yml">Report a problem</a>.</p>
  <p>The names of companies are used only to say what a tool works with. None of them made or checked these tools.</p>
</footer>
</body>
</html>
`;

const table = ['| Tool | What it does | Use it | Keep it |', '| --- | --- | --- | --- |',
  ...packs.map(({ tool, bytes }) => `| **[${tool.name}](${tool.folder}/README.md)** | ${tool.line} | [Open](${book.address}${tool.folder}/) | [Download, ${sizeOf(bytes)}](https://github.com/JacquesSmit557/sa-toolbox/raw/main/downloads/${tool.folder}.zip) |`)].join('\n');
const START = '<!-- tools: written by scripts/build.js -->';
const END = '<!-- end of tools -->';
const readme = read('README.md').replace(new RegExp(START + '[\\s\\S]*?' + END), () => START + '\n' + table + '\n' + END);

const changelog = '# What changed\n\n' + book.changes.map((c) => '## ' + longDate(c.date) + ': ' + c.title + '\n\n' + c.text + '\n').join('\n');
const newest = book.changes[0].date;
const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  [['', newest], ...book.tools.map((t) => [t.folder + '/', t.updated])].map(([to, on]) => '  <url><loc>' + book.address + to + '</loc><lastmod>' + on + '</lastmod></url>').join('\n') + '\n</urlset>\n';

const made = [['index.html', home], ['README.md', readme], ['CHANGELOG.md', changelog], ['sitemap.xml', sitemap],
  ...packs.map(({ tool, bytes }) => ['downloads/' + tool.folder + '.zip', bytes])];

const stale = made.filter(([name, body]) => {
  const at = path.join(root, name);
  return !fs.existsSync(at) || !fs.readFileSync(at).equals(Buffer.from(body));
}).map(([name]) => name);

if (process.argv.includes('--check')) {
  if (stale.length) { console.log('Out of date: ' + stale.join(', ') + '. Run node scripts/build.js'); process.exit(1); }
  console.log('Everything made from the catalogue is up to date.');
} else {
  for (const [name, body] of made) fs.writeFileSync(path.join(root, name), body);
  console.log(stale.length ? 'Wrote ' + stale.join(', ') : 'Nothing needed to change.');
}
