/* node tests/run.js   Same assertions as tests/index.html. Exits 1 on a failure. */
const Harness = require('./harness.js');
const t = Harness.create();
require('./cases.js')(t, {
  rates: require('../js/rates.js'), engine: require('../js/engine.js'), inputs: require('../js/inputs.js'),
  format: require('../js/format.js'), samples: require('../js/samples.js')
});
t.results.forEach((r) => { if (!r.pass) console.log('FAIL  ' + r.suite + ': ' + r.name + '\n      ' + r.detail); });
const s = Harness.summarise(t.results);
console.log(s.passed + ' passed, ' + s.failed + ' failed');
process.exit(s.failed ? 1 : 0);
