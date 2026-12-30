/*
  Every rate, date and assumption the calculator uses. This is the file to edit
  when Meta publishes a new rate card. No formulas live here.

  Rates are whole micro-dollars per delivered message: 37900 means US$0.0379.
  One micro-dollar is one ten-thousandth of a US cent, so nothing is a fraction.

  A band's "upTo" is the last message in the month that gets that rate.
  null means "no upper limit". Each rate covers only the messages in its band.
*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WhatsAppRates = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return {
    country: 'South Africa',
    currency: 'US dollars per delivered message, Meta only, before VAT and provider fees',
    effectiveFrom: '2026-10-01',
    checked: '2026-12-30',
    /* Meta can only change rates on the first day of a quarter. The 1 January 2027
       update was announced and leaves South Africa as it is, so the next is April. */
    nextPossibleChange: '2027-04-01',

    sources: [
      { name: 'Meta, "Pricing on the WhatsApp Business Platform", developer page', gives: 'how charging works: delivered messages, categories, free windows, volume tiers' },
      { name: 'calypso.so, published copy of the 1 October 2026 rate card', gives: 'South African rates and the volume bands' },
      { name: 'ik.io, published copy of the 1 October 2026 rate card', gives: 'South African rates' },
      { name: 'chatmaxima.com, published copy of the 1 October 2026 rate card', gives: 'South African rates, and the same discounted rates without the band limits' },
      { name: 'HighLevel, notice of Meta\'s 1 January 2027 rate update', gives: 'only India, Indonesia and Colombia change, so South Africa stays the same' },
      { name: 'cosend.app, published copy of the 1 January 2027 rate card', gives: 'South African rates, unchanged' }
    ],
    bandWarning: 'The limits of the volume bands come from one published copy of the rate card (calypso.so). Check them against Meta\'s own rate card before you rely on them.',

    current: {
      replies: [{ upTo: null, microUsd: 9500 }],
      utility: [
        { upTo: 100000, microUsd: 9500 },
        { upTo: 1000000, microUsd: 9000 },
        { upTo: 4500000, microUsd: 8600 },
        { upTo: 40000000, microUsd: 8100 },
        { upTo: 80000000, microUsd: 7600 },
        { upTo: null, microUsd: 7100 }
      ],
      marketing: [{ upTo: null, microUsd: 37900 }],
      authentication: [
        { upTo: 300000, microUsd: 9500 },
        { upTo: 2000000, microUsd: 9000 },
        { upTo: 10000000, microUsd: 8600 },
        { upTo: 20000000, microUsd: 8100 },
        { upTo: 40000000, microUsd: 7600 },
        { upTo: null, microUsd: 7100 }
      ],
      freeRepliesPerNumber: 1000,   /* per phone number, per calendar month, no rollover. null means all free */
      utilityFreeInOpenWindow: false
    },

    /* What the same messages cost before 1 October 2026. Flat rates only: any
       volume discount that applied then is not modelled. */
    previous: {
      replies: [{ upTo: null, microUsd: 0 }],
      utility: [{ upTo: null, microUsd: 7600 }],
      marketing: [{ upTo: null, microUsd: 37900 }],
      authentication: [{ upTo: null, microUsd: 7600 }],
      freeRepliesPerNumber: null,
      utilityFreeInOpenWindow: true
    },

    /* On the rate card, shown on the page, not used in any sum. */
    authenticationInternationalMicroUsd: 20000,

    exchange: { randPerDollar: '17.73', date: '2026-12-23' },
    vatPercent: 15,
    freeEntryPoint: { answerWithinHours: 24, openUpToDays: 7 }
  };
});
