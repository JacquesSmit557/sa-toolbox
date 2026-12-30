/* harness.js
   Assertions and a place to keep the results. Deliberately small: the point is
   that tests/index.html opens from the filesystem with nothing installed. */

var Harness = (function () {

  function show(value) {
    if (value === undefined) return 'undefined';
    if (typeof value === 'string') return JSON.stringify(value);
    try { return JSON.stringify(value); } catch (error) { return String(value); }
  }

  function same(a, b) {
    if (a === b) return true;
    if (a === null || b === null) return false;
    if (typeof a !== typeof b) return false;
    if (typeof a === 'object') return JSON.stringify(a) === JSON.stringify(b);
    return false;
  }

  function create() {
    var results = [];
    var suite = 'general';

    function record(name, pass, detail) {
      results.push({ suite: suite, name: name, pass: pass, detail: detail || '' });
      return pass;
    }

    return {
      results: results,

      suite: function (name) { suite = name; },

      check: function (name, pass, detail) {
        return record(name, Boolean(pass), pass ? '' : (detail || 'failed'));
      },

      ok: function (name, value) {
        return record(name, Boolean(value),
          'expected something truthy, got ' + show(value));
      },

      eq: function (name, actual, expected) {
        var pass = same(actual, expected);
        return record(name, pass,
          'expected ' + show(expected) + ', got ' + show(actual));
      },

      match: function (name, value, pattern) {
        var pass = pattern.test(String(value));
        return record(name, pass, show(String(value)) + ' does not match ' + pattern);
      },

      throws: function (name, fn) {
        try {
          fn();
          return record(name, false, 'expected it to throw, it returned normally');
        } catch (error) {
          return record(name, true, '');
        }
      }
    };
  }

  function summarise(results) {
    var failed = results.filter(function (row) { return !row.pass; });
    return { total: results.length, failed: failed.length, passed: results.length - failed.length };
  }

  /* Browser only. Draws the results into an element. */
  function render(results, target) {
    var totals = summarise(results);
    var suites = [];
    var seen = {};
    results.forEach(function (row) {
      if (!seen[row.suite]) { seen[row.suite] = []; suites.push(row.suite); }
      seen[row.suite].push(row);
    });

    function escapeHtml(value) {
      return String(value).replace(/[&<>"]/g, function (character) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[character];
      });
    }

    var html = '<div class="verdict ' + (totals.failed ? 'bad' : 'good') + '">' +
      '<b>' + (totals.failed ? totals.failed + ' failing' : 'All passing') + '</b>' +
      '<span>' + totals.passed + ' of ' + totals.total + ' assertions passed</span>' +
      '</div>';

    suites.forEach(function (name) {
      var rows = seen[name];
      var bad = rows.filter(function (row) { return !row.pass; }).length;
      html += '<section class="suite"><h2>' + escapeHtml(name) +
        '<span class="tally' + (bad ? ' bad' : '') + '">' +
        (rows.length - bad) + '/' + rows.length + '</span></h2><ul>';
      rows.forEach(function (row) {
        html += '<li class="' + (row.pass ? 'pass' : 'fail') + '">' +
          '<span class="mark">' + (row.pass ? 'pass' : 'FAIL') + '</span>' +
          '<span class="what">' + escapeHtml(row.name) + '</span>' +
          (row.pass ? '' : '<span class="detail">' + escapeHtml(row.detail) + '</span>') +
          '</li>';
      });
      html += '</ul></section>';
    });

    target.innerHTML = html;
    document.title = (totals.failed ? totals.failed + ' failing' : 'All passing') +
      ' | Renewal Radar tests';
  }

  return { create: create, summarise: summarise, render: render, same: same };
})();

if (typeof module !== 'undefined' && module.exports) { module.exports = Harness; }
