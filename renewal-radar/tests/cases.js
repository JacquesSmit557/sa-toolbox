/* cases.js
   Every assertion, written once and run twice: tests/index.html runs it in a
   browser, tests/run.js runs the same file from the terminal. Dates are always
   passed in explicitly so nothing here depends on what today happens to be. */

var TestCases = function (t, Model, Csv, Store, SampleData) {

  var TODAY = '2026-09-03';

  /* Length in UTF-8 octets, worked out independently of the model so a bug in
     its own counter cannot hide behind this. */
  function octets(text) {
    return encodeURIComponent(String(text)).replace(/%[0-9A-F]{2}/gi, 'x').length;
  }

  function unfold(text) {
    return text.replace(/\r\n[ \t]/g, '');
  }

  function physicalLines(text) {
    return text.split('\r\n').filter(function (line, index, all) {
      return !(line === '' && index === all.length - 1);
    });
  }

  function logicalLines(text) {
    return physicalLines(unfold(text));
  }

  function eventBlocks(text) {
    var blocks = [];
    var current = null;
    logicalLines(text).forEach(function (line) {
      if (line === 'BEGIN:VEVENT') { current = []; return; }
      if (line === 'END:VEVENT') { blocks.push(current); current = null; return; }
      if (current) current.push(line);
    });
    return blocks;
  }

  function valueOf(block, property) {
    var found = null;
    block.forEach(function (line) {
      var head = line.split(':')[0].split(';')[0];
      if (head === property && found === null) found = line.slice(line.indexOf(':') + 1);
    });
    return found;
  }

  /* ------------------------------------------------------------------ */
  t.suite('Sample data');
  var small = { version: 1, items: [{ name: 'a', expires: '2026-09-11' }, { name: 'b', expires: '2026-08-12' }] };
  var moved = Model.freshSample(small, '2027-01-03');
  t.eq('eight days ahead stays eight days ahead', Model.daysUntil(moved.items[0].expires, '2027-01-03'), 8);
  t.eq('twenty two days late stays twenty two days late', Model.daysUntil(moved.items[1].expires, '2027-01-03'), -22);
  t.eq('the original is not changed', small.items[0].expires, '2026-09-11');

  t.suite('Days remaining');

  t.eq('the same day is zero', Model.daysUntil('2026-09-03', TODAY), 0);
  t.eq('tomorrow is one', Model.daysUntil('2026-09-04', TODAY), 1);
  t.eq('yesterday is minus one', Model.daysUntil('2026-09-02', TODAY), -1);

  t.eq('across a month boundary', Model.daysUntil('2026-10-01', '2026-09-30'), 1);
  t.eq('backwards across a month boundary', Model.daysUntil('2026-09-30', '2026-10-01'), -1);
  t.eq('a whole 31 day month', Model.daysUntil('2026-10-31', '2026-09-30'), 31);
  t.eq('February in a common year', Model.daysUntil('2027-03-01', '2027-02-01'), 28);

  t.eq('across a year boundary', Model.daysUntil('2027-01-01', '2026-12-31'), 1);
  t.eq('backwards across a year boundary', Model.daysUntil('2026-12-31', '2027-01-01'), -1);
  t.eq('a common year is 365 days', Model.daysUntil('2027-01-01', '2026-01-01'), 365);
  t.eq('a leap year is 366 days', Model.daysUntil('2029-01-01', '2028-01-01'), 366);

  t.eq('29 February exists in 2028', Model.daysUntil('2028-02-29', '2028-02-28'), 1);
  t.eq('leap day counted crossing into March', Model.daysUntil('2028-03-01', '2028-02-28'), 2);
  t.eq('no leap day in 2027', Model.daysUntil('2027-03-01', '2027-02-28'), 1);
  t.eq('a leap day a year ahead', Model.daysUntil('2028-02-29', '2027-02-28'), 366);

  /* ------------------------------------------------------------------ */
  t.suite('Adding days');

  t.eq('one day forward', Model.addDays('2026-09-11', 1), '2026-09-12');
  t.eq('over the end of a month', Model.addDays('2026-09-30', 1), '2026-10-01');
  t.eq('over the end of a year', Model.addDays('2026-12-31', 1), '2027-01-01');
  t.eq('onto a leap day', Model.addDays('2028-02-28', 1), '2028-02-29');
  t.eq('off a leap day', Model.addDays('2028-02-29', 1), '2028-03-01');
  t.eq('backwards', Model.addDays('2026-01-01', -1), '2025-12-31');

  /* ------------------------------------------------------------------ */
  t.suite('Adding months, with month end clamping');

  t.eq('31 January plus a month is 28 February', Model.addMonths('2026-01-31', 1), '2026-02-28');
  t.eq('31 January plus a month in a leap year', Model.addMonths('2028-01-31', 1), '2028-02-29');
  t.eq('31 March plus a month is 30 April', Model.addMonths('2026-03-31', 1), '2026-04-30');
  t.eq('31 May plus a month is 30 June', Model.addMonths('2026-05-31', 1), '2026-06-30');
  t.eq('31 August plus a month is 30 September', Model.addMonths('2026-08-31', 1), '2026-09-30');
  t.eq('31 October plus a month is 30 November', Model.addMonths('2026-10-31', 1), '2026-11-30');
  t.eq('31 December plus a month is 31 January', Model.addMonths('2026-12-31', 1), '2027-01-31');
  t.eq('30 November plus three months clamps to February',
    Model.addMonths('2026-11-30', 3), '2027-02-28');
  t.eq('31 August plus six months clamps to February',
    Model.addMonths('2026-08-31', 6), '2027-02-28');
  t.eq('a year later keeps the 31st', Model.addMonths('2026-01-31', 12), '2027-01-31');
  t.eq('a leap day plus a year clamps', Model.addMonths('2028-02-29', 12), '2029-02-28');
  t.eq('adding nothing changes nothing', Model.addMonths('2026-01-31', 0), '2026-01-31');
  t.eq('a mid month date is untouched', Model.addMonths('2026-01-15', 1), '2026-02-15');

  /* ------------------------------------------------------------------ */
  t.suite('Urgency bands at the boundaries');

  t.eq('long overdue is expired', Model.bandFor(-100).key, 'expired');
  t.eq('one day overdue is expired', Model.bandFor(-1).key, 'expired');
  t.eq('exactly today is critical, not expired', Model.bandFor(0).key, 'critical');
  t.eq('exactly 7 days is still critical', Model.bandFor(7).key, 'critical');
  t.eq('8 days has dropped to soon', Model.bandFor(8).key, 'soon');
  t.eq('exactly 30 days is still soon', Model.bandFor(30).key, 'soon');
  t.eq('31 days has dropped to watch', Model.bandFor(31).key, 'watch');
  t.eq('exactly 90 days is still watch', Model.bandFor(90).key, 'watch');
  t.eq('91 days is further out', Model.bandFor(91).key, 'ok');
  t.eq('the expired band is labelled', Model.bandFor(-1).label, 'Expired');
  t.eq('the critical band is labelled', Model.bandFor(0).label, 'Within 7 days');

  /* ------------------------------------------------------------------ */
  t.suite('Next occurrence after an expiry');

  t.eq('monthly', Model.nextAfter('2026-06-15', 'monthly', TODAY), '2026-09-15');
  t.eq('quarterly', Model.nextAfter('2025-12-01', 'quarterly', TODAY), '2026-12-01');
  t.eq('six monthly', Model.nextAfter('2025-01-31', 'halfYear', TODAY), '2027-01-31');
  t.eq('annual', Model.nextAfter('2025-09-11', 'annual', TODAY), '2026-09-11');
  t.eq('annual over several missed years', Model.nextAfter('2022-01-05', 'annual', TODAY), '2027-01-05');
  t.eq('annual from a leap day clamps', Model.nextAfter('2024-02-29', 'annual', TODAY), '2027-02-28');
  t.eq('two yearly', Model.nextAfter('2022-09-03', 'twoYears', TODAY), '2026-09-03');
  t.eq('five yearly', Model.nextAfter('2021-05-10', 'fiveYears', TODAY), '2031-05-10');
  t.eq('ten yearly', Model.nextAfter('2019-11-02', 'tenYears', TODAY), '2029-11-02');

  t.eq('an item with no cycle keeps its date',
    Model.nextAfter('2020-01-01', 'none', TODAY), '2020-01-01');
  t.eq('an unknown cycle keeps its date',
    Model.nextAfter('2020-01-01', 'fortnightly', TODAY), '2020-01-01');
  t.eq('a future date is left alone',
    Model.nextAfter('2027-01-01', 'annual', TODAY), '2027-01-01');
  t.eq('expiring today is left alone',
    Model.nextAfter(TODAY, 'annual', TODAY), TODAY);

  /* ------------------------------------------------------------------ */
  t.suite('Items with no renewal cycle');

  var oneOff = Model.decorate({
    id: 'w1', name: 'Laptop warranty', category: 'Warranty',
    expires: '2027-03-08', cycle: 'none', cost: 0
  }, TODAY);

  t.eq('does not repeat', oneOff.repeats, false);
  t.eq('is labelled as not repeating', oneOff.cycleLabel, 'Does not repeat');
  t.eq('has no yearly cost', oneOff.yearlyCost, 0);
  t.eq('its next date is its own date', oneOff.nextIfRenewed, '2027-03-08');
  t.eq('it still lands in a band', oneOff.band, 'ok');

  var unknownCycle = Model.decorate({
    id: 'w2', name: 'Odd one', expires: '2027-03-08', cycle: 'fortnightly', cost: 100
  }, TODAY);
  t.eq('an unknown cycle falls back to not repeating', unknownCycle.repeats, false);
  t.eq('an unknown cycle costs nothing per year', unknownCycle.yearlyCost, 0);

  /* ------------------------------------------------------------------ */
  t.suite('Yearly cost');

  function cost(cycle, amount) {
    return Model.yearlyCost({ cycle: cycle, cost: amount });
  }
  t.eq('monthly multiplies by twelve', cost('monthly', 100), 1200);
  t.eq('quarterly multiplies by four', cost('quarterly', 100), 400);
  t.eq('six monthly multiplies by two', cost('halfYear', 100), 200);
  t.eq('annual is itself', cost('annual', 500), 500);
  t.eq('two yearly is halved', cost('twoYears', 1000), 500);
  t.eq('five yearly is a fifth', cost('fiveYears', 250), 50);
  t.eq('ten yearly is a tenth', cost('tenYears', 600), 60);
  t.eq('no cycle costs nothing', cost('none', 900), 0);
  t.eq('no cost costs nothing', cost('annual', 0), 0);

  /* ------------------------------------------------------------------ */
  t.suite('Sorting and summary');

  var SET = [
    { id: 'i1', name: 'Long gone', category: 'Other', expires: '2026-08-12', cycle: 'none', cost: 0 },
    { id: 'i2', name: 'Due today', category: 'Other', expires: '2026-09-03', cycle: 'annual', cost: 120 },
    { id: 'i3', name: 'Also due today', category: 'Other', expires: '2026-09-03', cycle: 'none', cost: 0 },
    { id: 'i4', name: 'This week', category: 'Vehicle', expires: '2026-09-10', cycle: 'annual', cost: 624 },
    { id: 'i5', name: 'This month', category: 'Insurance', expires: '2026-10-01', cycle: 'monthly', cost: 100 },
    { id: 'i6', name: 'Next quarter', category: 'Property', expires: '2026-12-01', cycle: 'annual', cost: 450 },
    { id: 'i7', name: 'Years away', category: 'Identity documents', expires: '2029-11-02', cycle: 'tenYears', cost: 600 }
  ];

  var rows = Model.decorateAll(SET, TODAY);
  t.eq('the most overdue item sorts first', rows[0].name, 'Long gone');
  t.eq('a tie on days is broken by name', rows[1].name, 'Also due today');
  t.eq('and the other one follows', rows[2].name, 'Due today');
  t.eq('the furthest out sorts last', rows[rows.length - 1].name, 'Years away');
  t.eq('nothing is lost in sorting', rows.length, SET.length);

  var totals = Model.summary(SET, TODAY);
  t.eq('one item has expired', totals.expired.length, 1);
  t.eq('three fall inside a week', totals.within7.length, 3);
  t.eq('four fall inside a month', totals.within30.length, 4);
  t.eq('five fall inside ninety days', totals.within90.length, 5);
  t.eq('yearly cost adds up', totals.yearlyCost, 120 + 624 + 1200 + 450 + 60);

  /* ------------------------------------------------------------------ */
  t.suite('Reminder thresholds');

  function due(days) {
    var item = { id: 'r', name: 'Thing', expires: Model.addDays(TODAY, days), cycle: 'none' };
    return Model.dueForReminder([item], TODAY).length === 1;
  }
  t.eq('90 days out sends', due(90), true);
  t.eq('30 days out sends', due(30), true);
  t.eq('7 days out sends', due(7), true);
  t.eq('1 day out sends', due(1), true);
  t.eq('the day itself sends', due(0), true);
  t.eq('89 days out stays quiet', due(89), false);
  t.eq('8 days out stays quiet', due(8), false);
  t.eq('2 days out stays quiet', due(2), false);
  t.eq('one day overdue stays quiet', due(-1), false);
  t.eq('a week overdue nudges again', due(-7), true);
  t.eq('two weeks overdue nudges again', due(-14), true);
  t.eq('ten days overdue stays quiet', due(-10), false);

  /* ------------------------------------------------------------------ */
  t.suite('Calendar file, structure');

  var ICS = Model.toIcs(SET, TODAY);
  var lines = physicalLines(ICS);
  var logical = logicalLines(ICS);

  t.eq('it opens a calendar', logical[0], 'BEGIN:VCALENDAR');
  t.eq('it closes the calendar', logical[logical.length - 1], 'END:VCALENDAR');
  t.ok('a version is declared', logical.indexOf('VERSION:2.0') !== -1);
  t.ok('a product id is declared', logical.indexOf('PRODID:-//Renewal Radar//EN') !== -1);
  t.match('the file ends with a line break', ICS.slice(-2), /\r\n/);
  t.eq('there are no bare line feeds', /[^\r]\n/.test(ICS), false);

  var opened = [];
  var balanced = true;
  logical.forEach(function (line) {
    if (line.indexOf('BEGIN:') === 0) opened.push(line.slice(6));
    if (line.indexOf('END:') === 0) {
      if (opened.pop() !== line.slice(4)) balanced = false;
    }
  });
  t.eq('every BEGIN has a matching END', balanced, true);
  t.eq('nothing is left open', opened.length, 0);

  var blocks = eventBlocks(ICS);
  t.eq('one event per item', blocks.length, SET.length);
  t.eq('three alarms per event',
    logical.filter(function (line) { return line === 'BEGIN:VALARM'; }).length,
    SET.length * 3);
  t.eq('the alarms are 90, 30 and 7 days ahead',
    logical.filter(function (line) { return line.indexOf('TRIGGER:') === 0; })
      .slice(0, 3).join(' '),
    'TRIGGER:-P90D TRIGGER:-P30D TRIGGER:-P7D');

  var everyEventStamped = blocks.every(function (block) {
    return /^\d{8}T\d{6}Z$/.test(valueOf(block, 'DTSTAMP') || '');
  });
  t.eq('every event carries a DTSTAMP in UTC', everyEventStamped, true);

  var everyEventHasUid = blocks.every(function (block) {
    return (valueOf(block, 'UID') || '').indexOf('@renewal-radar') !== -1;
  });
  t.eq('every event carries a UID', everyEventHasUid, true);

  var firstUids = eventBlocks(Model.toIcs(SET, TODAY)).map(function (block) {
    return valueOf(block, 'UID');
  });
  var secondUids = eventBlocks(Model.toIcs(SET, TODAY)).map(function (block) {
    return valueOf(block, 'UID');
  });
  t.eq('UIDs are stable across regeneration', firstUids, secondUids);
  t.eq('UIDs are unique within the file',
    firstUids.length, firstUids.filter(function (uid, index) {
      return firstUids.indexOf(uid) === index;
    }).length);
  t.ok('a UID carries the item id', firstUids.indexOf('i1@renewal-radar') !== -1);

  /* ------------------------------------------------------------------ */
  t.suite('Calendar file, dates');

  function eventFor(text, id) {
    var match = null;
    eventBlocks(text).forEach(function (block) {
      if (valueOf(block, 'UID') === id + '@renewal-radar') match = block;
    });
    return match;
  }

  function startEnd(item) {
    var block = eventFor(Model.toIcs([item], TODAY), item.id);
    return { start: valueOf(block, 'DTSTART'), end: valueOf(block, 'DTEND'), block: block };
  }

  var plain = startEnd({ id: 'd1', name: 'Plain', category: 'Other', expires: '2026-09-11', cycle: 'none' });
  t.eq('an all day event starts on the expiry date', plain.start, '20260911');
  t.eq('and ends on the following day', plain.end, '20260912');

  var monthEnd = startEnd({ id: 'd2', name: 'Month end', category: 'Other', expires: '2026-09-30', cycle: 'none' });
  t.eq('a month end start', monthEnd.start, '20260930');
  t.eq('rolls into the next month', monthEnd.end, '20261001');

  var yearEnd = startEnd({ id: 'd3', name: 'Year end', category: 'Other', expires: '2026-12-31', cycle: 'none' });
  t.eq('a year end start', yearEnd.start, '20261231');
  t.eq('rolls into the next year', yearEnd.end, '20270101');

  var leap = startEnd({ id: 'd4', name: 'Leap day', category: 'Other', expires: '2028-02-29', cycle: 'none' });
  t.eq('a leap day start', leap.start, '20280229');
  t.eq('rolls into March', leap.end, '20280301');

  var everyEventEndsLater = blocks.every(function (block) {
    return Number(valueOf(block, 'DTEND')) > Number(valueOf(block, 'DTSTART'));
  });
  t.eq('no event ends before or on the day it starts', everyEventEndsLater, true);

  var repeating = startEnd({ id: 'd5', name: 'Repeating', category: 'Other', expires: '2025-09-11', cycle: 'annual' });
  t.eq('a lapsed repeating item starts at its next occurrence', repeating.start, '20260911');
  t.eq('and carries a yearly rule', valueOf(repeating.block, 'RRULE'), 'FREQ=YEARLY');

  var quarterly = startEnd({ id: 'd6', name: 'Quarterly', category: 'Other', expires: '2026-10-01', cycle: 'quarterly' });
  t.eq('a quarterly rule repeats every three months',
    valueOf(quarterly.block, 'RRULE'), 'FREQ=MONTHLY;INTERVAL=3');
  t.eq('a one off event carries no rule', valueOf(plain.block, 'RRULE'), null);

  /* ------------------------------------------------------------------ */
  t.suite('Calendar file, folding and escaping');

  var longest = 0;
  lines.forEach(function (line) { longest = Math.max(longest, octets(line)); });
  t.check('no line exceeds 75 octets', longest <= 75, 'longest line is ' + longest + ' octets');

  var everyLineIsAProperty = logical.every(function (line) {
    return /^[A-Za-z][A-Za-z0-9-]*[;:]/.test(line);
  });
  t.eq('unfolding produces whole properties again', everyLineIsAProperty, true);

  var awkward = {
    id: 'x1',
    name: 'Insurance, policy 55;66 \\ renewal',
    category: 'Insurance',
    expires: '2026-11-15',
    cycle: 'annual',
    cost: 6240,
    owner: 'Example Insurance',
    url: 'https://example.com/policy?a=1,2&b=3',
    notes: 'first line\nsecond line'
  };
  var awkwardIcs = Model.toIcs([awkward], TODAY);
  var awkwardBlock = eventFor(awkwardIcs, 'x1');
  var summaryValue = valueOf(awkwardBlock, 'SUMMARY');
  var descriptionValue = valueOf(awkwardBlock, 'DESCRIPTION');

  t.eq('a comma is escaped', summaryValue.indexOf('policy 55') !== -1 &&
    summaryValue.indexOf('Insurance\\,') !== -1, true);
  t.eq('a semicolon is escaped', summaryValue.indexOf('55\\;66') !== -1, true);
  t.eq('a backslash is escaped', summaryValue.indexOf('\\\\') !== -1, true);
  t.eq('the summary reads back exactly',
    summaryValue, 'Renew: Insurance\\, policy 55\\;66 \\\\ renewal');
  t.eq('a newline becomes the two character escape',
    descriptionValue.indexOf('first line\\nsecond line') !== -1, true);
  t.eq('no raw newline survives inside a value',
    /[\r\n]/.test(descriptionValue), false);
  t.eq('a URL keeps its commas, being a URI and not text',
    valueOf(awkwardBlock, 'URL'), 'https://example.com/policy?a=1,2&b=3');

  /* A supplier name with accented characters and one four octet character,
     long enough to force several folds. Character counting would let these
     lines run past 75 octets. */
  var wide = {
    id: 'x2',
    name: 'Sertifikaat vir sekuriteitsdienste, Böhmer en Söhne, Pretoria-Oos, 𝄞 hernuwing',
    category: 'Certificates and licences',
    expires: '2026-11-20',
    cycle: 'annual',
    cost: 0,
    owner: 'Böhmer en Söhne Sekuriteit, Pretoria-Oos',
    url: '',
    notes: 'Verlengingsdatum moet minstens ses weke voor die vervaldatum bevestig word'
  };
  var wideIcs = Model.toIcs([wide], TODAY);
  var wideLongest = 0;
  physicalLines(wideIcs).forEach(function (line) {
    wideLongest = Math.max(wideLongest, octets(line));
  });
  t.check('accented and four octet characters still fold inside 75 octets',
    wideLongest <= 75, 'longest line is ' + wideLongest + ' octets');
  t.ok('the value was long enough to actually fold',
    physicalLines(wideIcs).some(function (line) { return line.indexOf(' ') === 0; }));

  var wideBlock = eventFor(wideIcs, 'x2');
  t.eq('an accented name survives the fold intact',
    valueOf(wideBlock, 'SUMMARY'),
    'Renew: Sertifikaat vir sekuriteitsdienste\\, Böhmer en Söhne\\, Pretoria-Oos\\, 𝄞 hernuwing');
  t.eq('no fold lands inside a surrogate pair',
    physicalLines(wideIcs).some(function (line) {
      var last = line.charCodeAt(line.length - 1);
      var first = line.charCodeAt(0);
      return (last >= 0xd800 && last <= 0xdbff) || (first >= 0xdc00 && first <= 0xdfff);
    }), false);

  t.eq('a short line is left alone', Model.fold('SUMMARY:short'), 'SUMMARY:short');
  t.eq('a 75 octet line is left alone',
    Model.fold(new Array(76).join('a')).indexOf('\r\n'), -1);
  t.eq('a 76 octet line folds once',
    Model.fold(new Array(77).join('a')).split('\r\n').length, 2);
  t.eq('the continuation carries the leading space',
    Model.fold(new Array(77).join('a')).split('\r\n')[1], ' a');

  /* ------------------------------------------------------------------ */
  t.suite('CSV, reading the file');

  var basic = Csv.parse('a,b,c\n1,2,3\n');
  t.eq('rows are split', basic.rows.length, 2);
  t.eq('cells are split', basic.rows[1].cells, ['1', '2', '3']);

  var quoted = Csv.parse('name,notes\n"Smith, John","said ""hello"" twice"\n');
  t.eq('a quoted comma stays in the field', quoted.rows[1].cells[0], 'Smith, John');
  t.eq('a doubled quote becomes one quote', quoted.rows[1].cells[1], 'said "hello" twice');

  var multiline = Csv.parse('name,notes\nFirst,"line one\nline two"\nSecond,plain\n');
  t.eq('a newline inside quotes does not end the row', multiline.rows.length, 3);
  t.eq('the newline is kept', multiline.rows[1].cells[1], 'line one\nline two');
  t.eq('line numbers survive an embedded newline', multiline.rows[2].line, 4);

  t.eq('semicolons are detected as the delimiter',
    Csv.parse('a;b;c\n1;2;3\n').rows[1].cells, ['1', '2', '3']);
  t.eq('tabs are detected as the delimiter',
    Csv.parse('a\tb\tc\n1\t2\t3\n').rows[1].cells, ['1', '2', '3']);
  t.eq('blank lines are dropped', Csv.parse('a,b\n\n1,2\n\n').rows.length, 2);
  t.eq('a byte order mark is stripped',
    Csv.mapColumns(Csv.parse('﻿Name,Expires\n').rows[0].cells).name, 0);
  t.eq('carriage returns are handled', Csv.parse('a,b\r\n1,2\r\n').rows[1].cells, ['1', '2']);

  /* ------------------------------------------------------------------ */
  t.suite('CSV, header names');

  function columnsFor(header) {
    return Csv.mapColumns(Csv.parse(header + '\n').rows[0].cells);
  }
  t.eq('plain headers', columnsFor('name,expires').expires, 1);
  t.eq('spaces and case are ignored', columnsFor('Item Name,Expiry Date').name, 0);
  t.eq('underscores are ignored', columnsFor('name,expiry_date').expires, 1);
  t.eq('common synonyms are accepted', columnsFor('Title,Renewal Date,Provider').owner, 2);
  t.eq('a column nobody named is undefined', columnsFor('name,expires').cost, undefined);

  /* ------------------------------------------------------------------ */
  t.suite('CSV, per field validation');

  t.eq('an ISO date', Csv.readDate('2026-09-11').value, '2026-09-11');
  t.eq('a day first date with slashes', Csv.readDate('11/09/2026').value, '2026-09-11');
  t.eq('a day first date with dashes', Csv.readDate('11-09-2026').value, '2026-09-11');
  t.eq('a day first date with dots', Csv.readDate('11.09.2026').value, '2026-09-11');
  t.eq('a year first date with slashes', Csv.readDate('2026/09/11').value, '2026-09-11');
  t.eq('a single digit day and month', Csv.readDate('1/9/2026').value, '2026-09-01');
  t.eq('a leap day is accepted', Csv.readDate('2028-02-29').value, '2028-02-29');
  t.ok('a leap day in a common year is refused', Csv.readDate('2027-02-29').error);
  t.ok('the 30th of February is refused', Csv.readDate('2026-02-30').error);
  t.ok('a thirteenth month is refused', Csv.readDate('2026-13-01').error);
  t.ok('words are refused', Csv.readDate('next tuesday').error);
  t.ok('an empty date is refused', Csv.readDate('').error);

  t.eq('a plain number', Csv.readCost('624').value, 624);
  t.eq('thousands separators are removed', Csv.readCost('15,414.00').value, 15414);
  t.eq('a currency symbol is ignored', Csv.readCost('R 1 200').value, 1200);
  t.eq('a comma decimal is understood', Csv.readCost('1,50').value, 1.5);
  t.eq('an empty cost is zero', Csv.readCost('').value, 0);
  t.ok('a word is refused', Csv.readCost('free').error);
  t.ok('a negative cost is refused', Csv.readCost('-40').error);

  t.eq('a cycle key', Csv.readCycle('annual').value, 'annual');
  t.eq('a cycle in plain English', Csv.readCycle('every year').value, 'annual');
  t.eq('yearly', Csv.readCycle('Yearly').value, 'annual');
  t.eq('every 3 months', Csv.readCycle('every 3 months').value, 'quarterly');
  t.eq('six monthly', Csv.readCycle('6 months').value, 'halfYear');
  t.eq('ten years', Csv.readCycle('10 years').value, 'tenYears');
  t.eq('an empty cycle means it does not repeat', Csv.readCycle('').value, 'none');
  t.ok('an unknown cycle is refused', Csv.readCycle('fortnightly').error);
  t.match('and the refusal names what is accepted',
    Csv.readCycle('fortnightly').error, /monthly/);

  /* ------------------------------------------------------------------ */
  t.suite('CSV, importing a whole file');

  var HEADER = 'Name,Category,Expiry Date,Renews,Cost,Provider,Link,Notes\n';

  var good = Csv.review(HEADER +
    'Passport,Identity documents,2029-11-02,10 years,600,Home Affairs,,six months validity\n' +
    '"Car insurance, policy 88214",Insurance,01/10/2026,annually,"15,414.00",Example Insurance,https://example.com,review\n', []);

  t.eq('the file is usable', good.ok, true);
  t.eq('both rows are added', good.added.length, 2);
  t.eq('a quoted name keeps its comma', good.added[1].name, 'Car insurance, policy 88214');
  t.eq('a day first date is converted', good.added[1].expires, '2026-10-01');
  t.eq('the cycle word is converted', good.added[0].cycle, 'tenYears');
  t.eq('the cost is a number', good.added[1].cost, 15414);
  t.eq('a link is kept', good.added[1].url, 'https://example.com');
  t.eq('a missing category becomes Other',
    Csv.review('name,expires\nThing,2026-10-01\n', []).added[0].category, 'Other');
  t.eq('a link that is not a link is dropped',
    Csv.review('name,expires,link\nThing,2026-10-01,ask Sipho\n', []).added[0].url, '');

  /* The acceptance case: two duplicate rows and one malformed row. */
  var existing = [
    { id: 's15', name: 'Passport', expires: '2029-11-02' }
  ];
  var mixed = Csv.review(HEADER +
    'TV licence,Property,2027-03-31,annual,265,SABC,,\n' +
    'Passport,Identity documents,2029-11-02,10 years,600,Home Affairs,,already tracked\n' +
    'Fire extinguisher service,Property,2026-12-01,annual,450,,,office lease\n' +
    'Fire Extinguisher Service,Property,2026-12-01,annual,450,,,typed twice\n' +
    'Broken row,Other,2026-02-30,annual,0,,,not a real date\n', existing);

  t.eq('the unique rows are added', mixed.added.length, 2);
  t.eq('the first unique row is right', mixed.added[0].name, 'TV licence');
  t.eq('the second unique row is right', mixed.added[1].name, 'Fire extinguisher service');
  t.eq('two duplicates are held back', mixed.duplicates.length, 2);
  t.eq('a duplicate of an existing item is named',
    mixed.duplicates[0].reason, 'already on the radar');
  t.eq('a duplicate is matched regardless of case',
    mixed.duplicates[1].label, 'Fire Extinguisher Service');
  t.match('a duplicate inside the file points at the earlier line',
    mixed.duplicates[1].reason, /already in this file, at line 4/);
  t.eq('one row is rejected', mixed.rejected.length, 1);
  t.eq('the rejection points at the right line', mixed.rejected[0].line, 6);
  t.match('the rejection says why', mixed.rejected[0].reason, /not a real date/);
  t.eq('the rejection names the row', mixed.rejected[0].label, 'Broken row');

  var noName = Csv.review('name,expires\n,2026-10-01\n', []);
  t.eq('a row with no name is rejected', noName.rejected.length, 1);
  t.eq('and says so', noName.rejected[0].reason, 'no name');

  var ragged = Csv.review('name,expires\nThing,2026-10-01,extra,more\n', []);
  t.eq('a row with too many values is rejected', ragged.rejected.length, 1);
  t.match('and counts them', ragged.rejected[0].reason, /4 values where the header has 2/);

  var shortRow = Csv.review('name,expires,notes\nThing,2026-10-01\n', []);
  t.eq('a row with trailing columns left off is fine', shortRow.added.length, 1);

  var noHeader = Csv.review('Passport,2029-11-02\nTV licence,2027-03-31\n', []);
  t.eq('a file with no usable header is refused whole', noHeader.ok, false);
  t.match('and says which columns are missing', noHeader.error, /name and expires/);

  var partialHeader = Csv.review('name,cost\nThing,100\n', []);
  t.eq('a header with no date column is refused whole', partialHeader.ok, false);
  t.match('and names the one that is missing', partialHeader.error, /Missing: expires/);

  t.eq('an empty file is refused', Csv.review('', []).ok, false);
  t.match('an unclosed quote is refused', Csv.review('name,expires\n"Thing,2026-10-01\n', []).error,
    /quotation mark/);

  t.eq('nothing is imported twice in one pass',
    Csv.review(HEADER + 'A,Other,2026-10-01,none,0,,,\nA,Other,2026-10-01,none,0,,,\n', []).added.length, 1);
  t.eq('the same name on a different date is not a duplicate',
    Csv.review(HEADER + 'A,Other,2026-10-01,none,0,,,\nA,Other,2027-10-01,none,0,,,\n', []).added.length, 2);

  /* ------------------------------------------------------------------ */
  t.suite('Today, around midnight');

  /* Built from local parts, so these hold in whatever zone the tests run. */
  t.eq('one minute past midnight is the new day',
    Model.todayIso(new Date(2026, 11, 24, 0, 1)), '2026-12-24');
  t.eq('one minute to midnight is still the old day',
    Model.todayIso(new Date(2026, 11, 23, 23, 59)), '2026-12-23');
  t.eq('the first minute of a year', Model.todayIso(new Date(2027, 0, 1, 0, 0)), '2027-01-01');

  /* Node can change its zone while it runs. A browser cannot, so these are
     only counted in the terminal. */
  if (typeof process !== 'undefined' && process.env) {
    var zoneBefore = process.env.TZ;
    var inZone = function (zone, instant) {
      process.env.TZ = zone;
      return Model.todayIso(new Date(instant));
    };
    t.eq('Johannesburg, 23:59 on the 23rd',
      inZone('Africa/Johannesburg', '2026-12-23T21:59:00Z'), '2026-12-23');
    t.eq('Johannesburg, 00:01 on the 24th, while UTC still says the 23rd',
      inZone('Africa/Johannesburg', '2026-12-23T22:01:00Z'), '2026-12-24');
    t.eq('Johannesburg, 01:59 on the 24th, the last minutes UTC lags',
      inZone('Africa/Johannesburg', '2026-12-23T23:59:00Z'), '2026-12-24');
    t.eq('New York, evening of the 23rd, while UTC says the 24th',
      inZone('America/New_York', '2026-12-24T02:00:00Z'), '2026-12-23');
    ['Africa/Johannesburg', 'America/New_York', 'Pacific/Auckland', 'Africa/Cairo'].forEach(function (zone) {
      process.env.TZ = zone;
      var wrong = 0;
      for (var n = 0; n < 800; n += 1) {
        if (Model.daysUntil(Model.addDays('2026-01-01', n), '2026-01-01') !== n) wrong += 1;
      }
      t.eq('800 days in a row count correctly in ' + zone, wrong, 0);
    });
    if (zoneBefore === undefined) delete process.env.TZ; else process.env.TZ = zoneBefore;
  }

  /* ------------------------------------------------------------------ */
  t.suite('Renewing at the end of a month');

  t.eq('a monthly item from the 31st is not worn down by February',
    Model.nextAfter('2026-01-31', 'monthly', '2026-03-05'), '2026-03-31');
  t.eq('thirty four years of missed months still lands ahead',
    Model.nextAfter('1992-01-15', 'monthly', TODAY), '2026-09-15');
  t.eq('annual from a leap day finds the next leap day',
    Model.nextAfter('2024-02-29', 'annual', '2028-01-10'), '2028-02-29');

  var debit = { id: 'm', name: 'Debit', expires: '2027-01-31', cycle: 'monthly' };
  var february = Model.renew(debit, '2027-01-30');
  t.eq('31 January renews to 28 February', february.expires, '2027-02-28');
  t.eq('and remembers the 31st', february.anchorDay, 31);
  var march = Model.renew(february, '2027-02-20');
  t.eq('28 February renews back to 31 March', march.expires, '2027-03-31');
  t.eq('and has nothing left to remember', march.anchorDay, 0);
  t.eq('the item passed in is not changed', debit.expires, '2027-01-31');
  t.eq('a remembered day is ignored once the date has been edited',
    Model.renew({ expires: '2027-02-14', cycle: 'monthly', anchorDay: 31 }, '2027-02-01').expires,
    '2027-03-14');
  t.eq('renewing early moves one cycle on',
    Model.renewedTo({ expires: '2026-09-11', cycle: 'annual' }, TODAY), '2027-09-11');
  t.eq('renewing late moves to the first date still ahead',
    Model.renewedTo({ expires: '2024-09-11', cycle: 'annual' }, TODAY), '2026-09-11');
  t.eq('something that does not repeat stays put',
    Model.renewedTo({ expires: '2026-09-11', cycle: 'none' }, TODAY), '2026-09-11');
  t.eq('a cycle named after a built in is not a cycle',
    Model.nextAfter('2020-01-01', 'constructor', TODAY), '2020-01-01');

  /* ------------------------------------------------------------------ */
  t.suite('Countdown wording');

  t.eq('today', Model.countdown(0).text, 'today');
  t.eq('tomorrow', Model.countdown(1).text, 'tomorrow');
  t.eq('45 days is 45 days, not 1 months', Model.countdown(45).text, 'in 45 days');
  t.eq('90 days is still counted in days', Model.countdown(90).text, 'in 90 days');
  t.eq('91 days becomes 3 months', Model.countdown(91).text, 'in 3 months');
  t.eq('1045 days becomes 2.9 years', Model.countdown(1045).text, 'in 2.9 years');
  t.eq('one day late', Model.countdown(-1).text, '1 day late');
  t.eq('22 days late', Model.countdown(-22).text, '22 days late');

  /* ------------------------------------------------------------------ */
  t.suite('Money in cents');

  t.eq('ten cents and twenty cents a year make thirty',
    Model.summary([
      { id: 'a', name: 'a', expires: '2026-10-01', cycle: 'annual', cost: 0.1 },
      { id: 'b', name: 'b', expires: '2026-10-01', cycle: 'annual', cost: 0.2 }
    ], TODAY).yearlyCents, 30);
  t.eq('R389.50 a month is R4 674 a year',
    Model.rand(Model.toCents(389.5) * 12), 'R4\u00a0674');
  t.eq('cents show when there are any', Model.rand(1541450), 'R15\u00a0414.50');
  t.eq('five cents keeps its nought', Model.rand(5), 'R0.05');
  t.eq('a million', Model.rand(100000000), 'R1\u00a0000\u00a0000');
  t.eq('nonsense is nothing', Model.toCents('abc'), 0);

  /* ------------------------------------------------------------------ */
  t.suite('The next twelve months');

  /* From 3 September 2026 to 3 September 2027 is 365 days. */
  var view = Model.horizon(SET, TODAY);
  t.eq('it spans a year', view.span, 365);
  t.eq('it ends on the same day next year', view.to, '2027-09-03');
  t.eq('the lapsed item is in the late bay', view.late.length, 1);
  t.eq('five items sit on the strip', view.marks.length, 5);
  t.eq('one lies beyond it', view.beyond.length, 1);
  t.eq('no item is lost or counted twice',
    view.late.length + view.marks.length + view.beyond.length, SET.length);
  t.eq('today is at the very start', view.marks[0].at, 0);
  t.eq('seven days on is 7/365 along', view.marks[2].at, 7 / 365);
  t.eq('September to September touches 13 calendar months', view.months.length, 13);
  t.eq('the months join up with no gap', view.months.every(function (month, index) {
    return index === 0 ? month.from === 0 : month.from === view.months[index - 1].to;
  }), true);
  t.eq('and reach the end', view.months[12].to, 1);
  /* September: 120 today and 624 on the 10th. The monthly R100 starts on 1
     October and runs to 1 September, twelve times. December adds 450. */
  t.eq('September 2026 costs R744', view.months[0].cents, 74400);
  t.eq('October 2026 costs R100', view.months[1].cents, 10000);
  t.eq('December 2026 costs R550', view.months[3].cents, 55000);
  t.eq('the year on the strip adds up',
    view.months.reduce(function (sum, month) { return sum + month.cents; }, 0),
    (120 + 624 + 1200 + 450) * 100);
  t.eq('starting on the first gives twelve months',
    Model.horizon([], '2027-01-01').months.length, 12);
  t.eq('an empty radar still draws', Model.horizon([], TODAY).marks.length, 0);

  /* ------------------------------------------------------------------ */
  t.suite('Calendar file, hostile and awkward input');

  function ruleFor(expires, cycle, anchorDay) {
    var item = { id: 'q', name: 'Q', expires: expires, cycle: cycle, anchorDay: anchorDay };
    return valueOf(eventFor(Model.toIcs([item], TODAY), 'q'), 'RRULE');
  }
  t.eq('monthly on the 31st takes the last day of short months',
    ruleFor('2026-10-31', 'monthly'), 'FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1');
  t.eq('quarterly on the 30th does too',
    ruleFor('2026-11-30', 'quarterly'), 'FREQ=MONTHLY;INTERVAL=3;BYMONTHDAY=28,29,30;BYSETPOS=-1');
  t.eq('a date parked on 28 February goes back to the 31st',
    ruleFor('2027-02-28', 'monthly', 31), 'FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1');
  t.eq('yearly on a leap day falls back to the 28th',
    ruleFor('2028-02-29', 'annual'), 'FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1');
  t.eq('yearly on 31 August needs nothing special', ruleFor('2027-08-31', 'annual'), 'FREQ=YEARLY');
  t.eq('monthly on the 28th needs nothing special', ruleFor('2026-10-28', 'monthly'), 'FREQ=MONTHLY');
  t.eq('a cycle named after a built in writes no rule', ruleFor('2026-10-28', 'toString'), null);

  var hostile = Model.toIcs([{
    id: 'h1\r\nATTACH:file', name: 'Two\rlines\u0007', category: 'Other',
    expires: '2026-10-01', cycle: 'none', url: 'https://example.com/\r\nATTENDEE:x', notes: ''
  }], TODAY);
  t.eq('an id cannot start a new line', /^ATTACH/m.test(hostile), false);
  t.eq('a link cannot start a new line', /^ATTENDEE/m.test(hostile), false);
  t.eq('no bare carriage return gets through', /\r(?!\n)/.test(hostile), false);
  t.eq('no control character gets through',
    /[\u0000-\u0009\u000b\u000c\u000e-\u001f]/.test(hostile), false);
  t.eq('a script link is left out',
    Model.toIcs([{ id: 'h2', name: 'x', expires: '2026-10-01', cycle: 'none', url: 'javascript:alert(1)' }],
      TODAY).indexOf('javascript'), -1);
  t.eq('a file with nobody to invite declares no method', ICS.indexOf('METHOD:'), -1);
  t.match('a lapsed repeating item says so in its description',
    valueOf(repeating.block, 'DESCRIPTION'), /was not marked as renewed/);
  t.eq('every alarm has an action, a trigger and a description',
    ICS.split('BEGIN:VALARM').slice(1).every(function (part) {
      var alarm = part.split('END:VALARM')[0];
      return /\r\nTRIGGER:/.test(alarm) && /\r\nACTION:DISPLAY\r\n/.test(alarm) &&
        /\r\nDESCRIPTION:./.test(alarm);
    }), true);

  /* ------------------------------------------------------------------ */
  t.suite('CSV, which way round the dates are');

  var ASK = { dateOrder: 'ask' };
  function dated() {
    return 'name,expires\n' + Array.prototype.map.call(arguments, function (value, index) {
      return 'Row ' + (index + 1) + ',' + value + '\n';
    }).join('');
  }

  var unsure = Csv.review(dated('2026-12-01', '04/05/2026', '06/07/2026'), [], ASK);
  t.eq('04/05/2026 on its own is a question', unsure.needsOrder, true);
  t.eq('nothing is added until it is answered', unsure.added.length, 0);
  t.eq('both unclear rows are counted', unsure.order.unclear.length, 2);
  t.eq('the first one is named by line', unsure.order.unclear[0].line, 3);

  var asDay = Csv.review(dated('04/05/2026'), [], { dateOrder: 'dmy' });
  var asMonth = Csv.review(dated('04/05/2026'), [], { dateOrder: 'mdy' });
  t.eq('answered day first', asDay.added[0].expires, '2026-05-04');
  t.eq('answered month first', asMonth.added[0].expires, '2026-04-05');

  var settledDay = Csv.review(dated('04/05/2026', '15/11/2026'), [], ASK);
  t.eq('a 15th settles it as day first', settledDay.added[0].expires, '2026-05-04');
  t.eq('and the row that settled it is reported', settledDay.order.dayFirst.value, '15/11/2026');
  var settledMonth = Csv.review(dated('04/05/2026', '11/15/2026'), [], ASK);
  t.eq('an 11/15 settles it as month first', settledMonth.added[0].expires, '2026-04-05');
  t.eq('and that row is read too', settledMonth.added[1].expires, '2026-11-15');

  t.eq('a file that argues with itself is a question',
    Csv.review(dated('04/05/2026', '15/11/2026', '11/15/2026'), [], ASK).needsOrder, true);
  t.eq('05/05/2026 reads the same both ways, so no question',
    Csv.review(dated('05/05/2026'), [], ASK).added[0].expires, '2026-05-05');
  t.eq('ISO dates never raise the question',
    Csv.review(dated('2026-05-04'), [], ASK).needsOrder, false);
  t.eq('dots and dashes are asked about too',
    Csv.review(dated('04.05.2026', '04-05-2026'), [], ASK).order.unclear.length, 2);
  t.eq('without the option nothing has changed',
    Csv.review(dated('04/05/2026'), []).added[0].expires, '2026-05-04');
  t.match('a refusal says the date was read month first',
    Csv.review(dated('15/11/2026'), [], { dateOrder: 'mdy' }).rejected[0].reason, /month first/);

  /* ------------------------------------------------------------------ */
  t.suite('CSV, costs that could mislead');

  t.eq('a dot for thousands and a comma for cents', Csv.readCost('1.234,56').value, 1234.56);
  t.eq('a space for thousands and a comma for cents', Csv.readCost('R 15 414,50').value, 15414.5);
  t.eq('a currency code', Csv.readCost('ZAR 624').value, 624);
  t.eq('a currency sign after the number', Csv.readCost('624.00 R').value, 624);
  t.ok('digits are not picked out of a sentence', Csv.readCost('2 x 450').error);
  t.ok('an accounting negative is not read as positive', Csv.readCost('(500)').error);
  t.match('1.234 is not guessed at', Csv.readCost('1.234').error, /two ways/);
  t.ok('a minus after the currency is still negative', Csv.readCost('R-40').error);

  /* ------------------------------------------------------------------ */
  t.suite('CSV, odd files');

  t.eq('a sep= line names the separator',
    Csv.review('sep=;\nname;expires\nA;2026-10-01\n', []).added.length, 1);
  t.eq('and line numbers still match the file',
    Csv.review('sep=;\nname;expires\nA;nope\n', []).rejected[0].line, 3);
  t.eq('old line endings with no line feed', Csv.parse('a,b\r1,2\r').rows.length, 2);
  t.eq('empty cells past the header are not extra values',
    Csv.review('name,expires\nA,2026-10-01,,\n', []).added.length, 1);
  t.ok('a cycle named after a built in is refused', Csv.readCycle('constructor').error);
  var longFile = 'name,expires\n' + new Array(100).join('n') + ',2026-10-01\n';
  t.eq('a name too long to keep whole is still seen as a duplicate next time',
    Csv.review(longFile, Csv.review(longFile, []).added).duplicates.length, 1);

  /* ------------------------------------------------------------------ */
  t.suite('CSV, writing a file');

  var risky = [
    { name: '=HYPERLINK("http://example.com","x")', category: '+Other', expires: '2026-10-01',
      cycle: 'halfYear', cost: 1200.5, owner: '@home', url: 'https://example.com/a', notes: '-20 excess' },
    { name: 'Böhmer, "the" bakery', category: 'Other', expires: '2026-11-15',
      cycle: 'none', cost: 0, owner: "' =1+1", url: '', notes: 'cover;=1+1' }
  ];
  var written = Csv.toCsv(risky, Model.CYCLES);
  var cells = Csv.parse(written).rows;
  t.eq('it starts with a byte order mark', written.charCodeAt(0), 0xfeff);
  t.eq('rows end with CRLF', /[^\r]\n/.test(written), false);
  t.eq('equals, plus, at and minus are all made text',
    [0, 1, 5, 7].every(function (index) { return cells[1].cells[index].charAt(0) === "'"; }), true);
  t.eq('a formula hiding after a space is caught', Csv.guard(' =1+1'), "' =1+1");
  t.eq('a formula behind an apostrophe is caught', Csv.guard("'=1+1"), "''=1+1");
  t.eq('a full width equals sign is caught', Csv.guard('\uff1d1+1'), "'\uff1d1+1");
  t.eq('one after a semicolon is caught', Csv.guard('cover;=1+1'), "cover;'=1+1");
  t.eq('ordinary text is left alone', Csv.guard('Car insurance, 2 cars'), 'Car insurance, 2 cars');
  t.eq('the cost has two decimals and no sign', cells[1].cells[4], '1200.50');
  t.eq('no cost is an empty cell', cells[2].cells[4], '');
  t.eq('the cycle is written in words', cells[1].cells[3], 'Every 6 months');

  var back = Csv.review(written, [], ASK);
  t.eq('the file can be read back', back.added.length, 2);
  t.eq('and every field survives the trip', back.added, risky);
  t.eq('importing it over itself adds nothing',
    Csv.review(written, risky, ASK).duplicates.length, 2);

  /* ------------------------------------------------------------------ */
  t.suite('Saved data, cleaning');

  var OK = { id: 'a1', name: 'Fine', expires: '2026-10-01' };
  function cleaned(extra) { return Store.clean(Object.assign({}, OK, extra)); }

  t.eq('a good item is kept', cleaned({}).name, 'Fine');
  t.eq('30 February is dropped', cleaned({ expires: '2026-02-30' }), null);
  t.eq('a thirteenth month is dropped', cleaned({ expires: '2026-13-01' }), null);
  t.eq('an id carrying markup is replaced',
    /^[A-Za-z0-9_-]+$/.test(cleaned({ id: '"><img src=x onerror=alert(1)>' }).id), true);
  t.eq('a script link is dropped', cleaned({ url: 'javascript:alert(1)' }).url, '');
  t.eq('a web link is kept', cleaned({ url: 'https://example.com/a?b=1' }).url, 'https://example.com/a?b=1');
  t.eq('a line break in a name becomes a space', cleaned({ name: 'Two\r\nlines' }).name, 'Two lines');
  t.eq('an infinite cost is dropped', cleaned({ cost: Infinity }).cost, 0);
  t.eq('a cost is held to the cent', cleaned({ cost: 10.006 }).cost, 10.01);
  var twins = Store.migrate({ items: [OK, OK] }).items;
  t.eq('two items with one id are told apart', twins.length === 2 && twins[0].id !== twins[1].id, true);
  t.eq('a file of the wrong shape is an empty radar', Store.migrate({ items: 42 }).items.length, 0);

  /* ------------------------------------------------------------------ */
  t.suite('Saved data, storage that is full or blocked');

  function backend(start, isFull) {
    var data = start || {};
    return {
      data: data,
      getItem: function (key) { return key in data ? data[key] : null; },
      setItem: function (key, value) {
        if (isFull) {
          var error = new Error('no room');
          error.name = 'QuotaExceededError';
          throw error;
        }
        data[key] = value;
      },
      removeItem: function (key) { delete data[key]; }
    };
  }
  function storeOn(place) { return Store.open(function () { return place; }); }
  function holding(text) { var data = {}; data[Store.KEY] = text; return data; }
  var ONE = { version: 1, items: [OK] };

  var healthy = storeOn(backend());
  t.eq('a save works', healthy.save(ONE), true);
  t.eq('and reads back', healthy.load().items[0].name, 'Fine');
  t.eq('with no problem to report', healthy.problem(), '');

  var full = storeOn(backend(holding(JSON.stringify(ONE)), true));
  t.eq('a full browser still shows what it holds', full.load().items.length, 1);
  t.eq('and says it is full', full.problem(), 'full');
  t.eq('a save that fails says so', full.save(ONE), false);

  var blocked = Store.open(function () { throw new Error('SecurityError'); });
  t.eq('blocked storage gives an empty radar, not a crash', blocked.load().items.length, 0);
  t.eq('and says it is blocked', blocked.problem(), 'blocked');
  t.eq('saving to it fails quietly', blocked.save(ONE), false);
  t.eq('clearing it fails quietly', blocked.clear(), false);

  var broken = backend(holding('{ not json'));
  var brokenStore = storeOn(broken);
  t.eq('unreadable data gives an empty radar', brokenStore.load().items.length, 0);
  brokenStore.save(ONE);
  t.eq('but the original text is kept to one side', broken.data[Store.ASIDE], '{ not json');
  t.eq('and that is reported', brokenStore.setAside(), 1);

  var partly = backend(holding(JSON.stringify({ items: [OK, { name: 'no date' }] })));
  var partlyStore = storeOn(partly);
  t.eq('good rows survive a bad neighbour', partlyStore.load().items.length, 1);
  t.eq('and the bad one is counted', partlyStore.setAside(), 1);
  partlyStore.clear();
  t.eq('clearing leaves nothing behind', Object.keys(partly.data).length, 0);

  /* ------------------------------------------------------------------ */
  t.suite('The sample');

  var sample = Store.migrate(Model.freshSample(SampleData, '2027-01-03'));
  t.eq('every sample item is usable', sample.items.length, SampleData.items.length);
  t.eq('one has expired', Model.summary(sample.items, '2027-01-03').expired.length, 1);
  t.eq('one falls inside a week', Model.summary(sample.items, '2027-01-03').within7.length, 1);
};

if (typeof module !== 'undefined' && module.exports) { module.exports = TestCases; }
