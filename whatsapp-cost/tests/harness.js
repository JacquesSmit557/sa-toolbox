/* A very small test harness, so there is nothing to install. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Harness = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const show = (v) => JSON.stringify(v, (k, x) => (typeof x === 'bigint' ? x.toString() : x));

  function create() {
    const results = [];
    let suite = '';
    const add = (name, pass, detail) => results.push({ suite, name, pass, detail });
    return {
      results,
      group(name) { suite = name; },
      /* BigInt and Number compare by value: 15n equals 15 */
      equal(name, got, want) { add(name, show(got).replace(/"/g, '') === show(want).replace(/"/g, ''), 'got ' + show(got) + ', wanted ' + show(want)); },
      ok(name, value) { add(name, !!value, 'got ' + String(value)); }
    };
  }
  function summarise(results) {
    const failed = results.filter((r) => !r.pass).length;
    return { passed: results.length - failed, failed };
  }
  function render(results, box) {
    const s = summarise(results);
    box.textContent = '';
    const verdict = document.createElement('p');
    verdict.className = 'verdict ' + (s.failed ? 'bad' : 'good');
    verdict.textContent = s.passed + ' passed, ' + s.failed + ' failed';
    box.append(verdict);
    let list, last;
    for (const r of results) {
      if (r.suite !== last) {
        const h = document.createElement('h2');
        h.textContent = last = r.suite;
        list = document.createElement('ul');
        box.append(h, list);
      }
      const li = document.createElement('li');
      li.className = r.pass ? 'pass' : 'fail';
      li.textContent = (r.pass ? 'Pass: ' : 'FAIL: ') + r.name + (r.pass ? '' : ' (' + r.detail + ')');
      list.append(li);
    }
  }
  return { create, summarise, render };
});
