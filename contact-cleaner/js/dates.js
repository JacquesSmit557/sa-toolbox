/* dates.js
   Turns a column of dates into YYYY-MM-DD. 05/03/1985 can be March or May. The column itself often
   settles it (a 25 in front means the day comes first). When it does not, a person is asked. */

var Dates = (function () {
  'use strict';

  var MONTHS = { __proto__: null, jan: 1, january: 1, januarie: 1, feb: 2, february: 2, februarie: 2, mar: 3, march: 3, mrt: 3, maart: 3, apr: 4, april: 4, may: 5, mei: 5, jun: 6, june: 6, junie: 6, jul: 7, july: 7, julie: 7, aug: 8, august: 8, augustus: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, okt: 10, oktober: 10, nov: 11, november: 11, dec: 12, december: 12, des: 12, desember: 12 };
  var NUMERIC = /^(\d{1,2})\s*[-\/.\s]\s*(\d{1,2})\s*[-\/.\s]\s*(\d{4}|\d{2})$/;
  var YEAR_FIRST = /^(\d{4})\s*[-\/.\s]\s*(\d{1,2})\s*[-\/.\s]\s*(\d{1,2})$/;

  function tidy(raw) {
    return String(raw == null ? '' : raw).replace(/[\u00a0\u200b\ufeff]/g, ' ').replace(/^'+/, '').trim().replace(/(\d)[T ]+\d{1,2}:\d{2}(:\d{2}(\.\d+)?)?\s*(am|pm|z|[+-]\d{2}:?\d{2})?$/i, '$1');
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function real(y, m, d) {
    if (m < 1 || m > 12 || d < 1) return false;
    var leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    return d <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  }
  function iso(y, m, d) { return y + '-' + pad(m) + '-' + pad(d); }

  /* What the whole column says about the order of day and month. */
  function survey(values) {
    var r = { dayFirst: 0, monthFirst: 0, open: 0, example: '' };
    values.forEach(function (v) {
      var m = NUMERIC.exec(tidy(v)); if (!m) return;
      var a = +m[1], b = +m[2];
      if (a > 12 && b <= 12) r.dayFirst++;
      else if (b > 12 && a <= 12) r.monthFirst++;
      else if (a <= 12 && b <= 12 && a !== b) { r.open++; if (!r.example) r.example = tidy(v); }
    });
    r.order = r.dayFirst && !r.monthFirst ? 'dmy' : r.monthFirst && !r.dayFirst ? 'mdy' : null;
    r.ask = r.open > 0 && !r.order;
    return r;
  }
  function looksLikeDate(v) {
    var s = tidy(v);
    return NUMERIC.test(s) || YEAR_FIRST.test(s) || (/^(\d{1,2}[\s\-]+[a-z]{3,9}\.?|[a-z]{3,9}\.?\s+\d{1,2}(st|nd|rd|th)?),?[\s\-]+\d{2,4}$/i.test(s) && !!words(s));
  }
  function words(s) {
    var m = /^(\d{1,2})(?:st|nd|rd|th)?[\s\-]+([a-z]{3,9})\.?,?[\s\-]+(\d{4}|\d{2})$/i.exec(s), d, mon, y;
    if (m) { d = +m[1]; mon = m[2]; y = m[3]; }
    else { m = /^([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4}|\d{2})$/i.exec(s); if (!m) return null; d = +m[2]; mon = m[1]; y = m[3]; }
    mon = MONTHS[mon.toLowerCase()];
    return mon ? { y: y, m: mon, d: d } : null;
  }

  /* opts: {order: 'dmy' | 'mdy' | null, birth: bool, today: {y, m, d}}
     Returns {ok, value, why} or {ok:false, why, suggest, waiting} */
  function parse(raw, opts) {
    var s = tidy(raw), y, m, d, x, why = 'Written as year, month, day.';
    function bad(text, suggest) { return { ok: false, why: text, suggest: suggest || [] }; }
    if ((x = YEAR_FIRST.exec(s))) { y = x[1]; m = +x[2]; d = +x[3]; }
    else if ((x = /^((?:19|20)\d{2})(\d{2})(\d{2})$/.exec(s))) { y = x[1]; m = +x[2]; d = +x[3]; }
    else if ((x = words(s))) { y = x.y; m = x.m; d = x.d; }
    else if ((x = NUMERIC.exec(s))) {
      var a = +x[1], b = +x[2]; y = x[3];
      if (a > 12 && b > 12) return bad('There is no such date.');
      var order = a > 12 ? 'dmy' : b > 12 ? 'mdy' : a === b ? 'dmy' : opts.order;
      if (!order) return { ok: false, waiting: true, why: 'Day first or month first? Answer the question about this column.', suggest: [] };
      d = order === 'dmy' ? a : b; m = order === 'dmy' ? b : a;
      why = order === 'dmy' ? 'Read as day, month, year.' : 'Read as month, day, year.';
    }
    else if (/^\d{4,5}([.,]\d+)?$/.test(s) && parseInt(s, 10) > 366) {
      var t = new Date(Date.UTC(1899, 11, 30) + parseInt(s, 10) * 86400000);
      return bad('This is a day count from Excel, not a date.', [{ value: iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()), label: 'what Excel would show' }]);
    }
    else return bad('This does not read as a date.');

    if (String(y).length === 2) {
      var now = opts.today.y % 100, yy = +y;
      if (opts.birth && yy > now) { y = 1900 + yy; why += ' Two digit year read as ' + y + '.'; }
      else {
        var options = [2000 + yy, 1900 + yy].filter(function (full) { return real(full, m, d); }).map(function (full) { return { value: iso(full, m, d), label: String(full) }; });
        return options.length ? bad('The year has two digits. Which century?', options) : bad('There is no such date.');
      }
    }
    y = +y;
    if (!real(y, m, d)) return bad('There is no such date.');
    if (y < 1900 || y > 2100) return bad('The year ' + y + ' looks wrong.');
    if (opts.birth && (y > opts.today.y || (y === opts.today.y && (m > opts.today.m || (m === opts.today.m && d > opts.today.d))))) return bad('This date of birth is in the future.');
    var value = iso(y, m, d);
    return { ok: true, value: value, why: value === String(raw).trim() ? '' : why };
  }

  return { parse: parse, survey: survey, looksLikeDate: looksLikeDate };
})();
if (typeof module !== 'undefined') module.exports = Dates;
