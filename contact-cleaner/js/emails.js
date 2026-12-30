/* emails.js
   One cell in, zero or more email addresses out, in lower case.
   Typing slips such as gmial.com are pointed out and never corrected without a yes. */

var Emails = (function (Fields) {
  'use strict';

  var LOCAL = /^[a-z0-9!#$%&'*+\/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+\/=?^_`{|}~-]+)*$/;
  var DOMAIN = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,24}|xn--[a-z0-9-]{2,59})$/;

  function tidy(raw) {
    return String(raw).replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '').replace(/[\u00a0\u2000-\u200a\u202f]/g, ' ').trim();
  }
  function valid(address) {
    var at = address.lastIndexOf('@');
    return at > 0 && at <= 64 && address.length <= 254 && LOCAL.test(address.slice(0, at)) && DOMAIN.test(address.slice(at + 1));
  }
  function slip(address) {
    var at = address.lastIndexOf('@');
    if (at < 1) return null;
    var domain = address.slice(at + 1), fixed = Fields.DOMAIN_SLIPS[domain];
    if (!fixed) Fields.ENDING_SLIPS.some(function (p) { if (p[0].test(domain)) { fixed = domain.replace(p[0], p[1]); return true; } return false; });
    if (fixed) fixed = Fields.DOMAIN_SLIPS[fixed] || fixed;
    fixed = fixed ? address.slice(0, at + 1) + fixed : null;
    return fixed && valid(fixed) ? fixed : null;
  }
  function role(address) { return Fields.ROLE_MAILBOXES.indexOf(address.slice(0, address.indexOf('@'))) !== -1; }

  /* {raw, ok:true, value, why[], slip, role} or {raw, ok:false, why, suggest[]} */
  function one(raw) {
    var s = tidy(raw), why = [], before = s;
    s = s.replace(/^'+/, '');
    var angled = /<\s*([^<>]*@[^<>]*)\s*>/.exec(s);
    if (angled) { s = angled[1]; why.push('The name around the address was taken off.'); }
    if (/^mailto:/i.test(s)) { s = s.replace(/^mailto:/i, '').replace(/\?.*$/, ''); why.push('"mailto:" taken off.'); }
    var bare = s.replace(/^[\s"'<(\[]+|[\s"'>)\].,;:]+$/g, '');
    if (bare !== s) { s = bare; if (!angled) why.push('Punctuation around the address taken off.'); }
    var lower = s.toLowerCase();
    if (lower !== s) { s = lower; why.push('Written in lower case.'); }
    if (valid(s)) {
      if (!why.length && raw !== s) why.push('Spaces taken off.');
      return { raw: raw, ok: true, value: s, why: why, slip: slip(s), role: role(s) };
    }

    var suggest = [], text = 'This is not a complete email address.';
    function offer(value, label) { if (valid(value) && !suggest.some(function (x) { return x.value === value; })) suggest.push({ value: slip(value) || value, label: label }); }
    var ats = (s.match(/@/g) || []).length;
    if (/\s/.test(s) && ats === 1) { text = 'There is a space inside the address.'; offer(s.replace(/\s+/g, ''), 'without the space'); }
    if (ats === 0) { text = 'There is no @ in this.'; offer(s.replace(/\s*[(\[]\s*(at|by)\s*[)\]]\s*|\s+at\s+/, '@').replace(/\s*[(\[]\s*dot\s*[)\]]\s*|\s+dot\s+/g, '.'), 'with "at" read as @'); }
    if (ats > 1) { text = 'There is more than one @ in this.'; offer(s.replace(/@{2,}/g, '@'), 'with one @'); }
    if (ats === 1 && /,/.test(s)) { text = 'There is a comma where a full stop should be.'; offer(s.replace(/,/g, '.'), 'comma read as full stop'); }
    if (ats === 1 && /\.\./.test(s)) { text = 'There are two full stops in a row.'; offer(s.replace(/\.{2,}/g, '.'), 'with one full stop'); }
    if (/[^\x00-\x7f]/.test(s)) text = 'There is an accented letter in the address. Very few mail systems accept that, so check how it is spelled.';
    var fixed = ats === 1 && !/[\s,]/.test(s) ? slip(s) : null;
    if (fixed) { text = 'The end of the address is not right.'; offer(fixed, 'the usual spelling'); }
    return { raw: before, ok: false, why: text, suggest: suggest };
  }

  function read(cell) {
    var whole = tidy(cell);
    if (!whole || Fields.EMPTY_WORDS.test(whole)) return [];
    var ats = (whole.match(/@/g) || []).length;
    if (ats > 1 && !/@@/.test(whole)) {
      // more than one address: split on separators, or on spaces when nothing else separates them
      var parts = whole.split(/\s*(?::::|[,;|\/\n\r]+)\s*|\s+(?:or|and|of|en|&)\s+/i).filter(function (p) { return /\S/.test(p); });
      if (parts.length === 1) parts = /</.test(whole) ? whole.replace(/>\s+/g, '>\n').split('\n') : whole.split(/\s+/);
      return parts.map(one);
    }
    return [one(whole)];
  }

  return { read: read, one: one, valid: valid, slip: slip, tidy: tidy };
})(typeof require === 'function' ? require('./fields.js') : Fields);
if (typeof module !== 'undefined') module.exports = Emails;
