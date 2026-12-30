/* checker.js
   The whole judgement, with no page code in it, so it can be tested from a
   terminal. It reads text. It never opens a link and never uses the network.

   Points add up per link, then the wording is added on top. 50 and over is a
   scam, 22 and over is suspicious. No single weak sign gets near either. */

var Checker = (function (R) {
  'use strict';

  var SCAM = 50, WARN = 22, MOST_LINKS = 12;

  function under(host, domain) { return host === domain || host.slice(-(domain.length + 1)) === '.' + domain; }
  function has(list, value) { return list.indexOf(value) !== -1; }
  function possessive(name) { return /s$/i.test(name) ? name + '\'' : name + '\'s'; }
  function levelOf(score) { return score >= SCAM ? 'scam' : score >= WARN ? 'warn' : 'ok'; }
  /* In a list, with or without an s on the end. */
  function listed(list, word) { return has(list, word) || (/s$/.test(word) && has(list, word.slice(0, -1))); }
  function isBait(word) { return listed(R.BAIT_STRONG, word) || listed(R.BAIT_MILD, word); }

  /* ---------------------------------------------------------------- names */

  function isSuffix(two) { return has(R.MULTI_SUFFIX, two) || /^(co|com|org|net|gov|ac|edu)\.[a-z]{2}$/.test(two); }

  /* The part of an address somebody had to register: a.b.shop.co.za is shop.co.za */
  function registrable(host) {
    var parts = host.split('.');
    if (parts.length <= 2) return host;
    return parts.slice(isSuffix(parts.slice(-2).join('.')) ? -3 : -2).join('.');
  }

  /* Edits needed to turn one word into another, swapped neighbours counted once. */
  function distance(a, b) {
    var d = [], i, j;
    for (i = 0; i <= a.length; i += 1) d[i] = [i];
    for (j = 0; j <= b.length; j += 1) d[0][j] = j;
    for (i = 1; i <= a.length; i += 1) {
      for (j = 1; j <= b.length; j += 1) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
    return d[a.length][b.length];
  }

  /* Undo the usual disguises: rn for m, 0 for o, 1 for l or i. */
  function plain(word, one) {
    var swap = { 0: 'o', 1: one || 'l', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g' };
    return word.replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/[01345789]/g, function (c) { return swap[c]; });
  }

  /* Punycode, the coded form of names with letters outside a to z (RFC 3492). */
  function decodeLabel(label) {
    if (label.slice(0, 4) !== 'xn--') return label;
    var text = label.slice(4), cut = text.lastIndexOf('-');
    var out = cut > 0 ? text.slice(0, cut).split('') : [], n = 128, i = 0, bias = 72, first = true, at = cut > 0 ? cut + 1 : 0;
    while (at < text.length) {
      var before = i, weight = 1, k = 36;
      for (;;) {
        var c = text.charCodeAt(at), digit = c >= 97 && c <= 122 ? c - 97 : c >= 48 && c <= 57 ? c - 22 : -1;
        if (digit < 0) return label;
        at += 1; i += digit * weight;
        var limit = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias;
        if (digit < limit) break;
        weight *= 36 - limit; k += 36;
      }
      var size = out.length + 1, delta = Math.floor((i - before) / (first ? 700 : 2)), turns = 0;
      delta += Math.floor(delta / size);
      while (delta > 455) { delta = Math.floor(delta / 35); turns += 36; }
      bias = turns + Math.floor(36 * delta / (delta + 38)); first = false;
      n += Math.floor(i / size); i %= size;
      if (n > 0x10ffff) return label;
      out.splice(i, 0, String.fromCodePoint(n)); i += 1;
    }
    return out.join('') || label;
  }
  function readable(host) { return host.split('.').map(decodeLabel).join('.'); }

  /* Letters from other alphabets that pass for Latin ones on a phone screen. */
  var LOOKALIKE = { '\u0430': 'a', '\u0435': 'e', '\u043e': 'o', '\u0440': 'p', '\u0441': 'c', '\u0443': 'y', '\u0445': 'x', '\u0456': 'i',
    '\u0455': 's', '\u0501': 'd', '\u04cf': 'l', '\u04bb': 'h', '\u0458': 'j', '\u043a': 'k', '\u043c': 'm', '\u0442': 't', '\u043d': 'h', '\u0432': 'b',
    '\u03b1': 'a', '\u03bf': 'o', '\u03c1': 'p', '\u03bd': 'v', '\u03b9': 'i', '\u03ba': 'k', '\u03c4': 't', '\u03c5': 'u', '\u0131': 'i', '\u0142': 'l', '\u00f8': 'o', '\u0261': 'g' };
  function inLatin(text) {
    return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x00-\x7f]/g, function (c) { return LOOKALIKE[c] || c; });
  }

  /* ------------------------------------------------------- finding links */

  function findLinks(text) {
    var out = [], seen = {}, m;
    var tidy = String(text).replace(/[\u200b-\u200d\u2060\ufeff\u00ad]/g, '');
    var re = /((?:https?:\/\/|www\.)[^\s<>"'\u201c\u201d]+|\d{1,3}(?:\.\d{1,3}){3}(?::\d{2,5})?\/[^\s<>"'\u201c\u201d]+|(?:[a-z0-9\u00a1-\uffff](?:[a-z0-9\u00a1-\uffff-]*[a-z0-9\u00a1-\uffff])?\.)+[a-z]{2,24}(?::\d{2,5})?(?:[/?#][^\s<>"'\u201c\u201d]*)?)/gi;
    while ((m = re.exec(tidy))) {
      var raw = m[1].replace(/[)\].,!?;:'"\u2019*_]+$/, '');
      if (!/^(https?:\/\/|www\.|\d+\.\d+\.\d+\.\d+)/i.test(raw)) {
        var name = raw.split(/[/:?#]/)[0], ending = name.split('.').pop(), bare = name === raw;
        if (tidy.charAt(m.index - 1) === '@') continue;                       /* half of an email address */
        if (/^[a-z0-9._%+]+$/i.test(raw) && tidy.charAt(m.index + raw.length) === '@') continue;
        if (!has(R.KNOWN_TLDS, ending.toLowerCase())) continue;
        if (bare && isSuffix(name.toLowerCase()) && name.toLowerCase() !== 'gov.uk') continue;      /* "a co.za address" */
        /* "please pay.Today we": a missing space, not an address */
        if (bare && /^[A-Z][a-z]+$/.test(ending) && !has(['com', 'net', 'org', 'za', 'app', 'uk', 'africa'], ending.toLowerCase())) continue;
      }
      if (seen[raw.toLowerCase()]) continue;
      seen[raw.toLowerCase()] = true;
      out.push(raw);
    }
    return out;
  }
  function extractLinks(text) { return findLinks(text).slice(0, MOST_LINKS); }

  /* ----------------------------------------------- whose name is in there */

  /* Which brand, if any, does this address dress up as?
     how: prefix (the full real address parked in front), name, or typo. */
  function findDisguise(host, reg) {
    var own = host.slice(0, host.length - reg.length) + reg.split('.')[0];    /* everything except the ending */
    var pieces = own.split(/[.-]/).filter(Boolean);
    var squashed = own.split('.').map(function (p) { return p.replace(/-/g, ''); });
    var throwaway = has(R.THROWAWAY_TLDS, host.split('.').pop());
    var hit = null;

    function dressed(word) { return isBait(word) || listed(R.DRESSING, word); }
    /* "myabsaonline" is Absa with dressing on both sides. "santamaria" is not Santam. */
    function gluedOn(piece, word) {
      var at = piece.indexOf(word), before = piece.slice(0, at), after = piece.slice(at + word.length);
      return at !== -1 && piece !== word && (!before || dressed(before)) && (!after || dressed(after));
    }
    function backed(word) { return throwaway || pieces.some(function (p) { return p !== word && dressed(p); }); }
    function each(test) {
      R.BRANDS.some(function (b) {
        return b.words.concat(b.common || []).some(function (w) {
          var how = test(b, w, has(b.common || [], w));
          if (how) hit = { brand: b, how: how };
          return hit;
        });
      });
      return hit;
    }

    R.BRANDS.some(function (b) {
      return b.domains.some(function (d) {
        if (d.indexOf('.') === -1) return false;
        if (host.indexOf(d + '.') === 0 || host.indexOf(d + '-') === 0 || host.indexOf('.' + d + '.') !== -1 ||
            own.indexOf(d.replace(/\./g, '-')) !== -1) hit = { brand: b, how: 'prefix' };
        return hit;
      });
    });
    if (hit) return hit;

    each(function (b, w, common) {
      var glued = pieces.some(function (p) { return gluedOn(p, w); });
      if (common) return glued || (has(pieces, w) && (backed(w) || own === w)) ? 'name' : null;
      if (has(pieces, w) || has(squashed, w) || glued) return 'name';
      /* Long names also count inside any longer word. Short ones do not, or
         absalom.co.za would be a fake Absa. */
      if (w.length < 7) return null;
      var holder = squashed.filter(function (s) { return s.indexOf(w) !== -1; })[0];
      return !holder ? null : holder.length - w.length <= 1 ? 'typo' : 'name';
    });
    if (hit) return hit;

    var names = R.BRANDS.reduce(function (all, b) { return all.concat(b.words, b.common || []); }, []);
    each(function (b, w, common) {
      if (w.length < 4) return null;
      var how = null;
      pieces.concat(squashed).some(function (p) {
        if (has(R.NOT_TYPOS, p) || has(names, p)) return false;
        /* Digits standing in for letters are never an accident. */
        if (/[0-9]|rn|vv/.test(p) && [plain(p), plain(p, 'i')].some(function (q) { return q === w || (w.length >= 6 && q.indexOf(w) !== -1); })) how = 'typo';
        else if (w.length >= 5 && p.length >= 4 && p.charAt(0) === w.charAt(0)) {
          /* Short names and ordinary words have too many innocent neighbours
             (mako, appel, crackers), so those need a second sign. */
          var off = distance(p, w), sure = !common && w.length >= 6;
          if (off === 1 && (sure || backed(p))) how = 'typo';
          else if (off === 2 && !common && w.length >= 9) how = backed(p) ? 'typo' : 'near';
        }
        return how;
      });
      return how;
    });
    return hit;
  }

  /* A brand on a page that anyone can name, such as facebook.com/Absa-Rewards */
  function brandInPath(text) {
    var words = text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    if (!words.some(isBait)) return null;
    return R.BRANDS.filter(function (b) {
      return b.words.concat(b.common || []).some(function (w) { return has(words, w) || (w.length >= 6 && words.some(function (p) { return p.indexOf(w) === 0; })); });
    })[0] || null;
  }

  function ownerOf(host) {
    var match = null;
    R.BRANDS.forEach(function (b) { if (b.domains.some(function (d) { return under(host, d); })) match = b; });
    return match;
  }

  /* Links that only pass you on usually carry the real address inside them. */
  function jumpTarget(url) {
    var amp = url.pathname.match(/^\/amp\/(s\/)?(.+)$/), found = null;
    if (amp && /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$)/i.test(amp[2])) return (amp[1] ? 'https://' : 'http://') + amp[2];
    ['url', 'q', 'u', 'target', 'dest'].some(function (key) {
      var value = url.searchParams.get(key);
      if (value && /^https?:\/\//i.test(value)) found = value;
      return found;
    });
    return found;
  }

  /* ------------------------------------------------------- one link */

  function checkLink(raw, depth) {
    var findings = [], score = 0, text = String(raw).trim();
    depth = typeof depth === 'number' ? depth : 0;           /* also called by Array.map, which passes an index */
    function add(level, points, title, detail) { findings.push({ level: level, title: title, detail: detail }); score += points; }

    if (/^(javascript|data|vbscript):/i.test(text)) {
      add('high', 100, 'This is not a normal web link', 'It runs code in your browser instead of opening a page. Real shops never send these.');
      return { raw: raw, host: '', reg: '', url: null, score: 100, level: 'scam', findings: findings, official: null };
    }
    var hasScheme = /^https?:\/\//i.test(text), url;
    try { url = new URL(hasScheme ? text : 'http://' + text); } catch (error) { return { raw: raw, bad: true, score: 0, level: 'none', findings: [] }; }

    var host = url.hostname.toLowerCase().replace(/\.$/, '');
    var numeric = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.charAt(0) === '[';
    var reg = numeric ? host : registrable(host);
    var tld = host.split('.').pop();
    var typedHost = text.replace(/^https?:\/\//i, '').split(/[/?#]/)[0];
    var borrowed = R.BORROWED.filter(function (b) { return under(host, b.host) && b.path.test(url.pathname); })[0];
    var shortener = !R.NOT_SHORT.some(function (s) { return under(host, s.host) && s.path.test(url.pathname); }) && R.SHORTENERS.some(function (s) { return under(host, s); });
    var official = borrowed || shortener ? null : ownerOf(host) || (under(host, 'goo.gl') ? ownerOf('google.com') : null);
    var checked = official || borrowed || numeric ? null : R.CHECKED_ENDINGS.filter(function (c) { return c.re.test(host); })[0] || null;
    var freeHost = !official && !borrowed && R.FREE_HOSTS.filter(function (s) { return under(host, s) && host !== s && host !== 'www.' + s; })[0];
    var platform = !official && !borrowed && R.PLATFORMS.filter(function (s) { return under(host, s) && host !== s && host !== 'www.' + s; })[0];
    if (freeHost) reg = host.replace(/^www\./, '');           /* the maker chose the whole name */
    var result = { raw: raw, url: url, host: host, reg: reg, official: official, checked: checked, short: shortener,
      borrowed: borrowed || null, free: freeHost || null, numeric: numeric, disguise: null, target: null };

    if (url.username || url.password || typedHost.indexOf('@') !== -1) {
      add('high', 50, 'The real address is hidden after an @ sign', 'Browsers ignore everything before the @. The part you read first is a disguise.');
    }
    if (numeric) {
      if (/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) add('high', 24, 'It\'s a bare number for a device on your own network', 'Normal for setting up a router or camera at home. No shop, bank or courier would ever send you one.');
      else add('high', 45, 'It\'s a bare number, not a website name', 'Shops and banks always use a proper name.');
    }

    /* Letters outside a to z. Harmless in a German name, a disguise in a South African one. */
    var shown = readable(host), latin = shown, foreign = /[^\x00-\x7f]/.test(shown) || /xn--/.test(host);
    if (foreign && !numeric) {
      latin = inLatin(shown);
      var twoAlphabets = shown.split('.').some(function (l) { return /[a-z]/.test(l) && /[\u0370-\u052f]/.test(l); });
      var copies = latin !== shown && !/[^\x00-\x7f]/.test(latin) ? findDisguise(latin, registrable(latin)) || (ownerOf(latin) && { brand: ownerOf(latin) }) : null;
      var wholeCopy = /[\u0370-\u052f]/.test(shown) && !/[^\x00-\x7f]/.test(latin);
      if (copies) add('high', 55, 'It copies ' + copies.brand.name + ' with lookalike letters', 'At least one letter comes from another alphabet or has an accent. The real address is ' + copies.brand.domains[0] + '.');
      else if (twoAlphabets || wholeCopy) add('high', 50, 'It uses lookalike letters', 'Some letters come from other alphabets, so it can pass for a real brand at a glance.');
      else add('med', 4, 'It has letters outside a to z', 'Normal in many languages. Make sure it is a name you expected.');
    }
    if (hasScheme && url.protocol === 'http:') {
      add('med', 12, 'No secure connection (http, not https)', 'Anything you type there can be read along the way. Banks and shops use https.');
    }
    if (url.port && url.port !== '80' && url.port !== '443') add('med', 12, 'It uses an unusual port number', 'The :' + url.port + ' after the name is something normal shops don\'t do.');
    if (shortener) add('med', 24, 'It\'s a short link that hides where it goes', 'You can\'t tell the real destination from the message, so ask the sender for the full address.');

    if (borrowed && borrowed.why === 'jump') {
      var to = depth < 2 ? jumpTarget(url) : null, inner = to ? checkLink(to, depth + 1) : null;
      if (inner && !inner.bad) {
        var risky = inner.score >= 12;
        add('med', risky ? 10 : 2, 'This is ' + borrowed.what, 'The familiar name at the front is only a doorway. It takes you to ' + readable(inner.reg) + ', so that is the part judged here.');
        findings = findings.concat(inner.findings); score += inner.score;
        result.target = inner; result.official = inner.official; result.checked = inner.checked;
      } else add('high', 30, 'This is ' + borrowed.what, 'The familiar name at the front is only a doorway, and we can\'t read where it leads.');
    } else if (borrowed) {
      var cost = R.BORROWED_COST[borrowed.why];
      add(cost.level, cost.pts, 'This is ' + borrowed.what, cost.detail);
      var named = brandInPath(url.pathname);
      if (named) add('high', 16, 'The page calls itself ' + named.name, 'Whoever made the page typed that name. ' + possessive(named.name) + ' own website is ' + named.domains[0] + '.');
    }
    if (freeHost) add('med', 14, 'Built on a free website service (' + freeHost + ')', 'Small businesses and hobby projects use these too, but banks and big shops don\'t.');
    if (platform) add('med', 8, 'Hosted on ' + platform, 'Many companies keep a help desk or job board there, but anyone can open an account. Reach it from the company\'s own website if you can.');

    /* Everything below is about a name somebody could simply have bought. */
    if (!official && !borrowed && !shortener && !numeric && !checked && !platform) {
      var bought = foreign ? null : findDisguise(host, reg), front = host.slice(0, host.length - reg.length), label = reg.split('.')[0];
      var throwaway = has(R.THROWAWAY_TLDS, tld);
      var abroad = bought && bought.how === 'name' && bought.brand.abroad && has(R.COUNTRIES, tld) &&
        has(bought.brand.words.concat(bought.brand.common || []), label);

      if (abroad) {
        findings.push({ level: 'med', title: 'Looks like ' + possessive(bought.brand.name) + ' site in another country', detail: 'We only list its main addresses, so we can\'t confirm this one. Odd if you were expecting the South African site.' });
        score += 6; bought = null;
      } else if (bought) {
        var b = bought.brand, real = b.domains[0];
        if (bought.how === 'prefix') add('high', 55, 'Contains ' + real + ' but goes somewhere else', 'The real name is there to fool you. The website you\'d land on is ' + reg + '.');
        else if (bought.how === 'typo') add('high', 50, 'Looks like a misspelling of ' + b.name, '"' + reg + '" is close to ' + real + '. One letter off is a classic scam trick.');
        else if (bought.how === 'near') add('med', 14, 'Close to the name ' + b.name, '"' + reg + '" could be its own business or a copy. The real address is ' + real + '.');
        else add('high', 45, 'Uses the name ' + b.name + ', but isn\'t on our list of its sites', possessive(b.name) + ' main website is ' + real + '. This one is ' + reg + '.');
        result.disguise = bought;
      } else if (/(^|\.)[a-z0-9-]+\.(co|gov|org|ac|net)\.za\.$/.test(front) || /(^|\.)[a-z0-9-]+\.(com|co|net|org)\.$/.test(front) || /-(co|gov|org)-za(-|$)/.test(front + label)) {
        add('high', 45, 'It pretends to end sooner than it does', 'It is written so you stop reading at the familiar ending. The website you\'d land on is ' + reg + '.');
      } else if (has((front + label).split(/[.-]/), 'gov')) {
        add('high', 24, 'It says "gov" but is not a government address', 'South African government sites end in .gov.za. This one ends in .' + reg.split('.').slice(1).join('.') + '.');
      }

      if (/-(za|rsa)$/.test(label) && !has(R.COUNTRIES.concat('za'), tld)) add('med', 6, 'It adds "za" to look local', 'The ending is what counts, and this one is .' + tld + ', which anyone in the world can buy.');

      if (throwaway) add('med', bought ? 18 : 12, 'Ends in .' + tld, 'Endings like this cost next to nothing and turn up a lot in fake sites. Most big South African shops use .co.za or .com.');
      else if (has(R.OPEN_TLDS, tld)) add('med', bought ? 18 : 6, 'Ends in .' + tld, bought ? 'Big South African shops use .co.za or .com. A copy on a newer ending is a common pattern.' : 'Some small shops use it honestly, and so do fake ones. Most big South African shops use .co.za or .com.');

      if (host.split('.').length - reg.split('.').length >= 3) add('med', 10, 'A long chain of names before the real one', 'Stacking words in front makes an address look official. Only ' + reg + ' counts.');
      var hyphens = (label.match(/-/g) || []).length;
      if (hyphens >= 2 && !foreign) add('med', hyphens >= 3 ? 10 : 4, 'Several words joined with hyphens', 'Small businesses do this too. Scammers do it because the short names are taken.');
      if (host.length > 45) add('med', 8, 'Very long web address', 'Long addresses are hard to read on a phone, which suits a scammer.');
      if (label.length >= 8 && (label.match(/[a-z](?=\d)|\d(?=[a-z])/g) || []).length >= 3) add('med', 10, 'The name looks like random letters and numbers', 'Scammers register these by the hundred. A business picks a name you can remember.');

      /* A bait word in the name is a choice. In the page part it is often just the menu. */
      var inName = host.slice(0, host.length - tld.length - 1).split(/[.-]/), inPage = (url.pathname + ' ' + url.search).toLowerCase().split(/[^a-z0-9]+/);
      var strong = R.BAIT_STRONG.filter(function (w) {
        return inName.some(function (p) {
          if (p === w || p === w + 's') return true;
          var rest = w.length < 5 ? null : p.indexOf(w) === 0 ? p.slice(w.length) : p.slice(-w.length) === w ? p.slice(0, -w.length) : null;
          return rest && (listed(R.DRESSING, rest) || isBait(rest));
        });
      });
      var mild = R.BAIT_MILD.filter(function (w) { return has(inName, w) || has(inName, w + 's') || (w === 'blackfriday' && /black-?friday/.test(host)); });
      var pageStrong = R.BAIT_STRONG.filter(function (w) { return has(inPage, w) || has(inPage, w + 's'); });
      var pageMild = R.BAIT_MILD.filter(function (w) { return has(inPage, w) || has(inPage, w + 's'); });
      var words = strong.concat(mild, pageStrong, pageMild).filter(function (w, i, all) { return all.indexOf(w) === i; });
      if (words.length) {
        var pull = Math.min(20, 8 * strong.length + 4 * mild.length) + Math.min(bought ? 12 : 6, (bought ? 6 : 3) * pageStrong.length + pageMild.length);
        if (throwaway && (strong.length || pageStrong.length)) pull += 10;
        /* On an ordinary address this is only menu wording, so say nothing. */
        if (strong.length || mild.length || bought || throwaway || pageStrong.length > 1) {
          add('med', pull, 'Bait words in the link', 'It uses ' + words.slice(0, 4).map(function (w) { return '"' + w + '"'; }).join(', ') + '. Scam links lean on words like these.');
        } else score += pull;
      }
      /* A brand's name on its own can be a fan club or a reseller: warn, don't condemn. */
      if (bought && bought.how === 'name' && !words.length && !throwaway && !has(R.OPEN_TLDS, tld) && !freeHost && !R.RUNS_ON_DEVICE.test(url.pathname) && !url.username) score = Math.min(score, SCAM - 1);
    }

    var kind = url.pathname.split('.').pop().toLowerCase();
    if (R.RUNS_ON_DEVICE.test(url.pathname)) {
      add('high', official || checked ? 8 : 45, 'It downloads a file or app', 'Tapping it saves a ' + kind + ' file to your device. This is how phones get infected.');
    } else if (R.ARCHIVES.test(url.pathname)) {
      add('med', official || checked ? 4 : 14, 'It downloads a ' + kind + ' file', 'Fine when you asked for it. Never open one you weren\'t expecting.');
    }

    var owner = result.official;
    if (owner && !result.target) {
      findings.unshift(score < 15
        ? { level: 'good', title: 'This address belongs to ' + owner.name, detail: 'It really ends in ' + reg + '. Still check the deal in their own app or site.' }
        : { level: 'good', title: 'The address does belong to ' + owner.name, detail: 'Something else about the link is odd, so open ' + owner.domains[0] + ' yourself instead.' });
    } else if (checked) {
      findings.unshift({ level: 'good', title: 'This ending is only given to ' + checked.who, detail: 'Nobody can simply buy one. Reach the page from the front of their site if the message felt odd.' });
    }
    result.score = Math.min(100, score); result.level = levelOf(result.score); result.findings = findings;
    return result;
  }

  /* The address cut into the pieces a person should read, in order.
     The texts always add up to the whole address. */
  function anatomy(link) {
    if (!link || !link.url) return [];
    var url = link.url, out = [], host = readable(link.host), reg = readable(link.reg);
    function push(role, text, label, decoy) { if (text) out.push({ role: role, text: text, label: label, decoy: Boolean(decoy) }); }
    if (/^https?:/i.test(link.raw)) push('scheme', url.protocol + '//', url.protocol === 'https:' ? 'Encrypted. Scams are too' : 'Not encrypted');
    if (url.username) push('cover', url.username + (url.password ? ':' + url.password : '') + '@', 'A decoy. The browser ignores it', true);
    var front = host.slice(0, host.length - reg.length), decoy = front !== 'www.' && (link.disguise || link.score >= SCAM);
    push('front', front, decoy ? 'A decoy. The owner can type anything here' : front === 'www.' ? 'Standard start' : 'A section, named by the owner', decoy);
    push('owner', reg, link.numeric ? 'Who you would really reach. No name at all' : link.short ? 'Only the shortening service. The real owner is hidden'
      : link.free ? 'The real owner: a stranger on ' + link.free : link.borrowed ? 'Runs the service, didn\'t make the page' : 'The real owner');
    push('port', url.port ? ':' + url.port : '', 'An unusual side door');
    var page = url.pathname + url.search + url.hash;
    push('page', page === '/' ? '' : page, 'The page. The owner can name it anything');
    return out;
  }

  /* ------------------------------------------------------- the wording */

  /* "Never share your OTP" is advice, not a request, so those clauses go first. */
  function withoutAdvice(text) {
    return text.replace(/\b(never|do not|don['\u2019]?t|will not|won['\u2019]?t|cannot|nobody|nooit|moenie|moet nie|sal nie)\b[^.!?\n]*/gi, ' ')
      .replace(/\b(location|map|google|ligging|kaart)[ -]?pin\b/gi, ' ');     /* a place, not a secret */
  }

  function checkSenders(text) {
    var found = null, re = /([a-z0-9._%+-]+)@([a-z0-9-]+(?:\.[a-z0-9-]+)+)/gi, m;
    while ((m = re.exec(text)) && !found) {
      var name = m[1].toLowerCase(), domain = m[2].toLowerCase(), b = null;
      if (has(R.FREE_MAIL, domain)) {
        var bits = name.split(/[^a-z]+/).filter(Boolean);
        R.BRANDS.some(function (x) { if (x.words.some(function (w) { return has(bits, w) || (w.length >= 6 && name.indexOf(w) === 0); })) b = x; return b; });
        if (b) found = { pts: 24, level: 'high', title: 'It says ' + b.name + ' but writes from a free mailbox', detail: 'Anyone can open an address at ' + domain + '. ' + b.name + ' would write from its own.' };
      } else if (!ownerOf(domain) && !R.CHECKED_ENDINGS.some(function (c) { return c.re.test(domain); })) {
        var fake = findDisguise(domain, registrable(domain));
        if (fake) found = { pts: 30, level: 'high', title: 'The sender only looks like ' + fake.brand.name, detail: 'The mail comes from ' + registrable(domain) + '. ' + possessive(fake.brand.name) + ' own address is ' + fake.brand.domains[0] + '.' };
      }
    }
    return found;
  }

  function checkWording(text) {
    var found = [], score = 0, strong = 0, asked = withoutAdvice(text);
    R.CUES.forEach(function (c) {
      /* The same trick told in two languages still counts once. */
      if (found.some(function (f) { return f.title === c.title; })) return;
      if (c.re.test(c.unlessTold ? asked : text)) {
        found.push({ level: c.pts >= 12 ? 'high' : 'med', title: c.title, detail: c.detail });
        score += c.pts; if (c.pts >= 12) strong += 1;
      }
    });
    var sender = checkSenders(text);
    if (sender) { found.unshift({ level: sender.level, title: sender.title, detail: sender.detail }); score += sender.pts; strong += 1; }
    /* Words alone stay amber, unless four separate tricks turn up together. */
    return { score: Math.min(strong >= 4 ? 60 : SCAM - 2, score), findings: found };
  }

  /* Who does the message say it is from? "FNB: ...", "Dear Capitec client", "your Absa card" */
  function claimedBrand(text) {
    var flat = text.replace(/\s+/g, ' ').trim();
    return R.BRANDS.filter(function (b) {
      return [b.name.replace(/^the /i, '')].concat(b.says || []).some(function (n) {
        var w = n.toLowerCase().replace(/ /g, '\\s?');
        return new RegExp('^\\W*(the\\s|sa\\s)?' + w + '\\s?([:\\-]|(is giving|gives|gee|final notice|notice|kennisgewing)\\b)|\\b(dear|your|from)\\s(sa\\s)?' + w + '\\b', 'i').test(flat);
      });
    })[0] || null;
  }

  function verdict(score, links, clean, wording, words) {
    if (!links.length && !wording.findings.length) return words > 5
      ? { level: 'none', head: 'No link, and no trick we know.', sub: 'That is not a promise. If it asks for money, a code or your details, phone the sender on a number you already had.' }
      : { level: 'none', head: 'No link found', sub: 'Paste the full link, or the whole message it came in.' };
    var level = levelOf(score), unread = links.filter(function (l) { return l.bad; }).length;
    /* Never green for something we could not read. */
    if (unread && level === 'ok') return unread === links.length
      ? { level: 'none', head: 'We can\'t read that address.', sub: 'It may have been cut off, or broken on purpose. Copy the whole link again. If it still won\'t read, don\'t open it.' }
      : { level: 'none', head: 'Part of this can\'t be read.', sub: 'The links we could read show no red flags. Copy the broken one again and check it on its own.' };
    if (!links.length) {
      if (level === 'scam') return { level: level, head: 'Very likely a scam. Don\'t reply.', sub: 'There is no link in it, but the story uses several known tricks. Send no money and no codes.' };
      if (level === 'warn') return { level: level, head: 'Suspicious. Check before you act.', sub: 'There is no link in it, but the story is one scammers use. Phone the person or company on a number you already had.' };
      return { level: level, head: 'No obvious red flags.', sub: 'There is no link in it. If it asks for money or a code, phone the sender on a number you already had.' };
    }
    if (level === 'scam') return { level: level, head: 'Very likely a scam. Don\'t tap it.', sub: 'It has the marks of a phishing or fake store link. Delete it, and warn whoever sent it.' };
    if (level === 'warn') return { level: level, head: 'Suspicious. Check before you tap.', sub: 'There are real warning signs. Type the company\'s address yourself and see if the story is true there.' };
    if (clean) return { level: level, head: 'The address is real.', sub: 'Scammers can still send real links with a fake story, so stay sharp about what it asks you to do.' };
    return { level: level, head: 'No obvious red flags.', sub: 'Nothing on our list matched. That isn\'t a guarantee, so if it looks too good, leave it.' };
  }

  function check(input) {
    var text = String(input || '').replace(/[\u200b-\u200d\u2060\ufeff\u00ad]/g, '').trim(), all = findLinks(text), raws = all.slice(0, MOST_LINKS);
    if (!raws.length && /^(javascript|data|vbscript):/i.test(text)) raws = [text];
    var links = raws.map(function (r) { return checkLink(r); }), rest = text;
    all.slice().sort(function (a, b) { return b.length - a.length; }).forEach(function (r) { rest = rest.split(r).join(' '); });
    var wording = rest.replace(/\s+/g, ' ').trim().length > 12 ? checkWording(rest) : { score: 0, findings: [] };

    /* It says one company and links to another. Only counts beside another sign,
       or "Takealot: cheaper here" from a friend would be an alarm. */
    var says = links.length && (wording.findings.length || links.some(function (l) { return l.score >= 8; })) ? claimedBrand(rest) : null;
    if (says && !links.some(function (l) { return l.official === says || (l.disguise && l.disguise.brand === says); })) {
      wording.findings.unshift({ level: 'high', title: 'It says ' + says.name + ', but the link goes elsewhere', detail: possessive(says.name) + ' own website is ' + says.domains[0] + '. None of the links here go to it.' });
      wording.score = Math.min(60, wording.score + 16);
    }

    var worst = links.reduce(function (m, l) { return Math.max(m, l.score); }, 0);
    var clean = links.length > 0 && links.every(function (l) { return (l.official || l.checked) && l.score < 15; });
    var score = Math.min(100, worst + wording.score);
    if (clean) score = Math.min(score, SCAM - 1);           /* wording alone never condemns a real address */
    return { input: text, links: links, more: Math.max(0, all.length - links.length), wording: wording, score: score, verdict: verdict(score, links, clean, wording, text.split(/\s+/).length) };
  }

  /* A line to send back to the group. Uses [.] so nobody can tap the bad link. */
  function warning(result) {
    if (result.verdict.level !== 'scam' && result.verdict.level !== 'warn') return '';
    if (!result.links.length) return 'Careful, this message uses a story scammers use. Please don\'t send money or codes. Phone the person or company on a number you already had.';
    var worst = result.links.slice().sort(function (a, b) { return b.score - a.score; })[0];
    if (worst.target) worst = worst.target;
    var line = result.verdict.level === 'scam' ? 'Careful, this looks like a scam. Please don\'t tap the link.' : 'Careful, this looks suspicious. Check it before you tap.';
    if (worst.reg) line += ' It goes to ' + (worst.borrowed ? worst.host : worst.reg).replace(/\./g, '[.]') + '.';
    return line + ' If you want to check the story, type the company\'s own address yourself.';
  }

  return { check: check, checkLink: checkLink, checkWording: checkWording, extractLinks: extractLinks, registrable: registrable,
    warning: warning, anatomy: anatomy, readable: readable, SCAM: SCAM, WARN: WARN, REVIEWED: R.REVIEWED };
})(typeof module !== 'undefined' ? require('./rules.js') : Rules);

if (typeof module !== 'undefined') module.exports = Checker;
