/* node tests/run.js   Same assertions as tests/index.html. Exits 1 on a failure. */
const Harness = require('./harness.js');
const t = Harness.create();
require('./cases.js')(t, require('../js/checker.js'), require('./batches.js'));
t.results.forEach((r) => { if (!r.pass) console.log('FAIL  ' + r.suite + ': ' + r.name + '\n      ' + r.detail); });
const s = Harness.summarise(t.results);
console.log(s.passed + ' passed, ' + s.failed + ' failed');
process.exit(s.failed ? 1 : 0);
