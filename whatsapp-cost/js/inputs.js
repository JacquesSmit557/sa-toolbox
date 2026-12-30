/*
  From what a person types to whole numbers the engine can use, plus the share
  link. Pure functions, no page code. Nothing is guessed: "1,000" in a money box
  could mean one or one thousand, so the person is asked.
*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./rates.js'));
  else root.CostInputs = factory(root.WhatsAppRates);
})(typeof self !== 'undefined' ? self : this, function (RATES) {
  'use strict';

  const SPACES = /[\s\u00A0\u202F]+/g;
  const fail = (error) => ({ ok: false, error });
  const group = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

  /* A whole number: 1200, 1 200 and 1,200 are all the same count. */
  function parseCount(text, opts) {
    const o = Object.assign({ min: 0, max: 1000000000 }, opts);
    const t = String(text === null || text === undefined ? '' : text).trim().replace(SPACES, ' ');
    if (t === '') return o.blank === undefined ? fail('Type a whole number, for example ' + o.example + '.') : { ok: true, value: o.blank };
    if (/^-\s*[\d.,]/.test(t)) return fail('This cannot be below zero. Type ' + o.min + ' or more.');
    if (!/^\d+$/.test(t) && !/^\d{1,3}( \d{3})+$/.test(t) && !/^\d{1,3}(,\d{3})+$/.test(t)) {
      return fail(/^[\d ]*[.,]\d*$/.test(t) ? 'Use a whole number, with no decimals.' : 'Use digits only, for example ' + (o.example || 1200) + '.');
    }
    const digits = t.replace(/[ ,]/g, '').replace(/^0+(?=\d)/, '');
    if (digits.length > 15 || Number(digits) > o.max) return fail('That is more than this page works with. The most is ' + group(o.max) + '.');
    if (Number(digits) < o.min) return fail('Type ' + o.min + ' or more.');
    return { ok: true, value: Number(digits) };
  }

  /*
    A decimal number, returned as a whole number of its smallest place:
    places 2 turns "17,73" into 1773. A comma or a full stop is the decimal mark.
  */
  function parseDecimal(text, opts) {
    const o = Object.assign({ min: 0, max: 1000000, places: 2 }, opts);
    let t = String(text === null || text === undefined ? '' : text).trim();
    t = t.replace(/^R\s*/i, '').replace(/\s*%$/, '').replace(SPACES, ' ');
    if (t === '') return o.blank === undefined ? fail('Type a number, for example ' + o.example + '.') : { ok: true, value: o.blank };
    if (/^-\s*[\d.,]/.test(t)) return fail('This cannot be below zero.');

    let whole, part = '';
    let m;
    if ((m = /^(\d+|\d{1,3}(?: \d{3})+)?(?:[.,](\d*))?$/.exec(t)) && (m[1] || m[2])) {
      whole = (m[1] || '0').replace(/ /g, '');
      part = m[2] || '';
      if (/^\d{1,3},\d{3}$/.test(t) && whole !== '0' && Number(whole + part) <= o.max) {
        return fail('That can be read two ways. Type ' + whole + part + ' or ' + whole + '.' + part.slice(0, 2) + '.');
      }
    } else if ((m = /^(\d{1,3}(?:,\d{3})+)(?:\.(\d*))?$/.exec(t)) || (m = /^(\d{1,3}(?:\.\d{3})+)(?:,(\d*))?$/.exec(t))) {
      whole = m[1].replace(/[.,]/g, '');
      part = m[2] || '';
    } else {
      return fail('Use digits and one decimal mark, for example ' + (o.example || '2.5') + '.');
    }
    part = part.replace(/0+$/, '');
    if (part.length > o.places) return fail('Use at most ' + o.places + ' digits after the decimal mark.');
    whole = whole.replace(/^0+(?=\d)/, '');
    const scale = Math.pow(10, o.places);
    if (whole.length > 12) return fail('That is too large. The most is ' + group(o.max) + '.');
    const value = Number(whole) * scale + Number((part + '0000').slice(0, o.places) || 0);
    if (value > o.max * scale) return fail('That is too large. The most is ' + group(o.max) + '.');
    if (value < o.min * scale) return fail('Type ' + o.min + ' or more.');
    return { ok: true, value };
  }

  const percent = (extra) => Object.assign({ parse: 'decimal', max: 100, places: 2, blank: 0, start: '' }, extra);
  const count = (extra) => Object.assign({ parse: 'count', blank: 0, start: '', example: 1200 }, extra);

  /* Every box on the page. The key is also its name in the share link. */
  const FIELDS = {
    replies: count({ mode: 'month' }),
    utility: count({ mode: 'month' }),
    marketing: count({ mode: 'month' }),
    authentication: count({ mode: 'month' }),
    numbers: { parse: 'count', mode: 'month', min: 1, max: 10000, start: '1', example: 1 },
    adReplies: percent({ mode: 'month' }),
    adUtility: percent({ mode: 'month' }),
    adMarketing: percent({ mode: 'month' }),
    adAuthentication: percent({ mode: 'month' }),
    inWindow: percent({ mode: 'month' }),
    rand: { parse: 'decimal', min: 1, max: 1000, places: 4, start: RATES.exchange.randPerDollar, example: RATES.exchange.randPerDollar },
    spread: percent({ max: 20 }),
    feeMessage: { parse: 'decimal', max: 10000, places: 2, blank: 0, start: '' },
    feeMonth: { parse: 'decimal', mode: 'month', max: 10000000, places: 2, blank: 0, start: '' },
    sent: count({ mode: 'campaign' }),
    delivered: percent({ mode: 'campaign', start: '100', blank: undefined, example: 95 }),
    replyRate: percent({ mode: 'campaign', blank: null, example: 5 })
  };
  const TICKS = ['vatProvider', 'vatMeta'];
  const MODES = ['month', 'campaign'];

  function start() {
    const raw = { mode: 'month', vatProvider: false, vatMeta: false };
    for (const key of Object.keys(FIELDS)) raw[key] = FIELDS[key].start;
    return raw;
  }

  /* raw strings in, { errors, values, month, campaign } out. Only boxes the current mode uses are checked. */
  function read(raw) {
    const errors = {};
    const v = {};
    for (const key of Object.keys(FIELDS)) {
      const f = FIELDS[key];
      if (f.mode && f.mode !== raw.mode) continue;
      const got = (f.parse === 'count' ? parseCount : parseDecimal)(raw[key], f);
      if (got.ok) v[key] = got.value; else errors[key] = got.error;
    }
    const money = {
      fxE4: v.rand, spreadBp: v.spread, feePerMessageE2: v.feeMessage,
      vatOnProvider: !!raw.vatProvider, vatOnMeta: !!raw.vatMeta
    };
    const ok = Object.keys(errors).length === 0;
    return {
      ok, errors, values: v,
      month: ok && raw.mode === 'month' ? Object.assign({
        replies: v.replies, utility: v.utility, marketing: v.marketing, authentication: v.authentication,
        numbers: v.numbers,
        adShare: { replies: v.adReplies, utility: v.adUtility, marketing: v.adMarketing, authentication: v.adAuthentication },
        utilityInWindowBp: v.inWindow, feePerMonthCents: v.feeMonth
      }, money) : null,
      campaign: ok && raw.mode === 'campaign' ? Object.assign({
        sent: v.sent, deliveredBp: v.delivered, replyBp: v.replyRate
      }, money) : null
    };
  }

  /* Share link: only what differs from a fresh page, and only the numbers. */
  function toHash(raw) {
    const base = start();
    const parts = [];
    if (raw.mode === 'campaign') parts.push('mode=campaign');
    for (const key of Object.keys(FIELDS)) {
      const text = String(raw[key]).trim();
      if (text !== base[key]) parts.push(key + '=' + encodeURIComponent(text));
    }
    for (const key of TICKS) if (raw[key]) parts.push(key + '=1');
    return parts.length ? '#' + parts.join('&') : '';
  }

  /* Reads a link made by anybody, so unknown names and odd values are dropped. Null when there is nothing to use. */
  function fromHash(hash) {
    const raw = start();
    let found = false;
    for (const pair of String(hash || '').replace(/^#/, '').split('&')) {
      const at = pair.indexOf('=');
      if (at < 1) continue;
      const key = pair.slice(0, at);
      let text;
      try { text = decodeURIComponent(pair.slice(at + 1)); } catch (e) { continue; }
      if (key === 'mode' && MODES.includes(text)) { raw.mode = text; found = true; }
      else if (TICKS.includes(key) && text === '1') { raw[key] = true; found = true; }
      else if (Object.prototype.hasOwnProperty.call(FIELDS, key) && /^[\d\s.,%R-]{0,20}$/i.test(text)) { raw[key] = text; found = true; }
    }
    return found ? raw : null;
  }

  return { FIELDS, TICKS, start, read, parseCount, parseDecimal, toHash, fromHash };
});
