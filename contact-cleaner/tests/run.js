/* node tests/run.js
   The same checks as tests/index.html. Ends with exit code 1 if anything fails. */
const Harness = require('./harness.js');
const kit = {};
['Fields', 'Countries', 'Csv', 'Phones', 'Emails', 'Names', 'Dates', 'Cleaner', 'Sample'].forEach((n) => { kit[n] = require('../js/' + n.toLowerCase() + '.js'); });
const t = Harness.create();
require('./cases.js')(t, kit);
t.results.filter((r) => !r.pass).forEach((r) => console.log('FAIL  ' + r.suite + ': ' + r.name + '\n      ' + r.detail));
t.results.filter((r) => r.suite === 'Speed').forEach((r) => console.log('      ' + r.name));
const s = Harness.summarise(t.results);
console.log(s.passed + ' passed, ' + s.failed + ' failed');
process.exit(s.failed ? 1 : 0);
