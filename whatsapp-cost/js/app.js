/* The page: reads the boxes, asks the engine, prints the slip. No sums in here. */
(function () {
  'use strict';

  const RATES = window.WhatsAppRates;
  const Engine = window.CostEngine;
  const Inputs = window.CostInputs;
  const F = window.CostFormat;
  const SAMPLES = window.CostSamples;

  const $ = (id) => document.getElementById(id);
  const form = $('form');
  const stale = Engine.ratesMayHaveChanged(new Date(), RATES);
  const touched = new Set();
  let summary = '';
  let kept = null;
  let lastTotal = null;
  let liveTimer = 0;

  /* el('p', 'class', 'text', child, ...): text always goes in as text, never as markup */
  function el(tag, cls, ...kids) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    node.append(...kids.filter((k) => k !== null && k !== undefined));
    return node;
  }
  const row = (label, amount, cls) => el('p', 'row' + (cls ? ' ' + cls : ''), el('span', '', label), ' ', el('b', '', amount));

  /* ---------- reading and filling the form ---------- */
  function rawForm() {
    const raw = { mode: form.elements.mode.value };
    for (const key of Object.keys(Inputs.FIELDS)) raw[key] = $(key).value;
    for (const key of Inputs.TICKS) raw[key] = $(key).checked;
    return raw;
  }
  function fill(raw) {
    form.elements.mode.value = raw.mode;
    for (const key of Object.keys(Inputs.FIELDS)) $(key).value = raw[key];
    for (const key of Inputs.TICKS) $(key).checked = raw[key];
    for (const box of form.querySelectorAll('details')) {
      box.open = [...box.querySelectorAll('input')].some((i) => (i.type === 'checkbox' ? i.checked : i.value.trim() !== ''));
    }
  }

  function showErrors(errors) {
    for (const key of Object.keys(Inputs.FIELDS)) {
      const text = touched.has(key) && errors[key] ? errors[key] : '';
      $(key + '-error').textContent = text;
      $(key + '-error').hidden = !text;
      if (text) {
        $(key).setAttribute('aria-invalid', 'true');
        const box = $(key).closest('details');
        if (box) box.open = true;
      } else $(key).removeAttribute('aria-invalid');
    }
  }

  /* ---------- the slip ---------- */
  function slipHead(title) {
    const h = el('h2', '', title);
    h.id = 'slip-title';
    return [h, el('p', 'faint', 'Estimate, not a quote', el('br'), F.longDate(Engine.localDay(new Date())))];
  }
  function slipFoot(input) {
    return el('p', 'faint foot',
      F.exchange(input.fxE4) + ' to the dollar' + (input.spreadBp ? ' + ' + F.percent(input.spreadBp) : ''), el('br'),
      'Rates from ' + F.longDate(RATES.effectiveFrom), el('br'),
      'Checked ' + F.longDate(RATES.checked),
      stale ? el('strong', 'old-rates', F.changedText(RATES)) : null);
  }
  function totals(result, input) {
    const out = F.extraLines(result.cents, input, RATES.vatPercent).map((x) => row(x.label, F.rand(x.cents)));
    if (result.roundingCents !== 0n) out.push(row('Rounding', F.rand(result.roundingCents)));
    out.push(row('Total', F.rand(result.totalCents), 'sum'));
    return out;
  }
  const big = (label, cents) => el('p', 'big', el('span', '', label), ' ', el('b', '', F.rand(cents)));

  function monthSlip(input, r) {
    const used = r.kinds.filter((k) => k.delivered > 0n);
    const lines = used.map((k) => {
      const free = F.freeText(k);
      return el('li', '',
        row(F.NAMES[k.kind], F.rand(k.cents)),
        el('p', 'faint', F.count(k.delivered) + ' delivered, ' + F.count(k.free) + ' free, ' + F.count(k.charged) + ' charged'),
        free ? el('p', 'faint', 'Free: ' + free) : null,
        ...F.bandLines(k.bands).map((b) => el('p', 'faint', b.text)));
    });
    const main = el('div', 'part', ...slipHead('Month of messages'), big('To pay this month', r.totalCents),
      lines.length ? el('ul', 'items', ...lines)
        : el('p', 'empty', 'Nothing rung up yet. Type what you send in a month, or tap a sample.'),
      ...totals(r, input),
      row('12 months like this', F.rand(r.yearCents)));

    const diff = r.differenceCents;
    const before = el('div', 'part', el('h3', '', 'Same month, old prices'),
      row('Before ' + F.longDate(RATES.effectiveFrom), F.rand(r.before.totalCents)),
      row('Now', F.rand(r.totalCents)),
      row('Difference', diff === 0n ? 'none' : F.differenceText(diff), 'sum'));

    const left = r.freeRepliesLeft;
    const next = el('div', 'part', el('h3', '', 'One more would cost'),
      ...Engine.KINDS.map((k) => row(F.NAMES[k], r.next[k].randE4 === 0n ? 'free' : F.randFine(r.next[k].randE4))),
      el('p', 'faint', left > 0n ? F.count(left) + (left === 1n ? ' free reply' : ' free replies') + ' left this month'
        : 'The free replies are used up. They start again on the 1st.'),
      slipFoot(input));
    return [main, before, next];
  }

  function campaignSlip(input, r) {
    const rate = F.dollarRate(RATES.current.marketing[0].microUsd);
    const main = el('div', 'part', ...slipHead('One campaign'), big('To pay for the campaign', r.totalCents),
      r.sent > 0n ? el('ul', 'items', el('li', '',
        row('Marketing', F.rand(r.cents.meta)),
        el('p', 'faint', F.count(r.sent) + ' sent, ' + F.count(r.undelivered) + ' not delivered'),
        el('p', 'faint', F.count(r.delivered) + ' at ' + rate)))
        : el('p', 'empty', 'Nothing rung up yet. Type how many messages you plan to send, or tap a sample.'),
      ...totals(r, input));
    const back = el('div', 'part', el('h3', '', 'What comes back'));
    if (r.replies === null) back.append(el('p', 'faint', 'Type how many people reply to see what each reply costs you.'));
    else {
      back.append(row('Replies at ' + F.percent(input.replyBp), F.count(r.replies)));
      back.append(r.perReplyCents === null ? el('p', 'faint', 'No replies, so there is no cost per reply.')
        : row('Cost per reply', F.rand(r.perReplyCents), 'sum'));
    }
    back.append(slipFoot(input));
    return [main, back];
  }

  function problemSlip(errors) {
    const n = Object.keys(errors).length;
    return [el('div', 'part', ...slipHead('Hold the till'),
      el('p', 'empty', n === 1 ? 'One box needs fixing before this can add up:' : n + ' boxes need fixing before this can add up:'),
      el('ul', 'fix', ...Object.keys(errors).map((key) => {
        const a = el('a', '', document.querySelector('label[for="' + key + '"]').textContent);
        a.href = '#' + key;
        a.addEventListener('click', (e) => {
          e.preventDefault();
          touched.add(key);
          showErrors(errors);
          const box = $(key).closest('details');
          if (box) box.open = true;
          $(key).focus();
        });
        return el('li', '', a, el('span', '', ' ' + errors[key]));
      })))];
  }

  function listInto(id, items) { $(id).replaceChildren(...items.map((x) => el('li', '', x))); }

  function render() {
    const raw = rawForm();
    const isMonth = raw.mode === 'month';
    $('month-fields').hidden = !isMonth;
    $('campaign-fields').hidden = isMonth;
    form.querySelectorAll('.month-only').forEach((n) => { n.hidden = !isMonth; });

    const got = Inputs.read(raw);
    showErrors(got.errors);
    $('fees-state').textContent = raw.feeMessage.trim() || (isMonth && raw.feeMonth.trim()) || raw.vatMeta || raw.vatProvider ? 'added' : 'none';
    $('ads-state').textContent = [raw.adReplies, raw.adUtility, raw.adMarketing, raw.adAuthentication].some((x) => x.trim()) ? 'added' : 'none';
    $('old-state').textContent = raw.inWindow.trim() ? 'added' : 'not set';

    let total = null;
    if (!got.ok) {
      $('paper').replaceChildren(...problemSlip(got.errors));
      listInto('assumes', [F.rateLine(RATES), 'The rest is listed here once every box can be read.']);
      summary = '';
    } else if (isMonth) {
      const r = Engine.monthly(got.month, RATES);
      total = r.totalCents;
      $('paper').replaceChildren(...monthSlip(got.month, r));
      listInto('assumes', F.monthAssumptions(got.month, r, RATES));
      summary = F.monthSummary(got.month, r, RATES, stale);
    } else {
      const r = Engine.campaign(got.campaign, RATES);
      total = r.totalCents;
      $('paper').replaceChildren(...campaignSlip(got.campaign, r));
      listInto('assumes', F.campaignAssumptions(got.campaign, RATES));
      summary = F.campaignSummary(got.campaign, r, RATES, stale);
    }
    if (got.values.rand) drawCard(got.values.rand);

    ['copy', 'print', 'link'].forEach((id) => { $(id).disabled = total === null; });
    $('bar-label').textContent = isMonth ? 'This month' : 'Campaign';
    $('bar-total').textContent = total === null ? 'Fix a box' : F.rand(total);
    const now = $('bar-total').textContent;
    if (lastTotal !== null && now !== lastTotal) {
      const b = $('paper').querySelector('.big b');
      if (b) b.classList.add('stamped');
      clearTimeout(liveTimer);
      liveTimer = setTimeout(() => { $('live').textContent = total === null ? 'No total. A box needs fixing.' : 'Total ' + now; }, 700);
    }
    lastTotal = now;
  }

  /* ---------- the rate card ---------- */
  function drawCard(fxE4) {
    const inRand = (micro) => F.randFine(Engine.roundHalfUp(BigInt(micro) * BigInt(fxE4), 1000000n));
    const line = (name, micro, note) => el('tr', '',
      (() => { const th = el('th', '', name, note ? el('small', '', note) : null); th.scope = 'row'; return th; })(),
      el('td', '', F.dollarRate(micro)), el('td', '', inRand(micro)));
    const head = (...names) => el('thead', '', el('tr', '', ...names.map((n) => { const th = el('th', '', n); th.scope = 'col'; return th; })));
    const table = (caption, top, rows) => el('table', '', el('caption', '', caption), top, el('tbody', '', ...rows));
    const bandRows = (bands) => bands.map((b, i) => line(
      b.upTo === null ? 'Above ' + F.count(bands[i - 1].upTo) : (i ? 'To ' : 'First ') + F.count(b.upTo), b.microUsd));

    const c = RATES.current;
    const wasOpen = $('card').querySelector('details[open]') !== null;
    const bands = el('details', '', el('summary', '', el('span', '', 'Volume discounts')),
      el('p', 'note', 'Counted per calendar month over your whole business portfolio. Each rate covers only the messages in its band. Marketing and replies have none.'),
      table('Utility', head('Messages', 'US$', 'Rand'), bandRows(c.utility)),
      table('Authentication', head('Messages', 'US$', 'Rand'), bandRows(c.authentication)),
      el('p', 'note', RATES.bandWarning));
    bands.open = wasOpen;
    $('card').replaceChildren(
      el('p', 'note', RATES.country + '. Per delivered message, Meta only, before VAT and provider fees.'),
      table('From ' + F.longDate(RATES.effectiveFrom), head('Message', 'US$', 'Rand'), [
        line('Marketing', c.marketing[0].microUsd),
        line('Utility', c.utility[0].microUsd),
        line('Authentication', c.authentication[0].microUsd),
        line('Replies', c.replies[0].microUsd, 'after ' + F.count(c.freeRepliesPerNumber) + ' free per number'),
        line('Authentication, international', RATES.authenticationInternationalMicroUsd, 'not used in this sum')
      ]),
      table('Before ' + F.longDate(RATES.effectiveFrom), head('Message', 'US$', 'Rand'), [
        line('Marketing', RATES.previous.marketing[0].microUsd),
        line('Utility', RATES.previous.utility[0].microUsd, 'free in an open 24 hour window'),
        line('Authentication', RATES.previous.authentication[0].microUsd),
        line('Replies', 0, 'always free')
      ]),
      bands,
      el('p', 'note', 'Checked ' + F.longDate(RATES.checked) + '. Next possible change ' + F.longDate(RATES.nextPossibleChange) + '.'));
  }

  /* ---------- copying ---------- */
  let doneTimer = 0;
  function say(text) {
    $('done').textContent = text;
    clearTimeout(doneTimer);
    doneTimer = setTimeout(() => { $('done').textContent = ''; }, 6000);
  }
  function oldCopy(text) {
    const box = el('textarea', 'unseen', text);
    box.value = text;
    document.body.append(box);
    box.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    box.remove();
    return ok;
  }
  async function copy(text, button, message) {
    $('by-hand').hidden = true;
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { ok = oldCopy(text); button.focus(); }
    if (ok) return say(message);
    $('by-hand').hidden = false;
    $('by-hand-text').value = text;
    $('by-hand-text').focus();
    $('by-hand-text').select();
  }

  /* ---------- wiring ---------- */
  /* A shared link stops matching the page as soon as something changes, so take it out of the address. */
  function dropHash() {
    if (!location.hash) return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* some browsers refuse this on file:// */ }
  }
  function forgetUndo() { kept = null; $('sample-said').hidden = true; }

  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('input', (e) => {
    /* An error already on show updates as you type. A new one waits until you leave the box. */
    dropHash();
    forgetUndo();
    if (e.target.name === 'mode') touched.clear();
    render();
  });
  form.addEventListener('focusout', (e) => {
    if (Object.prototype.hasOwnProperty.call(Inputs.FIELDS, e.target.id)) {
      const known = touched.has(e.target.id);
      touched.add(e.target.id);
      if (!known) showErrors(Inputs.read(rawForm()).errors);
    }
  });
  form.addEventListener('reset', (e) => {
    e.preventDefault();
    replaceWith(Inputs.start(), 'Cleared.', (mine) => !sameNumbers(mine, Inputs.start()));
    form.querySelector('.sample').focus();
  });

  const sameNumbers = (a, b) => Inputs.toHash(Object.assign({}, a, { mode: 'month' })) === Inputs.toHash(Object.assign({}, b, { mode: 'month' }));
  const sampleRaw = (s) => Object.assign(Inputs.start(), s.raw);

  /* Swap every box at once, holding on to the person's own numbers so they can have them back. */
  function replaceWith(raw, text, worthKeeping) {
    const mine = rawForm();
    if (!kept && worthKeeping(mine)) kept = mine;
    dropHash();
    touched.clear();
    fill(Object.assign(raw, { mode: mine.mode }));
    $('sample-text').textContent = text;
    $('sample-said').hidden = false;
    $('undo').hidden = !kept;
    render();
  }

  SAMPLES.forEach((s) => {
    const b = el('button', 'sample', el('b', '', s.kind), ' ', el('span', '', s.name));
    b.type = 'button';
    b.addEventListener('click', () => replaceWith(sampleRaw(s), 'Showing ' + s.name + '.',
      (mine) => !sameNumbers(mine, Inputs.start()) && !SAMPLES.some((x) => sameNumbers(mine, sampleRaw(x)))));
    $('samples').append(b);
  });
  $('undo').addEventListener('click', () => {
    if (!kept) return;
    fill(kept);
    forgetUndo();
    render();
    $('samples').querySelector('button').focus();
  });

  $('copy').addEventListener('click', (e) => copy(summary, e.currentTarget, 'Summary copied, assumptions included.'));
  $('print').addEventListener('click', () => window.print());
  $('link').addEventListener('click', (e) => {
    const url = location.href.split('#')[0] + Inputs.toHash(rawForm());
    copy(url, e.currentTarget, location.protocol === 'file:'
      ? 'Link copied. It points to the file on this device, so it only opens here.'
      : 'Link copied. It holds the numbers you typed and nothing else.');
  });
  $('bar').addEventListener('click', (e) => {
    e.preventDefault();
    $('slip').scrollIntoView();
    $('slip').focus({ preventScroll: true });
  });

  function openLink() {
    const raw = Inputs.fromHash(location.hash);
    if (!raw) return false;
    forgetUndo();
    Object.keys(Inputs.FIELDS).forEach((k) => touched.add(k));
    fill(raw);
    render();
    return true;
  }
  window.addEventListener('hashchange', openLink);

  $('rand-hint-text').textContent = 'Reference rate on ' + F.longDate(RATES.exchange.date) + '. Change it to today\'s';
  $('sources').replaceChildren(...RATES.sources.map((s) => el('li', '', s.name + ': ' + s.gives + '.')));
  $('band-warning').textContent = RATES.bandWarning;
  if (stale) {
    $('stale').textContent = F.changedText(RATES) + ' Check Meta\'s current rate card before you rely on this total.';
    $('stale').hidden = false;
  }
  if (!openLink()) { fill(Inputs.start()); render(); }
}());
