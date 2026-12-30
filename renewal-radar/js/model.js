/* model.js
   Dates, urgency bands, renewal cycles and calendar export.
   No DOM in here, which is what makes it testable from Node. */

const Model = (function () {
  const DAY_MS = 86400000;

  const CATEGORIES = [
    'Vehicle', 'Identity documents', 'Insurance', 'Domains and hosting',
    'Certificates and licences', 'Professional', 'Property', 'Warranty',
    'Subscriptions', 'Health', 'Other'
  ];

  /* label, and how many months to add */
  const CYCLES = {
    none:      { label: 'Does not repeat', months: 0 },
    monthly:   { label: 'Every month',     months: 1 },
    quarterly: { label: 'Every 3 months',  months: 3 },
    halfYear:  { label: 'Every 6 months',  months: 6 },
    annual:    { label: 'Every year',      months: 12 },
    twoYears:  { label: 'Every 2 years',   months: 24 },
    fiveYears: { label: 'Every 5 years',   months: 60 },
    tenYears:  { label: 'Every 10 years',  months: 120 }
  };

  /* Ordered most urgent first. `within` is the upper bound in days. */
  const BANDS = [
    { key: 'expired',  label: 'Expired',        within: -1 },
    { key: 'critical', label: 'Within 7 days',  within: 7 },
    { key: 'soon',     label: 'Within 30 days', within: 30 },
    { key: 'watch',    label: 'Within 90 days', within: 90 },
    { key: 'ok',       label: 'Further out',    within: Infinity }
  ];

  /* Alarm offsets written into the calendar file. */
  const REMINDER_DAYS = [90, 30, 7];

  /* Days out that trigger an email, and the repeat interval once overdue.
     notifier/remind.py holds the same two constants. */
  const LEAD_TIMES = [90, 30, 7, 1, 0];
  const OVERDUE_EVERY = 7;

  /* The sample was written for 3 September 2026. Every date moves by the same
     number of days, so the demo shows the same spread whenever it is opened. */
  const SAMPLE_WRITTEN = '2026-09-03';
  function freshSample(sample, today) {
    const shift = daysUntil(today, SAMPLE_WRITTEN);
    const copy = JSON.parse(JSON.stringify(sample));
    copy.items.forEach(function (item) { item.expires = addDays(item.expires, shift); });
    return copy;
  }

  function pad(value) { return String(value).padStart(2, '0'); }

  function iso(year, month, day) {
    return String(year).padStart(4, '0') + '-' + pad(month) + '-' + pad(day);
  }

  function parts(text) {
    const bits = String(text).split('-');
    return { year: Number(bits[0]), month: Number(bits[1]), day: Number(bits[2]) };
  }

  function daysInMonth(year, month) {
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
  }

  /* The calendar day on the wall, from the local clock. Not toISOString, which
     converts to UTC first: at one in the morning in Johannesburg that still
     says yesterday. */
  function todayIso(now) {
    const clock = now || new Date();
    return iso(clock.getFullYear(), clock.getMonth() + 1, clock.getDate());
  }

  /* From here on a date is only a year, a month and a day. Counting them on
     the UTC scale keeps clock changes out of it, because no day there is 23 or
     25 hours long. */
  function dayNumber(text) {
    const p = parts(text);
    return Date.UTC(p.year, p.month - 1, p.day) / DAY_MS;
  }

  function daysUntil(text, from) {
    return dayNumber(text) - dayNumber(from || todayIso());
  }

  function addDays(text, days) {
    const date = new Date((dayNumber(text) + days) * DAY_MS);
    return iso(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
  }

  /* Adding months has to clamp: 31 January plus one month is 28 February,
     not the 3rd of March, which is what naive date arithmetic produces.
     `day` is the day of the month to aim for when it is not the one in the
     date, so a debit on the 31st can find its way back after February. */
  function addMonths(text, months, day) {
    if (!months) return text;
    const p = parts(text);
    const index = p.year * 12 + (p.month - 1) + months;
    const year = Math.floor(index / 12);
    const month = index - year * 12 + 1;
    return iso(year, month, Math.min(day || p.day, daysInMonth(year, month)));
  }

  function has(object, key) {
    return Object.prototype.hasOwnProperty.call(object, key);
  }

  function cycleOf(key) { return has(CYCLES, key) ? CYCLES[key] : CYCLES.none; }

  /* The day of the month an item really belongs to. Renewing something due on
     the 31st can park it on 28 February; anchorDay remembers the 31. It only
     counts while the date still sits on the last day of a shorter month. */
  function anchorOf(item) {
    const p = parts(item.expires);
    const wanted = Math.floor(Number(item.anchorDay)) || 0;
    const parked = p.day === daysInMonth(p.year, p.month) && wanted > p.day && wanted <= 31;
    return parked ? wanted : p.day;
  }

  /* Always counted from the original date. Stepping from one result to the
     next would lose the 31st at the first short month and never get it back. */
  function nextAfter(text, cycle, from, day) {
    const step = cycleOf(cycle).months;
    if (!step) return text;
    const today = from || todayIso();
    if (daysUntil(text, today) >= 0) return text;
    const start = parts(text);
    const now = parts(today);
    const gap = (now.year - start.year) * 12 + now.month - start.month;
    let count = Math.max(1, Math.floor(gap / step) - 1);
    while (daysUntil(addMonths(text, step * count, day), today) < 0) count += 1;
    return addMonths(text, step * count, day);
  }

  /* Where the Renewed button takes an item: the first date still ahead if it
     has lapsed, otherwise one cycle on from the date it has. */
  function renewedTo(item, from) {
    const step = cycleOf(item.cycle).months;
    if (!step) return item.expires;
    const day = anchorOf(item);
    const next = nextAfter(item.expires, item.cycle, from, day);
    return next === item.expires ? addMonths(item.expires, step, day) : next;
  }

  function renew(item, from) {
    const day = anchorOf(item);
    const copy = Object.assign({}, item, { expires: renewedTo(item, from) });
    copy.anchorDay = day > parts(copy.expires).day ? day : 0;
    return copy;
  }

  function bandFor(days) {
    for (let i = 0; i < BANDS.length; i += 1) {
      if (days <= BANDS[i].within) return BANDS[i];
    }
    return BANDS[BANDS.length - 1];
  }

  /* Money is added up in whole cents. */
  function toCents(rand) {
    const value = Number(rand);
    return isFinite(value) && value > 0 ? Math.round(value * 100) : 0;
  }

  function yearlyCents(item) {
    const months = cycleOf(item.cycle).months;
    return months ? Math.round(toCents(item.cost) * 12 / months) : 0;
  }

  function yearlyCost(item) { return yearlyCents(item) / 100; }

  /* 1541450 becomes R15 414.50, with no-break spaces, and whole rands drop
     the cents. */
  function rand(cents) {
    const whole = Math.floor(cents / 100);
    const rest = cents % 100;
    return 'R' + String(whole).replace(/\B(?=(\d{3})+$)/g, '\u00a0') +
      (rest ? '.' + pad(rest) : '');
  }

  /* A figure and a unit for the board. Days while days are what you would
     count in, then months, then years. */
  function countdown(days) {
    const size = Math.abs(days);
    let figure = String(size);
    let unit = size === 1 ? 'day' : 'days';
    if (days === 0) return { figure: '0', unit: 'today', text: 'today' };
    if (size > 730) {
      figure = (size / 365.25).toFixed(1);
      unit = 'years';
    } else if (size > 90) {
      figure = String(Math.round(size / 30.4375));
      unit = 'months';
    }
    if (days < 0) {
      return { figure: figure, unit: unit + ' late', text: figure + ' ' + unit + ' late' };
    }
    return {
      figure: figure, unit: unit,
      text: days === 1 ? 'tomorrow' : 'in ' + figure + ' ' + unit
    };
  }

  function safeUrl(value) {
    const text = String(value == null ? '' : value).trim();
    return /^https?:\/\/[^\s<>"\\\u0000-\u001f\u007f]+$/i.test(text) ? text : '';
  }

  /* Everything the UI needs about one item, worked out once. */
  function decorate(item, from) {
    const today = from || todayIso();
    const days = daysUntil(item.expires, today);
    const band = bandFor(days);
    return Object.assign({}, item, {
      days: days,
      band: band.key,
      bandLabel: band.label,
      yearlyCost: yearlyCost(item),
      cents: toCents(item.cost),
      cycleLabel: cycleOf(item.cycle).label,
      repeats: Boolean(cycleOf(item.cycle).months),
      nextIfRenewed: nextAfter(item.expires, item.cycle, today, anchorOf(item)),
      renewedTo: renewedTo(item, today)
    });
  }

  function decorateAll(items, from) {
    return items
      .map(function (item) { return decorate(item, from); })
      .sort(function (a, b) {
        if (a.days !== b.days) return a.days - b.days;
        return a.name.localeCompare(b.name);
      });
  }

  function summary(items, from) {
    const rows = decorateAll(items, from);
    const cents = rows.reduce(function (sum, r) { return sum + yearlyCents(r); }, 0);
    return {
      items: rows,
      expired: rows.filter(function (r) { return r.days < 0; }),
      within7: rows.filter(function (r) { return r.days >= 0 && r.days <= 7; }),
      within30: rows.filter(function (r) { return r.days >= 0 && r.days <= 30; }),
      within90: rows.filter(function (r) { return r.days >= 0 && r.days <= 90; }),
      yearlyCents: cents,
      yearlyCost: cents / 100
    };
  }

  /* ---------- the next twelve months ---------- */

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /* Positions run from 0 (today) to 1 (the same day next year). Every item is
     one mark, on its own date. The money per month counts each time a
     repeating item falls due, because that is what leaves the account. */
  function horizon(items, from) {
    const today = from || todayIso();
    const end = addMonths(today, 12);
    const span = daysUntil(end, today);
    const rows = decorateAll(items, today);
    const first = parts(today);
    const months = [];
    const byKey = {};

    for (let i = 0; i <= 12; i += 1) {
      const opens = addMonths(iso(first.year, first.month, 1), i);
      const left = Math.max(0, daysUntil(opens, today));
      const right = Math.min(span, daysUntil(addMonths(opens, 1), today));
      if (left >= span) break;
      const month = {
        key: opens.slice(0, 7), label: MONTHS[parts(opens).month - 1],
        year: parts(opens).year, from: left / span, to: right / span, cents: 0
      };
      months.push(month);
      byKey[month.key] = month;
    }

    rows.forEach(function (row) {
      if (!row.cents) return;
      const step = cycleOf(row.cycle).months;
      const day = anchorOf(row);
      const start = step ? row.nextIfRenewed : row.expires;
      for (let n = 0; n <= 12; n += 1) {
        const falls = n ? addMonths(start, step * n, day) : start;
        const away = daysUntil(falls, today);
        if (away >= span) break;
        if (away >= 0) byKey[falls.slice(0, 7)].cents += row.cents;
        if (!step) break;
      }
    });

    return {
      from: today, to: end, span: span, months: months,
      late: rows.filter(function (r) { return r.days < 0; }),
      marks: rows.filter(function (r) { return r.days >= 0 && r.days <= span; })
        .map(function (r) { return Object.assign({ at: r.days / span }, r); }),
      beyond: rows.filter(function (r) { return r.days > span; })
    };
  }

  /* Items that cross a reminder threshold exactly today: 90, 30, 7, 1 or 0
     days out, and then every seventh day while something stays overdue. The
     notifier applies the same rule, so the browser and the email agree. */
  function tripsReminder(days) {
    if (LEAD_TIMES.indexOf(days) !== -1) return true;
    return days < 0 && Math.abs(days) % OVERDUE_EVERY === 0;
  }

  function dueForReminder(items, from) {
    const today = from || todayIso();
    return decorateAll(items, today).filter(function (row) {
      return tripsReminder(row.days);
    });
  }

  /* ---------- calendar export ---------- */

  function icsEscape(value) {
    return String(value || '')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r\n|\r|\n/g, '\\n');
  }

  /* Length in UTF-8 octets, which is the unit iCalendar counts in. A string
     length would undercount every accented character in a supplier name. */
  function octets(text) {
    let total = 0;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      if (code < 0x80) total += 1;
      else if (code < 0x800) total += 2;
      else if (code >= 0xd800 && code <= 0xdbff) { total += 4; i += 1; }
      else total += 3;
    }
    return total;
  }

  /* Lines cap at 75 octets and continue with a leading space, which counts
     towards the 75. A fold may not split a character, so this walks
     characters rather than slicing at a byte offset. */
  function fold(line) {
    if (octets(line) <= 75) return line;
    const parts = [];
    let current = '';
    let used = 0;
    for (let i = 0; i < line.length; i += 1) {
      const code = line.charCodeAt(i);
      const isPair = code >= 0xd800 && code <= 0xdbff && i + 1 < line.length;
      const character = isPair ? line.slice(i, i + 2) : line[i];
      if (isPair) i += 1;
      const size = octets(character);
      if (used + size > 75) {
        parts.push(current);
        current = '';
        used = 1;
      }
      current += character;
      used += size;
    }
    parts.push(current);
    return parts.join('\r\n ');
  }

  const RRULE = {
    monthly: 'FREQ=MONTHLY',
    quarterly: 'FREQ=MONTHLY;INTERVAL=3',
    halfYear: 'FREQ=MONTHLY;INTERVAL=6',
    annual: 'FREQ=YEARLY',
    twoYears: 'FREQ=YEARLY;INTERVAL=2',
    fiveYears: 'FREQ=YEARLY;INTERVAL=5',
    tenYears: 'FREQ=YEARLY;INTERVAL=10'
  };

  /* RFC 5545 skips a date that does not exist, so a plain monthly rule on the
     31st goes quiet in five months of the year, and a yearly one on 29 February
     fires every fourth. Listing the days before it and taking the last one that
     exists gives the same clamping as addMonths. */
  function repeatRule(item, start) {
    if (!has(RRULE, item.cycle)) return '';
    const rule = RRULE[item.cycle];
    const day = anchorOf(item);
    const yearly = rule.indexOf('FREQ=YEARLY') === 0;
    if (day < 29 || (yearly && parts(start).month !== 2)) return rule;
    const days = [28, 29, 30, 31].filter(function (d) { return d <= day; }).join(',');
    return rule + (yearly ? ';BYMONTH=2' : '') + ';BYMONTHDAY=' + days + ';BYSETPOS=-1';
  }

  /* Anything that is not TEXT gets no escaping, so it may hold nothing that
     could start a new line. */
  function icsToken(value) {
    return String(value == null ? '' : value).replace(/[^A-Za-z0-9._-]/g, '');
  }

  function stamp() {
    return new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  }

  function toIcs(items, from) {
    const today = from || todayIso();
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Renewal Radar//EN',
      'CALSCALE:GREGORIAN',
      'X-WR-CALNAME:Renewal Radar'
    ];

    decorateAll(items, today).forEach(function (item) {
      const start = item.repeats ? item.nextIfRenewed : item.expires;
      const compact = start.replace(/-/g, '');
      /* An all day VEVENT ends on the following day, exclusive. */
      const endCompact = addDays(start, 1).replace(/-/g, '');

      const details = [];
      if (item.owner) details.push('Where: ' + item.owner);
      if (item.cents) details.push('Cost: ' + rand(item.cents).replace(/\u00a0/g, ' '));
      if (item.repeats && item.days < 0) {
        details.push('The date on the board, ' + item.expires +
          ', has passed and was not marked as renewed.');
      }
      if (item.notes) details.push(item.notes);
      const url = safeUrl(item.url);
      if (url) details.push(url);
      details.push('Added by Renewal Radar');

      lines.push('BEGIN:VEVENT');
      lines.push(fold('UID:' + icsToken(item.id) + '@renewal-radar'));
      lines.push('DTSTAMP:' + stamp());
      lines.push('DTSTART;VALUE=DATE:' + compact);
      lines.push('DTEND;VALUE=DATE:' + endCompact);
      lines.push(fold('SUMMARY:Renew: ' + icsEscape(item.name)));
      lines.push(fold('DESCRIPTION:' + icsEscape(details.join('\n'))));
      if (url) lines.push(fold('URL:' + url));
      lines.push(fold('CATEGORIES:' + icsEscape(item.category)));
      const rule = repeatRule(item, start);
      if (rule) lines.push('RRULE:' + rule);
      lines.push('TRANSP:TRANSPARENT');

      REMINDER_DAYS.forEach(function (days) {
        lines.push('BEGIN:VALARM');
        lines.push('TRIGGER:-P' + days + 'D');
        lines.push('ACTION:DISPLAY');
        lines.push(fold('DESCRIPTION:' + icsEscape(item.name) + ' expires in ' + days + ' days'));
        lines.push('END:VALARM');
      });

      lines.push('END:VEVENT');
    });

    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  }

  return {
    CATEGORIES: CATEGORIES,
    CYCLES: CYCLES,
    BANDS: BANDS,
    REMINDER_DAYS: REMINDER_DAYS,
    LEAD_TIMES: LEAD_TIMES,
    OVERDUE_EVERY: OVERDUE_EVERY,
    todayIso: todayIso,
    freshSample: freshSample,
    daysUntil: daysUntil,
    addDays: addDays,
    addMonths: addMonths,
    renew: renew,
    renewedTo: renewedTo,
    horizon: horizon,
    countdown: countdown,
    toCents: toCents,
    rand: rand,
    safeUrl: safeUrl,
    MONTHS: MONTHS,
    nextAfter: nextAfter,
    bandFor: bandFor,
    yearlyCost: yearlyCost,
    decorate: decorate,
    decorateAll: decorateAll,
    summary: summary,
    tripsReminder: tripsReminder,
    dueForReminder: dueForReminder,
    octets: octets,
    fold: fold,
    icsEscape: icsEscape,
    toIcs: toIcs
  };
})();

if (typeof module !== 'undefined' && module.exports) { module.exports = Model; }
