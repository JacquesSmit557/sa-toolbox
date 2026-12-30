/* harness.js
   A tiny test runner shared by the terminal and the browser page. */
var Harness = (function () {
  'use strict';
  function show(v) { return typeof v === 'string' ? JSON.stringify(v) : JSON.stringify(v); }
  function create() {
    var results = [], suite = '';
    return {
      results: results,
      suite: function (name) { suite = name; },
      ok: function (name, pass, detail) { results.push({ suite: suite, name: name, pass: !!pass, detail: pass ? '' : String(detail || 'expected true') }); },
      equal: function (name, got, want) { var same = show(got) === show(want); results.push({ suite: suite, name: name, pass: same, detail: same ? '' : 'expected ' + show(want) + ', got ' + show(got) }); }
    };
  }
  function summarise(results) { var failed = results.filter(function (r) { return !r.pass; }).length; return { passed: results.length - failed, failed: failed }; }
  return { create: create, summarise: summarise };
})();
if (typeof module !== 'undefined') module.exports = Harness;
