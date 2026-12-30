/* Whole numbers to words on a slip. Pure functions, shared by the page, the copied summary and the tests. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CostFormat = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const NBSP = '\u00A0';
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];
  const NAMES = { replies: 'Replies', utility: 'Utility', marketing: 'Marketing', authentication: 'Authentication' };

  const count = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);

  /* digits after the mark = places, from a whole number of the smallest place */
  function fixed(value, places) {
    const n = BigInt(value);
    const s = String(n < 0n ? -n : n).padStart(places + 1, '0');
    return (n < 0n ? '-' : '') + count(s.slice(0, -places)) + '.' + s.slice(-places);
  }
  const withSign = (text, sign) => (text[0] === '-' ? '-' + sign + text.slice(1) : sign + text);

  const rand = (cents) => withSign(fixed(cents, 2), 'R');
  const randFine = (e4) => withSign(fixed(e4, 4), 'R');
  const dollarRate = (microUsd) => '$' + fixed(BigInt(microUsd) / 100n, 4);

  /* 17.73 from 177300, 17.7345 from 177345, 2.5 from 250: no needless zeros past "keep" places */
  function trimmed(value, places, keep) {
    let s = fixed(value, places);
    while (s.length - 1 - s.indexOf('.') > keep && s.endsWith('0')) s = s.slice(0, -1);
    return s.endsWith('.') ? s.slice(0, -1) : s;
  }
  const exchange = (fxE4) => 'R' + trimmed(fxE4, 4, 2);
  const percent = (bp) => trimmed(bp, 2, 0) + '%';

  function longDate(iso) {
    const p = iso.split('-').map(Number);
    return p[2] + ' ' + MONTHS[p[1] - 1] + ' ' + p[0];
  }

  const messages = (n) => count(n) + (String(n) === '1' ? ' message' : ' messages');

  /* "100 000 at $0.0095" for each band used */
  const bandLines = (bands) => bands.map((b) => ({ text: count(b.count) + ' at ' + dollarRate(b.microUsd), band: b }));

  /* Why some messages of a kind were free, in words. */
  function freeText(k) {
    const why = [];
    if (k.freeInTier > 0n) why.push(count(k.freeInTier) + ' in the free tier');
    if (k.freeInAds > 0n) why.push(count(k.freeInAds) + ' in ad windows');
    if (k.freeInWindow > 0n) why.push(count(k.freeInWindow) + ' in an open window');
    return why.join(', ');
  }

  /* The lines under the message kinds, shared by both modes. */
  function extraLines(cents, input, vatPercent) {
    const out = [];
    const add = (label, value) => { if (value > 0n) out.push({ label, cents: value }); };
    add('Bank spread, ' + percent(input.spreadBp || 0), cents.spread);
    add('VAT on Meta, ' + vatPercent + '%', cents.vatOnMeta);
    add('Provider, per message', cents.feePerMessage);
    add('Provider, per month', cents.feePerMonth);
    add('VAT on provider, ' + vatPercent + '%', cents.vatOnProvider);
    return out;
  }

  function moneyAssumptions(input, rates) {
    const out = [exchange(input.fxE4) + ' to the dollar' +
      (input.spreadBp ? ', plus ' + percent(input.spreadBp) + ' bank spread' : ', with no bank spread added') +
      '. Meta bills in US dollars or another supported currency, so your rand cost moves with the exchange rate.'];
    if (input.feePerMessageE2) out.push('The provider fee per message is counted on every delivered message, including the ones Meta does not charge for.');
    const none = [];
    if (!input.vatOnMeta) none.push('Meta\'s charges');
    if (!input.vatOnProvider && (input.feePerMessageE2 || input.feePerMonthCents)) none.push('provider fees');
    if (none.length) out.push('No VAT is added to ' + none.join(' or ') + '.');
    if (input.vatOnMeta) out.push(rates.vatPercent + '% VAT is added to Meta\'s charges because you ticked it. Your accountant decides if that is right for you.');
    return out;
  }

  function rateLine(rates) {
    return 'Meta\'s ' + rates.country + ' rates in effect from ' + longDate(rates.effectiveFrom) +
      ', checked ' + longDate(rates.checked) + '. Next possible change: ' + longDate(rates.nextPossibleChange) + '.';
  }

  function monthAssumptions(input, result, rates) {
    const out = [rateLine(rates),
      'Every number is messages delivered to South African phone numbers. Messages that never arrive are not charged, and messages customers send you are free.'];
    const n = input.numbers;
    out.push(n === 1
      ? 'One phone number, with 1' + NBSP + '000 free replies a calendar month. What you do not use is lost.'
      : 'Replies are spread evenly over your ' + count(n) + ' numbers. Each has its own 1' + NBSP + '000 free a calendar month, and what one does not use is lost. An uneven spread costs more.');
    const ads = result.kinds.some((k) => k.freeInAds > 0n);
    if (ads) out.push('Messages in free ad windows are taken off first, before the free replies are used.');
    if (result.kinds.some((k) => k.bands.length > 1)) out.push(rates.bandWarning + ' Bands count your whole business portfolio, so other numbers you own would push you further along.');
    out.push.apply(out, moneyAssumptions(input, rates));
    out.push('The "before" figure uses the old flat rates and no old volume discount. ' + (input.utilityInWindowBp
      ? percent(input.utilityInWindowBp) + ' of utility messages are taken as sent in an open 24 hour window, which was free then.'
      : 'It takes no utility messages as sent in an open 24 hour window, which was free then. If you had some, the old cost was lower than this.'));
    out.push('The total is worked out exactly and rounded once, to the cent.');
    return out;
  }

  function campaignAssumptions(input, rates) {
    return [rateLine(rates),
      'All messages go to South African phone numbers. Only delivered messages are charged, and marketing has no volume discount.',
      'Delivered and replied are your own guesses, rounded to whole people.'
    ].concat(moneyAssumptions(input, rates), [
      'A monthly provider fee is left out, because you pay it with or without the campaign. Answering the replies is not in this total.'
    ]);
  }

  const ESTIMATE = 'This is an estimate, not a quote.';
  const plain = (s) => s.replace(/\u00A0/g, ' ');

  function changedText(rates) {
    return 'Meta may have changed its rates on ' + longDate(rates.nextPossibleChange) +
      '. This page still uses the rates from ' + longDate(rates.effectiveFrom) + '.';
  }

  function monthSummary(input, r, rates, stale) {
    const lines = ['WhatsApp API cost, one month: ' + rand(r.totalCents), 'Twelve months like it: ' + rand(r.yearCents), ''];
    for (const k of r.kinds) {
      if (k.delivered === 0n) continue;
      const free = freeText(k);
      lines.push(NAMES[k.kind] + ': ' + count(k.delivered) + ' delivered, ' + count(k.free) + ' free' + (free ? ' (' + free + ')' : '') +
        ', ' + count(k.charged) + ' charged' + (k.bands.length ? ' (' + bandLines(k.bands).map((b) => b.text).join(', ') + ')' : '') + ', ' + rand(k.cents));
    }
    for (const x of extraLines(r.cents, input, rates.vatPercent)) lines.push(x.label + ': ' + rand(x.cents));
    if (r.roundingCents !== 0n) lines.push('Rounding: ' + rand(r.roundingCents));
    lines.push('', 'Same month before ' + longDate(rates.effectiveFrom) + ': ' + rand(r.before.totalCents) + ' (' + differenceText(r.differenceCents) + ')', '', 'Assumes:');
    monthAssumptions(input, r, rates).forEach((a) => lines.push('* ' + a));
    if (stale) lines.push('', changedText(rates));
    lines.push('', ESTIMATE);
    return plain(lines.join('\n'));
  }

  function campaignSummary(input, r, rates, stale) {
    const lines = ['WhatsApp marketing campaign: ' + rand(r.totalCents), '',
      'Sent: ' + count(r.sent),
      'Delivered: ' + count(r.delivered) + ' (' + percent(input.deliveredBp) + ')',
      'Meta, ' + count(r.delivered) + ' at ' + dollarRate(rates.current.marketing[0].microUsd) + ': ' + rand(r.cents.meta)];
    for (const x of extraLines(r.cents, input, rates.vatPercent)) lines.push(x.label + ': ' + rand(x.cents));
    if (r.roundingCents !== 0n) lines.push('Rounding: ' + rand(r.roundingCents));
    if (r.replies !== null) lines.push('Replies at ' + percent(input.replyBp) + ': ' + count(r.replies));
    if (r.perReplyCents !== null) lines.push('Cost per reply: ' + rand(r.perReplyCents));
    lines.push('', 'Assumes:');
    campaignAssumptions(input, rates).forEach((a) => lines.push('* ' + a));
    if (stale) lines.push('', changedText(rates));
    lines.push('', ESTIMATE);
    return plain(lines.join('\n'));
  }

  function differenceText(cents) {
    if (cents === 0n) return 'no change';
    return cents > 0n ? rand(cents) + ' more now' : rand(-cents) + ' less now';
  }

  return { NAMES, ESTIMATE, count, rand, randFine, dollarRate, exchange, percent, longDate, messages, bandLines,
    freeText, extraLines, differenceText, rateLine, monthAssumptions, campaignAssumptions, monthSummary, campaignSummary, changedText };
});
