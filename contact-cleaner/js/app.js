/* app.js
   The page. All thinking happens in cleaner.js; this file draws the result and collects answers.
   Every value from the list goes through esc() before it reaches the page. */

(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function soft(s) { return esc(s).replace(/@/g, '@<wbr>'); }   // long addresses break after the @
  function num(n) { return String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0'); }
  function many(n, one, more) { return num(n) + ' ' + (n === 1 ? one : more || one + 's'); }
  function say(text) { $('live').textContent = ''; setTimeout(function () { $('live').textContent = text; }, 30); }

  var ROWS_PER_PAGE = window.matchMedia('(min-width: 60em)').matches ? 25 : 10, QUESTIONS_AT_ONCE = 6, MAX_FILE = 60 * 1024 * 1024;
  var state = null, view = null, writing;

  /* ---------- bringing a list in ---------- */

  function problem(title, text) { $('problem').innerHTML = title ? '<p><b>' + esc(title) + '</b> ' + esc(text) + '</p>' : ''; }

  function openFile(file) {
    if (!file) return;
    if (file.size > MAX_FILE) { problem('This file is very large.', 'It is ' + Math.round(file.size / 1048576) + ' MB. Split it into files of under 60 MB and bring them in one at a time.'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var got = Csv.decode(new Uint8Array(reader.result), file.name);
      if (got.refuse) { problem(got.title, got.refuse); return; }
      load(got.text, file.name, got.encoding);
    };
    reader.onerror = function () { problem('The file could not be read.', 'It may be open in another program. Close it there and choose it again.'); };
    reader.readAsArrayBuffer(file);
  }

  function load(text, name, encoding) {
    if (text.length > 400000) { $('drop').classList.add('busy'); say('Reading the list'); setTimeout(function () { start(text, name, encoding); $('drop').classList.remove('busy'); }, 40); }
    else start(text, name, encoding);
  }

  function start(text, name, encoding) {
    var read = Csv.read(text), table = Cleaner.table(read);
    if (!table.rows.length) { problem('There are no contacts in this.', table.header.length ? 'It holds one row of headings and nothing under it.' : 'It is empty. Check that you chose the right file, or copied the cells.'); return; }
    problem();
    state = { read: read, name: name, encoding: encoding, answers: {}, separate: false, saved: false };
    view = { filter: 'changed', find: '', page: 0, shown: QUESTIONS_AT_ONCE };
    $('find').value = ''; $('country').value = 'ZA'; $('mobile-first').checked = $('name-only').checked = true;
    document.querySelector('input[name=dnd][value=column]').checked = true;
    useTable(table);
    $('main').dataset.state = 'loaded';
    $('specimen').hidden = $('intake').hidden = true;
    ['loaded', 'match', 'review', 'side'].forEach(function (id) { $(id).hidden = false; });
    $('loaded').innerHTML = '<p class="file"><b>' + esc(name) + '</b><span>' + many(table.rows.length, 'row') + ', separated by ' + esc(read.delimiterName) + ', ' + esc(encoding) + '</span></p>' +
      '<div class="actions"><button type="button" class="btn" id="another">Use another list</button></div>' +
      '<nav class="jump" aria-label="Jump to"><a href="#ask-h">Questions</a><a href="#ledger-h">Marked rows</a><a href="#report">Report</a><a href="#download">Download</a></nav>';
    $('another').onclick = clear;
    recount();
    $('review-h').focus({ preventScroll: true });
    window.scrollTo(0, 0);
    say(summaryLine());
  }

  function useTable(table) {
    state.table = table;
    state.guess = Cleaner.guess(table);
    state.mapping = state.guess.map(function (g) { return g.target; });
    state.dateOrder = {}; state.answers = {};
    // open by itself only when the guesses look shaky; the line under it names anything unusual either way
    var reach = state.mapping.some(function (id) { return id === 'email' || id === 'phone'; }), known = state.guess.filter(function (g) { return g.sure; }).length;
    $('match-box').open = !reach || known < state.guess.length / 2;
    drawColumns();
  }

  function clear() {
    if (unsaved() && !window.confirm('Your answers are not in a downloaded file yet. Put this list away?')) return;
    state = null;
    $('main').dataset.state = 'empty';
    ['loaded', 'match', 'review', 'side'].forEach(function (id) { $(id).hidden = true; });
    $('specimen').hidden = $('intake').hidden = false;
    $('file').value = ''; $('paste').value = '';
    $('file').focus();
    say('The list has been put away.');
  }
  function unsaved() { return !!state && !state.saved && (Object.keys(state.answers).length > 0 || Object.keys(state.dateOrder).length > 0); }

  /* ---------- running the engine ---------- */

  function recount() {
    state.result = Cleaner.run(state.table, {
      mapping: state.mapping, country: $('country').value, mobileFirst: $('mobile-first').checked, keepNameOnly: $('name-only').checked,
      dateOrder: state.dateOrder, answers: state.answers
    });
    state.files = null;
    drawQuestions(); drawFilters(); drawLedger(); drawReport();
    // writing the files is the slow part of a long list, so the page is drawn first
    clearTimeout(writing);
    if (state.table.rows.length < 3000) drawFiles();
    else { $('files').innerHTML = '<p class="quiet">Writing the files.</p>'; writing = setTimeout(function () { if (state) drawFiles(); }, 60); }
  }
  function changed() { state.saved = false; recount(); }
  function summaryLine() {
    var t = state.result.totals;
    return many(t.rowsIn, 'row') + ' in: ' + num(t.clean) + ' clean, ' + num(t.merged) + ' merged away, ' + num(t.refused) + ' refused. ' + many(state.result.open, 'question') + ' open.';
  }

  /* ---------- step 2 ---------- */

  function drawColumns() {
    var t = state.table, html = '';
    t.header.forEach(function (h, c) {
      if (!t.used[c]) return;
      var g = state.guess[c], id = state.mapping[c], examples = [];
      for (var i = 0; i < t.rows.length && examples.length < 2; i++) { var v = (t.rows[i].cells[c] || '').trim(); if (v && v !== h && examples.indexOf(v) === -1) examples.push(v); }
      var note = id === g.target ? g.why : '';
      html += '<div class="col' + (id === 'skip' ? ' out' : '') + '"><label for="col-' + c + '">' + esc(h) + '</label><p class="eg">' + esc(examples.join(', ').slice(0, 60)) + '</p>' +
        '<select id="col-' + c + '" data-col="' + c + '"' + (note ? ' aria-describedby="note-' + c + '"' : '') + '>' +
        Fields.LIST.map(function (f) { return '<option value="' + f.id + '"' + (f.id === id ? ' selected' : '') + '>' + esc(f.label) + '</option>'; }).join('') + '</select>' +
        (note ? '<p class="note" id="note-' + c + '">' + esc(note) + '</p>' : '') + '</div>';
    });
    $('columns').innerHTML = html;
    drawMatchLine();
    $('heading').innerHTML = t.choices.map(function (x) { return '<option value="' + x.row + '"' + (x.row === t.headerRow ? ' selected' : '') + '>Row ' + x.row + ': ' + esc(x.text.slice(0, 40)) + '</option>'; }).join('') + '<option value="0"' + (t.headerRow === 0 ? ' selected' : '') + '>There are no column names</option>';
  }
  function drawMatchLine() {
    var used = 0, left = [], custom = [];
    state.table.header.forEach(function (h, c) { if (!state.table.used[c]) return; var id = state.mapping[c]; if (id === 'skip') left.push(h); else if (id === 'custom' || id === 'customdate') custom.push(h); else used++; });
    $('match-sum').textContent = many(used, 'column') + ' matched. Check or change them';
    $('match-note').textContent = (custom.length ? 'Kept as custom fields: ' + custom.join(', ') + '. ' : '') + (left.length ? 'Left out: ' + left.join(', ') + '.' : '');
  }

  /* ---------- step 3: questions ---------- */

  var HEAD = {
    order: 'Which comes first in these dates?', slip: 'Is this a typing slip?', phone: 'A phone number that needs you', email: 'An email address that needs you', date: 'A date that needs you',
    consent: 'May this person be contacted?', note: 'Does this note mean do not contact?', shared: 'One person or several?'
  };
  var MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function longDate(iso) { var p = iso.split('-'); return +p[2] + ' ' + MONTH[+p[1] - 1] + ' ' + p[0]; }
  function button(label, action, cls) { return '<button type="button" class="btn ' + (cls || '') + '" data-do="' + esc(JSON.stringify(action)) + '">' + label + '</button>'; }

  function questionBody(q, i) {
    var where = q.row ? '<p class="where">Row ' + q.row + ', ' + esc(q.field) + '</p>' : '';
    var raw = '<p class="raw">' + esc(q.raw.length > 160 ? q.raw.slice(0, 160) + '...' : q.raw) + '</p>', why = '<p class="why">' + esc(q.why) + '</p>', acts = '';
    if (q.type === 'order') {
      var today = { y: 2100, m: 1, d: 1 }, a = Dates.parse(q.raw, { order: 'dmy', today: today }), b = Dates.parse(q.raw, { order: 'mdy', today: today });
      where = '<p class="where">Column ' + esc(q.field) + ', ' + many(q.count, 'date') + ' could be either</p>';
      acts = button('Day first' + (a.ok ? ': ' + longDate(a.value) : ''), { order: 'dmy' }) + button('Month first' + (b.ok ? ': ' + longDate(b.value) : ''), { order: 'mdy' });
    } else if (q.type === 'slip') acts = button('Change to <b>' + esc(q.suggest[0].value) + '</b>', { use: q.suggest[0].value }, 'main') + button('Keep as typed', { keep: true });
    else if (q.type === 'shared') {
      raw = '<p class="raw">' + esc(q.raw) + '</p><ul class="people">' + q.people.slice(0, 6).map(function (p) { return '<li><b>' + esc(p.name) + '</b> row ' + p.row + (p.email ? ', ' + esc(p.email) : '') + '</li>'; }).join('') + (q.people.length > 6 ? '<li>and ' + many(q.people.length - 6, 'more row') + '</li>' : '') + '</ul>';
      where = ''; acts = button('Different people, keep them apart', { keep: true }) + button('One person, merge', { merge: true });
    } else if (q.type === 'consent') acts = button('Do not contact', { stop: true }) + button('No objection to contact', { go: true });
    else if (q.type === 'note') acts = button('Yes, do not contact', { stop: true }) + button('No, it means something else', { go: true });
    else {
      acts = q.suggest.map(function (s, k) { return button('Use <b>' + esc(s.value) + '</b> <span class="lbl">(' + esc(s.label) + ')</span>', { use: s.value }, k ? '' : 'main'); }).join('') +
        '<div class="fix"><label for="fix-' + i + '">' + (q.type === 'phone' ? 'Or type the full number' : q.type === 'email' ? 'Or type the right address' : 'Or type it as year-month-day') + '</label>' +
        '<div class="fix-row"><input id="fix-' + i + '" data-fix="' + i + '" ' + (q.type === 'phone' ? 'type="tel" inputmode="tel"' : q.type === 'email' ? 'type="text" inputmode="email"' : 'type="text" inputmode="numeric" placeholder="1985-03-25"') + ' autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="err-' + i + '">' +
        '<button type="button" class="btn" data-typed="' + i + '">Use it</button></div><p class="err" id="err-' + i + '"></p></div>' + button('Leave it out', { drop: true });
    }
    return where + raw + why + '<div class="acts">' + acts + '</div>';
  }
  function answered(q) {
    var a = q.answer;
    var text = a.order ? (a.order === 'dmy' ? 'Day first' : 'Month first') : a.use ? 'Changed to ' + a.use : a.merge ? 'Merged' : a.drop ? 'Left out' : a.stop ? 'Do not contact' : a.go ? 'No objection' : q.type === 'shared' ? 'Kept apart' : 'Kept as typed';
    return '<li><span>' + (q.row ? 'Row ' + q.row + ', ' : '') + esc(q.type === 'order' ? q.field : q.raw.slice(0, 60)) + ': <b>' + esc(text) + '</b></span><button type="button" class="btn slim" data-undo="' + esc(q.id) + '">Undo</button></li>';
  }

  function drawQuestions() {
    var all = state.result.questions, open = all.filter(function (q) { return !q.answer; }), done = all.filter(function (q) { return q.answer; });
    // one question about a whole column clears many rows, so it goes first
    var rank = { order: 0, slip: 1, shared: 2, phone: 3, email: 3, date: 4, consent: 5, note: 5 };
    open.sort(function (a, b) { return rank[a.type] - rank[b.type]; });
    view.open = open;
    var sure = open.filter(function (q) { return q.type !== 'date' && q.suggest.length === 1; });
    var html = '<h3 id="ask-h" tabindex="-1">' + (open.length ? '<span class="query" aria-hidden="true">?</span> ' + many(open.length, 'question') + ' for you' : 'No open questions') + '</h3>';
    if (open.length) {
      html += '<p class="quiet">Skip any you like. Until you answer, a value the tool cannot read stays out of the clean file, a possible typing slip stays as typed, and unclear consent counts as do not contact.</p>';
      if (sure.length > 1) html += '<div class="actions bulk"><button type="button" class="btn" id="accept-all">Accept all ' + num(sure.length) + ' suggestions</button></div>';
      html += '<ul class="asks">' + open.slice(0, view.shown).map(function (q, i) { return '<li class="ask" data-i="' + i + '"><h4>' + HEAD[q.type] + '</h4>' + questionBody(q, i) + '</li>'; }).join('') + '</ul>';
      if (open.length > view.shown) html += '<div class="actions"><button type="button" class="btn" id="more-asks">Show ' + num(Math.min(20, open.length - view.shown)) + ' more' + (open.length - view.shown > 20 ? ' of ' + num(open.length - view.shown) : '') + '</button></div>';
    } else html += '<p class="quiet">' + (all.length ? 'Everything has been settled.' : 'Nothing in this list needed a decision.') + '</p>';
    if (done.length) html += '<details class="done"' + (view.doneOpen ? ' open' : '') + '><summary>' + num(done.length) + ' settled by you</summary><ul>' + done.slice(0, 100).map(answered).join('') + '</ul></details>';
    $('questions').innerHTML = html;
  }

  function answer(q, a) {
    if (q.type === 'order') state.dateOrder[q.column] = a.order; else state.answers[q.id] = a;
  }
  function settle(i, a) {
    var q = view.open[i]; answer(q, a); changed();
    var next = $('questions').querySelector('.ask[data-i="' + Math.min(i, view.open.length - 1) + '"] .btn');
    (next || $('ask-h')).focus();
    say('Done. ' + summaryLine());
  }
  function typed(i) {
    var q = view.open[i], input = $('fix-' + i), v = input.value.trim(), r, why = '';
    if (!v) why = 'Type it here first, or choose Leave it out.';
    else if (q.type === 'phone') { r = Phones.one(v, $('country').value, null); if (!r.ok) why = r.why; }
    else if (q.type === 'email') { r = Emails.one(v); if (!r.ok) why = r.why; }
    else { r = Dates.parse(v, { order: state.dateOrder[q.column] || 'dmy', birth: state.mapping[q.column] === 'dob', today: state.result.setup.today }); if (!r.ok) why = r.why; }
    $('err-' + i).textContent = why;
    input.setAttribute('aria-invalid', why ? 'true' : 'false');
    if (why) { input.focus(); return; }
    settle(i, { use: r.value });
  }

  $('questions').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.do) settle(+b.closest('.ask').dataset.i, JSON.parse(b.dataset.do));
    else if (b.dataset.typed) typed(+b.dataset.typed);
    else if (b.dataset.undo) {
      var id = b.dataset.undo; view.doneOpen = true;
      if (id.indexOf('order:') === 0) delete state.dateOrder[id.slice(6)]; else delete state.answers[id];
      changed(); $('ask-h').focus(); say('Undone. ' + summaryLine());
    }
    else if (b.id === 'more-asks') { var from = view.shown; view.shown += 20; drawQuestions(); var n = $('questions').querySelector('.ask[data-i="' + from + '"] .btn'); if (n) n.focus(); }
    else if (b.id === 'accept-all') {
      var list = view.open.filter(function (q) { return q.type !== 'date' && q.suggest.length === 1; });
      list.forEach(function (q) { answer(q, { use: q.suggest[0].value }); });
      changed(); $('ask-h').focus(); say(many(list.length, 'suggestion') + ' accepted. ' + summaryLine());
    }
  });
  $('questions').addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.dataset.fix) { e.preventDefault(); typed(+e.target.dataset.fix); } });
  $('questions').addEventListener('toggle', function (e) { if (e.target.classList.contains('done')) view.doneOpen = e.target.open; }, true);

  /* ---------- step 3: the marked up ledger ---------- */

  var GROUPS = [
    ['Name', ['Name', 'First Name', 'Last Name']], ['Email', ['Email', 'Additional Emails']], ['Phone', ['Phone', 'Additional Phone Numbers']], ['The rest', null]
  ];
  var CARET = '<svg class="caret" viewBox="0 0 10 12" aria-hidden="true"><path d="M1 11 5 2l4 9"/></svg>';
  function oldText(s) { return '<del><span class="vh">was </span>' + soft(s) + '</del> '; }
  function newText(s) { return '<ins>' + CARET + '<span class="vh">now </span>' + soft(s) + '</ins>'; }

  function drawMark(m, label) {
    var tag = label ? '<span class="tag">' + esc(m.field) + '</span> ' : '', why = '<small>' + esc(m.why) + '</small>';
    switch (m.kind) {
      case 'note': return '<div class="m note">' + (m.before ? '' : tag) + why + '</div>';
      case 'hold': return '<div class="m hold">' + tag + '<del><span class="vh">not used </span>' + soft(m.before) + '</del> <span class="query" aria-hidden="true">?</span>' + why + '</div>';
      case 'drop': return '<div class="m">' + tag + oldText(m.before) + why + '</div>';
      case 'consent': return '<div class="m">' + tag + newText(m.after || 'May be contacted') + '<small>' + esc(m.before ? '"' + m.before + '". ' : '') + esc(m.why) + '</small></div>';
      default: return '<div class="m">' + tag + (m.before ? oldText(m.before) : '') + newText(m.after || 'nothing') + why + '</div>';
    }
  }
  function drawCell(r, group, only) {
    var fields = GROUPS[group][1], other = [].concat(GROUPS[0][1], GROUPS[1][1], GROUPS[2][1], ['Row']);
    var marks = r.marks.filter(function (m) { return fields ? fields.indexOf(m.field) !== -1 : other.indexOf(m.field) === -1; });
    var said = {}; marks.forEach(function (m) { if (m.kind !== 'note') said[m.after] = true; });
    var plain = [];
    if (group === 0) { var n = Cleaner.who(r); if (n && !marks.some(function (m) { return m.field === 'Name' && m.after === n; }) && !(said[r.first] && (said[r.last] || !r.last))) plain.push(esc(n)); }
    if (group === 1) r.emails.forEach(function (e) { if (!said[e]) plain.push(soft(e)); });
    if (group === 2) r.phones.forEach(function (p) { if (!said[p.value]) plain.push(esc(p.value)); });
    if (group === 3) {
      Object.keys(r.fields).forEach(function (k) { if (!said[r.fields[k]]) plain.push('<span class="tag">' + esc(state ? state.result.labels[k] : k) + '</span> ' + esc(r.fields[k])); });
      if (r.dob && !said[r.dob]) plain.push('<span class="tag">Born</span> ' + esc(r.dob));
      if (r.tags.length && !said[r.tags.join(', ')]) plain.push('<span class="tag">Tags</span> ' + esc(r.tags.join(', ')));
    }
    return marks.map(function (m) { return drawMark(m, !fields); }).join('') + plain.map(function (p) { return '<div class="m plain">' + p + '</div>'; }).join('');
  }
  function drawOutcome(r) {
    var text = r.status === 'clean' ? (r.dnd ? 'Clean, do not contact' : 'Clean') : r.status === 'merged' ? 'Merged into row ' + r.into : 'Refused';
    var why = r.marks.filter(function (m) { return m.field === 'Row'; }).map(function (m) { return '<small>' + esc(m.why) + '</small>'; }).join('');
    return '<span class="outcome">' + text + '</span>' + why;
  }
  function drawTable(rows, caption, short) {
    var groups = short ? [0, 1, 2] : [0, 1, 2, 3], heads = ['Row'].concat(groups.map(function (g) { return GROUPS[g][0]; }), short ? [] : ['Outcome']);
    return '<table class="ledger' + (short ? ' short' : '') + '" role="table" aria-label="' + esc(caption) + '"><thead role="rowgroup"><tr role="row">' +
      heads.map(function (h) { return '<th role="columnheader" scope="col">' + h + '</th>'; }).join('') + '</tr></thead><tbody role="rowgroup">' +
      rows.map(function (r) {
        return '<tr role="row" class="' + r.status + '"><th role="rowheader" scope="row" class="rowno"><span class="only-card">Row </span>' + r.row + '</th>' +
          groups.map(function (g) { var c = drawCell(r, g); return '<td role="cell" data-label="' + GROUPS[g][0] + '"' + (c ? '' : ' class="none"') + '>' + c + '</td>'; }).join('') +
          (short ? '' : '<td role="cell" data-label="Outcome" class="end">' + drawOutcome(r) + '</td>') + '</tr>';
      }).join('') + '</tbody></table>';
  }

  var FILTERS = [
    ['changed', 'Marked', function (r) { return r.marks.length > 0; }], ['merged', 'Merged', function (r) { return r.status === 'merged'; }], ['refused', 'Refused', function (r) { return r.status === 'refused'; }],
    ['dnd', 'Do not contact', function (r) { return r.dnd && r.status === 'clean'; }], ['all', 'Every row', function () { return true; }]
  ];
  function drawFilters() {
    $('filters').innerHTML = FILTERS.map(function (f) { return '<button type="button" class="chip" data-filter="' + f[0] + '" aria-pressed="' + (view.filter === f[0]) + '">' + f[1] + ' <span>' + num(state.result.rows.filter(f[2]).length) + '</span></button>'; }).join('');
  }
  function haystack(r) { if (!r.hay) r.hay = ('row ' + r.row + ' ' + r.source.join(' ') + ' ' + Cleaner.who(r) + ' ' + r.emails.join(' ') + ' ' + r.phones.map(function (p) { return p.value; }).join(' ')).toLowerCase(); return r.hay; }
  function drawLedger() {
    var test = FILTERS.filter(function (f) { return f[0] === view.filter; })[0][2], find = view.find.trim().toLowerCase(), digits = find.replace(/[\s()\-]/g, '');
    var rows = state.result.rows.filter(function (r) { return test(r) && (!find || String(r.row) === find || haystack(r).indexOf(find) !== -1 || (/^\+?\d{4,}$/.test(digits) && haystack(r).replace(/[\s()\-]/g, '').indexOf(digits.replace(/^0/, '')) !== -1)); });
    var pages = Math.max(1, Math.ceil(rows.length / ROWS_PER_PAGE)); view.page = Math.min(view.page, pages - 1);
    var from = view.page * ROWS_PER_PAGE;
    var none = { changed: 'Nothing in this list needed a mark.', merged: 'No duplicates were merged.', refused: 'No rows were refused.', dnd: 'Nobody is marked do not contact.', all: 'No rows.' }[view.filter];
    $('ledger').innerHTML = rows.length ? drawTable(rows.slice(from, from + ROWS_PER_PAGE), 'Rows of your list with corrections') : '<p class="empty">' + (find ? 'No row matches "' + esc(view.find) + '" here. Clear the search or choose Every row.' : none) + '</p>';
    $('pager').innerHTML = rows.length > ROWS_PER_PAGE ? '<button type="button" class="btn" data-page="-1"' + (view.page ? '' : ' disabled') + '>Previous</button><p>' + num(from + 1) + ' to ' + num(Math.min(rows.length, from + ROWS_PER_PAGE)) + ' of ' + num(rows.length) + '</p><button type="button" class="btn" data-page="1"' + (view.page < pages - 1 ? '' : ' disabled') + '>Next</button>' : '';
    return rows.length;
  }
  $('filters').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    view.filter = b.dataset.filter; view.page = 0; drawFilters(); var n = drawLedger();
    $('filters').querySelector('[data-filter=' + view.filter + ']').focus(); say(many(n, 'row') + ' shown.');
  });
  var waiting;
  $('find').addEventListener('input', function () { clearTimeout(waiting); waiting = setTimeout(function () { if (!state) return; view.find = $('find').value; view.page = 0; say(many(drawLedger(), 'row') + ' found.'); }, 160); });
  $('pager').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    var step = b.dataset.page; view.page += +step; drawLedger();
    var again = $('pager').querySelector('[data-page="' + step + '"]:not(:disabled)') || $('pager').querySelector('button:not(:disabled)'); if (again) again.focus({ preventScroll: true });
    $('ledger-h').scrollIntoView({ block: 'start' }); say($('pager').querySelector('p').textContent);
  });

  /* ---------- report and files ---------- */

  function drawReport() {
    var r = state.result, t = r.totals, c = r.count, left = state.table.header.filter(function (h, i) { return state.table.used[i] && state.mapping[i] === 'skip'; });
    function line(n, label, cls) { return '<div class="' + (cls || '') + '"><dt>' + label + '</dt><dd>' + num(n) + '</dd></div>'; }
    var facts = [];
    if (c.corrected) facts.push(many(c.corrected, 'value') + ' corrected');
    if (c.held) facts.push(many(c.held, 'value') + ' left out until you check ' + (c.held === 1 ? 'it' : 'them'));
    if (c.mobile || c.landline) facts.push(many(c.mobile, 'contact') + ' with a cellphone' + (c.landline ? ', ' + num(c.landline) + ' with only a number that cannot get an SMS' : ''));
    if (c.dnd) facts.push(many(c.dnd, 'person', 'people') + ' marked do not contact');
    if (c.noReach) facts.push(many(c.noReach, 'contact') + ' with a name only');
    if (t.blank) facts.push(many(t.blank, 'blank row') + ' ignored');
    if (t.above) facts.push(many(t.above, 'row') + ' above the headings ignored');
    if (left.length) facts.push((left.length === 1 ? 'Column' : 'Columns') + ' left out: ' + left.join(', '));
    state.table.notes.slice(0, 5).forEach(function (n) { facts.push('Row ' + n.row + ': ' + n.why); });
    $('sum').innerHTML = '<dl class="tally">' + line(t.clean, 'Clean contacts', 'big') + line(t.merged, 'Merged away') + line(t.refused, 'Refused') + line(t.clean + t.merged + t.refused, 'Rows in your file', 'total') + '</dl>' +
      '<ul class="facts">' + facts.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>' +
      (r.hints.length ? '<details class="hints"><summary>' + many(r.hints.length, 'name') + ' on more than one contact</summary><p class="quiet">Different email and phone, so they were not merged. Have a look in case it is one person.</p><ul>' + r.hints.slice(0, 50).map(function (h) { return '<li>' + esc(h.name) + ', rows ' + h.rows.join(' and ') + '</li>'; }).join('') + '</ul></details>' : '');
  }

  function drawFiles() {
    var r = state.result, f = Cleaner.files(r, state.table, { separate: state.separate }); state.files = f;
    var list = [], html = '';
    function row(file, label, note, cls) { list.push(file); return '<li><button type="button" class="btn ' + (cls || '') + '" data-file="' + (list.length - 1) + '">' + label + '</button><span class="quiet">' + note + '</span></li>'; }
    $('dnd-choice').hidden = !r.count.dnd;
    html += '<ul class="files">';
    f.clean.forEach(function (x, i) { html += row(x, f.clean.length > 1 ? 'Clean file, part ' + (i + 1) + ' of ' + f.clean.length : 'Clean file', many(x.rows, 'contact'), 'main'); });
    f.stop.forEach(function (x, i) { html += row(x, 'Do not contact file' + (f.stop.length > 1 ? ', part ' + (i + 1) : ''), many(x.rows, 'contact')); });
    if (f.log) html += row(f.log, 'Change log', many(f.log.rows, 'line') + ', every change with its row and reason');
    if (f.refused) html += row(f.refused, 'Refused rows', many(f.refused.rows, 'row') + ' as they were, with the reason');
    html += '</ul>';
    if (!f.clean.length) html = '<p class="empty">No contacts made it into the clean file yet. Check the columns in step 2, or answer the questions in step 3.</p>' + html;
    var notes = [];
    if (r.open) notes.push('<b>' + many(r.open, 'question') + ' still open.</b> You can download now. Values the tool could not read stay out of the file and are listed in the change log. Possible typing slips go out as typed.');
    if (f.clean.length > 1) notes.push('Split into parts because HighLevel\'s help pages disagree on the limit: one says 20 MB or 10 000 rows, another says 30 MB. Parts of 10 000 rows are safe under both. Import them one after the other.');
    if (r.sharedEmails.length) notes.push('<b>' + many(r.sharedEmails.length, 'email address', 'email addresses') + ' ' + (r.sharedEmails.length === 1 ? 'is' : 'are') + ' on more than one contact.</b> The import matches on email first, so it may refuse those rows or write one person over the other. Merge them in step 3, or give each person their own address, unless your account allows duplicate contacts.');
    if (r.sharedPhones.length) notes.push(many(r.sharedPhones.length, 'phone number') + ' ' + (r.sharedPhones.length === 1 ? 'is' : 'are') + ' on more than one contact. The import matches on phone, so it may refuse or combine those rows unless your account allows duplicate contacts.');
    if (r.count.dnd) notes.push('HighLevel applies DND to every channel. Its help pages do not list the accepted words, so import one contact first and check that DND is on.');
    if (r.setup.mapping.some(function (m) { return Fields.BY_ID[m].date; })) notes.push('When the import asks for a date format, choose YYYY-MM-DD.');
    $('files').innerHTML = html + (notes.length ? '<ul class="tips">' + notes.map(function (n) { return '<li>' + n + '</li>'; }).join('') + '</ul>' : '');
    state.list = list;
  }
  $('files').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    var file = state.list[+b.dataset.file], url = URL.createObjectURL(new Blob([file.text], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a');
    a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    if (b.classList.contains('main')) state.saved = true;
    say(file.name + ' downloaded.');
  });

  /* ---------- wiring ---------- */

  $('country').innerHTML = Countries.LIST.map(function (c) { return '<option value="' + c.code + '">' + esc(c.name) + ' (+' + c.dial + ')</option>'; }).join('');
  $('file').addEventListener('change', function () { openFile(this.files[0]); this.value = ''; });
  $('sample').addEventListener('click', function () { load(Sample.text, Sample.name, 'UTF-8'); });
  $('read-paste').addEventListener('click', function () {
    var v = $('paste').value;
    if (!/\S/.test(v)) { problem('Nothing has been pasted yet.', 'Select the cells in your spreadsheet, headings included, copy them, and paste them in the box.'); $('paste').focus(); return; }
    load(v, 'Pasted cells', 'text');
  });
  $('columns').addEventListener('change', function (e) {
    var c = +e.target.dataset.col; state.mapping[c] = e.target.value;
    e.target.closest('.col').classList.toggle('out', e.target.value === 'skip');
    var note = $('note-' + c); if (note) { note.remove(); e.target.removeAttribute('aria-describedby'); }
    drawMatchLine(); changed(); say(summaryLine());
  });
  $('heading').addEventListener('change', function () {
    useTable(Cleaner.table(state.read, +this.value)); changed(); $('heading').focus(); say(summaryLine());
  });
  ['country', 'mobile-first', 'name-only'].forEach(function (id) { $(id).addEventListener('change', function () { changed(); say(summaryLine()); }); });
  $('dnd-choice').addEventListener('change', function (e) { state.separate = e.target.value === 'separate'; drawFiles(); });

  var depth = 0;
  function hasFile(e) { return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') !== -1; }
  document.addEventListener('dragenter', function (e) { if (hasFile(e)) { depth++; document.body.classList.add('dragging'); } });
  document.addEventListener('dragleave', function (e) { if (hasFile(e) && --depth <= 0) { depth = 0; document.body.classList.remove('dragging'); } });
  document.addEventListener('dragover', function (e) { if (hasFile(e)) e.preventDefault(); });
  document.addEventListener('drop', function (e) {
    if (!hasFile(e)) return;
    e.preventDefault(); depth = 0; document.body.classList.remove('dragging');
    if (unsaved() && !window.confirm('Your answers are not in a downloaded file yet. Open the new list anyway?')) return;
    openFile(e.dataTransfer.files[0]);
  });
  window.addEventListener('beforeunload', function (e) { if (unsaved()) { e.preventDefault(); e.returnValue = ''; } });

  // The example on the first screen is the real engine at work on three rows of the sample.
  (function () {
    var t = Cleaner.table(Csv.read(Sample.text)), r = Cleaner.run(t);
    $('specimen-table').innerHTML = drawTable([5, 3, 10].map(function (n) { return r.rows.filter(function (x) { return x.row === n; })[0]; }), 'Three corrected rows from the sample', true);
  })();
})();
