/* app.js
   Draws the answer. Everything pasted is written with textContent, never as
   HTML and never as a link, because it is by definition text from a stranger. */
(function () {
  'use strict';

  /* .example addresses can never be registered, so the fakes here lead nowhere. */
  var SAMPLES = {
    scam: 'FNB: R8 499.00 was paid from your account. If this was not you, verify your account immediately: https://fnb.co.za.verify-login.example/otp',
    warn: 'Hi! We are giving out bursaries this week. Fill in your ID number and banking details here: https://docs.google.com/forms/d/e/example-form/viewform',
    ok: 'Your order has been shipped. Track it here: https://www.takealot.com/account/orders',
    many: 'Which of these is right?\n1. https://www.sars.gov.za/individuals/\n2. https://sars.gov.za.refund-desk.example/claim\n3. https://bit.ly/example'
  };
  var NAMES = { scam: 'Very likely a scam', warn: 'Suspicious', ok: 'No obvious red flags', none: 'Could not be read' };
  var WEIGHT = { high: ['scam', 'Strong sign: '], med: ['warn', 'Weaker sign: '], good: ['ok', 'Good sign: '] };

  /* Outer shape, inner line and symbol of each sign, on a 100 by 100 plate. */
  var SIGNS = {
    scam: ['M30 2H70L98 30V70L70 98H30L2 70V30Z', 'M32.5 8H67.5L92 32.5V67.5L67.5 92H32.5L8 67.5V32.5Z', 'M29 38L38 29L50 41L62 29L71 38L59 50L71 62L62 71L50 59L38 71L29 62L41 50Z'],
    warn: ['M50 5Q54 5 56.5 9L97 83Q101 93 91 95H9Q-1 93 3 83L43.5 9Q46 5 50 5Z', 'M50 15L89.5 87H10.5Z', 'M45 36H55L53 65H47ZM45.5 71H54.5V80H45.5Z'],
    ok: ['M50 2A48 48 0 1 1 50 98A48 48 0 1 1 50 2Z', 'M50 8A42 42 0 1 1 50 92A42 42 0 1 1 50 8Z', 'M27 51L35 43L45 53L66 31L74 39L45 69Z'],
    none: ['M10 2H90Q98 2 98 10V90Q98 98 90 98H10Q2 98 2 90V10Q2 2 10 2Z', 'M13 8H87Q92 8 92 13V87Q92 92 87 92H13Q8 92 8 87V13Q8 8 13 8Z', 'M33 40Q33 22 50 22Q67 22 67 38Q67 47 58 52Q55 54 55 62H45Q45 49 52 45Q57 42 57 38Q57 32 50 32Q43 32 43 40ZM44.5 68H55.5V79H44.5Z']
  };

  function $(id) { return document.getElementById(id); }
  var input = $('input'), result = $('result'), idle = $('idle'), status = $('status'), error = $('error'), clear = $('clear');
  var timer = 0;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function sign(level) {
    var ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg');
    s.setAttribute('viewBox', '0 0 100 100'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'sign sign-' + level);
    ['plate', 'line', 'mark'].forEach(function (part, i) {
      var p = document.createElementNS(ns, 'path');
      p.setAttribute('d', SIGNS[level][i]); p.setAttribute('class', 'sign-' + part); s.appendChild(p);
    });
    return s;
  }

  /* Lets a long address break after a dot, hyphen or slash before it breaks anywhere else. */
  function breakable(node, text) {
    text.split(/([.\-/?&=@_])/).forEach(function (bit) {
      if (!bit) return;
      node.appendChild(document.createTextNode(bit));
      if (/^[.\-/?&=@_]$/.test(bit)) node.appendChild(document.createElement('wbr'));
    });
    return node;
  }

  function anatomy(link) {
    var list = el('ol', 'parts');
    Checker.anatomy(link).forEach(function (p) {
      var li = el('li', 'part part-' + p.role + (p.decoy ? ' part-decoy' : '')), text = p.text.length > 160 ? p.text.slice(0, 160) + ' ...' : p.text;
      li.appendChild(el('span', 'part-label', p.label));
      li.appendChild(breakable(el('span', 'part-text'), text));
      list.appendChild(li);
    });
    return list;
  }

  function reasons(findings) {
    var list = el('ul', 'reasons');
    findings.forEach(function (f) {
      var li = el('li'), body = el('div'), title = el('b');
      title.appendChild(el('span', 'unseen', WEIGHT[f.level][1]));
      title.appendChild(document.createTextNode(f.title));
      body.appendChild(title); body.appendChild(el('span', null, f.detail));
      li.appendChild(sign(WEIGHT[f.level][0])); li.appendChild(body); list.appendChild(li);
    });
    return list;
  }

  function linkCard(link, i, total) {
    var card = el('section', 'board is-' + link.level), head = el('h3', 'board-head');
    if (total > 1) {
      head.appendChild(sign(link.level));
      head.appendChild(el('span', null, 'Link ' + (i + 1) + ' of ' + total + '. ' + NAMES[link.level]));
    } else head.textContent = 'Who owns this address';
    card.appendChild(head);
    if (link.bad || !link.url) {
      card.appendChild(breakable(el('p', 'part-text'), link.raw));
      if (link.bad) card.appendChild(el('p', 'note', 'This can\'t be read as a web address. Copy the link again, from the https at the start to the very end.'));
    } else {
      card.appendChild(anatomy(link));
      if (link.target) {
        card.appendChild(el('h4', null, 'Where it passes you on to'));
        card.appendChild(anatomy(link.target));
      }
    }
    if (link.findings.length) { card.appendChild(el('h4', null, 'What the address gives away')); card.appendChild(reasons(link.findings)); }
    else if (!link.bad) card.appendChild(el('p', 'note', 'Nothing in this address matches a known trick. Ask yourself whether you know the owner shown above.'));
    return card;
  }

  function forward(text) {
    var box = el('section', 'board forward'), words = el('p', 'message', text), button = el('button', 'key key-main', 'Copy the warning'), wait;
    var said = el('span', 'said'); said.setAttribute('role', 'status');
    button.type = 'button';
    function say(t) { said.textContent = t; clearTimeout(wait); wait = setTimeout(function () { said.textContent = ''; }, 5000); }
    function byHand() {
      var range = document.createRange(), pick = window.getSelection();
      range.selectNodeContents(words); pick.removeAllRanges(); pick.addRange(range);
      say('Your browser blocked copying. The text is selected, so copy it yourself.');
    }
    button.addEventListener('click', function () {
      try { navigator.clipboard.writeText(text).then(function () { say('Copied. Paste it in the chat.'); }, byHand); } catch (e) { byHand(); }
    });
    box.appendChild(el('h3', 'board-head', 'Warn whoever sent it'));
    box.appendChild(words);
    var row = el('div', 'keys'); row.appendChild(button); row.appendChild(said); box.appendChild(row);
    return box;
  }

  function draw() {
    var r = Checker.check(input.value), v = r.verdict;
    result.textContent = '';

    var panel = el('div', 'verdict is-' + v.level), words = el('div');
    panel.appendChild(sign(v.level));
    var bad = r.links.filter(function (l) { return l.level === 'scam' || l.level === 'warn'; }).length, total = r.links.length, sub = v.sub;
    if (total > 1 && bad) sub = (bad === total ? 'All ' + total + ' links show' : bad + ' of the ' + total + ' links ' + (bad === 1 ? 'shows' : 'show')) + ' warning signs. Each one is judged on its own below.';
    words.appendChild(el('h2', null, v.head)); words.appendChild(el('p', null, sub));
    panel.appendChild(words); result.appendChild(panel);

    r.links.forEach(function (link, i) { result.appendChild(linkCard(link, i, r.links.length)); });
    if (r.more) result.appendChild(el('p', 'note', 'Only the first ' + r.links.length + ' links are judged here. ' + r.more + ' more were left out, so paste those on their own.'));

    if (r.wording.findings.length) {
      var box = el('section', 'board');
      box.appendChild(el('h3', 'board-head', 'What the message gives away'));
      box.appendChild(reasons(r.wording.findings)); result.appendChild(box);
    }
    var warning = Checker.warning(r);
    if (warning) result.appendChild(forward(warning));

    idle.hidden = true; result.hidden = false;
    status.textContent = v.head + ' ' + sub;
  }

  function rest() { result.hidden = true; result.textContent = ''; idle.hidden = false; status.textContent = ''; }
  function complain(text) { error.textContent = text; input.toggleAttribute('aria-invalid', false); if (text) input.setAttribute('aria-invalid', 'true'); }

  function reveal() {
    var box = result.getBoundingClientRect();
    if (box.top >= 0 && box.top < window.innerHeight * 0.4) return;
    var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    result.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  }

  function run() {
    clearTimeout(timer);
    clear.disabled = !input.value;
    if (!input.value.trim()) { rest(); complain('The box is empty. Copy the link or message first, then paste it here.'); input.focus(); return; }
    complain(''); draw(); reveal();
  }

  $('form').addEventListener('submit', function (event) { event.preventDefault(); run(); });
  input.addEventListener('keydown', function (event) { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); run(); } });
  input.addEventListener('paste', function () { setTimeout(run, 0); });
  input.addEventListener('input', function () {
    clear.disabled = !input.value; complain('');
    /* An answer on screen must always be about the text in the box. */
    clearTimeout(timer);
    if (!result.hidden) timer = setTimeout(function () { if (input.value.trim()) draw(); else rest(); }, 350);
  });
  clear.addEventListener('click', function () { clearTimeout(timer); input.value = ''; clear.disabled = true; complain(''); rest(); input.focus(); });

  $('paste').addEventListener('click', function () {
    function refused() { complain('Your browser won\'t let this page read the clipboard. Press and hold in the box and choose Paste, or press Ctrl and V.'); input.focus(); }
    if (!navigator.clipboard || !navigator.clipboard.readText) { refused(); return; }
    navigator.clipboard.readText().then(function (text) {
      if (!text.trim()) { complain('The clipboard has no text in it. Copy the link or message first.'); input.focus(); return; }
      input.value = text; run();
    }, refused);
  });

  document.querySelectorAll('[data-sample]').forEach(function (b) {
    b.addEventListener('click', function () { input.value = SAMPLES[b.getAttribute('data-sample')]; run(); });
  });
  document.querySelectorAll('[data-sign]').forEach(function (n) { n.appendChild(sign(n.getAttribute('data-sign'))); });
  $('demo').appendChild(anatomy(Checker.checkLink('https://yourbank.co.za.verify-login.example/otp')));
  /* The same bank name in four places. Only the first one owns it. */
  [['ok', 'https://yourbank.co.za/login', 'The bank itself. Nothing after its name but a page.'],
    ['scam', 'https://yourbank.co.za.verify-login.example', 'The bank\'s name parked in front of a stranger\'s.'],
    ['scam', 'https://yourbank.co.za@pay-desk.example', 'Everything before the @ is ignored.'],
    ['warn', 'https://rewards.example/yourbank.co.za', 'The bank\'s name used as a page on somebody else\'s site.']
  ].forEach(function (row) {
    var li = el('li'), body = el('div'), line = el('p', 'line');
    Checker.anatomy(Checker.checkLink(row[1])).forEach(function (p) { line.appendChild(breakable(el(p.role === 'owner' ? 'strong' : 'span'), p.text)); });
    body.appendChild(line); body.appendChild(el('p', null, row[2]));
    li.appendChild(sign(row[0])); li.appendChild(body); $('tricks').appendChild(li);
  });
  $('reviewed').textContent = Checker.REVIEWED;
  clear.disabled = !input.value;
})();
