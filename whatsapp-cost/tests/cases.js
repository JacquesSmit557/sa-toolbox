/*
  Every assertion, shared by Node (tests/run.js) and the browser (tests/index.html).
  The worked examples are done by hand in the comments, so they check the engine
  and not the other way round. "$" is US dollars, the rate is R17.73 to the dollar.
*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TestCases = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return function (t, lib) {
    const { rates, engine, inputs, format, samples } = lib;
    const base = { replies: 0, utility: 0, marketing: 0, authentication: 0, numbers: 1, adShare: {},
      utilityInWindowBp: 0, fxE4: 177300, spreadBp: 0, feePerMessageE2: 0, feePerMonthCents: 0,
      vatOnProvider: false, vatOnMeta: false };
    const month = (x) => engine.monthly(Object.assign({}, base, x), rates);
    const total = (x) => month(x).totalCents;
    const kind = (r, name) => r.kinds.find((k) => k.kind === name);
    const sample = (id, mode) => inputs.read(Object.assign(inputs.start(), samples.find((s) => s.id === id).raw, { mode: mode || 'month' }));

    t.group('Worked examples, by hand');
    /*
      Hair salon: 640 replies, 420 utility, 300 marketing, 1 number.
        Replies    640 is under 1 000, so            $0.00
        Utility    420 x 0.0095 =                    $3.99    x 17.73 =  R70.7427
        Marketing  300 x 0.0379 =                   $11.37    x 17.73 = R201.5901
        Total                                       $15.36    x 17.73 = R272.3328   R272.33
      Before October: 420 x 0.0076 = 3.192, + 11.37 = $14.562 x 17.73 = R258.18426  R258.18
        Difference R14.15. Year: 272.3328 x 12 = 3267.9936 = R3 267.99
    */
    let r = engine.monthly(sample('salon').month, rates);
    t.equal('salon total is R272.33', r.totalCents, 27233);
    t.equal('salon utility line is R70.74', kind(r, 'utility').cents, 7074);
    t.equal('salon marketing line is R201.59', kind(r, 'marketing').cents, 20159);
    t.equal('salon before October is R258.18', r.before.totalCents, 25818);
    t.equal('salon pays R14.15 more', r.differenceCents, 1415);
    t.equal('salon year is R3 267.99', r.yearCents, 326799);
    t.equal('salon has 360 free replies left', r.freeRepliesLeft, 360);
    /*
      Courier desk: 5 200 replies, 18 000 utility, 3 numbers, 10% of utility in an open window.
        Replies    5 200 - 3 000 free = 2 200 x 0.0095 =  $20.90
        Utility    18 000 x 0.0095 =                     $171.00
        Total      $191.90 x 17.73 = R3 402.387                       R3 402.39
      Before: replies free. 18 000 - 1 800 in the window = 16 200 x 0.0076 = $123.12
        x 17.73 = R2 182.9176                                         R2 182.92
        Difference R1 219.47
    */
    r = engine.monthly(sample('courier').month, rates);
    t.equal('courier total is R3 402.39', r.totalCents, 340239);
    t.equal('courier charged replies are 2 200', kind(r, 'replies').charged, 2200);
    t.equal('courier before October is R2 182.92', r.before.totalCents, 218292);
    t.equal('courier pays R1 219.47 more', r.differenceCents, 121947);
    /*
      Online shop: 3 800 replies (30% in ad windows), 2 600 utility, 6 000 marketing, 900 codes,
      1 number, 2.5% bank spread, provider 5c a message and R450 a month, VAT on the provider.
        Replies    30% of 3 800 = 1 140 free. 2 660 left - 1 000 = 1 660 x 0.0095 = $15.77 = R279.6021
        Utility    2 600 x 0.0095 =  $24.70 = R437.931
        Marketing  6 000 x 0.0379 = $227.40 = R4 031.802
        Codes      900 x 0.0095   =   $8.55 = R151.5915
        Meta       $276.42 x 17.73 = R4 900.9266
        Spread     2.5% of that    =   R122.523165
        Provider   13 300 x 5c     =   R665.00, plus R450.00
        VAT        15% of 1 115    =   R167.25
        Total      R6 305.699765                                      R6 305.70
      The rounded lines add to 279.60 + 437.93 + 4 031.80 + 151.59 + 122.52 + 665.00 + 450.00
      + 167.25 = R6 305.69, so the slip shows R0.01 of rounding.
      Before: 2 600 x 0.0076 + 227.40 + 900 x 0.0076 = 19.76 + 227.40 + 6.84 = $254.00
        x 17.73 = 4 503.42, x 1.025 = 4 616.0055, + 1 282.25 = 5 898.2555   R5 898.26
    */
    r = engine.monthly(sample('shop').month, rates);
    t.equal('shop total is R6 305.70', r.totalCents, 630570);
    t.equal('shop lines', r.kinds.map((k) => k.cents), [27960, 43793, 403180, 15159]);
    t.equal('shop bank spread is R122.52', r.cents.spread, 12252);
    t.equal('shop provider fees are R665 and R450', [r.cents.feePerMessage, r.cents.feePerMonth], [66500, 45000]);
    t.equal('shop VAT on the provider is R167.25', r.cents.vatOnProvider, 16725);
    t.equal('shop slip shows one cent of rounding', r.roundingCents, 1);
    t.equal('shop before October is R5 898.26', r.before.totalCents, 589826);

    t.group('Rate card');
    t.equal('marketing 1 000 at $0.0379 = $37.90 = R671.967', total({ marketing: 1000 }), 67197);
    t.equal('marketing cost the same before October', month({ marketing: 1000 }).differenceCents, 0);
    t.equal('1 000 codes at $0.0095 = $9.50 = R168.435, half a cent rounds up', total({ authentication: 1000 }), 16844);
    t.equal('1 000 codes before October, $7.60 = R134.748', month({ authentication: 1000 }).before.totalCents, 13475);
    t.equal('authentication international is on the card only', rates.authenticationInternationalMicroUsd, 20000);
    t.equal('dates on the card', [rates.effectiveFrom, rates.checked, rates.nextPossibleChange], ['2026-10-01', '2026-12-30', '2027-04-01']);
    t.ok('every rate is a whole number of micro-dollars', [rates.current, rates.previous].every((c) => engine.KINDS.every((k) => c[k].every((b) => Number.isInteger(b.microUsd)))));
    t.ok('bands climb and the last has no limit', engine.KINDS.every((k) => rates.current[k].every((b, i, all) => (i === all.length - 1 ? b.upTo === null : b.upTo > (i ? all[i - 1].upTo : 0)))));

    t.group('Free replies');
    const reply = (n, numbers) => kind(month({ replies: n, numbers: numbers || 1 }), 'replies');
    t.equal('999 on one number: none charged, one left', [reply(999).charged, reply(999).freeLeft], [0, 1]);
    t.equal('1 000 on one number: none charged, none left', [reply(1000).charged, reply(1000).freeLeft], [0, 0]);
    t.equal('1 001 on one number: one charged', reply(1001).charged, 1);
    t.equal('the 1 001st reply costs $0.0095 = 16.8435c, so 17c', total({ replies: 1001 }), 17);
    t.equal('2 999 on three numbers: one left', reply(2999, 3).freeLeft, 1);
    t.equal('3 000 on three numbers: none charged', reply(3000, 3).charged, 0);
    t.equal('3 001 on three numbers: one charged', reply(3001, 3).charged, 1);
    t.equal('all replies were free before October', month({ replies: 50000 }).before.totalCents, 0);
    t.equal('utility never uses the free replies', kind(month({ utility: 10 }), 'utility').charged, 10);

    t.group('Volume bands');
    const usd = (x) => month(x).microUsd;
    t.equal('utility 100 000 = $950.00', usd({ utility: 100000 }), 950000000);
    t.equal('utility 100 000 = R16 843.50', total({ utility: 100000 }), 1684350);
    t.equal('utility 100 001 adds one at $0.0090', usd({ utility: 100001 }), 950009000);
    t.equal('utility 100 001 = $950.009 = R16 843.65957', total({ utility: 100001 }), 1684366);
    t.equal('utility 1 000 000 = 950 + 900 000 x 0.0090 = $9 050', usd({ utility: 1000000 }), 9050000000);
    t.equal('utility 1 000 001 adds one at $0.0086', usd({ utility: 1000001 }), 9050008600);
    t.equal('utility 4 500 000 = 9 050 + 3 500 000 x 0.0086 = $39 150', usd({ utility: 4500000 }), 39150000000);
    t.equal('utility 40 000 000 = 39 150 + 35 500 000 x 0.0081 = $326 700', usd({ utility: 40000000 }), 326700000000);
    t.equal('utility 80 000 001 = 326 700 + 304 000 + 0.0071', usd({ utility: 80000001 }), 630700007100);
    t.equal('codes 300 000 = $2 850', usd({ authentication: 300000 }), 2850000000);
    t.equal('codes 300 001 adds one at $0.0090', usd({ authentication: 300001 }), 2850009000);
    t.equal('codes 2 000 000 = 2 850 + 1 700 000 x 0.0090 = $18 150', usd({ authentication: 2000000 }), 18150000000);
    t.equal('codes 40 000 001 = 18 150 + 68 800 + 81 000 + 152 000 + 0.0071', usd({ authentication: 40000001 }), 319950007100);
    t.equal('marketing has no band at any size', usd({ marketing: 5000000 }), 189500000000);
    t.equal('utility and codes do not share a band', usd({ utility: 100000, authentication: 1 }), 950009500);
    t.equal('free ad messages do not count towards a band', usd({ utility: 200000, adShare: { utility: 5000 } }), 950000000);
    t.equal('100 001 is split in two', kind(month({ utility: 100001 }), 'utility').bands.map((b) => [b.count, b.microUsd]), [[100000, 9500], [1, 9000]]);

    t.group('Free ad windows');
    r = month({ replies: 2000, adShare: { replies: 5000 } });
    t.equal('half of 2 000 replies in ads leaves 1 000, all free', [kind(r, 'replies').freeInAds, kind(r, 'replies').freeInTier, r.totalCents], [1000, 1000, 0]);
    t.equal('100% of marketing in ads costs nothing', total({ marketing: 900, adShare: { marketing: 10000 } }), 0);
    t.equal('a part message is never counted as free: 50% of 3 is 1', kind(month({ marketing: 3, adShare: { marketing: 5000 } }), 'marketing').freeInAds, 1);
    t.equal('ad messages leave first, then the open window: 100 - 20 - 40 = 40', kind(month({ utility: 100, adShare: { utility: 2000 }, utilityInWindowBp: 5000 }).before, 'utility').charged, 40);
    t.equal('utility in the open window is charged now', kind(month({ utility: 100, utilityInWindowBp: 10000 }), 'utility').charged, 100);

    t.group('Rand, fees and VAT');
    t.equal('nothing sent costs nothing', total({}), 0);
    t.equal('nothing sent still pays the monthly fee', total({ feePerMonthCents: 45000 }), 45000);
    t.equal('spread 3% on $10 of marketing-size cost: 1 000 x 0.0379 x 17.73 x 1.03 = 692.12601', total({ marketing: 1000, spreadBp: 300 }), 69213);
    /* $37.90 = R671.967. VAT 15% = R100.79505. Total R772.76205. */
    t.equal('VAT on Meta', [month({ marketing: 1000, vatOnMeta: true }).cents.vatOnMeta, total({ marketing: 1000, vatOnMeta: true })], [10080, 77276]);
    t.equal('VAT on Meta leaves provider fees alone', month({ marketing: 1, feePerMonthCents: 10000, vatOnMeta: true }).cents.vatOnProvider, 0);
    t.equal('provider fee covers free messages too: 500 x 2.5c = R12.50', total({ replies: 500, feePerMessageE2: 250 }), 1250);
    t.equal('exactly half a cent rounds up', total({ replies: 1, feePerMessageE2: 50 }), 1);
    t.equal('just under half a cent rounds down', total({ replies: 1, feePerMessageE2: 49 }), 0);
    t.equal('a finer exchange rate counts: 100 000 utility at 17.7345 = R16 847.775', total({ utility: 100000, fxE4: 177345 }), 1684778);
    t.equal('a thousand million marketing messages: $37 900 000 = R671 967 000', total({ marketing: 1000000000 }), 67196700000);
    t.equal('at huge volume utility can cost less than before', month({ utility: 1000000000 }).differenceCents < 0n, true);

    t.group('One more message');
    /* 0.0095 x 17.73 = 0.168435. 0.0379 x 17.73 = 0.671967. 0.0090 x 17.73 = 0.15957. Shown to 4 places. */
    t.equal('one more marketing message is R0.6720', month({}).next.marketing.randE4, 6720);
    t.equal('one more utility message is R0.1684', month({}).next.utility.randE4, 1684);
    t.equal('a reply inside the free tier is R0', month({ replies: 999 }).next.replies.randE4, 0);
    t.equal('a reply past the free tier is R0.1684', month({ replies: 1000 }).next.replies.randE4, 1684);
    t.equal('utility message 100 000 is still $0.0095', month({ utility: 99999 }).next.utility.microUsd, 9500);
    t.equal('utility message 100 001 is $0.0090', month({ utility: 100000 }).next.utility.microUsd, 9000);
    t.equal('one more includes the provider fee and its VAT: 5c x 1.15', month({ feePerMessageE2: 500, vatOnProvider: true }).next.replies.randE4, 575);

    t.group('Campaign');
    /*
      2 000 sent, 95% delivered = 1 900. 1 900 x 0.0379 = $72.01 x 17.73 = R1 276.7373.
      8% reply = 152 people. 1 276.7373 / 152 = R8.39958.
    */
    const camp = (x) => engine.campaign(Object.assign({}, base, { sent: 2000, deliveredBp: 9500, replyBp: 800 }, x), rates);
    r = camp({});
    t.equal('1 900 of 2 000 arrive and cost R1 276.74', [r.delivered, r.undelivered, r.totalCents], [1900, 100, 127674]);
    t.equal('152 replies at R8.40 each', [r.replies, r.perReplyCents], [152, 840]);
    t.equal('no reply rate, no cost per reply', [camp({ replyBp: null }).replies, camp({ replyBp: null }).perReplyCents], [null, null]);
    t.equal('0% replies does not divide by zero', camp({ replyBp: 0 }).perReplyCents, null);
    t.equal('nothing delivered costs nothing', camp({ deliveredBp: 0 }).totalCents, 0);
    t.equal('the monthly fee stays out of a campaign', camp({ feePerMonthCents: 99900 }).totalCents, 127674);
    /* 1 276.7373 + 1 900 x 5c = 95.00, VAT on it 14.25. Total 1 385.9873. */
    t.equal('provider fee and VAT on a campaign', camp({ feePerMessageE2: 500, vatOnProvider: true }).totalCents, 138599);

    t.group('Typed numbers');
    const n = (s, o) => { const g = inputs.parseCount(s, Object.assign({ blank: 0 }, o)); return g.ok ? g.value : 'error'; };
    const d = (s, o) => { const g = inputs.parseDecimal(s, Object.assign({ places: 4, max: 1000 }, o)); return g.ok ? g.value : 'error'; };
    t.equal('blank count is zero', n('  '), 0);
    t.equal('1200, 1 200 and 1,200 are the same count', [n('1200'), n('1 200'), n('1,200'), n('1\u00A0200')], [1200, 1200, 1200, 1200]);
    t.equal('a decimal count is refused', [n('1.5'), n('1,5'), n('12.0')], ['error', 'error', 'error']);
    t.equal('a negative count is refused', [n('-5'), n('- 5')], ['error', 'error']);
    t.equal('odd grouping and words are refused', [n('1 2'), n('12,34'), n('abc'), n('1e6')], ['error', 'error', 'error', 'error']);
    t.equal('the most is a thousand million', [n('1000000000'), n('1000000001')], [1000000000, 'error']);
    t.equal('zero phone numbers is refused', n('0', { min: 1 }), 'error');
    t.equal('17,73 and 17.73 and R17,73 are the same rate', [d('17,73'), d('17.73'), d('R17,73'), d('R 17.73')], [177300, 177300, 177300, 177300]);
    t.equal('17,730 can only be a decimal when the most is 1 000', d('17,730'), 177300);
    t.equal('1,000 in a money box is asked about, not guessed', d('1,000', { places: 2, max: 10000000 }), 'error');
    t.equal('1 000,50 and 1,000.50 and 1.000,50 agree', [d('1 000,50', { places: 2, max: 9999 }), d('1,000.50', { places: 2, max: 9999 }), d('1.000,50', { places: 2, max: 9999 })], [100050, 100050, 100050]);
    t.equal('no digits, two marks and a minus are refused', [d(','), d('1,2,3'), d('-1'), d('')], ['error', 'error', 'error', 'error']);
    t.equal('too many places is refused', d('17.73456'), 'error');
    t.equal('percent sign is fine, over 100 is not', [d('2,5%', { places: 2, max: 100 }), d('100', { places: 2, max: 100 }), d('100,01', { places: 2, max: 100 })], [250, 10000, 'error']);

    t.group('The form');
    let raw = Object.assign(inputs.start(), { utility: '-1', rand: '' });
    t.equal('errors name their boxes', Object.keys(inputs.read(raw).errors), ['utility', 'rand']);
    t.equal('no sum is made while a box is wrong', inputs.read(raw).month, null);
    t.ok('campaign mode ignores a wrong month box', inputs.read(Object.assign(inputs.start(), { utility: '-1', mode: 'campaign' })).ok);
    t.equal('a fresh page costs nothing', engine.monthly(inputs.read(inputs.start()).month, rates).totalCents, 0);
    t.ok('17,73 typed in the page gives the same total', total({ marketing: 1000, fxE4: inputs.read(Object.assign(inputs.start(), { rand: '17,73' })).month.fxE4 }) === 67197n);

    t.group('Share link');
    raw = Object.assign(inputs.start(), samples[2].raw, { rand: '18,05' });
    t.equal('a link brings every box back', inputs.fromHash(inputs.toHash(raw)), raw);
    t.equal('a fresh page has no link part', inputs.toHash(inputs.start()), '');
    t.equal('nothing usable gives null', [inputs.fromHash(''), inputs.fromHash('#slip'), inputs.fromHash('#%E0%A4%A=1')], [null, null, null]);
    t.equal('a planted script is dropped', inputs.fromHash('#utility=%3Cimg%20src%3Dx%3E'), null);
    t.equal('built-in object names are not boxes', inputs.fromHash('#__proto__=1&constructor=2&mode=nonsense'), null);
    t.equal('a bad number survives as typed, for the page to explain', inputs.fromHash('#utility=-5').utility, '-5');

    t.group('Words and dates');
    t.equal('rand', [format.rand(630570n), format.rand(5n), format.rand(-1415n), format.rand(0n)], ['R6\u00A0305.70', 'R0.05', '-R14.15', 'R0.00']);
    t.equal('rates and percent', [format.dollarRate(37900), format.exchange(177300), format.exchange(177345), format.percent(250), format.percent(1500)], ['$0.0379', 'R17.73', 'R17.7345', '2.5%', '15%']);
    t.equal('1 January 2027: South Africa did not change, so no warning', engine.ratesMayHaveChanged(new Date(2027, 0, 1, 0, 0), rates), false);
    t.equal('31 March: rates still stand', engine.ratesMayHaveChanged(new Date(2027, 2, 31, 23, 59), rates), false);
    t.equal('1 April: rates may have changed', engine.ratesMayHaveChanged(new Date(2027, 3, 1, 0, 0), rates), true);
    t.equal('the day comes from local parts', engine.localDay(new Date(2027, 0, 1, 0, 30)), '2027-01-01');
    let m = sample('shop').month;
    let text = format.monthSummary(m, engine.monthly(m, rates), rates, false);
    t.ok('summary has the total, the rate date and the estimate line', text.includes('R6 305.70') && text.includes('30 December 2026') && text.includes(format.ESTIMATE));
    t.ok('summary warns once the rates may be old', format.monthSummary(m, engine.monthly(m, rates), rates, true).includes('Meta may have changed its rates'));
    t.ok('no long dashes in any text', !/[\u2013\u2014]/.test(text + JSON.stringify(rates)));
    m = month({ utility: 100001 });
    t.ok('using a second band says where the bands come from', format.monthAssumptions(Object.assign({}, base, { utility: 100001 }), m, rates).join(' ').includes('calypso.so'));
    m = sample('salon', 'campaign').campaign;
    /* Salon: 300 x 95% = 285 x 0.0379 = $10.8015 x 17.73 = R191.510595. 12% of 285 = 34.2, so 34 replies. */
    text = format.campaignSummary(m, engine.campaign(m, rates), rates, false);
    t.ok('campaign summary', text.includes('R191.51') && text.includes('Replies at 12%: 34') && text.includes(format.ESTIMATE));
  };
});
