/* cases.js
   Shared by node tests/run.js and tests/index.html. Expected answers were worked out by hand. */

function TestCases(t, kit) {
  'use strict';
  var Csv = kit.Csv, Phones = kit.Phones, Emails = kit.Emails, Names = kit.Names, Dates = kit.Dates, Cleaner = kit.Cleaner, Fields = kit.Fields, Countries = kit.Countries, Sample = kit.Sample;
  var TODAY = { y: 2026, m: 12, d: 24 };

  function bytes(list) { return new Uint8Array(list); }
  function utf8(s) { return new TextEncoder().encode(s); }
  function clean(text, setup) {
    var table = Cleaner.table(Csv.read(text)), s = Object.assign({ today: TODAY }, setup || {});
    var r = Cleaner.run(table, s); r.table = table; return r;
  }
  function sums(r) { return r.totals.rowsIn === r.totals.clean + r.totals.merged + r.totals.refused && r.clean.length === r.totals.clean && r.refused.length === r.totals.refused; }
  function cells(text, d) { return Csv.parse(text, d || ',').records; }

  /* ------------------------------------------------------------------ */
  t.suite('Reading bytes');
  t.equal('UTF-8 with a byte order mark', Csv.decode(bytes([0xef, 0xbb, 0xbf, 0x41]), 'a.csv').text, 'A');
  t.equal('UTF-8 accents', Csv.decode(utf8('Zo\u00eb'), 'a.csv').text, 'Zo\u00eb');
  t.equal('Windows-1252 accents: Zo\u00eb', Csv.decode(bytes([0x5a, 0x6f, 0xeb]), 'a.csv').text, 'Zo\u00eb');
  t.equal('Windows-1252 accents: Elm\u00e9', Csv.decode(bytes([0x45, 0x6c, 0x6d, 0xe9]), 'a.csv').text, 'Elm\u00e9');
  t.equal('Windows-1252 curly apostrophe and euro', Csv.decode(bytes([0x4e, 0x92, 0x73, 0x20, 0x80, 0xeb]), 'a.csv').text, 'N\u2019s \u20ac\u00eb');
  t.equal('Windows-1252 is named', Csv.decode(bytes([0xe9]), 'a.csv').encoding, 'Windows-1252 (older Excel)');
  t.equal('UTF-16 from "Unicode text"', Csv.decode(bytes([0xff, 0xfe, 0x5a, 0, 0xeb, 0]), 'a.txt').text, 'Z\u00eb');
  t.ok('a workbook is refused by its first bytes, whatever its name', /CSV UTF-8/.test(Csv.decode(bytes([0x50, 0x4b, 3, 4, 0]), 'list.csv').refuse));
  t.ok('a workbook is refused by its name', /workbook/.test(Csv.decode(utf8('x'), 'List.XLSX').title));
  t.ok('an old .xls is refused', /older Excel/.test(Csv.decode(bytes([0xd0, 0xcf, 0x11, 0xe0]), 'a').title));
  t.ok('a PDF is refused', /PDF/.test(Csv.decode(utf8('%PDF-1.7'), 'a.pdf').title));
  t.ok('binary data is refused', !!Csv.decode(bytes([1, 2, 0, 4]), 'a.csv').refuse);

  t.suite('Reading rows');
  t.equal('plain rows', cells('a,b\r\nc,d\r\n'), [['a', 'b'], ['c', 'd']]);
  t.equal('comma inside quotes', cells('"a,b",c'), [['a,b', 'c']]);
  t.equal('doubled quotes', cells('"say ""hi""",x'), [['say "hi"', 'x']]);
  t.equal('line break inside quotes', cells('"a\nb",c\nd,e'), [['a\nb', 'c'], ['d', 'e']]);
  t.equal('old Mac line endings', cells('a,b\rc,d'), [['a', 'b'], ['c', 'd']]);
  t.equal('no line break at the end', cells('a,b'), [['a', 'b']]);
  t.equal('empty last cell', cells('a,\n'), [['a', '']]);
  t.equal('empty quoted cell', cells('"",a'), [['', 'a']]);
  t.equal('a quote in the middle of a cell is an ordinary character', cells('5" pipe,x'), [['5" pipe', 'x']]);
  t.equal('an unclosed quote does not swallow the list', cells('"Zoe,1\nThabo,2\nSipho,3'), [['"Zoe', '1'], ['Thabo', '2'], ['Sipho', '3']]);
  t.equal('an unclosed quote is reported', Csv.parse('a,b\n"Zoe,1', ',').notes.length, 1);
  t.equal('commas detected', Csv.detect('Name,Phone\nA,1\nB,2'), ',');
  t.equal('semicolons detected, with commas inside cells', Csv.detect('Name;Address\nA;1 Main, Town\nB;2 Main, Town'), ';');
  t.equal('tabs detected', Csv.detect('Name\tPhone\nA\t1'), '\t');
  t.equal('pipes detected', Csv.detect('Name|Phone\nA|1'), '|');
  t.equal('one column with two emails in a cell stays one column', Cleaner.table(Csv.read('Email\na@example.com\nb@example.com\nc@example.com, d@example.com\ne@example.com\nf@example.com\n')).header.length, 1);
  t.equal('sep= line is obeyed and row numbers still match the spreadsheet', Csv.read('sep=;\nA;B\n1;2').records[0].row, 2);
  t.equal('byte order mark in pasted text', Csv.read('\ufeffName,Phone').records[0].cells[0], 'Name');

  t.suite('Finding the headings');
  var above = Cleaner.table(Csv.read('Client list 2026\n\nName,Phone,Email\nA,0820000101,a@example.com'));
  t.equal('title rows above the headings are skipped', [above.headerRow, above.above, above.rows.length], [3, 1, 1]);
  var bare = Cleaner.table(Csv.read('Thabo,0820000101,t@example.com\nZoe,0820000102,z@example.com'));
  t.equal('a list with no headings keeps its first row', [bare.headerRow, bare.rows.length], [0, 2]);
  t.equal('and its columns are recognised by their values', Cleaner.guess(bare).map(function (g) { return g.target; }), ['custom', 'phone', 'email']);
  t.equal('the person can choose the heading row', Cleaner.table(Csv.read('a,b\nc,d\ne,f'), 2).header, ['c', 'd']);
  var ragged = Cleaner.table(Csv.read('Name,Phone\nA,0820000101,extra\nB'));
  t.equal('a long row makes an extra column, so nothing is lost', ragged.header, ['Name', 'Phone', 'Column 3']);
  t.equal('blank rows are counted apart', Cleaner.table(Csv.read('Name,Phone\n\nA,1\n , \n')).blank, 2);
  t.equal('empty file', Cleaner.table(Csv.read('')).rows.length, 0);

  t.suite('Matching columns');
  function g(h) { return Cleaner.guess(Cleaner.table(Csv.read(h + '\n' + h.split(',').map(function () { return 'x'; }).join(',')))).map(function (x) { return x.target; }); }
  t.equal('common English headings', g('First Name,Surname,E-mail,Cell No.,Company Name,Tags'), ['first', 'last', 'email', 'phone', 'company', 'tags']);
  t.equal('Afrikaans headings', g('Voornaam,Van,E-pos,Selfoon,Maatskappy,Geboortedatum'), ['first', 'last', 'email', 'phone', 'company', 'dob']);
  t.equal('Name alone is a full name', g('Name,Email'), ['full', 'email']);
  t.equal('Name next to Surname is a first name', g('Name,Surname,Email'), ['first', 'last', 'email']);
  t.equal('two phone columns both feed phone', g('Name,Cell,Work Tel'), ['full', 'phone', 'phone']);
  t.equal('a second company column is kept, not dropped', g('Name,Company,Employer'), ['full', 'company', 'custom']);
  t.equal('an ID number starts as left out', g('Name,ID Number,Phone'), ['full', 'skip', 'phone']);
  t.equal('unknown heading becomes a custom field', g('Name,Shoe size')[1], 'custom');
  t.equal('consent headings', g('Name,DND,Unsubscribed,Opted In,Marketing Consent'), ['full', 'optout', 'optout', 'optin', 'optin']);
  t.equal('the columns of our own clean file are recognised', g('Contact ID,First Name,Last Name,Email,Phone,Additional Emails,Additional Phone Numbers,Company,Country,Date Of Birth,Tags,DND'), ['id', 'first', 'last', 'email', 'phone', 'email', 'phone', 'company', 'country', 'dob', 'tags', 'optout']);

  /* ------------------------------------------------------------------ */
  t.suite('South African phones');
  function ph(raw, want, country, row) {
    var got = Phones.read(raw, country || 'ZA', row || null).map(function (p) { return p.ok ? p.value : '?'; });
    t.equal(raw + (row ? ' in a row for ' + row : country ? ' in ' + country : ''), got, want);
  }
  ph('082 123 4567', ['+27821234567']);
  ph('(082) 123-4567', ['+27821234567']);
  ph('+27 (0)82 123 4567', ['+27821234567']);
  ph('+27 082 123 4567', ['+27821234567']);
  ph('0027 82 123 4567', ['+27821234567']);
  ph('27821234567', ['+27821234567']);
  ph('270821234567', ['+27821234567']);
  ph('821234567', ['+27821234567']);
  ph('821234567.0', ['+27821234567']);
  ph("'0821234567", ['+27821234567']);
  ph('082\u00a0123\u20114567', ['+27821234567']);
  ph('Cell: 082 123 4567', ['+27821234567']);
  ph('tel:+27821234567', ['+27821234567']);
  ph('0821234567 / 011 555 0100', ['+27821234567', '+27115550100']);
  ph('0821234567;0115550100', ['+27821234567', '+27115550100']);
  ph('0821234567 or 0831234567', ['+27821234567', '+27831234567']);
  ph('0821234567 0115550100', ['+27821234567', '+27115550100']);
  ph('011/555 0100', ['+27115550100']);
  ph('011 555 0100 ext 23', ['+27115550100']);
  ph('+27821234567', ['+27821234567']);
  ph('n/a', []);
  ph('0000000000', []);

  t.suite('Phones that must go to a person');
  ph('2.78212E+11', ['?']);
  ph('2,78212E+11', ['?']);
  ph('082 123 456', ['?']);
  ph('082 123 45678', ['?']);
  ph('+27 82 123 456', ['?']);
  ph('0821234567/8', ['+27821234567', '?']);
  ph('O82 123 4567', ['?']);
  ph('082 123 4567 (wife)', ['?']);
  ph('fax 011 555 0100', ['?']);
  ph('0123456789', ['?']);
  ph('901234567', ['?']);
  ph('271234567', ['?']);
  ph('447700900123', ['?']);
  ph('12345', ['?']);
  ph('+0821234567', ['?']);
  t.equal('a letter O is suggested, not applied', Phones.read('O82 123 4567', 'ZA')[0].suggest[0].value, '+27821234567');
  t.equal('scientific notation gets no suggestion', Phones.read('2.78212E+11', 'ZA')[0].suggest, []);
  t.ok('and says why', /last digits are gone/.test(Phones.read('2.78212E+11', 'ZA')[0].why));
  t.equal('a foreign number without its plus is suggested', Phones.read('447700900123', 'ZA')[0].suggest[0].value, '+447700900123');

  t.suite('Kinds of number');
  [['0821234567', 'mobile'], ['0612345678', 'mobile'], ['0711234567', 'mobile'], ['0115550100', 'landline'], ['0215550100', 'landline'], ['0515550100', 'landline'], ['0800123456', 'tollfree'], ['0860123456', 'sharecall'], ['0871234567', 'voip']].forEach(function (p) { t.equal(p[0], Phones.read(p[0], 'ZA')[0].kind, p[1]); });

  t.suite('Other countries');
  ph('+44 7700 900123', ['+447700900123']);
  ph('07700 900123', ['+447700900123'], 'GB');
  ph('+44 (0)20 7946 0123', ['+442079460123']);
  ph('(212) 555-0123', ['+12125550123'], 'US');
  ph('1 212 555 0123', ['+12125550123'], 'US');
  ph('0412 345 678', ['+61412345678'], 'AU');
  ph('081 123 4567', ['+264811234567'], 'NA');
  ph('71 234 567', ['+26771234567'], 'BW');
  ph('077 123 4567', ['+263771234567'], 'ZW');
  ph('84 123 4567', ['+258841234567'], 'MZ');
  ph('5812 3456', ['+26658123456'], 'LS');
  ph('7612 3456', ['+26876123456'], 'SZ');
  ph('0011 27 82 123 4567', ['+27821234567'], 'AU');
  ph('+49 30 901820', ['+4930901820']);
  ph('71 234 567', ['+26771234567'], 'ZA', 'BW');
  ph('081 123 4567', ['?'], 'ZA', 'NA');
  ph('082 123 4567', ['?'], 'ZA', 'BW');
  t.ok('every country has a dialling code, and no code is listed twice', Countries.LIST.every(function (c) { return /^[1-9]\d{0,2}$/.test(c.dial); }) && new Set(Countries.LIST.map(function (c) { return c.dial; })).size === Countries.LIST.length);

  /* ------------------------------------------------------------------ */
  t.suite('Emails');
  function em(raw, want) { t.equal(raw, Emails.read(raw).map(function (e) { return e.ok ? e.value : '?'; }), want); }
  em('  Thabo@Example.CO.ZA ', ['thabo@example.co.za']);
  em('mailto:zoe@example.com?subject=Hi', ['zoe@example.com']);
  em('"Zo\u00eb Adams" <zoe@example.com>', ['zoe@example.com']);
  em('zoe@example.com.', ['zoe@example.com']);
  em('a@example.com; b@example.com', ['a@example.com', 'b@example.com']);
  em('a@example.com b@example.com', ['a@example.com', 'b@example.com']);
  em('Zoe <a@example.com>, Bob <b@example.com>', ['a@example.com', 'b@example.com']);
  em("o'brien+news@example.co.za", ["o'brien+news@example.co.za"]);
  em('none', []);
  em('zoe @example.com', ['?']);
  em('zoe@example,co.za', ['?']);
  em('zoe@@example.com', ['?']);
  em('zoe.example.com', ['?']);
  em('zoe@example', ['?']);
  em('.zoe@example.com', ['?']);
  t.equal('gmial.com is pointed out, not changed', [Emails.one('a@gmial.com').value, Emails.one('a@gmial.com').slip], ['a@gmial.com', 'a@gmail.com']);
  t.equal('.co.zaa is pointed out', Emails.one('a@example.co.zaa').slip, 'a@example.co.za');
  t.equal('.con is pointed out', Emails.one('a@example.con').slip, 'a@example.com');
  t.equal('a normal .co address is left in peace', Emails.one('a@example.co').slip, null);
  t.equal('a comma is suggested as a full stop', Emails.one('a@example,co.za').suggest[0].value, 'a@example.co.za');
  t.ok('info@ is a shared mailbox', Emails.one('info@example.com').role);

  t.suite('Names');
  function nm(raw, first, last) { var s = Names.split(raw); t.equal(raw, [s.first, s.last], [first, last]); }
  nm('THABO MOKOENA', 'Thabo', 'Mokoena');
  nm('pieter van der merwe', 'Pieter', 'van der Merwe');
  nm('ANNA-MARIE DU PLESSIS', 'Anna-Marie', 'du Plessis');
  nm('JP DE KLERK', 'JP', 'de Klerk');
  nm('Hendrik Janse van Rensburg', 'Hendrik', 'Janse van Rensburg');
  nm('MOKOENA, THABO', 'Thabo', 'Mokoena');
  nm("SEAN O'BRIEN", 'Sean', "O'Brien");
  nm('JOHN MCDONALD', 'John', 'McDonald');
  nm('NOMPUMELELO MCHUNU', 'Nompumelelo', 'Mchunu');
  nm('sipho mcunu', 'Sipho', 'Mcunu');
  nm('NOMSA DLAMINI-KHUMALO', 'Nomsa', 'Dlamini-Khumalo');
  nm('j.p. le roux', 'J.P.', 'le Roux');
  nm('Dr sipho nkosi', 'Sipho', 'Nkosi');
  nm('Anna Maria Botha', 'Anna Maria', 'Botha');
  nm('ZO\u00cb', 'Zo\u00eb', '');
  nm('Thabo McDonald', 'Thabo', 'McDonald');
  nm('Mia deVilliers', 'Mia', 'deVilliers');
  nm("Nompumelelo's Kitchen", "Nompumelelo's", 'Kitchen');
  t.equal('last name alone', Names.fixCase('VAN DER MERWE', 'last'), 'van der Merwe');
  t.equal('mixed case is left alone', Names.fixCase('MacDonald', 'last'), 'MacDonald');
  function same(a, b, want) { t.equal(a + ' and ' + b, Names.compare({ first: a, last: '' }, { first: b, last: '' }), want); }
  same('T Mokoena', 'Thabo Mokoena', 'same');
  same('Mokoena Thabo', 'Thabo Mokoena', 'same');
  same('Zo\u00eb Adams', 'zoe adams', 'same');
  same('Thabo Mokoena', 'Lerato Mokoena', 'different');
  same('Thabo', '', 'unknown');

  t.suite('Dates');
  function dt(raw, order, want, birth) { var d = Dates.parse(raw, { order: order, birth: birth !== false, today: TODAY }); t.equal(raw + ' ' + (order || 'no order'), d.ok ? d.value : d.waiting ? 'ask' : '?', want); }
  dt('1985-03-05', null, '1985-03-05');
  dt('1985/3/5', null, '1985-03-05');
  dt('25/12/1985', null, '1985-12-25');
  dt('12/25/1985', null, '1985-12-25');
  dt('03/05/1985', null, 'ask');
  dt('03/05/1985', 'dmy', '1985-05-03');
  dt('03/05/1985', 'mdy', '1985-03-05');
  dt('05/05/1985', null, '1985-05-05');
  dt('5 Maart 1988', null, '1988-03-05');
  dt('March 5, 1988', null, '1988-03-05');
  dt('1985-03-05 00:00:00', null, '1985-03-05');
  dt('31/02/1985', 'dmy', '?');
  dt('29/02/2024', 'dmy', '2024-02-29');
  dt('29/02/2023', 'dmy', '?');
  dt('25/12/85', 'dmy', '1985-12-25');
  dt('25/12/05', 'dmy', '?');
  dt('25/12/2030', 'dmy', '?');
  dt('31048', null, '?');
  t.equal('an Excel day count is suggested as a date', Dates.parse('31048', { today: TODAY }).suggest[0].value, '1985-01-01');
  t.equal('one 25 settles the whole column', Dates.survey(['03/05/1985', '25/12/1990']).order, 'dmy');
  t.equal('nothing settles this column', Dates.survey(['03/05/1985', '07/11/1990']).ask, true);
  t.equal('a column that contradicts itself is asked about', Dates.survey(['25/12/1985', '12/25/1985', '03/05/1985']).ask, true);

  /* ------------------------------------------------------------------ */
  t.suite('Consent');
  function dnd(text) { return clean(text).clean.map(function (r) { return !!r.dnd; }); }
  t.equal('DND yes, no and blank', dnd('Email,DND\na@example.com,Yes\nb@example.com,No\nc@example.com,\n'), [true, false, false]);
  t.equal('consent no means stop', dnd('Email,Marketing Consent\na@example.com,no\nb@example.com,yes\n'), [true, false]);
  t.equal('unsubscribed means stop under any heading', dnd('Email,Marketing Consent\na@example.com,Unsubscribed\n'), [true]);
  t.equal('a stop tag counts', dnd('Email,Tags\na@example.com,"vip, unsubscribed"\n'), [true]);
  t.equal('an unclear answer is treated as stop until someone decides', dnd('Email,DND\na@example.com,ask Mary\n'), [true]);
  t.equal('and someone can decide', clean('Email,DND\na@example.com,ask Mary\n', { answers: { 'consent:2:1:ask Mary': { go: true } } }).clean[0].dnd, false);
  t.equal('a note that says do not call counts', dnd("Email,Notes\na@example.com,Please don't call\nb@example.com,Call after five\n"), [true, false]);
  t.equal('merging: stop beats yes', dnd('Email,Consent\na@example.com,yes\nA@example.com,no\n'), [true]);
  t.equal('merging: stop beats yes in the other order', dnd('Email,Consent\na@example.com,no\nA@example.com,yes\n'), [true]);
  t.equal('merging: stop beats yes even when the fuller row says yes', dnd('Name,Email,Phone,Consent\nZoe Adams,a@example.com,0820000101,yes\n,a@example.com,,no\n'), [true]);
  var apart = clean('Email,DND\na@example.com,Yes\nb@example.com,No\n'), split = Cleaner.files(apart, apart.table, { separate: true });
  t.equal('do not contact people can go in a file of their own', [split.clean[0].rows, split.stop[0].rows, /a@example/.test(split.clean[0].text), /a@example\.com,,Yes/.test(split.stop[0].text)], [1, 1, false, true]);

  t.suite('Duplicates');
  function shape(text, setup) { var r = clean(text, setup); return [r.totals.clean, r.totals.merged, r.totals.refused]; }
  t.equal('same email in different case', shape('Name,Email\nZoe,a@example.com\nZoe,A@Example.com\n'), [1, 1, 0]);
  t.equal('same phone written two ways', shape('Name,Phone\nZoe,0820000101\nZoe,+27 82 000 0101\n'), [1, 1, 0]);
  t.equal('joined through a third row', shape('Name,Email,Phone\nZoe,a@example.com,0820000101\nZoe,b@example.com,0820000101\nZoe,b@example.com,0820000102\n'), [1, 2, 0]);
  t.equal('same phone, clearly different names: not merged', shape('Name,Phone\nLerato Khumalo,0820000101\nSipho Khumalo,0820000101\n'), [2, 0, 0]);
  t.equal('and asked about', clean('Name,Phone\nLerato Khumalo,0820000101\nSipho Khumalo,0820000101\n').questions[0].type, 'shared');
  t.equal('merged when the person says so', shape('Name,Phone\nLerato Khumalo,0820000101\nSipho Khumalo,0820000101\n', { answers: { 'shared:+27820000101': { merge: true } } }), [1, 1, 0]);
  t.equal('a row with no name cannot join two different people', shape('Name,Phone\nLerato,0820000101\n,0820000101\nSipho,0820000101\n'), [3, 0, 0]);
  t.equal('nor through a chain of two numbers', shape('Name,Phone\nLerato,0820000101\n,0820000101 / 0820000102\nSipho,0820000102\n'), [2, 1, 0]);
  t.equal('two rows for one person still merge inside a shared line', shape('Name,Phone\nLerato K,0820000101\nLerato K,0820000101\nSipho K,0820000101\n'), [2, 1, 0]);
  var hint = clean('Name,Email\nZanele Nkosi,a@example.com\nZanele Nkosi,b@example.com\n');
  t.equal('same name only is a hint, never a merge', [hint.totals.merged, hint.hints.length], [0, 1]);
  t.equal('same Contact ID', shape('Contact ID,Name,Email\nx1,Zoe,a@example.com\nx1,Zoe,b@example.com\n'), [1, 1, 0]);
  var m = clean('Name,Email,Phone,Company,Tags\nT Mokoena,t@example.com,0820000101,Old Co,lead\nThabo Mokoena,T@example.com,0110000101,New Co,"vip, Lead"\nThabo Mokoena,t2@example.com,0820000101,,\n');
  t.equal('the merged contact collects emails, phones and tags', [m.clean.length, m.clean[0].emails, m.clean[0].phones.map(function (p) { return p.value; })], [1, ['t@example.com', 't2@example.com'], ['+27820000101', '+27110000101']]);
  t.equal('tags are joined without repeats', m.clean[0].tags.map(function (x) { return x.toLowerCase(); }).sort(), ['lead', 'vip']);
  t.ok('the company that lost is in the log', m.log.some(function (l) { return l.field === 'Company' && l.kind === 'conflict' && [l.before, l.after].sort().join() === 'New Co,Old Co'; }));
  var blend = clean('First Name,Last Name,Email\nLerato,,info@example.com\n,Mokoena,info@example.com\n').clean[0];
  t.ok('two people are never blended into a third name', !(blend.first === 'Lerato' && blend.last === 'Mokoena'));

  var desk = 'Name,Email,Phone\nLerato Khumalo,info@example.com,0820000101\nSipho Zulu,info@example.com,0830000102\n';
  t.equal('same email, clearly different names: not merged', shape(desk), [2, 0, 0]);
  t.equal('and asked about, by email', clean(desk).questions.map(function (q) { return [q.type, q.field, q.raw]; }), [['shared', 'Email', 'info@example.com']]);
  t.equal('merged when the person says so', shape(desk, { answers: { 'shared:info@example.com': { merge: true } } }), [1, 1, 0]);
  t.equal('an address that said stop has said it for everyone who uses it', dnd('Name,Email,DND\nLerato Khumalo,info@example.com,yes\nSipho Zulu,info@example.com,\nAnna Botha,anna@example.com,\n'), [true, true, false]);
  t.equal('two Contact IDs are two records, even with one name and email', shape('Contact ID,Name,Email\nx1,Zoe,a@example.com\nx2,Zoe,a@example.com\n'), [2, 0, 0]);
  t.equal('and with one name and phone', shape('Contact ID,Name,Phone\nx1,Zoe,0820000101\nx2,Zoe,0820000101\n'), [2, 0, 0]);
  t.equal('a row without an ID still joins the one that has it', shape('Contact ID,Name,Email\nx1,Zoe,a@example.com\n,Zoe,a@example.com\n'), [1, 1, 0]);

  function pair(a, b) { return shape('Name,Email,Phone\n' + a + ',x@example.com,0820000101\n' + b + ',x@example.com,0820000101\n')[1]; }
  [['Jan Botha', 'Janine Botha'], ['Maria Silva', 'Mario Silva'], ['Daniel Nel', 'Danielle Nel'], ['Christian Roux', 'Christina Roux'], ['John Smith', 'John Smith Jr']].forEach(function (p) { t.equal(p[0] + ' and ' + p[1] + ' are asked about, not merged', pair(p[0], p[1]), 0); });
  t.equal('J Smith and John Smith are still one person', pair('J Smith', 'John Smith'), 1);
  t.equal('J Smith cannot join John to Jane', shape('Name,Email,Phone\nJ Smith,john@example.com,0820000101\nJohn Smith,john@example.com,\nJane Smith,,0820000101\n'), [2, 1, 0]);

  t.equal('nor in a chain where J Smith appears twice', shape('Name,Email,Phone\nJ Smith,a@example.com,0820000101\nJohn Smith,a@example.com,\nJ Smith,b@example.com,0820000101\nJane Smith,b@example.com,\n'), [2, 2, 0]);

  t.suite('Headings from other programs');
  function target(h) { return Cleaner.guess(Cleaner.table(Csv.read('Name,' + h + '\nZoe,x\n')))[1].target; }
  [['E-mail 1 - Value', 'email'], ['Phone 1 - Value', 'phone'], ['E-mail 2 Address', 'email'], ['Business Phone', 'phone'], ['Organization Name', 'company'], ['DNC List', 'optout'], ['Do Not SMS', 'optout'], ['DND Status', 'optout'], ['WhatsApp Opt Out', 'optout'], ['HasOptedOutOfEmail', 'optout'], ['SMS Consent', 'optin'], ['No consent', 'optout'], ['Not subscribed', 'optout'], ['Unsubscribe link', 'custom'], ['Adopt out', 'custom'], ['WhatsApp Opt In', 'optin'], ['Option', 'custom'], ['Phone 1 - Type', 'custom']].forEach(function (p) { t.equal(p[0], target(p[0]), p[1]); });
  t.equal('Google puts ::: between two numbers', clean('Name,Phone 1 - Value\nZoe,082 000 0101 ::: 083 000 0102\n').clean[0].phones.map(function (p) { return p.value; }), ['+27820000101', '+27830000102']);
  t.equal('and between two addresses', clean('Name,E-mail 1 - Value\nZoe,a@example.com ::: b@example.com\n').clean[0].emails, ['a@example.com', 'b@example.com']);
  t.equal('DND: Active means stop until someone decides', dnd('Email,DND\na@example.com,Active\n'), [true]);
  t.equal('Marketing status: Active means go', dnd('Email,Marketing Status\na@example.com,Active\n'), [false]);
  t.equal('tags that only contain the words', dnd('Email,Tags\na@example.com,Do Not Call List\nb@example.com,DND - SMS\nc@example.com,adopted\n'), [true, true, false]);
  t.equal('a year range in the headings is not data', Cleaner.table(Csv.read('First Name,Phone,2023/2024\nAnn,0820000101,5\n')).headerRow, 1);
  t.equal('a first row with a damaged number is a contact, not headings', clean('John Smith,2.7821E+10\nAnn Lee,0820000101\n').totals.rowsIn, 2);
  t.ok('a middle name that is left behind is in the log', clean('First Name,Last Name,Name,Email\nJohn,Smith,John Peter Smith,a@example.com\n').log.some(function (l) { return l.before === 'John Peter Smith'; }));
  t.ok('a second date of birth is in the log', clean('Email,A,B\na@example.com,1990-01-02,1991-03-04\n', { mapping: ['email', 'dob', 'dob'] }).log.some(function (l) { return l.before === '1991-03-04'; }));

  t.suite('Countries');
  function land(text) { return clean('Email,Country\na@example.com,"' + text + '"\n').clean[0].fields.country || ''; }
  [['USA', 'US'], ['United States', 'US'], ['south africa', 'ZA'], ['RSA', 'ZA'], ['Suid-Afrika', 'ZA'], ['UK', 'GB'], ['Germany', 'DE'], ['Canada', 'CA'], ['Swaziland', 'SZ'], ['ZA', 'ZA'], ['SA', 'ZA'], ['Saudi Arabia', 'Saudi Arabia'], ['no', ''], ['NO', 'NO'], ['NA', 'NA'], ['N/A', ''], ['Narnia', 'Narnia']].forEach(function (p) { t.equal(p[0] + ' becomes ' + (p[1] || 'a blank'), land(p[0]), p[1]); });
  t.ok('a country nobody knows is noted in the log', clean('Email,Country\na@example.com,Narnia\n').log.some(function (l) { return l.field === 'Country' && l.kind === 'note'; }));
  var berlin = clean('Name,Email,Phone,Country\nJan,jan@example.com,030 123 4567,Germany\n');
  t.equal('a German number without +49 is never read as South African', [berlin.clean[0].phones.length, berlin.questions[0].type], [0, 'phone']);
  t.equal('with its + it is kept', clean('Name,Phone,Country\nJan,+49 30 1234567,Germany\n').clean[0].phones[0].value, '+49301234567');

  t.suite('Headings and names that are also JavaScript words');
  t.equal('no crash, nothing lost', shape('Name,Email,constructor,toString,__proto__\nconstructor,a@example.com,1,2,3\n__proto__,b@example.com,4,5,6\n'), [2, 0, 0]);
  t.equal('nor when they share a phone', shape('Name,Phone\nconstructor,0820000101\nconstructor,0820000101\n'), [1, 1, 0]);

  t.suite('Rows that are refused');
  t.equal('nothing to identify the person', shape('Name,Email,Company\n,,Some Co\n'), [0, 0, 1]);
  t.equal('the only number was rounded off by Excel', shape('Name,Phone\nJohan,2.78212E+11\n'), [0, 0, 1]);
  t.equal('typing the right number brings the row back', shape('Name,Phone\nJohan,2.78212E+11\n', { answers: { 'phone:2:1:2.78212E+11': { use: '082 000 0101' } } }), [1, 0, 0]);
  t.equal('a bad phone does not cost a row that has an email', shape('Name,Phone,Email\nJohan,2.78212E+11,j@example.com\n'), [1, 0, 0]);
  t.equal('headings repeated in the middle', shape('Name,Email\nZoe,a@example.com\nName,Email\n'), [1, 0, 1]);
  t.equal('a name alone is allowed by the import', shape('Name,Email\nZoe,\n'), [1, 0, 0]);
  t.equal('unless the person switches that off', shape('Name,Email\nZoe,\n', { keepNameOnly: false }), [0, 0, 1]);
  t.equal('a last name alone is not enough', shape('First Name,Last Name,Email\n,Adams,\n'), [0, 0, 1]);

  t.suite('One row');
  var r1 = clean('Name,Email,Phone\nZoe,082 000 0101,zoe@example.com\n').clean[0];
  t.equal('phone and email in each other\'s columns are swapped back', [r1.emails[0], r1.phones[0].value], ['zoe@example.com', '+27820000101']);
  var r2 = 'Name,Phone\nZoe,011 000 0101 / 082 000 0101\n';
  t.equal('the cellphone goes first', clean(r2).clean[0].phones[0].value, '+27820000101');
  t.equal('unless that is switched off', clean(r2, { mobileFirst: false }).clean[0].phones[0].value, '+27110000101');
  var slip = 'Email\na@example.con\n';
  t.equal('an unanswered typing slip stays as typed', clean(slip).clean[0].emails[0], 'a@example.con');
  t.ok('and the log says so', clean(slip).log.some(function (l) { return /may be a typing slip/.test(l.why); }));
  t.equal('an accepted one is corrected', clean(slip, { answers: { 'slip:2:0:a@example.con': { use: 'a@example.com' } } }).clean[0].emails[0], 'a@example.com');
  var born = 'Name,DOB\nZoe,03/05/1985\n';
  t.equal('an undecided date is left blank and asked about', [clean(born).clean[0].dob, clean(born).questions[0].type], ['', 'order']);
  t.equal('and read once the order is known', clean(born, { dateOrder: { 1: 'dmy' } }).clean[0].dob, '1985-05-03');
  var twice = clean('Name,Email,Email\nZoe,a@example.com,b@example.com\n');
  t.equal('a second email goes to Additional Emails', /Additional Emails\r\nZoe,,a@example.com,,b@example.com/.test(Cleaner.files(twice, twice.table).clean[0].text), true);

  /* ------------------------------------------------------------------ */
  t.suite('Writing files');
  t.equal('a formula is guarded', Csv.cell('=1+1'), "'=1+1");
  t.equal('a formula with commas and quotes', Csv.cell('=HYPERLINK("http://x","y")'), '"\'=HYPERLINK(""http://x"",""y"")"');
  t.equal('@ is guarded', Csv.cell('@SUM(A1)'), "'@SUM(A1)");
  t.equal('- is guarded', Csv.cell('-2+3+cmd|x'), '"\'-2+3+cmd|x"');
  t.equal('a leading tab is guarded', Csv.cell('\t=1'), '"\'\t\'=1"');
  t.equal('spaces in front do not hide a formula', Csv.cell(' =1'), "' =1");
  t.equal('a phone keeps its plus', Csv.cell('+27821234567'), '+27821234567');
  t.equal('a list of phones keeps its pluses', Csv.cell('+27821234567, +27115550100'), '"+27821234567, +27115550100"');
  t.equal('a phone with a tail is not a phone', Csv.cell("+27821234567+cmd|' /C calc'!A0")[1], "'");
  t.equal('+A1 is guarded', Csv.cell('+A1'), "'+A1");
  t.equal('a plain negative number passes', Csv.cell('-26.1'), '-26.1');
  t.equal('a formula hiding after a semicolon', Csv.cell('Ok;=1+1'), '"Ok;\'=1+1"');
  t.equal('a list with dashes in a note is not touched', Csv.cell('Buy:\n- bread'), '"Buy:\n- bread"');
  t.equal('quotes are doubled', Csv.cell('say "hi"'), '"say ""hi"""');
  t.equal('byte order mark and line endings', Csv.write(['a'], [['b']]), '\ufeffa\r\nb\r\n');
  t.equal("our own apostrophe comes off when read back, 't Hooft keeps his", [Csv.unguard("'=1+1"), Csv.unguard("'t Hooft")], ['=1+1', "'t Hooft"]);
  var many = 'Email\n'; for (var i = 0; i < 25; i++) many += 'p' + i + '@example.com\n';
  var big = clean(many), files = Cleaner.files(big, big.table, { limit: { rows: 10, bytes: 1e9 } }).clean;
  t.equal('a long list is split', files.map(function (f) { return [f.name, f.rows]; }), [['contacts-clean-1-of-3.csv', 10], ['contacts-clean-2-of-3.csv', 10], ['contacts-clean-3-of-3.csv', 5]]);
  t.ok('each part has its own headings', files.every(function (f) { return f.text.indexOf('\ufeffFirst Name,') === 0; }));
  t.ok('a file is also split by size', Cleaner.files(big, big.table, { limit: { rows: 10000, bytes: 200 } }).clean.length > 1);
  t.equal('the limit is 10 000 rows', Fields.LIMITS.rows, 10000);

  /* ------------------------------------------------------------------ */
  t.suite('The sample list');
  var s = clean(Sample.text), out = Cleaner.files(s, s.table);
  t.equal('25 rows in = 19 clean + 2 merged + 4 refused', [s.totals.rowsIn, s.totals.clean, s.totals.merged, s.totals.refused, s.totals.blank], [25, 19, 2, 4, 1]);
  t.ok('it asks every kind of question', ['order', 'slip', 'phone', 'email', 'date', 'note', 'shared'].every(function (k) { return s.questions.some(function (q) { return q.type === k; }); }));
  var back = Csv.read(out.clean[0].text), head = back.records[0].cells;
  t.ok('every phone in the clean file is a complete international number', back.records.slice(1).every(function (r) { var p = r.cells[head.indexOf('Phone')], more = r.cells[head.indexOf('Additional Phone Numbers')]; return /^(\+[1-9]\d{7,14})?$/.test(p) && /^(\+[1-9]\d{7,14}(, \+[1-9]\d{7,14})*)?$/.test(more); }));
  t.ok('every date is year, month, day', back.records.slice(1).every(function (r) { return /^(\d{4}-\d{2}-\d{2})?$/.test(r.cells[head.indexOf('Date Of Birth')]); }));
  t.ok('no cell in any file can start a formula', [out.clean[0], out.log, out.refused].every(function (f) { return Csv.read(f.text).records.every(function (r) { return r.cells.every(function (c) { return !/^[=@\t\r]/.test(c) && (!/^[+\-]/.test(c) || /^\+\d+(, \+\d+)*$/.test(c)); }); }); }));
  t.ok('every row of the clean file can be identified', back.records.slice(1).every(function (r) { return r.cells[0] || r.cells[head.indexOf('Email')] || r.cells[head.indexOf('Phone')]; }));
  var again = clean(out.clean[0].text), second = Cleaner.files(again, again.table).clean[0].text;
  t.equal('cleaning the clean file changes nothing', second, out.clean[0].text);
  t.equal('the refused file has a reason on every row', Csv.read(out.refused.text).records.slice(1).every(function (r) { return r.cells[1].length > 10; }), true);

  /* ------------------------------------------------------------------ */
  t.suite('Shuffled lists: nothing goes missing');
  var seed = 7; function rnd(n) { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * n); }
  function pick(list) { return list[rnd(list.length)]; }
  function mess() {
    var firsts = ['THABO', 'zoe', 'Pieter', 'Lerato', '', 'JP', 'Nomsa'], lasts = ['mokoena', 'VAN DER MERWE', 'Khumalo', '', 'MCHUNU'];
    var n = 10 + rnd(30), rows = [];
    for (var i = 0; i < n; i++) {
      var k = '82000' + (1000 + rnd(15)), e = 'p' + rnd(12);
      rows.push([(pick(firsts) + ' ' + pick(lasts)).trim(),
        pick(['', e + '@example.com', e.toUpperCase() + '@Example.com', e + '@example.con', e + '@example,com', e + '@example.com; x' + rnd(9) + '@example.com', 'n/a', '0' + k]),
        pick(['', '0' + k, k, '+27 (0)' + k, '27' + k, '0' + k + ' / 011000' + (1000 + rnd(9)), '2.78212E+11', '0' + k.slice(1), '0' + k + ' (wife)', e + '@example.com']),
        pick(['', 'yes', 'no', 'maybe']), pick(['', 'A', 'B', '=1+1'])]);
    }
    return rows;
  }
  function text(rows) { return Csv.write(['Name', 'Email', 'Phone', 'Consent', 'Company'], rows); }
  var badTotals = 0, missing = [], badPhone = 0, repeats = 0, softened = 0, orderMatters = 0;
  for (var round = 0; round < 60; round++) {
    var rows = mess();
    [0, 1].forEach(function () {
      for (var j = rows.length - 1; j > 0; j--) { var x = rnd(j + 1), tmp = rows[j]; rows[j] = rows[x]; rows[x] = tmp; }
      var r = clean(text(rows)); if (!sums(r)) badTotals++;
      var place = new Set(), log = r.log.map(function (l) { return l.before + '\u0001' + l.after; }).join('\u0001').toLowerCase();
      var files = Cleaner.files(r, r.table), refused = (files.refused ? files.refused.text : '').toLowerCase(), emails = {};
      r.clean.forEach(function (c) {
        c.emails.forEach(function (e) { place.add(e); if (emails[e] && r.sharedEmails.indexOf(e) === -1) repeats++; emails[e] = true; });
        c.phones.forEach(function (p) { place.add(p.value); if (!/^\+27\d{9}$/.test(p.value)) badPhone++; });
      });
      rows.forEach(function (row) {
        [1, 2].forEach(function (c) {
          var raw = row[c]; if (!raw) return;
          (raw.indexOf(' / ') !== -1 || raw.indexOf('; ') !== -1 ? raw.split(/ \/ |; /) : [raw]).forEach(function (part) {
            var asPhone = '+27' + part.replace(/^\+27 \(0\)|^27(?=\d{9}$)|^0/, '');
            // a usable value must be in the clean file or the refused file; only an unusable one may live in the log alone
            var usable = Emails.valid(part.toLowerCase()) || /^\+27\d{9}$/.test(asPhone);
            var found = place.has(part.toLowerCase()) || place.has(asPhone) || refused.indexOf(part.toLowerCase()) !== -1 || (!usable && log.indexOf(part.toLowerCase()) !== -1);
            if (!found) missing.push(part);
          });
        });
        // anyone who said no must not come out as contactable
        if (row[3] === 'no') {
          var mail = (/^p\d+@example\.co[mn]$/i.test(row[1]) ? row[1].toLowerCase() : null);
          if (mail && r.clean.some(function (c) { return c.emails.indexOf(mail) !== -1 && !c.dnd; })) softened++;
        }
      });
    });
  }
  t.equal('120 runs: rows in = clean + merged away + refused, every time', badTotals, 0);
  t.equal('every usable email and phone is in the clean or refused file, and every other one is in the log', missing.slice(0, 5), []);
  t.equal('no phone in the clean file is out of shape', badPhone, 0);
  t.equal('no email appears twice in a clean file unless it is asked about', repeats, 0);
  t.equal('nobody who said no comes out as contactable', softened, 0);

  t.suite('Speed');
  var lines = ['Name,Email,Phone,Company,Tags,DOB,Consent'];
  for (var p = 0; p < 10000; p++) lines.push('PERSON ' + p + ' VAN DER MERWE,P' + (p % 9000) + '@Example.co.za,0' + (820000000 + (p % 9500)) + ',Company ' + p + ',"a, b",' + (1 + p % 28) + '/' + (1 + p % 12) + '/1985,' + (p % 7 ? 'yes' : 'no'));
  var started = Date.now(), fast = clean(lines.join('\r\n')), made = Cleaner.files(fast, fast.table), took = Date.now() - started;
  t.ok('10 000 rows read, cleaned and written in under 2 seconds (' + took + ' ms)', took < 2000, took + ' ms');
  t.ok('and the totals add up', sums(fast) && fast.totals.rowsIn === 10000);
  var office = ['Name,Phone']; for (p = 0; p < 10000; p++) office.push((p % 3 ? '' : 'Person' + p) + ',0110000100');
  started = Date.now(); fast = clean(office.join('\n')); took = Date.now() - started;
  t.ok('10 000 rows that all share one office number (' + took + ' ms)', took < 2000 && sums(fast), took + ' ms');
  return made;
}
if (typeof module !== 'undefined') module.exports = TestCases;
