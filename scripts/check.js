/*
  Everything that must be true before a change goes out.

    node scripts/check.js
*/
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const book = JSON.parse(fs.readFileSync(path.join(root, 'catalogue.json'), 'utf8'));
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
let wrong = 0;
const must = (ok, words) => { if (!ok) { wrong += 1; console.log('WRONG  ' + words); } };

const all = (at = '') => fs.readdirSync(path.join(root, at)).flatMap((name) => {
  if (name === '.git' || name === '__pycache__') return [];
  const here = at ? at + '/' + name : name;
  return fs.statSync(path.join(root, here)).isDirectory() ? all(here) : [here];
});

/* The catalogue */
const folders = book.tools.map((t) => t.folder);
must(new Set(folders).size === folders.length, 'two tools share a folder');
for (const tool of book.tools) {
  for (const key of ['folder', 'name', 'line', 'for', 'accent', 'version', 'updated']) must(tool[key], (tool.name || tool.folder) + ' has no "' + key + '"');
  must(/^\d{4}-\d\d-\d\d$/.test(tool.updated), tool.name + ': the date must look like 2026-12-30');
  must(tool.line.length <= 130, tool.name + ': the line is longer than 130 letters');
  for (const file of ['index.html', 'README.md', 'LICENSE', 'tests/run.js']) must(fs.existsSync(path.join(root, tool.folder, file)), tool.folder + '/' + file + ' is missing');
  must(fs.existsSync(path.join(root, 'emblems', tool.folder + '.svg')), tool.name + ' has no emblem');

  /* The page */
  const html = read(tool.folder + '/index.html');
  must(html.includes('<link rel="canonical" href="' + book.address + tool.folder + '/">'), tool.name + ': the page gives another web address');
  must(html.includes('href="' + book.address + '"'), tool.name + ': no link back to the box');
  must(!/<(script|img|iframe|link(?! rel="canonical"))[^>]+(src|href)="(https?:)?\/\//.test(html), tool.name + ': the page loads something from the internet');
  for (const [, to] of html.matchAll(/<(?:script|link|img)[^>]+(?:src|href)="(?!data:|https?:|#)([^"]+)"/g)) must(fs.existsSync(path.join(root, tool.folder, to)), tool.name + ': ' + to + ' is missing');
}
for (const name of fs.readdirSync(root)) if (fs.existsSync(path.join(root, name, 'index.html'))) must(folders.includes(name), name + ' is in the box but not in the catalogue');

/* The words: plain punctuation in anything a person reads */
for (const file of all().filter((f) => /\.(html|md|json|yml|svg)$/.test(f))) must(!/[\u2013\u2014]/.test(read(file)), file + ' has a long dash');

/* Files made from the catalogue, then each tool's own tests */
const run = (words, cmd, args, cwd) => {
  const got = spawnSync(cmd, args, { cwd: path.join(root, cwd || ''), encoding: 'utf8' });
  const lines = ((got.stdout || '') + (got.stderr || '')).trim().split('\n').map((l) => l.trim());
  const last = lines.filter((l) => /\d+ passed/.test(l)).pop() || lines[lines.length - 1];
  must(got.status === 0, words + ': ' + last);
  if (got.status === 0) console.log('ok     ' + words + ': ' + last);
};
run('built files', process.execPath, ['scripts/build.js', '--check']);
for (const tool of book.tools) run(tool.name, process.execPath, ['tests/run.js'], tool.folder);

console.log(wrong ? wrong + ' things to fix' : 'All good');
process.exit(wrong ? 1 : 0);
