/* phones.js
   One cell in, zero or more phone numbers out, in the +27821234567 form.

   The rule for everything here: change the way a number is written, never which number it is.
   No digit is ever added, dropped or guessed, apart from the dialling prefixes 0, 00 and the country code.
   Anything that is not certain comes back as a problem for a person to look at, with a suggestion
   only when there is a sensible one. */

var Phones = (function (Countries, Fields) {
  'use strict';

  var LABEL_FRONT = /^\(?(telephone|tel|cellphone|cell|mobile|mob|phone|work|home|office|whatsapp|wa|sms|sel|selfoon|[wthcm])\)?\s*(no|nr)?\s*[:.\-]?\s*(?=[+(\d])/i;
  var LABEL_BACK = /\s*[(\[]?\b(telephone|tel|cellphone|cell|mobile|mob|phone|work|home|office|whatsapp|wa|sms|sel|selfoon|[wthcmo])\b[)\]]?\s*$/i;
  var EXTENSION = /\s*[,;]?\s*\(?(?:ext(?:ension)?|uitb(?:reiding)?|x)\.?\s*:?\s*(\d{1,6})\)?$/i;
  var SPLIT = /\s*(?::::|[\/;|,\n\r&]+|\b(?:or|and|of|en)\b)\s*/i;
  var SCIENTIFIC = /^\+?\d+(?:[.,]\d+)?e\+?\d+$/i;

  function tidy(raw) {
    return String(raw).replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '').replace(/[\u00a0\u2000-\u200a\u202f]/g, ' ').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\uff0b/g, '+').trim();
  }
  function digitsOf(s) { return s.replace(/\D/g, ''); }

  function good(country, national, kind, why) {
    return { ok: true, value: '+' + country.dial + national, kind: kind, country: country.code, why: why };
  }
  function bad(why, suggest) { return { ok: false, why: why, suggest: suggest || [] }; }

  function placeholder(national) { return /^(\d)\1+$/.test(national) || national === '123456789' || national === '1234567890'; }

  /* A number that states its country, digits only, no plus. */
  function international(digits, why) {
    var c = Countries.fromDigits(digits);
    if (!c) {
      if (digits.length < 8 || digits.length > 15 || digits[0] === '0') return bad('This starts like an international number, but no country code fits it.');
      return { ok: true, value: '+' + digits, kind: 'unknown', country: null, why: why.concat('Country code not in the table, so only the length was checked.') };
    }
    var national = digits.slice(c.dial.length), k = Countries.kindOf(c, national);
    if (!k && c.trunk && national[0] === c.trunk) {
      var without = national.slice(1); k = Countries.kindOf(c, without);
      if (k) { national = without; why = why.concat('The ' + c.trunk + ' after the country code is not dialled from abroad, so it was taken out.'); }
    }
    if (!k) return bad('After +' + c.dial + ' there are ' + national.length + ' digits, and this does not fit a number in ' + c.name + ' (' + c.length + ' digits).');
    if (placeholder(national)) return bad('This looks like a made up filler number.');
    return good(c, national, k.kind, why);
  }

  /* A number with no plus, read as if dialled inside this country. */
  function local(digits, c) {
    var k;
    if (c.trunk && digits[0] === c.trunk) {
      k = Countries.kindOf(c, digits.slice(1));
      if (k) return placeholder(digits.slice(1)) ? bad('This looks like a made up filler number.') : good(c, digits.slice(1), k.kind, ['Written as an international number for ' + c.name + '.']);
      return null;
    }
    if (digits.indexOf(c.dial) === 0) {
      var rest = digits.slice(c.dial.length);
      k = Countries.kindOf(c, rest);
      if (k && !Countries.kindOf(c, digits)) return placeholder(rest) ? bad('This looks like a made up filler number.') : good(c, rest, k.kind, ['The + was missing in front of the country code.']);
      if (c.trunk && rest[0] === c.trunk) {
        k = Countries.kindOf(c, rest.slice(1));
        if (k && !Countries.kindOf(c, digits)) return good(c, rest.slice(1), k.kind, ['The + was missing, and the ' + c.trunk + ' after the country code was taken out.']);
      }
    }
    k = Countries.kindOf(c, digits);
    if (k && (k.sure || !c.trunk)) {
      // 271234567 could be 027 123 4567 without its 0, or a +27 number with digits missing
      if (c.trunk && digits.indexOf(c.dial) === 0) return bad('This may be ' + c.trunk + digits + ' without its ' + c.trunk + ', or a +' + c.dial + ' number with digits missing.', [{ value: '+' + c.dial + digits, label: 'if a ' + c.trunk + ' was lost' }]);
      if (placeholder(digits)) return bad('This looks like a made up filler number.');
      return good(c, digits, k.kind, [c.trunk ? 'The ' + c.trunk + ' in front was missing, which is what Excel does to phone numbers.' : 'Written as an international number for ' + c.name + '.']);
    }
    return null;
  }

  /* One number. country is the default; rowCountry is what the row's own Country column says, if anything. */
  function one(raw, country, rowCountry) {
    var home = Countries.BY_CODE[country] || Countries.BY_CODE.ZA;
    var there = rowCountry && rowCountry !== home.code ? Countries.BY_CODE[rowCountry] : null;
    var s = tidy(raw).replace(/^'+/, ''), why = [];

    if (SCIENTIFIC.test(s)) return bad('Excel rounded this number off (scientific notation), so the last digits are gone and cannot be worked out. Get the number from the original list.');
    if (/^\+?\d{6,}[.,]0+$/.test(s)) { s = s.replace(/[.,]0+$/, ''); why.push('Excel had added .0 to the end.'); }
    if (/\bfax\b|\bfaks\b/i.test(s)) return bad('This is marked as a fax number.');
    var ext = EXTENSION.exec(s);
    if (ext && digitsOf(s.slice(0, ext.index)).length >= 7) { s = s.slice(0, ext.index); why.push('Extension ' + ext[1] + ' cannot be stored in a phone field. It is noted here.'); }
    s = s.replace(/^(tel|callto|sms|whatsapp):/i, '');
    var bare = s.replace(LABEL_FRONT, '').replace(LABEL_BACK, '');
    if (bare !== s) { s = bare; why.push('The label next to the number was taken off.'); }

    if (/[a-z\u00c0-\u024f]/i.test(s)) {
      var swapped = /^[\d\s()+.\-oOlI]+$/.test(s) ? s.replace(/[oO]/g, '0').replace(/[lI]/g, '1') : null;
      var guess = swapped ? one(swapped, country, rowCountry) : null;
      if (guess && guess.ok) return bad('There are letters where digits should be.', [{ value: guess.value, label: 'O read as 0, l read as 1' }]);
      var stripped = s.replace(/[^\d+()\s.\-]/g, ' ').replace(/\(\s*\)/g, ' ').trim();
      guess = digitsOf(stripped).length >= 7 ? one(stripped, country, rowCountry) : null;
      return bad('There are words mixed in with the number.', guess && guess.ok ? [{ value: guess.value, label: 'the number without the words' }] : []);
    }
    if (/[^\d\s()+.\-\/]/.test(s)) return bad('There are characters here that do not belong in a phone number.');

    var digits = digitsOf(s);
    if (!digits) return bad('There are no digits here.');
    if (s.replace(/^[\s(]*\+/, '').indexOf('+') !== -1) return bad('There is a + in the middle. This may be two numbers run together.');

    if (/^[\s(]*\+/.test(s)) {
      if (/\(\s*0\s*\)/.test(s)) { digits = digitsOf(s.replace(/\(\s*0\s*\)/, '')); why.push('The (0) is not dialled from abroad, so it was taken out.'); }
      if (/^0+/.test(digits)) return bad('A country code cannot start with 0.');
      if (!why.length && raw !== '+' + digits) why.push('Spaces and punctuation taken out.');
      return international(digits, why);
    }
    if (home.exit && digits.indexOf(home.exit) === 0 && digits.length > home.exit.length + 7 && !local(digits, home)) {
      var body = s.replace(/\(\s*0\s*\)/, '');
      return international(digitsOf(body).slice(home.exit.length), why.concat('The ' + home.exit + ' dialled to call abroad became a +.'));
    }
    if (home.exit !== '00' && digits.indexOf('00') === 0) return international(digits.slice(2), why.concat('The 00 dialled to call abroad became a +.'));

    if (rowCountry && !Countries.BY_CODE[rowCountry]) return bad('The row names a country (' + rowCountry + ') whose dialling rules are not in this tool, so a number without its country code cannot be read. Type it with + and the country code.');

    var here = local(digits, home), away = there ? local(digits, there) : null;
    if (there) {
      if (away && away.ok && here && here.ok && away.value !== here.value) return bad('The row says ' + there.name + ', but the number would also fit ' + home.name + '.', [{ value: away.value, label: there.name }, { value: here.value, label: home.name }]);
      if (away && away.ok) { away.why = why.concat('Read as a number in ' + there.name + ', because the row says so.'); return away; }
      if (here && here.ok) return bad('The row says ' + there.name + ', but the number only fits ' + home.name + '.', [{ value: here.value, label: home.name }]);
    }
    if (here) { here.why = here.ok ? why.concat(here.why) : here.why; return here; }

    // Not a number we can place. Offer the reading with a plus in front when that is a complete number.
    var known = Countries.fromDigits(digits), whole = known && digits.length > 9 ? international(digits, []) : null;
    if (whole && whole.ok) return bad('This does not fit ' + home.name + '. It may be a number in ' + known.name + ' without its +.', [{ value: whole.value, label: known.name }]);
    if (digits.length < 7) return bad('Only ' + digits.length + (digits.length === 1 ? ' digit' : ' digits') + '. Too short to be a phone number.');
    if (home.trunk && digits[0] === home.trunk) return bad('There are ' + (digits.length - 1) + ' digits after the ' + home.trunk + '. That does not fit a number in ' + home.name + ' (' + home.length + ' digits).');
    return bad('These ' + digits.length + ' digits do not fit a number in ' + home.name + ' (' + home.length + ' digits' + (home.trunk ? ' after the ' + home.trunk : '') + ').');
  }

  /* One cell, which may hold several numbers. Returns [{raw, ok, value, kind, why[]} or {raw, ok:false, why, suggest}] */
  function read(cell, country, rowCountry) {
    var whole = tidy(cell);
    if (!whole || Fields.EMPTY_WORDS.test(whole)) return [];
    function single(text) { var r = one(text, country, rowCountry); r.raw = text; return r; }
    if (/^\+?\d+$/.test(whole) || SCIENTIFIC.test(whole.replace(/^'/, '')) || /^'?\+?\d{6,}[.,]0+$/.test(whole)) return [single(whole)];

    var ext = EXTENSION.exec(whole);
    if (!ext && SPLIT.test(whole)) {
      var parts = whole.split(SPLIT).filter(function (p) { return p && /\d/.test(p); });
      if (parts.length > 1) {
        var results = parts.map(single);
        if (results.every(function (r) { return r.ok; })) return results;
        // 011/555 0100 is one number written with a slash
        var joined = single(whole.replace(/[\/,]/g, ' '));
        if (joined.ok) { joined.raw = whole; return [joined]; }
        results.forEach(function (r, i) {
          if (!r.ok && i > 0 && digitsOf(r.raw).length <= 4) r.why = 'This looks like shorthand for a second number that differs only in its last digits. Type the full number if you know it.';
        });
        return results;
      }
    }
    var r = single(whole);
    if (!r.ok && !r.suggest.length && digitsOf(whole).length >= 16) {
      // two complete numbers with only a space between them
      var fits = [], gaps = /\s+/g, m;
      while ((m = gaps.exec(whole))) {
        var a = single(whole.slice(0, m.index)), b = single(whole.slice(m.index + m[0].length));
        if (a.ok && b.ok) fits.push([a, b]);
      }
      if (fits.length === 1) return fits[0];
    }
    return [r];
  }

  function kindName(kind) { return Countries.KINDS[kind] || 'number'; }
  /* Numbers that will not get an SMS or WhatsApp. "either" and "unknown" stay out of it. */
  function cannotText(kind) { return kind === 'landline' || kind === 'tollfree' || kind === 'sharecall' || kind === 'voip' || kind === 'special'; }

  return { read: read, one: one, tidy: tidy, kindName: kindName, cannotText: cannotText };
})(typeof require === 'function' ? require('./countries.js') : Countries, typeof require === 'function' ? require('./fields.js') : Fields);
if (typeof module !== 'undefined') module.exports = Phones;
