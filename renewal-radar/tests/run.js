/* run.js
   The same assertions as tests/index.html, from a terminal:

       node tests/run.js

   Exits non zero if anything fails, so it can go in a hook or a script. */

const Harness = require('./harness.js');
const TestCases = require('./cases.js');
const Model = require('../js/model.js');
const Csv = require('../js/csv.js');
const Store = require('../js/storage.js');
const SampleData = require('../js/sample-data.js');

const t = Harness.create();
TestCases(t, Model, Csv, Store, SampleData);

let suite = null;
t.results.forEach(function (row) {
  if (row.suite !== suite) {
    suite = row.suite;
    process.stdout.write('\n' + suite + '\n');
  }
  if (row.pass) {
    process.stdout.write('  pass  ' + row.name + '\n');
  } else {
    process.stdout.write('  FAIL  ' + row.name + '\n        ' + row.detail + '\n');
  }
});

const totals = Harness.summarise(t.results);
process.stdout.write('\n' + totals.passed + ' passed, ' + totals.failed +
  ' failed, ' + totals.total + ' assertions\n');
process.exit(totals.failed ? 1 : 0);
