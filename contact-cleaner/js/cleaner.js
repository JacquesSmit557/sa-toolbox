/* cleaner.js
   The whole job, as pure functions: nothing here touches the page.

     table  = Cleaner.table(Csv.read(text))            which row holds the headings, and the data under it
     map    = Cleaner.guess(table)                     one target per column
     result = Cleaner.run(table, setup)                clean contacts, log, refused rows, questions, totals
     files  = Cleaner.files(result, table, options)    the CSV files to download

   run() works from the original cells every time, so changing an answer can never damage a value.

   Two promises, both tested on shuffled lists:
     rows in = clean + merged away + refused
     every email and phone that came in is in the clean file, the refused file or the change log */

var Cleaner = (function (Fields, Countries, Csv, Phones, Emails, Names, Dates) {
  'use strict';

  /* ---------- 1. headings ---------- */

  function looksLikeData(cells) {
    return cells.some(function (c) { return /\S+@\S+\.\S+/.test(c) || (/^\+?[\d\s()\-.\/]+$/.test(c.trim()) && c.replace(/\D/g, '').length >= 7 && !/^(19|20)\d\d\s*[-\/]\s*(19|20)\d\d$/.test(c.trim())) || /^\+?\d+([.,]\d+)?e\+?\d+$/i.test(c.trim()); });
  }
  /* headerRow: spreadsheet row number, 0 for "there are no headings", or undefined to work it out. */
  function table(read, headerRow) {
    var filled = read.records.filter(function (r) { return !r.blank; });
    if (!filled.length) return { header: [], rows: [], headerRow: 0, blank: read.records.length, above: 0, notes: read.notes, choices: [] };
    var early = filled.slice(0, 8), chosen = headerRow;
    if (chosen === undefined) {
      var hits = early.map(function (r) { return looksLikeData(r.cells) ? -1 : r.cells.filter(function (c) { return Fields.fromHeading(c); }).length; });
      var top = 0;
      hits.forEach(function (h, i) { if (h > hits[top]) top = i; });
      if (hits[0] >= 1 || hits[top] < 2) top = 0;
      chosen = hits[top] === -1 ? 0 : early[top].row;
    }
    var head = filled.filter(function (r) { return r.row === chosen; })[0] || null;
    if (!head) chosen = 0;
    var data = read.records.filter(function (r) { return !r.blank && r.row > chosen; });
    var width = head ? head.cells.length : 0;
    data.forEach(function (r) { var w = r.cells.length; while (w > width && !/\S/.test(r.cells[w - 1])) w--; if (w > width) width = w; });
    var header = [];
    for (var i = 0; i < width; i++) {
      var h = head && head.cells[i] ? head.cells[i].replace(/\s+/g, ' ').trim() : '';
      header.push(h || 'Column ' + (i + 1));
    }
    // columns with neither a heading nor a value are not worth showing
    var used = header.map(function (h, c) { return !!(head && /\S/.test(head.cells[c] || '')) || data.some(function (r) { return /\S/.test(r.cells[c] || ''); }); });
    return {
      header: header, used: used, named: header.map(function (h, c) { return !!(head && /\S/.test(head.cells[c] || '')); }),
      headerWidth: head ? head.cells.length : width, headerRow: chosen, rows: data,
      blank: read.records.filter(function (r) { return r.blank && r.row > chosen; }).length,
      above: filled.filter(function (r) { return r.row < chosen; }).length,
      notes: read.notes, choices: early.slice(0, 5).map(function (r) { return { row: r.row, text: r.cells.filter(Boolean).slice(0, 4).join(', ') }; })
    };
  }

  function some(t, c, max) {
    var out = [];
    for (var i = 0; i < t.rows.length && out.length < (max || 200); i++) { var v = t.rows[i].cells[c]; if (v && /\S/.test(v)) out.push(v.trim()); }
    return out;
  }
  function share(values, test) { return values.length ? values.filter(test).length / values.length : 0; }

  /* One guess per column: {target, sure, why} */
  function guess(t) {
    var taken = Object.create(null);
    var out = t.header.map(function (h, c) {
      if (c < 2 && t.header[0] === 'Row in your file' && t.header[1] === 'Reason') return { target: 'skip', sure: true, why: 'Added by this tool to the refused rows file.' };
      if (!t.used[c]) return { target: 'skip', sure: true, why: 'Empty column' };
      var id = t.named[c] ? Fields.fromHeading(h) : null, values;
      if (id === 'sensitive') return { target: 'skip', sure: false, why: 'Private details rarely belong in a marketing system, so this starts as left out.' };
      if (id) {
        if (!Fields.BY_ID[id].many && taken[id]) return { target: 'custom', sure: false, why: 'Another column already fills ' + Fields.BY_ID[id].label.toLowerCase() + '.' };
        taken[id] = true;
        return { target: id, sure: true, why: '' };
      }
      values = some(t, c);
      if (share(values, function (v) { return /^\S+@\S+\.\S+$/.test(v); }) >= 0.6) return { target: 'email', sure: false, why: 'The values look like email addresses.' };
      if (!t.named[c] && share(values, function (v) { return Phones.read(v, 'ZA').some(function (p) { return p.ok; }); }) >= 0.6) return { target: 'phone', sure: false, why: 'The values look like phone numbers.' };
      if (share(values, Dates.looksLikeDate) >= 0.6) return { target: 'customdate', sure: false, why: 'The values look like dates.' };
      return { target: 'custom', sure: false, why: t.named[c] ? 'Heading not recognised.' : 'No heading.' };
    });
    // "Name" next to "Surname" is a first name
    var ids = out.map(function (g) { return g.target; });
    if (ids.indexOf('last') !== -1 && ids.indexOf('first') === -1 && ids.indexOf('full') !== -1) out[ids.indexOf('full')].target = 'first';
    return out;
  }

  /* Does each date column settle its own order? {column: survey} */
  function dateColumns(t, mapping) {
    var out = {};
    mapping.forEach(function (id, c) {
      if (Fields.BY_ID[id] && Fields.BY_ID[id].date) out[c] = Dates.survey(t.rows.map(function (r) { return r.cells[c]; }));
    });
    return out;
  }

  /* ---------- 2. one row ---------- */

  var SINGLE = ['company', 'address', 'city', 'state', 'postcode', 'country', 'website', 'source'];

  function customNames(t, mapping) {
    var taken = Object.create(null), names = {};
    Fields.LIST.forEach(function (f) { if (f.header) taken[f.header.toLowerCase()] = true; });
    taken['additional emails'] = taken['additional phone numbers'] = true;
    mapping.forEach(function (id, c) {
      if (id !== 'custom' && id !== 'customdate') return;
      var name = t.header[c], n = 2;
      if (taken[name.toLowerCase()]) name = t.header[c] + ' (custom)';
      while (taken[name.toLowerCase()]) name = t.header[c] + ' (custom ' + (n++) + ')';
      taken[name.toLowerCase()] = true; names[c] = name;
    });
    return names;
  }

  /* A landline cannot get an SMS, so a cellphone takes the main Phone field when a contact has both. */
  function cellphoneFirst(rec) {
    if (rec.phones.length < 2 || !Phones.cannotText(rec.phones[0].kind)) return;
    for (var i = 1; i < rec.phones.length; i++) if (rec.phones[i].kind === 'mobile') {
      var old = rec.phones[0], cell = rec.phones.splice(i, 1)[0];
      rec.phones.unshift(cell);
      rec.marks.push({ field: 'Phone', before: old.value, after: cell.value, why: 'The cellphone goes in Phone and the ' + Phones.kindName(old.kind) + ' in Additional Phone Numbers.', kind: 'move' });
      return;
    }
  }
  function squeeze(v) { return String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u200b\u2060\ufeff]/g, '').replace(/\u00a0/g, ' ').trim(); }

  function blankRecord(row) { return { row: row, id: '', first: '', last: '', emails: [], phones: [], tags: [], dnd: null, dob: '', fields: {}, marks: [], held: [] }; }

  function readRow(source, t, setup, names, surveys, asks) {
    var rec = blankRecord(source.row);
    var answers = setup.answers, fulls = [], country = null;

    function mark(field, before, after, why, kind) { rec.marks.push({ field: field, before: before, after: after, why: why, kind: kind || 'fix' }); }
    function ask(type, c, raw, why, suggest, extra) {
      var q = { id: type + ':' + rec.row + ':' + c + ':' + raw, type: type, row: rec.row, column: c, field: t.header[c], raw: raw, why: why, suggest: suggest || [], answer: null };
      if (extra) Object.keys(extra).forEach(function (k) { q[k] = extra[k]; });
      if (answers[q.id] !== undefined) q.answer = answers[q.id];
      rec.held.push(q); asks.push(q);
      return q.answer;
    }
    function put(key, value, label) {
      if (!rec.fields[key]) { rec.fields[key] = value; return; }
      if (rec.fields[key] !== value) mark(label, value, rec.fields[key], 'Two columns feed this field and they disagree. The first one was kept.', 'conflict');
    }
    function addEmail(e, c, raw, moved) {
      var value = e.value, why = e.why.slice();
      if (e.slip) {
        var a = ask('slip', c, value, 'This looks like a typing slip.', [{ value: e.slip, label: 'the usual spelling' }]);
        if (a && a.use) { value = a.use; why.push('Typing slip corrected, accepted by you.'); }
        else mark('Email', value, value, 'This may be a typing slip for ' + e.slip + '. Kept as typed.', 'note');
      }
      if (moved) why.push('Found in the ' + t.header[c] + ' column and moved to Email.');
      if (value !== raw || moved) mark('Email', raw, value, why.join(' ') || 'Tidied.', moved ? 'move' : 'fix');
      if (rec.emails.indexOf(value) !== -1) { mark('Email', raw, value, 'The same address is in this row twice. Kept once.', 'drop'); return; }
      rec.emails.push(value);
      if (e.role) mark('Email', value, value, 'A shared mailbox, not a person.', 'note');
    }
    function addPhone(p, c, raw, moved, byHand) {
      var why = p.why.slice();
      if (byHand) why = ['Settled by you.'];
      if (moved) why.push('Found in the ' + t.header[c] + ' column and moved to Phone.');
      if (p.value !== raw || moved) mark('Phone', raw, p.value, why.join(' ') || 'Written as an international number.', moved ? 'move' : 'fix');
      if (rec.phones.some(function (x) { return x.value === p.value; })) { mark('Phone', raw, p.value, 'The same number is in this row twice. Kept once.', 'drop'); return; }
      rec.phones.push({ value: p.value, kind: p.kind });
      if (p.kind === 'tollfree' || p.kind === 'sharecall' || p.kind === 'voip' || p.kind === 'special') mark('Phone', p.value, p.value, 'A ' + Phones.kindName(p.kind) + '. It cannot get an SMS, and may not be the person\'s own number.', 'note');
    }
    function emailCell(cell, c) {
      var found = Emails.read(cell);
      if (!found.length) mark('Email', cell, '', 'A filler, not an email address.', 'drop');
      found.forEach(function (e) {
        if (e.ok) { addEmail(e, c, e.raw, false); return; }
        var swapped = /@/.test(e.raw) ? [] : Phones.read(e.raw, setup.country, country);
        if (swapped.length && swapped[0].ok) { swapped.forEach(function (p) { addPhone(p, c, p.raw, true); }); return; }
        var a = ask('email', c, e.raw, e.why, e.suggest);
        var fixed = a && a.use ? Emails.one(a.use) : null;
        if (fixed && fixed.ok) { mark('Email', e.raw, fixed.value, 'Settled by you.'); if (rec.emails.indexOf(fixed.value) === -1) rec.emails.push(fixed.value); }
        else mark('Email', e.raw, '', e.why + (a && a.drop ? ' Left out by you.' : ' Left out. Check it by hand.'), 'hold');
      });
    }
    function phoneCell(cell, c) {
      if (/@/.test(cell)) {
        var mails = Emails.read(cell);
        if (mails.length && mails.every(function (e) { return e.ok; })) { mails.forEach(function (e) { addEmail(e, c, e.raw, true); }); return; }
      }
      var found = Phones.read(cell, setup.country, country);
      if (!found.length) mark('Phone', cell, '', 'A filler, not a phone number.', 'drop');
      found.forEach(function (p) {
        if (p.ok) { addPhone(p, c, p.raw, false); return; }
        var a = ask('phone', c, p.raw, p.why, p.suggest);
        var fixed = a && a.use ? Phones.one(a.use, setup.country, country) : null;
        if (fixed && fixed.ok) addPhone(fixed, c, p.raw, false, true);
        else mark('Phone', p.raw, '', p.why + (a && a.drop ? ' Left out by you.' : ' Left out. Check it by hand.'), 'hold');
      });
    }
    function consent(raw, c, sense) {
      var v = squeeze(raw), K = Fields.CONSENT, stop = null;
      if (!v || /^(n\/?a|-+|unknown)$/i.test(v)) return;
      if (K.stop.test(v)) stop = true;
      else if (K.go.test(v) && !(sense === 'optout' && K.unsure.test(v))) stop = false;
      else if (K.yes.test(v)) stop = sense === 'optout';
      else if (K.no.test(v)) stop = sense === 'optin';
      else if (Dates.looksLikeDate(v)) stop = sense === 'optout';
      if (stop === null) {
        var a = ask('consent', c, v, 'It is not clear whether this means stop. Until you say, the person is marked do not contact.', []);
        stop = !(a && a.go);
        mark('DND', v, stop ? Fields.DND_YES : '', a ? 'Settled by you.' : 'Not clear, so the stricter answer is used.', 'consent');
      } else if (stop) mark('DND', t.header[c] + ': ' + v, Fields.DND_YES, 'This person asked not to be contacted.', 'consent');
      if (stop) rec.dnd = true; else if (rec.dnd === null) rec.dnd = false;
    }

    // the row's own country helps to read its phone numbers, so it is looked at first
    setup.mapping.forEach(function (id, c) { if (id === 'country' && !country) country = Countries.fromName(source.cells[c], setup.country); });

    setup.mapping.forEach(function (id, c) {
      var raw = source.cells[c];
      if (id === 'skip' || raw === undefined) return;
      raw = Csv.unguard(raw);
      var v = squeeze(raw);
      if (!v) return;
      switch (id) {
        case 'email': emailCell(v, c); return;
        case 'phone': phoneCell(v, c); return;
        case 'full': fulls.push(v); return;
        case 'first': case 'last':
          var name = Names.fixCase(Names.tidy(v), id), label = Fields.BY_ID[id].header;
          if (!rec[id]) { rec[id] = name; if (name !== raw) mark(label, raw, name, name.toLowerCase() === v.toLowerCase() ? (name === v ? 'Extra spaces taken out.' : 'Capitals corrected.') : 'Spaces and punctuation tidied.'); }
          else if (rec[id] !== name) mark(label, v, rec[id], 'Two columns feed this field and they disagree. The first one was kept.', 'conflict');
          return;
        case 'tags':
          v.split(/\s*(?::::|[,;|\n])\s*/).forEach(function (tag) {
            if (!tag) return;
            if (Fields.CONSENT.stop.test(tag) || Fields.saysStop(tag)) { rec.dnd = true; mark('DND', 'Tag: ' + tag, Fields.DND_YES, 'The tag says do not contact.', 'consent'); }
            if (!rec.tags.some(function (x) { return x.toLowerCase() === tag.toLowerCase(); })) rec.tags.push(tag);
            if (/\./.test(tag)) mark('Tags', tag, tag, 'The import also splits tags at a full stop, so this may arrive as two tags.', 'note');
          });
          if (rec.tags.join(', ') !== raw && /[;|\n]|:::/.test(v)) mark('Tags', v, rec.tags.join(', '), 'Tags separated by commas.');
          return;
        case 'optout': case 'optin': consent(raw, c, id); return;
        case 'id': if (!rec.id) rec.id = v; else if (rec.id !== v) mark('Contact ID', v, rec.id, 'Two columns feed this field and they disagree. The first one was kept.', 'conflict'); return;
        case 'dob': case 'customdate':
          var field = id === 'dob' ? 'Date Of Birth' : names[c], opts = { order: setup.dateOrder[c] || surveys[c].order, birth: id === 'dob', today: setup.today };
          if (Fields.EMPTY_WORDS.test(v)) return;
          var d = Dates.parse(v, opts), a = null;
          if (!d.ok && !d.waiting) {
            a = ask('date', c, v, d.why, d.suggest);
            if (a && a.use) { var again = Dates.parse(a.use, opts); if (again.ok) d = { ok: true, value: again.value, why: 'Settled by you.' }; }
          }
          if (d.waiting) rec.waiting = true;
          if (d.ok) { if (d.value !== v) mark(field, v, d.value, d.why || 'Written as year, month, day.'); if (id === 'dob') { if (!rec.dob) rec.dob = d.value; else if (rec.dob !== d.value) mark(field, v, rec.dob, 'Two columns feed this field and they disagree. The first one was kept.', 'conflict'); } else rec.fields['c' + c] = d.value; }
          else mark(field, v, '', d.why + (d.waiting ? '' : a && a.drop ? ' Left out by you.' : ' Left out. Check it by hand.'), 'hold');
          return;
        case 'custom':
          rec.fields['c' + c] = v;
          if (Fields.NOTE_SAYS_STOP.test(v)) {
            var said = ask('note', c, v, 'The wording here may mean do not contact.', []);
            if (!said || said.stop) { rec.dnd = true; mark('DND', v, Fields.DND_YES, said ? 'Settled by you.' : 'The wording may mean do not contact, so the stricter answer is used.', 'consent'); }
          }
          return;
        default:
          var tidy = v.replace(/[ \t]+/g, ' ');
          if (id === 'country') {
            var iso = Countries.isoOf(tidy, setup.country), text = iso && Countries.written(iso);
            if (!iso && Fields.EMPTY_WORDS.test(tidy)) { mark('Country', raw, '', 'A filler, not a country.', 'drop'); return; }
            if (!iso) mark('Country', tidy, tidy, 'Not a country name this tool knows. The import refuses names that are not on its list, so check the spelling.', 'note');
            else { if (text !== raw) mark('Country', raw, text, 'Written the way the import accepts.'); put(id, text, 'Country'); return; }
          }
          if (tidy !== raw) mark(Fields.BY_ID[id].header, raw, tidy, 'Extra spaces taken out.');
          put(id, tidy, Fields.BY_ID[id].header);
          if (id === 'postcode' && /^\d{3}$/.test(tidy) && (country || setup.country) === 'ZA') mark('Postal Code', tidy, tidy, 'South African postal codes have four digits. Excel may have dropped a 0 in front.', 'note');
      }
    });

    fulls.forEach(function (raw) {
      var s = Names.split(raw), whole = (s.first + ' ' + s.last).trim();
      if (!rec.first && !rec.last) { rec.first = s.first; rec.last = s.last; if (s.why.length) mark('Name', raw, whole, s.why.join(' ')); else if (whole !== raw) mark('Name', raw, whole, 'Extra spaces taken out.'); }
      else if (Names.compare(rec, s) === 'different') mark('Name', raw, (rec.first + ' ' + rec.last).trim(), 'The full name does not match the first and last name columns. Those were kept.', 'conflict');
      else if (!rec.first) rec.first = s.first;
      else if (!rec.last) rec.last = s.last;
      else if (Names.tokens(rec.first, rec.last).join(' ') !== Names.tokens(s.first, s.last).join(' ')) mark('Name', raw, (rec.first + ' ' + rec.last).trim(), 'The full name is written differently from the first and last name columns. Those were kept.', 'conflict');
    });

    if (setup.mobileFirst) cellphoneFirst(rec);
    if (t.headerRow && source.cells.length > t.headerWidth && source.cells.slice(t.headerWidth).some(function (x) { return /\S/.test(x); })) mark('Row', '', '', 'This row has more cells than there are headings. A comma inside a cell may have pushed values into the wrong column.', 'note');
    return rec;
  }

  function headingsAgain(source, t) {
    return !!t.headerRow && source.cells.length > 1 && source.cells.every(function (c, i) { return String(c).replace(/\s+/g, ' ').trim().toLowerCase() === (t.named[i] ? t.header[i].toLowerCase() : ''); });
  }
  function refusal(rec, setup) {
    if (rec.emails.length || rec.phones.length || rec.id) return null;
    var lost = rec.held.filter(function (q) { return q.type === 'phone' || q.type === 'email'; });
    if (lost.length) return 'The only ' + (lost.length > 1 ? 'contact details' : lost[0].type === 'phone' ? 'phone number' : 'email address') + ' in this row could not be used: ' + lost.map(function (q) { return q.raw + '. ' + q.why; }).join(' ');
    if (!rec.first) return rec.last ? 'There is only a last name. The import needs a first name, an email or a phone number.' : 'There is no name, email or phone number in this row.';
    if (!setup.keepNameOnly) return 'There is a name but no email or phone number.';
    return null;
  }

  /* ---------- 3. duplicates ---------- */

  function joiner(n) {
    var parent = []; for (var i = 0; i < n; i++) parent.push(i);
    function find(x) { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }
    return { find: find, join: function (a, b) { a = find(a); b = find(b); if (a === b) return false; if (a < b) parent[b] = a; else parent[a] = b; return true; } };
  }
  function groupBy(records, keysOf) {
    var map = new Map();
    records.forEach(function (r, i) { keysOf(r).forEach(function (k) { if (map.has(k)) map.get(k).push(i); else map.set(k, [i]); }); });
    return map;
  }
  function who(rec) { return (rec.first + ' ' + rec.last).trim(); }

  function findDuplicates(records, setup, asks) {
    var set = joiner(records.length), reason = {}, kept = { phone: [], email: [] };
    function link(list, why) { for (var i = 1; i < list.length; i++) { if (set.join(list[0], list[i])) { if (!reason[list[i]]) reason[list[i]] = why; if (!reason[list[0]]) reason[list[0]] = why; } } }
    records.forEach(function (r) { r.tokens = Names.tokens(r.first, r.last); });
    groupBy(records, function (r) { return r.id ? [r.id] : []; }).forEach(function (list, k) { if (list.length > 1) link(list, 'Same Contact ID'); });

    /* Same email or same phone. A family or an office can share either, so names decide.
       Two different Contact IDs are two records in the CRM, so those are never joined without a yes.
       Every name already in a cluster counts, otherwise a row without a name could quietly join two people. */
    var members = new Map();
    records.forEach(function (r, i) { var root = set.find(i); if (!members.has(root)) members.set(root, []); members.get(root).push(i); });
    function clusters(list) { return Array.from(new Set(list.map(set.find))); }
    /* Each spelling of a name in a cluster once, so that a long list stays fast. */
    function spellings(root) {
      var seen = new Map();
      members.get(root).forEach(function (i) { var k = records[i].tokens.join(' '); if (k && !seen.has(k)) seen.set(k, records[i]); });
      return Array.from(seen.values());
    }
    function idCount(list) { return new Set(list.map(function (i) { return records[i].id; }).filter(Boolean)).size; }
    function idsClash(a, b) {
      function ids(root) { return members.get(root).map(function (i) { return records[i].id; }).filter(Boolean); }
      var A = ids(a), B = ids(b);
      return A.length > 0 && B.length > 0 && !A.some(function (x) { return B.indexOf(x) !== -1; });
    }
    function different(a, b) {
      if (idsClash(a, b)) return true;
      // one clash is enough: J Smith fits both John and Jane, and must not join them
      var A = spellings(a), B = spellings(b);
      return A.some(function (x) { return B.some(function (y) { return Names.compare(x, y) === 'different'; }); });
    }
    /* True when nobody in these clusters clashes with anybody else in them. */
    function agree(roots) {
      var all = new Map(), ids = [];
      roots.forEach(function (r) { ids = ids.concat(members.get(r)); spellings(r).forEach(function (x) { all.set(x.tokens.join(' '), x); }); });
      var list = Array.from(all.values());
      return idCount(ids) < 2 && !list.some(function (x, i) { return list.slice(0, i).some(function (y) { return Names.compare(x, y) === 'different'; }); });
    }
    function unite(roots, why) {
      for (var i = 1; i < roots.length; i++) {
        var a = set.find(roots[0]), b = set.find(roots[i]); if (a === b) continue;
        link([a, b], why);
        var root = set.find(a), both = members.get(a).concat(members.get(b));
        members.delete(a); members.delete(b); members.set(root, both);
      }
    }
    function settle(list, value, kind) {
      if (list.length < 2) return;
      var roots = clusters(list); if (roots.length < 2) return;
      var why = 'Same ' + kind + ', ' + value;
      // rows with exactly the same name are the same person whatever else is in the group
      var byName = Object.create(null);
      roots.forEach(function (r) { var key = records[r].tokens.join(' '); if (key) (byName[key] = byName[key] || []).push(r); });
      Object.keys(byName).forEach(function (k) { var same = byName[k]; if (same.length > 1 && agree(same)) unite(same, why); });
      roots = clusters(list); if (roots.length < 2) return;
      var clash = false;
      var named = roots.filter(function (r) { return members.get(r).some(function (i) { return records[i].tokens.length; }); });
      for (var i = 0; i < named.length && !clash; i++) for (var j = i + 1; j < named.length; j++) if (different(named[i], named[j])) { clash = true; break; }
      if (!clash) { unite(roots, why); return; }
      var id = 'shared:' + value, answer = setup.answers[id] || null;
      var ids = idCount(list) > 1;
      var text = (kind === 'phone' ? 'The same number' : 'The same email address') + (ids ? ', but different Contact IDs, so these are separate records in the CRM.' : ', but different names. A family or an office can share ' + (kind === 'phone' ? 'a line.' : 'a mailbox.'));
      if (kind === 'phone' && list.some(function (i) { return records[i].dnd; })) text += ' At least one of them said do not contact, so think before you message this number.';
      asks.push({ id: id, type: 'shared', raw: value, field: kind === 'phone' ? 'Phone' : 'Email', why: text, answer: answer, suggest: [], people: list.map(function (i) { return { row: records[i].row, name: who(records[i]) || 'No name', email: records[i].emails[0] || '' }; }) });
      if (answer && answer.merge) unite(roots, why + ', merged by you'); else kept[kind].push(value);
    }
    groupBy(records, function (r) { return r.emails; }).forEach(function (list, email) { settle(list, email, 'email'); });
    groupBy(records, function (r) { return r.phones.map(function (p) { return p.value; }); }).forEach(function (list, phone) { settle(list, phone, 'phone'); });
    return { find: set.find, members: members, reason: reason, shared: kept };
  }

  function weight(r) {
    return (r.first ? 1 : 0) + (r.last ? 1 : 0) + r.emails.length + r.phones.length + (r.tags.length ? 1 : 0) + (r.dob ? 1 : 0) + (r.id ? 1 : 0) + Object.keys(r.fields).length;
  }

  /* Folds rows into the fullest one. A blank is filled, a disagreement is written down, a list grows. */
  function merge(list, labels, reason) {
    var order = list.slice().sort(function (a, b) { return weight(b) - weight(a) || a.row - b.row; });
    var keep = order[0];
    order.slice(1).forEach(function (r) {
      r.into = keep.row; r.status = 'merged';
      function lost(field, value, kept) { r.marks.push({ field: field, before: value, after: kept, why: 'Rows ' + r.row + ' and ' + keep.row + ' disagree. The fuller row was kept.', kind: 'conflict' }); }
      function filled(field, value) { keep.marks.push({ field: field, before: '', after: value, why: 'Filled in from row ' + r.row + '.', kind: 'merge' }); }
      var mine = who(keep), theirs = who(r);
      if (theirs && theirs !== mine) {
        // a name travels as a whole, so two people can never be blended into a third
        var fuller = !mine || (r.first && r.last && !(keep.first && keep.last) && Names.compare(keep, r) === 'same');
        if (fuller) { keep.marks.push({ field: 'Name', before: mine, after: theirs, why: 'Taken from row ' + r.row + '.', kind: 'merge' }); keep.first = r.first; keep.last = r.last; keep.tokens = null; }
        else lost('Name', theirs, mine);
      }
      if (r.id) { if (!keep.id) { keep.id = r.id; filled('Contact ID', r.id); } else if (keep.id !== r.id) lost('Contact ID', r.id, keep.id); }
      if (r.dob) { if (!keep.dob) { keep.dob = r.dob; filled('Date Of Birth', r.dob); } else if (keep.dob !== r.dob) lost('Date Of Birth', r.dob, keep.dob); }
      r.emails.forEach(function (e) { if (keep.emails.indexOf(e) === -1) { keep.emails.push(e); if (keep.emails.length > 1) keep.marks.push({ field: 'Additional Emails', before: '', after: e, why: 'Added from row ' + r.row + '.', kind: 'merge' }); else filled('Email', e); } });
      r.phones.forEach(function (p) { if (!keep.phones.some(function (x) { return x.value === p.value; })) { keep.phones.push(p); if (keep.phones.length > 1) keep.marks.push({ field: 'Additional Phone Numbers', before: '', after: p.value, why: 'Added from row ' + r.row + '.', kind: 'merge' }); else filled('Phone', p.value); } });
      r.tags.forEach(function (g) { if (!keep.tags.some(function (x) { return x.toLowerCase() === g.toLowerCase(); })) { keep.tags.push(g); keep.marks.push({ field: 'Tags', before: '', after: g, why: 'Added from row ' + r.row + '.', kind: 'merge' }); } });
      Object.keys(r.fields).forEach(function (k) {
        if (!keep.fields[k]) { keep.fields[k] = r.fields[k]; filled(labels[k], r.fields[k]); }
        else if (keep.fields[k].toLowerCase() !== r.fields[k].toLowerCase()) lost(labels[k], r.fields[k], keep.fields[k]);
      });
      if (r.dnd && !keep.dnd) { keep.marks.push({ field: 'DND', before: '', after: Fields.DND_YES, why: 'Row ' + r.row + ' says do not contact. The stricter answer wins.', kind: 'consent' }); keep.dnd = true; }
      else if (r.dnd === false && keep.dnd === null) keep.dnd = false;
      r.marks.push({ field: 'Row', before: 'Row ' + r.row, after: 'Merged into row ' + keep.row, why: reason(r) + '.', kind: 'merge' });
    });
    return keep;
  }

  /* ---------- 4. the run ---------- */

  function localToday() { var d = new Date(); return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() }; }
  function defaults(t, given) {
    given = given || {};
    return {
      mapping: given.mapping || guess(t).map(function (g) { return g.target; }),
      country: given.country || 'ZA',
      mobileFirst: given.mobileFirst !== false,
      keepNameOnly: given.keepNameOnly !== false,
      dateOrder: given.dateOrder || {},
      answers: given.answers || {},
      today: given.today || localToday()
    };
  }

  function run(t, given) {
    var setup = defaults(t, given), asks = [], names = customNames(t, setup.mapping), surveys = dateColumns(t, setup.mapping);
    var labels = {}; SINGLE.forEach(function (k) { labels[k] = Fields.BY_ID[k].header; });
    Object.keys(names).forEach(function (c) { labels['c' + c] = names[c]; });
    var questions = [];
    Object.keys(surveys).forEach(function (c) {
      var s = surveys[c]; if (!s.ask) return;
      questions.push({ id: 'order:' + c, type: 'order', column: +c, field: t.header[c], raw: s.example, count: s.open, answer: setup.dateOrder[c] ? { order: setup.dateOrder[c] } : null, suggest: [], why: s.dayFirst && s.monthFirst ? 'Some dates in this column put the day first and others the month first, so the rest could be either.' : 'Nothing in this column shows whether the day or the month comes first.' });
    });

    var refused = [], usable = [], rows = t.rows.map(function (source) {
      var again = headingsAgain(source, t);
      var rec = again ? blankRecord(source.row) : readRow(source, t, setup, names, surveys, asks);
      var no = again ? 'This is the row of headings again, not a contact.' : refusal(rec, setup);
      rec.source = source.cells;
      if (no) { rec.status = 'refused'; rec.reason = no; rec.marks.push({ field: 'Row', before: 'Row ' + rec.row, after: 'Refused', why: no, kind: 'refuse' }); refused.push(rec); }
      else { rec.status = 'clean'; usable.push(rec); }
      return rec;
    });

    var dup = findDuplicates(usable, setup, asks), clean = [], merged = 0;
    dup.members.forEach(function (list) {
      var group = list.map(function (i) { return usable[i]; });
      if (group.length === 1) { clean.push(group[0]); return; }
      merged += group.length - 1;
      var why = new Map(); list.forEach(function (i) { why.set(usable[i], dup.reason[i]); });
      var one = merge(group, labels, function (r) { return why.get(r) || 'Same contact'; });
      if (setup.mobileFirst) cellphoneFirst(one);
      clean.push(one);
    });
    clean.sort(function (a, b) { return a.row - b.row; });

    // contacts kept apart can still share an address, and an address that said stop has said it for all of them
    var stopped = new Map();
    clean.forEach(function (r) { if (r.dnd) r.emails.forEach(function (e) { if (!stopped.has(e)) stopped.set(e, r.row); }); });
    clean.forEach(function (r) {
      if (r.dnd) return;
      var hit = r.emails.filter(function (e) { return stopped.has(e); })[0];
      if (hit) { r.dnd = true; r.marks.push({ field: 'DND', before: '', after: Fields.DND_YES, why: 'Row ' + stopped.get(hit) + ' uses the same address, ' + hit + ', and says do not contact.', kind: 'consent' }); }
    });

    // same name only: a hint, never a merge
    var hints = [];
    groupBy(clean, function (r) { var k = r.tokens || Names.tokens(r.first, r.last); return k.length > 1 ? [k.join(' ')] : []; }).forEach(function (list) {
      if (list.length > 1) hints.push({ name: who(clean[list[0]]), rows: list.map(function (i) { return clean[i].row; }) });
    });

    var log = [], count = { corrected: 0, held: 0, mobile: 0, landline: 0, dnd: 0, noReach: 0, additional: 0 };
    rows.forEach(function (r) {
      r.marks.forEach(function (m) { log.push({ row: r.row, field: m.field, before: m.before, after: m.after, why: m.why, kind: m.kind }); if (m.kind === 'fix' || m.kind === 'move') count.corrected++; if (m.kind === 'hold') count.held++; });
    });
    clean.forEach(function (r) {
      if (r.dnd) count.dnd++;
      if (!r.emails.length && !r.phones.length) count.noReach++;
      if (r.phones.length) { if (r.phones[0].kind === 'mobile') count.mobile++; else if (Phones.cannotText(r.phones[0].kind)) count.landline++; }
    });

    questions = questions.concat(asks);
    return {
      setup: setup, rows: rows, clean: clean, refused: refused, log: log, questions: questions, hints: hints, count: count, labels: labels, names: names, surveys: surveys,
      sharedPhones: dup.shared.phone, sharedEmails: dup.shared.email,
      open: questions.filter(function (q) { return !q.answer; }).length,
      totals: { rowsIn: rows.length, clean: clean.length, merged: merged, refused: refused.length, blank: t.blank, above: t.above }
    };
  }

  /* ---------- 5. the files ---------- */

  function columns(result) {
    var clean = result.clean, map = result.setup.mapping, cols = [];
    function has(id) { return map.indexOf(id) !== -1; }
    function any(test) { return clean.some(test); }
    function add(header, get) { cols.push({ header: header, get: get }); }
    if (has('id')) add('Contact ID', function (r) { return r.id; });
    add('First Name', function (r) { return r.first; });
    add('Last Name', function (r) { return r.last; });
    add('Email', function (r) { return r.emails[0] || ''; });
    add('Phone', function (r) { return r.phones.length ? r.phones[0].value : ''; });
    if (any(function (r) { return r.emails.length > 1; })) add('Additional Emails', function (r) { return r.emails.slice(1).join(', '); });
    if (any(function (r) { return r.phones.length > 1; })) add('Additional Phone Numbers', function (r) { return r.phones.slice(1).map(function (p) { return p.value; }).join(', '); });
    SINGLE.forEach(function (k) { if (has(k)) add(Fields.BY_ID[k].header, function (r) { return r.fields[k] || ''; }); });
    if (has('dob')) add('Date Of Birth', function (r) { return r.dob; });
    if (has('tags')) add('Tags', function (r) { return r.tags.join(', '); });
    if (has('optin') || has('optout') || any(function (r) { return r.dnd; })) add('DND', function (r) { return r.dnd ? Fields.DND_YES : ''; });
    Object.keys(result.names).forEach(function (c) { add(result.names[c], function (r) { return r.fields['c' + c] || ''; }); });
    return cols;
  }

  function byteLength(s) { var n = s.length; for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); if (c > 0x7f) n++; if (c > 0x7ff && (c < 0xd800 || c > 0xdfff)) n++; } return n; }

  function parts(name, header, rows, limit) {
    var chunks = [[]], size = 0, head = byteLength(Csv.line(header)) + 5;
    rows.forEach(function (cells) {
      var bytes = byteLength(Csv.line(cells)) + 2, chunk = chunks[chunks.length - 1];
      if (chunk.length && (chunk.length >= limit.rows || head + size + bytes > limit.bytes)) { chunks.push([]); size = 0; }
      chunks[chunks.length - 1].push(cells); size += bytes;
    });
    return chunks.map(function (chunk, i) {
      return { name: chunks.length > 1 ? name + '-' + (i + 1) + '-of-' + chunks.length + '.csv' : name + '.csv', rows: chunk.length, text: Csv.write(header, chunk) };
    });
  }

  /* options: {separate: true} puts do not contact people in a file of their own */
  function files(result, t, options) {
    options = options || {};
    var limit = options.limit || Fields.LIMITS, cols = columns(result), header = cols.map(function (c) { return c.header; });
    function cells(r) { return cols.map(function (c) { return c.get(r); }); }
    var go = options.separate ? result.clean.filter(function (r) { return !r.dnd; }) : result.clean;
    var stop = options.separate ? result.clean.filter(function (r) { return r.dnd; }) : [];
    return {
      clean: go.length ? parts('contacts-clean', header, go.map(cells), limit) : [],
      stop: stop.length ? parts('contacts-do-not-contact', header, stop.map(cells), limit) : [],
      log: result.log.length ? { name: 'change-log.csv', rows: result.log.length, text: Csv.write(['Row in your file', 'Field', 'Before', 'After', 'Why'], result.log.map(function (l) { return [String(l.row), l.field, l.before, l.after, l.why]; })) } : null,
      refused: result.refused.length ? { name: 'refused-rows.csv', rows: result.refused.length, text: Csv.write(['Row in your file', 'Reason'].concat(t.header), result.refused.map(function (r) { return [String(r.row), r.reason].concat(t.header.map(function (h, c) { return r.source[c] || ''; })); })) } : null
    };
  }

  return { table: table, guess: guess, run: run, files: files, columns: columns, dateColumns: dateColumns, who: who };
})(
  typeof require === 'function' ? require('./fields.js') : Fields, typeof require === 'function' ? require('./countries.js') : Countries,
  typeof require === 'function' ? require('./csv.js') : Csv, typeof require === 'function' ? require('./phones.js') : Phones,
  typeof require === 'function' ? require('./emails.js') : Emails, typeof require === 'function' ? require('./names.js') : Names,
  typeof require === 'function' ? require('./dates.js') : Dates);
if (typeof module !== 'undefined') module.exports = Cleaner;
