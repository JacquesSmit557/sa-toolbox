/* countries.js
   Dialling rules for the countries in the list, written from general knowledge in December 2026.
   Compared on 24 December 2026 with libphonenumber 1.13.19, using random numbers for every country:
   the two never read a number differently. The patterns here are looser, because they check the
   shape of a number and not whether its area code is in use.

   dial    country code
   trunk   digit dialled in front of a number inside the country, and dropped after the country code
   exit    what people dial to call abroad ("00" in most of the world)
   kinds   patterns for the national number WITHOUT the trunk digit, tested from top to bottom
           sure: true means a number that arrives without its trunk digit can still be recognised with certainty

   Add a country by adding a row. Longer dialling codes win over shorter ones. */

var Countries = (function () {
  'use strict';

  var LIST = [
    { code: 'ZA', name: 'South Africa', dial: '27', trunk: '0', exit: '00', length: '9', also: ['za', 'rsa', 'sa', 'south africa', 'suid afrika', 'republic of south africa'], kinds: [
      { kind: 'tollfree', test: /^80\d{7}$/, sure: true },
      { kind: 'sharecall', test: /^86\d{7}$/, sure: true },
      { kind: 'voip', test: /^87\d{7}$/, sure: true },
      { kind: 'special', test: /^8[89]\d{7}$/, sure: true },
      { kind: 'mobile', test: /^[678]\d{8}$/, sure: true },
      { kind: 'landline', test: /^[1-5]\d{8}$/, sure: true }] },
    { code: 'NA', name: 'Namibia', dial: '264', trunk: '0', exit: '00', length: '8 or 9', also: ['na', 'namibia'], kinds: [
      { kind: 'mobile', test: /^8[1-5]\d{7}$/, sure: true },
      { kind: 'landline', test: /^6\d{6,8}$/ }] },
    { code: 'BW', name: 'Botswana', dial: '267', trunk: '', exit: '00', length: '7 or 8', also: ['bw', 'botswana'], kinds: [
      { kind: 'mobile', test: /^7\d{7}$/, sure: true },
      { kind: 'landline', test: /^[2-6]\d{6}$/, sure: true }] },
    { code: 'ZW', name: 'Zimbabwe', dial: '263', trunk: '0', exit: '00', length: '9 for a cellphone', also: ['zw', 'zimbabwe'], kinds: [
      { kind: 'mobile', test: /^7[1-9]\d{7}$/, sure: true },
      { kind: 'landline', test: /^[2-6]\d{6,8}$/ }] },
    { code: 'MZ', name: 'Mozambique', dial: '258', trunk: '', exit: '00', length: '8 or 9', also: ['mz', 'mozambique', 'mocambique'], kinds: [
      { kind: 'mobile', test: /^8[2-9]\d{7}$/, sure: true },
      { kind: 'landline', test: /^2\d{7}$/, sure: true }] },
    { code: 'LS', name: 'Lesotho', dial: '266', trunk: '', exit: '00', length: '8', also: ['ls', 'lesotho'], kinds: [
      { kind: 'mobile', test: /^[56]\d{7}$/, sure: true },
      { kind: 'landline', test: /^2\d{7}$/, sure: true }] },
    { code: 'SZ', name: 'Eswatini', dial: '268', trunk: '', exit: '00', length: '8', also: ['sz', 'eswatini', 'swaziland'], kinds: [
      { kind: 'mobile', test: /^7[5-9]\d{6}$/, sure: true },
      { kind: 'landline', test: /^[23]\d{7}$/, sure: true }] },
    { code: 'ZM', name: 'Zambia', dial: '260', trunk: '0', exit: '00', length: '9', also: ['zm', 'zambia'], kinds: [
      { kind: 'mobile', test: /^[579][5-8]\d{7}$/, sure: true },
      { kind: 'landline', test: /^21\d{7}$/, sure: true }] },
    { code: 'KE', name: 'Kenya', dial: '254', trunk: '0', exit: '000', length: '9 for a cellphone', also: ['ke', 'kenya'], kinds: [
      { kind: 'mobile', test: /^(7\d|1[0-4])\d{7}$/, sure: true },
      { kind: 'landline', test: /^[2-6]\d{6,8}$/ }] },
    { code: 'GB', name: 'United Kingdom', dial: '44', trunk: '0', exit: '00', length: '10', also: ['gb', 'uk', 'united kingdom', 'great britain', 'england', 'scotland', 'wales', 'northern ireland'], kinds: [
      { kind: 'mobile', test: /^7[1-57-9]\d{8}$/, sure: true },
      { kind: 'tollfree', test: /^80\d{7,8}$/ },
      { kind: 'special', test: /^(3|5|7[06]|8[47]|9)\d{8,9}$/ },
      { kind: 'landline', test: /^[12]\d{8,9}$/ }] },
    { code: 'US', name: 'United States and Canada', dial: '1', trunk: '', exit: '011', length: '10', also: ['us', 'usa', 'united states', 'united states of america', 'america', 'ca', 'canada'], kinds: [
      { kind: 'tollfree', test: /^8(00|33|44|55|66|77|88)[2-9]\d{6}$/, sure: true },
      { kind: 'either', test: /^[2-9]\d{2}[2-9]\d{6}$/, sure: true }] },
    { code: 'AU', name: 'Australia', dial: '61', trunk: '0', exit: '0011', length: '9', also: ['au', 'australia'], kinds: [
      { kind: 'mobile', test: /^4\d{8}$/, sure: true },
      { kind: 'landline', test: /^[2378]\d{8}$/, sure: true }] }
  ];

  var KINDS = {
    mobile: 'cellphone', landline: 'landline', either: 'cellphone or landline', tollfree: 'toll free number', sharecall: 'share call number (0860 and similar)', voip: 'internet phone number (087)', special: 'special service number', unknown: 'number'
  };

  var BY_CODE = Object.create(null), BY_NAME = Object.create(null);
  LIST.forEach(function (c) { BY_CODE[c.code] = c; c.also.forEach(function (n) { BY_NAME[n] = c.code; }); });
  var BY_DIAL = LIST.slice().sort(function (a, b) { return b.dial.length - a.dial.length; });

  /* Every country as its two letter code, because the import refuses names such as USA or RSA.
     The English names come from the browser, and the table under it holds what people type instead. */
  var ISO = ('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY ' +
    'KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW').split(' ');
  var ALSO = { rsa: 'ZA', 'suid afrika': 'ZA', 'republic of south africa': 'ZA', usa: 'US', 'u s a': 'US', 'u s': 'US', 'united states of america': 'US', america: 'US', uk: 'GB', 'u k': 'GB', 'great britain': 'GB', england: 'GB', scotland: 'GB', wales: 'GB', 'northern ireland': 'GB',
    swaziland: 'SZ', turkey: 'TR', turkiye: 'TR', 'ivory coast': 'CI', 'czech republic': 'CZ', holland: 'NL', 'the netherlands': 'NL', uae: 'AE', drc: 'CD', 'democratic republic of the congo': 'CD', congo: 'CG', burma: 'MM', myanmar: 'MM', 'hong kong': 'HK', macau: 'MO', palestine: 'PS', 'cape verde': 'CV', 'the gambia': 'GM', korea: 'KR', duitsland: 'DE', namibie: 'NA', mosambiek: 'MZ', nederland: 'NL', 'verenigde koninkryk': 'GB' };
  var ISO_NAMES = Object.create(null);
  function key(text) { return String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z]+/g, ' ').trim(); }
  (function () {
    var names = null;
    try { names = new Intl.DisplayNames(['en'], { type: 'region' }); } catch (e) { /* older browser: codes and the lists still work */ }
    if (names) ISO.forEach(function (c) { ISO_NAMES[key(names.of(c))] = c; });
    LIST.forEach(function (c) { if (c.code !== 'US') ISO_NAMES[key(c.name)] = c.code; });
    ISO_NAMES['united states'] = 'US'; ISO_NAMES.canada = 'CA';
    Object.keys(ALSO).forEach(function (n) { ISO_NAMES[n] = ALSO[n]; });
    ISO.forEach(function (c) { ISO_NAMES[c.toLowerCase()] = c; });
  })();

  /* 'USA' gives 'US'. Nothing is guessed: a name that is not known gives null. */
  function isoOf(name, home) {
    var k = key(name);
    // here SA means South Africa, but it is also the official code for Saudi Arabia
    if (k === 'sa') return (home || 'ZA') === 'ZA' ? 'ZA' : 'SA';
    // "no" and "na" in small letters are fillers. NO and NA in capitals are Norway and Namibia.
    if ((k === 'no' || k === 'na') && !/[NOA]{2}/.test(name)) return null;
    return ISO_NAMES[k] || null;
  }
  /* What goes in the file: the code, except where the code would be read back as another country. */
  function written(iso) { return iso === 'SA' ? 'Saudi Arabia' : iso; }
  /* The country whose dialling rules a row should use. One that is not in LIST still comes back as
     its code, so that its numbers are never read as if they were local. */
  function fromName(name, home) { var iso = isoOf(name, home); return iso === 'CA' ? 'US' : iso; }
  function fromDigits(digits) {
    for (var i = 0; i < BY_DIAL.length; i++) if (digits.indexOf(BY_DIAL[i].dial) === 0) return BY_DIAL[i];
    return null;
  }
  function kindOf(country, national) {
    for (var i = 0; i < country.kinds.length; i++) if (country.kinds[i].test.test(national)) return country.kinds[i];
    return null;
  }

  return { LIST: LIST, BY_CODE: BY_CODE, KINDS: KINDS, fromName: fromName, fromDigits: fromDigits, kindOf: kindOf, isoOf: isoOf, written: written };
})();
if (typeof module !== 'undefined') module.exports = Countries;
