/* csv.js
   Reads the files people really have, and writes files that are safe to open in a spreadsheet. */

var Csv = (function () {
  'use strict';

  /* ---------- bytes to text ---------- */

  // Windows-1252 differs from Latin-1 only in this block. Written out because some runtimes get it wrong.
  var W1252 = '\u20ac\u0081\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u008d\u017d\u008f\u0090\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u009d\u017e\u0178';

  function fromWindows(bytes) {
    var out = [], part = '';
    for (var i = 0; i < bytes.length; i++) {
      var b = bytes[i];
      part += b >= 0x80 && b <= 0x9f ? W1252[b - 0x80] : String.fromCharCode(b);
      if (part.length > 8192) { out.push(part); part = ''; }
    }
    return out.join('') + part;
  }

  /* Returns {text, encoding} or {refuse, title}. Never guesses at a file that is not text. */
  function decode(bytes, name) {
    var b = bytes, n = String(name || '').toLowerCase();
    function starts() { for (var i = 0; i < arguments.length; i++) if (b[i] !== arguments[i]) return false; return true; }
    var how = ' Open it, choose File, then Save As (or Download in Google Sheets), pick "CSV UTF-8 (comma delimited)", and bring that file here. If the workbook has several sheets, save each one on its own.';
    if (starts(0x50, 0x4b, 3, 4) || /\.(xlsx|xlsm|xlsb|ods|numbers)$/.test(n)) return { title: 'This is a workbook, not a CSV file.', refuse: 'The import needs a .csv file, and a workbook can hold several sheets, formulas and hidden rows.' + how };
    if (starts(0xd0, 0xcf, 0x11, 0xe0) || /\.xls$/.test(n)) return { title: 'This is an older Excel workbook, not a CSV file.', refuse: 'The import needs a .csv file.' + how };
    if (starts(0x25, 0x50, 0x44, 0x46) || /\.pdf$/.test(n)) return { title: 'This is a PDF.', refuse: 'A PDF has no columns to read. Ask whoever sent it for the spreadsheet it was made from.' };
    if (starts(0xef, 0xbb, 0xbf)) return { text: new TextDecoder('utf-8').decode(b.subarray(3)), encoding: 'UTF-8' };
    if (starts(0xff, 0xfe)) return { text: new TextDecoder('utf-16le').decode(b.subarray(2)), encoding: 'UTF-16' };
    var probe = Math.min(b.length, 4000);
    for (var i = 0; i < probe; i++) if (b[i] === 0) return { title: 'This file is not plain text.', refuse: 'It may be a picture, a workbook or a damaged file.' + how };
    try { return { text: new TextDecoder('utf-8', { fatal: true }).decode(b), encoding: 'UTF-8' }; }
    catch (e) { return { text: fromWindows(b), encoding: 'Windows-1252 (older Excel)' }; }
  }

  /* ---------- text to rows ---------- */

  /* RFC 4180 reader. Quotes only count at the start of a cell, so 5" pipe is left alone.
     If a quote is never closed, the reader goes back and treats it as an ordinary character,
     so that one stray mark cannot swallow the rest of the list. */
  function parse(text, delimiter, maxRecords) {
    var records = [], cells = [], cell = '', notes = [];
    var i = 0, n = text.length, start = true, literal = {}, rewinds = 0;
    var d = delimiter, saved = null;
    function endCell() { cells.push(cell); cell = ''; start = true; }
    function endRecord() { endCell(); records.push(cells); cells = []; }
    while (i < n) {
      var ch = text[i];
      if (start && ch === '"' && !literal[i]) {
        saved = { at: i, records: records.length, cells: cells.length };
        var closed = false; i++;
        var from = i;
        while (i < n) {
          var q = text.indexOf('"', i);
          if (q === -1) break;
          cell += text.slice(from, q);
          if (text[q + 1] === '"') { cell += '"'; i = q + 2; from = i; continue; }
          i = q + 1; closed = true; break;
        }
        if (!closed) {
          if (rewinds++ > 50) { cell += text.slice(from); i = n; start = false; break; }
          notes.push({ record: saved.records + 1, why: 'A quotation mark was opened and never closed. It was read as an ordinary character.' });
          literal[saved.at] = true; i = saved.at; cell = ''; continue;
        }
        start = false;
        if (i < n && text[i] !== d && text[i] !== '\n' && text[i] !== '\r') notes.push({ record: records.length + 1, why: 'There is text straight after a closing quotation mark. Check that the cells in this row are in the right columns.' });
        continue;
      }
      if (ch === d) { endCell(); i++; continue; }
      if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        i++; endRecord();
        if (maxRecords && records.length >= maxRecords) return { records: records, notes: notes };
        continue;
      }
      // take a run of ordinary characters in one go
      var j = i + 1;
      while (j < n) { var c = text[j]; if (c === d || c === '\n' || c === '\r') break; j++; }
      cell += text.slice(i, j); i = j; start = false;
    }
    if (cells.length || cell !== '' || !start) endRecord();
    return { records: records, notes: notes };
  }

  var DELIMITERS = [[',', 'commas'], [';', 'semicolons'], ['\t', 'tabs'], ['|', 'pipes']];

  /* The right separator is the one that gives most rows the same number of cells as the widest early row. */
  function detect(text) {
    var sample = text.length > 200000 ? text.slice(0, 200000) : text;
    var best = { delimiter: ',', score: -1 };
    DELIMITERS.forEach(function (pair) {
      var rows = parse(sample, pair[0], 40).records.filter(filled);
      if (!rows.length) return;
      var tally = {}, mode = 1, most = 0;
      rows.forEach(function (r) { tally[r.length] = (tally[r.length] || 0) + 1; });
      Object.keys(tally).forEach(function (k) { if (tally[k] > most || (tally[k] === most && +k > mode)) { most = tally[k]; mode = +k; } });
      var same = most / rows.length, multi = rows.filter(function (r) { return r.length > 1; }).length / rows.length;
      var headed = rows.some(function (r) { return r.length === mode && r.filter(function (c) { return /[a-z]/i.test(c) && !/@/.test(c); }).length >= Math.min(2, mode); });
      var score = mode === 1 ? 0.5 * same : (same + multi) / 2 * (1 + Math.min(mode, 30) / 10) * (headed ? 1 : 0.6);
      // one column whose cells sometimes hold the separator, such as two addresses in a cell
      if (mode > 1 && rows[0].length === 1 && !rows.some(function (r) { return r.length > 1 && r.length !== mode; }) && same < 0.5) score = 0.1;
      if (score > best.score) best = { delimiter: pair[0], score: score };
    });
    return best.delimiter;
  }
  function delimiterName(d) { for (var i = 0; i < DELIMITERS.length; i++) if (DELIMITERS[i][0] === d) return DELIMITERS[i][1]; return 'commas'; }
  function filled(cells) { for (var i = 0; i < cells.length; i++) if (/\S/.test(cells[i])) return true; return false; }

  /* Whole file to records numbered the way a spreadsheet numbers its rows. */
  function read(text) {
    var body = String(text || '').replace(/^\ufeff/, '');
    var told = /^"?sep=(.)"?\r?\n/i.exec(body), delimiter;
    var offset = 0;
    if (told) { delimiter = told[1]; body = body.slice(told[0].length); offset = 1; }
    else delimiter = detect(body);
    var got = parse(body, delimiter);
    return {
      delimiter: delimiter, delimiterName: delimiterName(delimiter),
      records: got.records.map(function (cells, i) { return { row: i + 1 + offset, cells: cells, blank: !filled(cells) }; }),
      notes: got.notes.map(function (x) { return { row: x.record + offset, why: x.why }; })
    };
  }

  /* ---------- rows to text ---------- */

  /* Formula guard.
     A spreadsheet runs a cell that starts with = + - @, a tab or a line break, so a contact named
     =HYPERLINK(...) could do harm when someone opens the file. The usual cure is an apostrophe in front.

     The trouble: every phone number here starts with +, and an apostrophe in front of +27821234567
     would make the import refuse it. So the guard makes one narrow exception. A cell that is nothing but
     complete international numbers (+ and 7 to 15 digits, separated by a comma and a space) is left alone:
     with only digits after the plus there is no function, no cell reference and no operator, so there is
     nothing to run. "+27821234567+cmd" or "+A1" does not fit the pattern and is guarded.
     Plain negative numbers such as -26.1 are harmless for the same reason and also pass.

     South African Excel often splits on semicolons, whatever the file says. "Ok;=1+1" would then become a
     second cell that starts with =, so a dangerous start after ; or a tab or a line break is guarded too. */
  var ONLY_PHONES = /^\+[1-9]\d{6,14}(, \+[1-9]\d{6,14})*$/;
  var ONLY_NUMBER = /^-\d+([.,]\d+)?$/;
  function guard(value) {
    var s = String(value == null ? '' : value);
    if (s === '' || ONLY_PHONES.test(s) || ONLY_NUMBER.test(s)) return s;
    s = s.replace(/([;\t\r\n][ ]*)(?=[=@]|[+\-][^;\t\r\n]*[|(!])/g, "$1'");
    return /^\s*[=+\-@\uff1d\uff0b\uff0d\uff20]|^[\t\r\n]/.test(s) ? "'" + s : s;
  }
  function cell(value) {
    var s = guard(value);
    return /[",;|\t\r\n]|^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function line(cells) { return cells.map(cell).join(','); }
  function write(header, rows) {
    return '\ufeff' + [header].concat(rows).map(line).join('\r\n') + '\r\n';
  }
  /* The guard's apostrophe comes off again when one of our own files is read back. 't Hooft keeps his. */
  function unguard(value) { return /^'\s*[=+\-@\d]/.test(value) ? value.slice(1) : value; }

  return { decode: decode, parse: parse, detect: detect, read: read, guard: guard, cell: cell, line: line, write: write, unguard: unguard };
})();
if (typeof module !== 'undefined') module.exports = Csv;
