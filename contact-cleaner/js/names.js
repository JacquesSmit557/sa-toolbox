/* names.js
   Splits full names and fixes shouting. A name already in mixed case is left exactly as it is,
   because its owner may well spell it that way. */

var Names = (function () {
  'use strict';

  var PARTICLES = /^(van|von|der|den|de|del|della|di|du|da|das|do|dos|la|le|ten|ter|te|zu|bin|ibn|v\.?d\.?)$/i;
  var TITLES = /^(mr|mrs|ms|miss|mx|dr|prof|adv|rev|pastor|ds|mnr|mev|mej|me|sir)\.?$/i;
  var NUMERALS = /^(ii|iii|iv|vi|vii)$/i;

  /* "Mc" is a trap in this country. McDonald takes two capitals, Mchunu and Mcunu take one.
     A consonant that cannot follow the click letter c settles it. For the rest there is a list. */
  var MC_SURE = /^mc[bcdfgjklmnpqrstvz]/i;
  var MC_LIST = /^mc(adam|adams|afee|alister|allister|alpine|anally|ardle|arthur|ateer|aulay|auley|auliffe|avoy|eachern|elroy|enroe|entee|entire|evoy|ewan|ewen|hale|hardy|hugh|ilroy|ilwraith|innes|inerney|inroy|intosh|intyre|isaac|iver|ivor|whirter|william|williams)$/i;

  function up(s) { return s.toLocaleUpperCase('en'); }
  function low(s) { return s.toLocaleLowerCase('en'); }
  function cap(s) { var c = String.fromCodePoint(s.codePointAt(0)); return up(c) + low(s.slice(c.length)); }

  function word(w, firstNames) {
    if (!w) return w;
    if (/^([^\W\d_]\.)+[^\W\d_]?\.?$/i.test(w)) return up(w);                       // j.p. or J.P
    if (NUMERALS.test(w)) return up(w);
    if (firstNames && /^[bcdfghjklmnpqrstvwxz]{2}$/i.test(w)) return up(w);          // JP, TJ, PJ
    if (firstNames && /^(aj|ej|oj|cj|dj|ap|ac)$/i.test(w)) return up(w);
    if (w.length > 3 && (MC_SURE.test(w) || MC_LIST.test(w))) return 'Mc' + cap(w.slice(2));
    var q = /^([dolnt])(['\u2019\u2018`])(.+)$/i.exec(w);
    if (q) return up(q[1]) + q[2] + cap(q[3]);                                       // O'Brien, D'Oliveira
    return cap(w);
  }
  function hyphens(w, firstNames) { return w.split('-').map(function (p) { return word(p, firstNames && w.indexOf('-') === -1); }).join('-'); }

  function shouting(s) {
    var letters = s.replace(/[^\p{L}]/gu, '');
    if (letters.length < 2) return letters.length === 1 && letters === low(letters);
    return letters === low(letters) || letters === up(letters);
  }

  /* role: 'first', 'last' or 'full' */
  function fixCase(text, role) {
    var s = text;
    if (!shouting(s)) return s;
    // two capitals on their own in a first name are initials, not shouting
    if (role === 'first' && /^\p{Lu}{1,2}$/u.test(s) && !/[AEIOUY]/.test(s)) return s;
    var words = s.split(' '), lastAt = words.length - 1;
    return words.map(function (w, i) {
      var firstPart = role === 'first' || (role === 'full' && i === 0);
      if (PARTICLES.test(w) && i < lastAt && (role === 'last' || i > 0)) return low(w);
      return hyphens(w, firstPart);
    }).join(' ');
  }

  function tidy(raw) {
    return String(raw == null ? '' : raw).replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '').replace(/[\s\u00a0]+/g, ' ').trim().replace(/^[",;]+|[",;]+$/g, '').trim();
  }

  /* {first, last, why[]} */
  function split(raw) {
    var s = tidy(raw), why = [], title = '';
    if (/^[=+@]|https?:/i.test(s)) return { first: s, last: '', why: why };   // a formula or a link is not a name to take apart
    var lead = s.split(' ');
    while (lead.length > 1 && TITLES.test(lead[0])) title += (title ? ' ' : '') + lead.shift();
    s = lead.join(' ');
    var fixed = fixCase(s, 'full');
    var first, last;
    var comma = /^([^,]+),\s*([^,]+)$/.exec(s);
    if (comma) {
      why.push('Surname came first, so the order was turned around.');
      last = fixCase(comma[1].trim(), 'last'); first = fixCase(comma[2].trim(), 'first');
      if (last !== comma[1].trim() || first !== comma[2].trim()) why.push('Capitals corrected.');
    } else {
      if (fixed !== s) why.push('Capitals corrected.');
      var words = fixed.split(' ');
      var at = -1;
      for (var i = 1; i < words.length - 1; i++) if (PARTICLES.test(words[i])) { at = i; break; }
      if (at > 1 && /^janse$/i.test(words[at - 1])) at--;
      if (at === -1) at = words.length > 1 ? words.length - 1 : 1;
      if (at === words.length - 1 && words.length > 2 && NUMERALS.test(words[at])) at--;
      first = words.slice(0, at).join(' '); last = words.slice(at).join(' ');
    }
    if (!title) { var t = first.split(' '); if (t.length > 1 && TITLES.test(t[0])) { title = t.shift(); first = t.join(' '); } }
    if (title) why.push('The title "' + title + '" was taken off.');
    return { first: first, last: last, why: why };
  }

  /* ---------- are these two the same person? ---------- */

  function tokens(first, last) {
    return (String(first || '') + ' ' + String(last || '')).normalize('NFD').replace(/[\u0300-\u036f'\u2019`]/g, '').toLowerCase().split(/[^\p{L}\d]+/u).filter(function (w) { return w && !PARTICLES.test(w) && !TITLES.test(w); });
  }
  /* Only a full match or an initial counts. Jan and Janine, Maria and Mario or Chris and Christine are
     one or two letters apart and are different people, so a near miss is a question, never a match. */
  function alike(a, b) {
    return a === b || (Math.min(a.length, b.length) === 1 && a[0] === b[0]);
  }
  var GENERATION = /^(jr|jnr|junior|sr|snr|senior|ii|iii|iv)$/;
  /* 'same', 'different' or 'unknown' when one of them has no name */
  function compare(a, b) {
    var x = a.tokens || tokens(a.first, a.last), y = b.tokens || tokens(b.first, b.last);
    if (!x.length || !y.length) return 'unknown';
    if (x.join(' ') === y.join(' ')) return 'same';
    function generation(list) { return list.filter(function (w) { return GENERATION.test(w); }).join(' '); }
    if (generation(x) !== generation(y)) return 'different';                       // a father and a son
    var few = (x.length <= y.length ? x : y), rest = (few === x ? y : x).slice();
    var ok = few.every(function (w) {
      for (var i = 0; i < rest.length; i++) if (alike(w, rest[i])) { rest.splice(i, 1); return true; }
      return false;
    });
    return ok ? 'same' : 'different';
  }

  return { fixCase: fixCase, split: split, tidy: tidy, tokens: tokens, compare: compare };
})();
if (typeof module !== 'undefined') module.exports = Names;
