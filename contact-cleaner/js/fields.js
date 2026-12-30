/* fields.js
   Everything about the target system and the words people use, in one place.
   Change this file, not the engine, when the import rules or the wording change.

   Import rules read from HighLevel's public help pages in December 2026.
   HighLevel and GoHighLevel are trade marks of their owner. This tool is not affiliated with them. */

var Fields = (function () {
  'use strict';

  var CHECKED = 'December 2026';

  /* The help pages do not agree on the size limit: one says 20 MB or 10 000 rows, others say 30 MB.
     Files are split at the smaller figures, so every part is safe whichever page is right. */
  var LIMITS = { rows: 10000, bytes: 19 * 1024 * 1024 };

  /* What goes in the DND column for a person who must not be contacted. Everyone else gets a blank.
     The help pages say the column switches off every channel, but do not list the accepted words. */
  var DND_YES = 'Yes';

  /* id: used by the engine. header: the exact column name in the clean file.
     many: more than one column may feed it. aliases: headings people really use, lower case, no accents. */
  var LIST = [
    { id: 'id', label: 'Contact ID', header: 'Contact ID', aliases: ['contact id', 'contactid', 'crm id', 'highlevel id', 'ghl id'] },
    { id: 'first', label: 'First name', header: 'First Name', aliases: ['first name', 'firstname', 'first', 'fname', 'given name', 'given names', 'forename', 'voornaam', 'noemnaam', 'preferred name'] },
    { id: 'last', label: 'Last name', header: 'Last Name', aliases: ['last name', 'lastname', 'last', 'lname', 'surname', 'family name', 'van'] },
    { id: 'full', label: 'Full name (gets split)', header: null, aliases: ['name', 'full name', 'fullname', 'contact', 'contact name', 'client', 'client name', 'customer', 'customer name', 'name surname', 'name and surname', 'name surname', 'person', 'lead name', 'member', 'naam', 'naam en van', 'volle naam', 'klient'] },
    { id: 'email', label: 'Email', header: 'Email', many: true, aliases: ['email', 'e mail', 'mail', 'email address', 'e mail address', 'emailaddress', 'email 1', 'email 2', 'email1', 'email2', 'work email', 'home email', 'personal email', 'primary email', 'secondary email', 'additional email', 'additional emails', 'alternate email', 'other email', 'epos', 'e pos', 'epos adres', 'e pos adres'] },
    { id: 'phone', label: 'Phone', header: 'Phone', many: true, aliases: ['phone', 'phone number', 'phonenumber', 'phone no', 'telephone', 'telephone number', 'tel', 'tel no', 'tel number', 'cell', 'cellphone', 'cell phone', 'cell no', 'cell number', 'cellphone number', 'cellular', 'mobile', 'mobile number', 'mobile no', 'mobile phone', 'contact number', 'contact no', 'contact nr', 'number', 'phone 1', 'phone 2', 'phone1', 'phone2', 'work phone', 'home phone', 'work tel', 'home tel', 'tel w', 'tel h', 'office number', 'alternate number', 'alternative number', 'other phone', 'second number', 'additional phone', 'additional phones', 'additional phone numbers', 'whatsapp', 'whatsapp number', 'selfoon', 'selfoonnommer', 'sel nr', 'telefoon', 'telefoonnommer', 'landline'] },
    { id: 'company', label: 'Company', header: 'Company', aliases: ['company', 'company name', 'business', 'business name', 'organisation', 'organization', 'employer', 'account name', 'maatskappy', 'besigheid'] },
    { id: 'address', label: 'Street address', header: 'Street Address', aliases: ['address', 'street', 'street address', 'address 1', 'address1', 'address line 1', 'physical address', 'adres', 'straatadres'] },
    { id: 'city', label: 'City', header: 'City', aliases: ['city', 'town', 'city town', 'stad', 'dorp'] },
    { id: 'state', label: 'Province or state', header: 'State', aliases: ['state', 'province', 'region', 'provinsie'] },
    { id: 'postcode', label: 'Postal code', header: 'Postal Code', aliases: ['postal code', 'postcode', 'post code', 'zip', 'zip code', 'code postal', 'poskode'] },
    { id: 'country', label: 'Country', header: 'Country', aliases: ['country', 'country name', 'land'] },
    { id: 'website', label: 'Website', header: 'Website', aliases: ['website', 'web site', 'url', 'web', 'web address', 'webwerf'] },
    { id: 'source', label: 'Contact source', header: 'Contact Source', aliases: ['source', 'lead source', 'contact source', 'how did you hear about us', 'bron'] },
    { id: 'dob', label: 'Date of birth', header: 'Date Of Birth', date: true, aliases: ['date of birth', 'dob', 'birthday', 'birth date', 'birthdate', 'd o b', 'geboortedatum', 'verjaarsdag'] },
    { id: 'tags', label: 'Tags', header: 'Tags', many: true, aliases: ['tags', 'tag', 'labels', 'label', 'groups', 'group', 'segment', 'segments', 'category', 'categories', 'etikette'] },
    { id: 'optout', label: 'Do not contact (yes means stop)', header: 'DND', many: true, aliases: ['dnd', 'do not contact', 'do not disturb', 'do not call', 'do not email', 'do not message', 'dnc', 'no contact', 'unsubscribed', 'unsubscribe', 'opt out', 'optout', 'opted out', 'email opt out', 'sms opt out', 'blocked', 'suppressed', 'blacklist', 'moenie kontak nie'] },
    { id: 'optin', label: 'Agreed to be contacted (no means stop)', header: 'DND', many: true, aliases: ['opt in', 'optin', 'opted in', 'consent', 'marketing consent', 'popia consent', 'popia', 'accepts marketing', 'email marketing', 'sms marketing', 'subscribed', 'subscription', 'subscription status', 'marketing status', 'email status', 'marketing', 'newsletter', 'mailing list', 'may we contact you', 'toestemming'] },
    { id: 'custom', label: 'Keep as a custom field', header: null, many: true, aliases: [] },
    { id: 'customdate', label: 'Keep as a custom date field', header: null, many: true, date: true, aliases: [] },
    { id: 'skip', label: 'Leave this column out', header: null, many: true, aliases: [] }
  ];
  var BY_ID = {};
  LIST.forEach(function (f) { BY_ID[f.id] = f; });

  /* Columns that rarely belong in a marketing system. They start as "leave out"; the person can change that. */
  var SENSITIVE = /^(sa )?(id|identity|id no|id nr|id number|identity number|identity no|rsa id|passport|passport number|passport no|bank account|account number|bank account number|card number|credit card|tax number|password|pin|id nommer)$/;

  var EMPTY_WORDS = /^(n\/?\.?a\.?|none|nil|null|unknown|undefined|no|no (phone|e-?mail|cell|number|cellphone)|not (given|supplied|provided|available)|geen|onbekend|tbc|tba|[-_.?*x0]+)$/i;

  var ROLE_MAILBOXES = ['info', 'admin', 'sales', 'accounts', 'account', 'support', 'office', 'contact', 'enquiries', 'enquiry', 'inquiries', 'hello', 'hr', 'reception', 'billing', 'help', 'marketing', 'noreply', 'no-reply', 'donotreply', 'webmaster', 'postmaster', 'orders', 'bookings', 'navrae', 'kantoor', 'rekeninge', 'team', 'mail'];

  /* Typing slips. Always offered as a suggestion, never applied by the tool. */
  var DOMAIN_SLIPS = {
    __proto__: null,
    'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gmil.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gnail.com': 'gmail.com', 'gmaill.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmail.om': 'gmail.com', 'gmail.co.za': 'gmail.com', 'gmailcom': 'gmail.com', 'gmail': 'gmail.com',
    'hotmial.com': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'hotmai.com': 'hotmail.com', 'hormail.com': 'hotmail.com', 'hotmail.co': 'hotmail.com',
    'yaho.com': 'yahoo.com', 'yahooo.com': 'yahoo.com', 'yhaoo.com': 'yahoo.com', 'yahoo.co': 'yahoo.com',
    'outlok.com': 'outlook.com', 'outloook.com': 'outlook.com', 'outlook.co': 'outlook.com',
    'iclould.com': 'icloud.com', 'icloud.co': 'icloud.com',
    'webmail.co': 'webmail.co.za', 'mweb.co': 'mweb.co.za', 'telkomsa.ne': 'telkomsa.net', 'vodamail.co': 'vodamail.co.za'
  };
  var ENDING_SLIPS = [
    [/\.co\.?zaa+$/, '.co.za'], [/\.coza$/, '.co.za'], [/\.co\.z$/, '.co.za'], [/\.co\.az$/, '.co.za'], [/\.c\.za$/, '.co.za'], [/\.com\.za$/, '.co.za'], [/\.co\.sa$/, '.co.za'], [/\.cco\.za$/, '.co.za'],
    [/\.(con|cpm|vom|xom|comm|coom|ocm|cim)$/, '.com'], [/\.ogr$/, '.org'], [/\.nett$/, '.net']
  ];

  /* Consent words. STOP and GO mean the same whatever the heading says. YES and NO depend on the heading. */
  var CONSENT = {
    stop: /^(unsubscribed?|un-subscribed|opt(ed)?[ -]?out|do not (contact|disturb|call|e-?mail|message|sms)|don'?t (contact|call|e-?mail|message|sms)|never contact|no contact|dnd|dnc|stop|stopped|blocked|suppressed|complained|spam complaint|removed|withdrawn|moenie kontak nie|uitgeteken)$/i,
    // under a do not contact heading these two mean the opposite, so there they are a question
    unsure: /^(active|confirmed)$/i,
    go: /^(subscribed|opt(ed)?[ -]?in|active|consented|consent given|may contact|ok to contact|confirmed|ingeteken)$/i,
    yes: /^(y|yes|true|t|1|x|on|ja|yebo|checked|ticked|\u2713|\u2714)$/i,
    no: /^(n|no|false|f|0|off|nee|unchecked|not ticked)$/i
  };
  var NOTE_SAYS_STOP = /\b(do not|don['’]?t|never|please stop|stop|no more)\s+(contact|contacting|call|calling|phone|phoning|e-?mail|e-?mailing|messag\w*|whatsapp\w*|sms\w*)|\bunsubscrib|\bopt(ed)?[ -]?out\b|\bmoenie\s+(kontak|bel|epos|skakel)|\bremove (me|him|her|them) from/i;

  function plain(text) {
    return String(text == null ? '' : text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  var LOOKUP = Object.create(null);   // no inherited keys, so a heading such as "constructor" finds nothing
  LIST.forEach(function (f) { f.aliases.forEach(function (a) { if (!LOOKUP[a]) LOOKUP[a] = f.id; }); });

  /* Headings that come in families. Google writes "E-mail 1 - Value", Outlook writes "E-mail 2 Address",
     and a consent column can be called almost anything, so those are matched by their words. */
  var STOP_WORDS = /(donot|dont)(contact|disturb|call|phone|sms|text|mail|email|message|whatsapp)|unsubscrib|optedout|blacklist|suppress/;
  var STOP_SHORT = /\b(dnd|dnc|opt(ed)? ?out)\b/;
  var AGREES = /\bopt(ed)? ?in\b|optedin|consent|subscribed/;
  var FAMILIES = [
    ['email', /^(e ?mail|email address) \d( (value|address))?$/],
    ['phone', /^((home|work|business|company main|other|primary|car) )?(phone|mobile|cell|cellphone|telephone|tel)( number)?( \d)?( value)?$/],
    ['company', /^organi[sz]ation( \d)? name$/]
  ];
  function saysStop(text) { var key = plain(text); return STOP_SHORT.test(key) || STOP_WORDS.test(key.replace(/ /g, '')); }

  function fromHeading(heading) {
    var key = plain(heading), found = null;
    if (SENSITIVE.test(key)) return 'sensitive';
    if (LOOKUP[key]) return LOOKUP[key];
    if (/\b(link|url)$/.test(key)) return null;                 // an unsubscribe link is not an answer
    if (saysStop(key)) return 'optout';
    if (AGREES.test(key)) return /\b(no|not|non|never|without|withdrawn|refused)\b/.test(key) ? 'optout' : 'optin';
    FAMILIES.some(function (f) { if (f[1].test(key)) { found = f[0]; return true; } return false; });
    return found;
  }

  return { CHECKED: CHECKED, LIMITS: LIMITS, DND_YES: DND_YES, LIST: LIST, BY_ID: BY_ID, EMPTY_WORDS: EMPTY_WORDS, ROLE_MAILBOXES: ROLE_MAILBOXES, DOMAIN_SLIPS: DOMAIN_SLIPS, ENDING_SLIPS: ENDING_SLIPS, CONSENT: CONSENT, NOTE_SAYS_STOP: NOTE_SAYS_STOP, saysStop: saysStop, plain: plain, fromHeading: fromHeading };
})();
if (typeof module !== 'undefined') module.exports = Fields;
