/* csv.js
   Reads a spreadsheet export into radar items, and writes one back out. Nothing here touches the DOM
   or storage: it takes text and the items already on the radar, and hands back
   what it would add, what it thinks is a duplicate, and what it refused. */

const Csv = (function () {

  /* Header names people actually use, mapped to the fields the app stores.
     Matching ignores case, spaces and punctuation, so "Expiry Date",
     "expiry_date" and "EXPIRYDATE" all land on the same field. */
  const ALIASES = {
    name: ['name', 'item', 'title', 'what', 'thing', 'itemname'],
    category: ['category', 'type', 'kind', 'group'],
    expires: ['expires', 'expiry', 'expirydate', 'expireson', 'expiration',
              'expirationdate', 'date', 'duedate', 'due', 'renewaldate',
              'renewson', 'enddate', 'validuntil'],
    cycle: ['cycle', 'renews', 'renewal', 'renewalcycle', 'repeat', 'repeats',
            'frequency', 'interval', 'every'],
    cost: ['cost', 'price', 'amount', 'fee', 'value'],
    owner: ['owner', 'who', 'where', 'provider', 'supplier', 'vendor',
            'company', 'issuer', 'whoorwhere'],
    url: ['url', 'link', 'website', 'web', 'address'],
    notes: ['notes', 'note', 'comment', 'comments', 'remarks', 'detail', 'details']
  };

  const CYCLE_WORDS = {
    none: 'none', once: 'none', never: 'none', onceoff: 'none',
    doesnotrepeat: 'none', norenewal: 'none', oneoff: 'none',
    monthly: 'monthly', everymonth: 'monthly', month: 'monthly', '1month': 'monthly',
    quarterly: 'quarterly', quarter: 'quarterly', every3months: 'quarterly',
    '3months': 'quarterly', '3month': 'quarterly',
    halfyear: 'halfYear', halfyearly: 'halfYear', biannual: 'halfYear',
    sixmonthly: 'halfYear', every6months: 'halfYear', '6months': 'halfYear',
    '6month': 'halfYear',
    annual: 'annual', annually: 'annual', yearly: 'annual', year: 'annual',
    everyyear: 'annual', '1year': 'annual', '12months': 'annual',
    twoyears: 'twoYears', '2years': 'twoYears', every2years: 'twoYears',
    biennial: 'twoYears', '2year': 'twoYears',
    fiveyears: 'fiveYears', '5years': 'fiveYears', every5years: 'fiveYears',
    '5year': 'fiveYears',
    tenyears: 'tenYears', '10years': 'tenYears', every10years: 'tenYears',
    '10year': 'tenYears'
  };

  const MAX_ROWS = 5000;

  function squash(value) {
    return String(value == null ? '' : value)
      .toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function tidy(value) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  }

  /* Shortens without leaving half of a four octet character behind. */
  function cut(value, length) {
    return value.slice(0, length).replace(/[\ud800-\udbff]$/, '');
  }

  /* Half a link is worse than none. */
  function fitUrl(value) { return value.length <= 300 ? value : ''; }

  /* ---------- keeping formulas out of spreadsheets ---------- */

  /* A cell that starts with one of these is run as a formula by Excel,
     LibreOffice and Sheets, so a note reading =HYPERLINK(...) would become a
     live link in somebody else's copy. A leading apostrophe makes it text. The
     same goes for one straight after a semicolon, tab or line break, because a
     South African Excel splits on semicolons and would start a cell there. */
  const RISKY = '=+\\-@\uff1d\uff0b\uff0d\uff20';
  const AT_START = new RegExp("^(?=[\\s']*[" + RISKY + '])|^(?=[\\t\\r\\n])');
  const INSIDE = new RegExp("([;\\t\\r\\n])(?=[\\s']*[" + RISKY + '])', 'g');

  function guard(value) {
    return String(value == null ? '' : value)
      .replace(INSIDE, "$1'").replace(AT_START, "'");
  }

  /* Takes off exactly what guard put on, so a file this tool wrote comes back
     the way it left. */
  function unguard(value) {
    return String(value == null ? '' : value)
      .replace(new RegExp("^'(?=[\\s']*[" + RISKY + ']|[\\t\\r\\n])'), '')
      .replace(new RegExp("([;\\t\\r\\n])'(?=[\\s']*[" + RISKY + '])', 'g'), '$1');
  }

  function quote(value) {
    return /[",;\t\r\n]|^\s|\s$/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
  }

  const EXPORT_HEADER = ['Name', 'Category', 'Expiry Date', 'Renews', 'Cost',
                         'Provider', 'Link', 'Notes'];

  /* RFC 4180 with a byte order mark, which is what makes Excel read accented
     names as UTF-8. `cycles` is Model.CYCLES, for the words in the Renews
     column. The header is one review() recognises. */
  function toCsv(items, cycles) {
    const rows = [EXPORT_HEADER].concat((items || []).map(function (item) {
      const known = cycles && Object.prototype.hasOwnProperty.call(cycles, item.cycle);
      const cost = Number(item.cost) > 0 ? Number(item.cost).toFixed(2) : '';
      return [item.name, item.category, item.expires,
              known ? cycles[item.cycle].label : 'none',
              cost, item.owner, item.url, item.notes];
    }));
    return '\ufeff' + rows.map(function (row) {
      return row.map(function (value) { return quote(guard(value)); }).join(',');
    }).join('\r\n') + '\r\n';
  }

  /* ---------- parsing ---------- */

  /* Excel writes semicolons in a lot of European locales, so the delimiter is
     taken from whichever separator appears most often outside quotes on the
     header line rather than assumed to be a comma. */
  function sniffDelimiter(text) {
    let best = ',';
    let bestCount = 0;
    [',', ';', '\t', '|'].forEach(function (candidate) {
      let count = 0;
      let quoted = false;
      for (let i = 0; i < text.length; i += 1) {
        const character = text[i];
        if (character === '"') { quoted = !quoted; continue; }
        if (quoted) continue;
        if (character === '\n') break;
        if (character === candidate) count += 1;
      }
      if (count > bestCount) { best = candidate; bestCount = count; }
    });
    return best;
  }

  /* RFC 4180 fields: quotes wrap anything containing the delimiter or a line
     break, and a doubled quote inside a quoted field is a literal quote. Line
     numbers are tracked so a rejection can point at the file. */
  function parse(text) {
    let clean = String(text || '').replace(/^\uFEFF/, '');
    /* Excel's own hint line. It names the separator and is not data. */
    const hint = /^"?sep=([,;|\t])"?\r?\n/i.exec(clean);
    if (hint) clean = clean.slice(hint[0].length);
    const delimiter = hint ? hint[1] : sniffDelimiter(clean);
    const rows = [];
    let cells = [];
    let field = '';
    let quoted = false;
    let line = hint ? 2 : 1;
    let rowLine = line;
    let started = false;

    function endField() { cells.push(field); field = ''; }

    function endRow() {
      endField();
      const blank = cells.every(function (cell) { return tidy(cell) === ''; });
      if (!blank) rows.push({ line: rowLine, cells: cells });
      cells = [];
      started = false;
    }

    for (let i = 0; i < clean.length; i += 1) {
      const character = clean[i];

      if (!started && !quoted) { rowLine = line; started = true; }

      if (quoted) {
        if (character === '"') {
          if (clean[i + 1] === '"') { field += '"'; i += 1; continue; }
          quoted = false;
          continue;
        }
        if (character === '\n') line += 1;
        field += character;
        continue;
      }

      if (character === '"' && field === '') { quoted = true; continue; }
      if (character === delimiter) { endField(); continue; }
      if (character === '\r') {
        /* A lone carriage return is how some old exports end a line. */
        if (clean[i + 1] !== '\n') { endRow(); line += 1; }
        continue;
      }
      if (character === '\n') { endRow(); line += 1; continue; }
      field += character;
    }

    if (started || field !== '' || cells.length) endRow();

    return { rows: rows, delimiter: delimiter, quoteOpen: quoted };
  }

  /* ---------- field readers ---------- */

  function mapColumns(header) {
    const columns = {};
    header.forEach(function (label, index) {
      const key = squash(label);
      if (!key) return;
      Object.keys(ALIASES).forEach(function (field) {
        if (columns[field] === undefined && ALIASES[field].indexOf(key) !== -1) {
          columns[field] = index;
        }
      });
    });
    return columns;
  }

  function isRealDate(year, month, day) {
    if (month < 1 || month > 12 || day < 1) return false;
    const last = new Date(year, month, 0).getDate();
    return day <= last;
  }

  function pad(value) { return String(value).padStart(2, '0'); }

  /* Accepts 2026-09-11 and 11/09/2026. Without an order, slashes, dots and
     dashes are read day first, which is what a South African or British
     spreadsheet exports. Pass 'mdy' for a file known to be month first. */
  function readDate(raw, order) {
    const value = tidy(raw);
    if (!value) return { error: 'no expiry date' };

    let year;
    let month;
    let day;
    let match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(value);
    if (match) {
      year = Number(match[1]);
      month = Number(match[2]);
      day = Number(match[3]);
    } else {
      match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(value);
      if (!match) {
        return { error: 'expiry date must be YYYY-MM-DD or DD/MM/YYYY, found: ' + value };
      }
      year = Number(match[3]);
      month = Number(match[order === 'mdy' ? 1 : 2]);
      day = Number(match[order === 'mdy' ? 2 : 1]);
    }

    if (!isRealDate(year, month, day)) {
      return {
        error: 'expiry date is not a real date' +
          (order === 'mdy' ? ' when read month first' : '') + ': ' + value
      };
    }
    return { value: year + '-' + pad(month) + '-' + pad(day) };
  }

  /* Looks through a column of dates for one that can only be read one way.
     15/11/2026 has to be day first, 11/15/2026 has to be month first, and
     04/05/2026 says nothing. `order` stays empty when the file does not settle
     it, or when it argues with itself. */
  function dateOrder(entries) {
    const found = { order: '', unclear: [], dayFirst: null, monthFirst: null };
    entries.forEach(function (entry) {
      const match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(tidy(entry.value));
      if (!match) return;
      const first = Number(match[1]);
      const second = Number(match[2]);
      if (first < 1 || second < 1 || first > 31 || second > 31) return;
      if (first > 12 && second > 12) return;
      if (first > 12) found.dayFirst = found.dayFirst || entry;
      else if (second > 12) found.monthFirst = found.monthFirst || entry;
      else if (first !== second) found.unclear.push(entry);
    });
    if (found.dayFirst && !found.monthFirst) found.order = 'dmy';
    if (found.monthFirst && !found.dayFirst) found.order = 'mdy';
    return found;
  }

  /* Takes a currency sign or code at either end and thousands separators. A
     lone comma is read as a decimal point, because that is how half the world
     writes 1,50. Anything else in the cell gets it refused: digits picked out
     of "2 x 450" would be a wrong amount that looks right. */
  function readCost(raw) {
    const original = tidy(raw);
    if (!original) return { value: 0 };
    const bad = { error: 'cost is not a number: ' + original };
    const code = '(?:zar|usd|eur|gbp|r|[$\u20ac\u00a3])?';
    const match = new RegExp('^(-?)' + code + '\\s*(-?)([\\d.,\\s]*\\d[.,]?)\\s*' + code + '$', 'i')
      .exec(original);
    if (!match) return bad;
    const digits = match[3].replace(/\s/g, '').replace(/[.,]$/, '');

    let normal;
    if (/^\d+$/.test(digits)) normal = digits;
    else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(digits)) normal = digits.replace(/,/g, '');
    else if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(digits) || /^\d{1,3}(\.\d{3}){2,}$/.test(digits)) {
      normal = digits.replace(/\./g, '').replace(',', '.');
    } else if (/^\d{1,3}\.\d{3}$/.test(digits)) {
      return { error: 'cost could be read two ways, write it without the dot: ' + original };
    } else if (/^\d*[.,]\d+$/.test(digits)) normal = digits.replace(',', '.');
    else return bad;

    const number = Math.round(Number(normal) * 100) / 100;
    if (!isFinite(number) || number > 1e9) return bad;
    if (match[1] || match[2]) return { error: 'cost is negative: ' + original };
    return { value: number };
  }

  function readCycle(raw) {
    const value = tidy(raw);
    if (!value) return { value: 'none' };
    const key = squash(value);
    if (Object.prototype.hasOwnProperty.call(CYCLE_WORDS, key)) {
      return { value: CYCLE_WORDS[key] };
    }
    return {
      error: 'unknown renewal cycle: ' + value +
        '. Use none, monthly, quarterly, half yearly, annual, 2 years, ' +
        '5 years or 10 years'
    };
  }

  function readUrl(raw) {
    const value = tidy(raw);
    return /^https?:\/\/[^\s<>"\\]+$/i.test(value) ? value : '';
  }

  function fingerprint(name, expires) {
    return tidy(name).toLowerCase() + '|' + expires;
  }

  /* ---------- the whole file ---------- */

  /* Returns what an import would do, without doing it. `added` holds item
     fields ready for the store, `duplicates` and `rejected` both carry the
     line number and a reason a person can act on.

     options.dateOrder is 'dmy' (the default), 'mdy' or 'ask'. With 'ask' the
     file decides if it can. If it cannot, `needsOrder` comes back true with
     nothing added, and the caller asks the person and calls again. */
  function review(text, existing, options) {
    const wanted = (options && options.dateOrder) || 'dmy';
    const result = {
      ok: false, error: null, columns: {},
      needsOrder: false, order: null,
      added: [], duplicates: [], rejected: []
    };

    const parsed = parse(text);
    if (!parsed.rows.length) {
      result.error = 'That file has no rows in it.';
      return result;
    }
    if (parsed.quoteOpen) {
      result.error = 'That file has a quotation mark that is never closed, ' +
        'so the rows cannot be split reliably.';
      return result;
    }

    const header = parsed.rows[0];
    const columns = mapColumns(header.cells);
    const missing = ['name', 'expires'].filter(function (field) {
      return columns[field] === undefined;
    });
    if (missing.length) {
      result.error = 'The first row must name the columns, and it needs at ' +
        'least a name column and an expiry date column. Missing: ' +
        missing.join(' and ') + '. Found: ' +
        header.cells.map(tidy).filter(Boolean).join(', ') + '.';
      return result;
    }

    result.ok = true;
    result.columns = columns;

    const body = parsed.rows.slice(1, MAX_ROWS + 1);

    let order = wanted;
    if (wanted === 'ask') {
      const found = dateOrder(body.map(function (row) {
        return {
          line: row.line,
          label: unguard(tidy(row.cells[columns.name])),
          value: tidy(row.cells[columns.expires])
        };
      }));
      result.order = found;
      if (found.unclear.length && !found.order) {
        result.needsOrder = true;
        return result;
      }
      order = found.order || 'dmy';
    }

    const seen = {};
    (existing || []).forEach(function (item) {
      seen[fingerprint(item.name, item.expires)] = 'already on the radar';
    });

    if (parsed.rows.length - 1 > MAX_ROWS) {
      result.rejected.push({
        line: parsed.rows[MAX_ROWS + 1].line,
        reason: 'stopped after ' + MAX_ROWS + ' rows'
      });
    }

    body.forEach(function (row) {
      function cell(field) {
        const index = columns[field];
        return index === undefined ? '' : unguard(row.cells[index] || '');
      }

      let filled = row.cells.length;
      while (filled > header.cells.length && !tidy(row.cells[filled - 1])) filled -= 1;
      if (filled > header.cells.length) {
        result.rejected.push({
          line: row.line,
          reason: 'row has ' + filled + ' values where the header has ' +
            header.cells.length,
          label: tidy(cell('name'))
        });
        return;
      }

      const name = cut(tidy(cell('name')), 80);
      if (!name) {
        result.rejected.push({ line: row.line, reason: 'no name', label: '' });
        return;
      }

      const date = readDate(cell('expires'), order);
      if (date.error) {
        result.rejected.push({ line: row.line, reason: date.error, label: name });
        return;
      }

      const cost = readCost(cell('cost'));
      if (cost.error) {
        result.rejected.push({ line: row.line, reason: cost.error, label: name });
        return;
      }

      const cycle = readCycle(cell('cycle'));
      if (cycle.error) {
        result.rejected.push({ line: row.line, reason: cycle.error, label: name });
        return;
      }

      const key = fingerprint(name, date.value);
      if (seen[key]) {
        result.duplicates.push({
          line: row.line, label: name, expires: date.value,
          reason: seen[key]
        });
        return;
      }
      seen[key] = 'already in this file, at line ' + row.line;

      result.added.push({
        name: name,
        category: cut(tidy(cell('category')), 40) || 'Other',
        expires: date.value,
        cycle: cycle.value,
        cost: cost.value,
        owner: cut(tidy(cell('owner')), 60),
        url: fitUrl(readUrl(cell('url'))),
        notes: cut(tidy(cell('notes')), 160)
      });
    });

    return result;
  }

  return {
    ALIASES: ALIASES,
    parse: parse,
    mapColumns: mapColumns,
    readDate: readDate,
    dateOrder: dateOrder,
    guard: guard,
    unguard: unguard,
    toCsv: toCsv,
    readCost: readCost,
    readCycle: readCycle,
    fingerprint: fingerprint,
    review: review
  };
})();

if (typeof module !== 'undefined' && module.exports) { module.exports = Csv; }
