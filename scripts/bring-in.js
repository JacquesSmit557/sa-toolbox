/*
  Copies one finished tool into the box.

    node scripts/bring-in.js ../whatsapp-cost-calculator whatsapp-cost

  The tool's old web address becomes its address in the box, and its footer gets
  a link back. After this: add or update its entry in catalogue.json, then run
  node scripts/build.js and node scripts/check.js.
*/
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const book = JSON.parse(fs.readFileSync(path.join(root, 'catalogue.json'), 'utf8'));
const [, , from, folder] = process.argv;
if (!from || !/^[a-z][a-z0-9-]+$/.test(folder || '')) {
  console.error('Use: node scripts/bring-in.js <the tool\'s folder> <its-folder-name-in-the-box>');
  process.exit(1);
}
const source = path.resolve(from);
const target = path.join(root, folder);
const SKIP = new Set(['.git', '.github', '.gitignore', '.nojekyll', 'node_modules', '__pycache__']);
const TEXT = /\.(html|css|js|json|md|svg|txt|py|env|csv|webmanifest)$/;

const page = fs.readFileSync(path.join(source, 'index.html'), 'utf8');
const old = (page.match(/<link rel="canonical" href="([^"]+)">/) || [])[1];
const now = book.address + folder + '/';

function copy(a, b) {
  fs.mkdirSync(b, { recursive: true });
  for (const name of fs.readdirSync(a).sort()) {
    if (SKIP.has(name)) continue;
    const here = path.join(a, name);
    const there = path.join(b, name);
    if (fs.statSync(here).isDirectory()) copy(here, there);
    else if (old && TEXT.test(name)) fs.writeFileSync(there, fs.readFileSync(here, 'utf8').split(old).join(now));
    else fs.copyFileSync(here, there);
  }
}

if (fs.existsSync(target)) fs.rmSync(target, { recursive: true });
copy(source, target);

const file = path.join(target, 'index.html');
let html = fs.readFileSync(file, 'utf8');
if (!old) html = html.replace('</title>\n', '</title>\n<link rel="canonical" href="' + now + '">\n');
if (!html.includes('</footer>')) throw new Error('No footer found. Add the link back to the box by hand.');
html = html.replace('</footer>', '  <p>Part of <a href="' + book.address + '">' + book.name + '</a>, a box of free tools.</p>\n</footer>');
fs.writeFileSync(file, html);
console.log(folder + ' is in the box. Now update catalogue.json and run the build.');
