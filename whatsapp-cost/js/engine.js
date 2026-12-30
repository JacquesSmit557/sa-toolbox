/*
  The sums. Pure functions, no page code, no rates of its own.

  Everything is a BigInt count of one tiny unit, so nothing is lost on the way:

    micro-dollars  x  ten-thousandths of a rand per dollar
                   x  hundredths of a percent (for the bank spread)
                   x  whole percent (for VAT)

  One rand cent is 10^14 of those units. Money is rounded in one function,
  roundHalfUp, and only when a figure is about to be shown.
*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CostEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const KINDS = ['replies', 'utility', 'marketing', 'authentication'];
  const CENT = 10n ** 14n;
  const WHOLE_BP = 10000n;      /* 100 percent, in hundredths of a percent */
  const WHOLE_PERCENT = 100n;

  /* The one place anything is rounded. Halves go up. Amounts are never negative. */
  function roundHalfUp(amount, unit) {
    return (amount * 2n + unit) / (unit * 2n);
  }

  /* Whole messages only. Rounded down, so a free share is never overstated. */
  function shareOf(count, basisPoints) {
    return (count * BigInt(basisPoints || 0)) / WHOLE_BP;
  }

  /* Split a number of charged messages over the bands of a rate card. */
  function splitIntoBands(charged, bands) {
    const out = [];
    let floor = 0n;
    for (const band of bands) {
      const top = band.upTo === null ? charged : BigInt(band.upTo);
      const inBand = (charged < top ? charged : top) - floor;
      if (inBand > 0n) out.push({ count: inBand, microUsd: BigInt(band.microUsd) });
      if (band.upTo === null || charged <= top) break;
      floor = top;
    }
    return out;
  }

  /* What Meta charges for the message after the ones already charged. */
  function rateForNext(charged, bands) {
    for (const band of bands) {
      if (band.upTo === null || charged < BigInt(band.upTo)) return BigInt(band.microUsd);
    }
    return BigInt(bands[bands.length - 1].microUsd);
  }

  function countKind(kind, input, card) {
    const delivered = BigInt(input[kind] || 0);
    const freeInAds = shareOf(delivered, input.adShare && input.adShare[kind]);
    let left = delivered - freeInAds;
    let freeInTier = 0n;
    let freeInWindow = 0n;
    let freeLeft = 0n;

    if (kind === 'replies') {
      if (card.freeRepliesPerNumber === null) {
        freeInTier = left;
      } else {
        /* Spread evenly over the numbers, so the allowances simply add up. */
        const allowance = BigInt(card.freeRepliesPerNumber) * BigInt(input.numbers);
        freeInTier = left < allowance ? left : allowance;
        freeLeft = allowance - freeInTier;
      }
    }
    if (kind === 'utility' && card.utilityFreeInOpenWindow) {
      freeInWindow = shareOf(left, input.utilityInWindowBp);
    }
    const charged = left - freeInTier - freeInWindow;
    const bands = splitIntoBands(charged, card[kind]);
    const microUsd = bands.reduce((sum, b) => sum + b.count * b.microUsd, 0n);
    return { kind, delivered, freeInAds, freeInTier, freeInWindow, freeLeft,
      free: delivered - charged, charged, bands, microUsd };
  }

  /* Turns micro-dollars and provider fees into exact rand amounts and a total. */
  function moneyFor(microUsd, messages, monthlyFeeCents, input, vatPercent) {
    const fx = BigInt(input.fxE4);
    const spread = BigInt(input.spreadBp || 0);
    const vat = BigInt(vatPercent);
    const metaRand = microUsd * fx;
    const perMessage = BigInt(messages) * BigInt(input.feePerMessageE2 || 0) * 10n ** 10n;
    const perMonth = BigInt(monthlyFeeCents || 0) * 10n ** 12n;

    const exact = {
      meta: metaRand * WHOLE_BP * WHOLE_PERCENT,
      spread: metaRand * spread * WHOLE_PERCENT,
      vatOnMeta: input.vatOnMeta ? metaRand * (WHOLE_BP + spread) * vat : 0n,
      feePerMessage: perMessage * WHOLE_PERCENT,
      feePerMonth: perMonth * WHOLE_PERCENT,
      vatOnProvider: input.vatOnProvider ? (perMessage + perMonth) * vat : 0n
    };
    exact.total = exact.meta + exact.spread + exact.vatOnMeta +
      exact.feePerMessage + exact.feePerMonth + exact.vatOnProvider;
    return exact;
  }

  function toCents(exact) {
    const out = {};
    for (const key of Object.keys(exact)) out[key] = roundHalfUp(exact[key], CENT);
    return out;
  }

  function priceMonth(input, card, vatPercent) {
    const kinds = KINDS.map((kind) => countKind(kind, input, card));
    const microUsd = kinds.reduce((sum, k) => sum + k.microUsd, 0n);
    const messages = kinds.reduce((sum, k) => sum + k.delivered, 0n);
    const exact = moneyFor(microUsd, messages, input.feePerMonthCents, input, vatPercent);
    for (const k of kinds) {
      k.cents = roundHalfUp(k.microUsd * BigInt(input.fxE4) * WHOLE_BP * WHOLE_PERCENT, CENT);
    }
    return { kinds, microUsd, messages, exact, cents: toCents(exact) };
  }

  /*
    input, all whole numbers:
      replies, utility, marketing, authentication   delivered in the month
      numbers                                       business phone numbers, 1 or more
      adShare { replies, utility, marketing, authentication }  hundredths of a percent
      utilityInWindowBp    share of utility sent in an open 24 hour window, old rules only
      fxE4                 ten-thousandths of a rand per dollar, R17.73 is 177300
      spreadBp             bank spread, hundredths of a percent
      feePerMessageE2      provider fee, hundredths of a rand cent per message
      feePerMonthCents     provider fee, rand cents per month
      vatOnProvider, vatOnMeta   true or false
  */
  function monthly(input, rates) {
    const now = priceMonth(input, rates.current, rates.vatPercent);
    const before = priceMonth(input, rates.previous, rates.vatPercent);
    const c = now.cents;
    const shown = now.kinds.reduce((sum, k) => sum + k.cents, 0n) +
      c.spread + c.vatOnMeta + c.feePerMessage + c.feePerMonth + c.vatOnProvider;

    const next = {};
    for (const k of now.kinds) {
      const micro = k.kind === 'replies' && k.freeLeft > 0n ? 0n : rateForNext(k.charged, rates.current[k.kind]);
      const cost = moneyFor(micro, 1n, 0, input, rates.vatPercent).total;
      next[k.kind] = { microUsd: micro, randE4: roundHalfUp(cost, CENT / 100n) };
    }

    return {
      kinds: now.kinds,
      messages: now.messages,
      microUsd: now.microUsd,
      cents: c,
      totalCents: c.total,
      roundingCents: c.total - shown,          /* the lines are rounded for show, the total is not built from them */
      yearCents: roundHalfUp(now.exact.total * 12n, CENT),
      before: { kinds: before.kinds, totalCents: before.cents.total },
      differenceCents: c.total - before.cents.total,
      freeRepliesLeft: now.kinds[0].freeLeft,
      next
    };
  }

  /*
    One marketing campaign. sent is a whole number, deliveredBp and replyBp are
    hundredths of a percent, replyBp may be null when nobody gave a reply rate.
    The monthly provider fee is left out: you pay it with or without the campaign.
  */
  function campaign(input, rates) {
    const sent = BigInt(input.sent || 0);
    const delivered = roundHalfUp(sent * BigInt(input.deliveredBp), WHOLE_BP);
    const bands = splitIntoBands(delivered, rates.current.marketing);
    const microUsd = bands.reduce((sum, b) => sum + b.count * b.microUsd, 0n);
    const exact = moneyFor(microUsd, delivered, 0, input, rates.vatPercent);
    const cents = toCents(exact);
    const replies = input.replyBp === null || input.replyBp === undefined
      ? null : roundHalfUp(delivered * BigInt(input.replyBp), WHOLE_BP);
    const shown = cents.meta + cents.spread + cents.vatOnMeta + cents.feePerMessage + cents.vatOnProvider;
    return {
      sent, delivered, undelivered: sent - delivered, bands, microUsd, cents,
      totalCents: cents.total,
      roundingCents: cents.total - shown,
      replies,
      perReplyCents: replies ? roundHalfUp(exact.total, CENT * replies) : null
    };
  }

  /* Local calendar day as YYYY-MM-DD, from the date's own parts. */
  function localDay(date) {
    const two = (n) => String(n).padStart(2, '0');
    return date.getFullYear() + '-' + two(date.getMonth() + 1) + '-' + two(date.getDate());
  }

  function ratesMayHaveChanged(date, rates) {
    return localDay(date) >= rates.nextPossibleChange;
  }

  return { KINDS, roundHalfUp, splitIntoBands, monthly, campaign, localDay, ratesMayHaveChanged };
});
