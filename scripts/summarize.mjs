// Prints findings (annotations + failures) from recordings/<pr>-report.json files.
import fs from 'node:fs';
const dir = 'recordings';
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('-report.json')).sort()) {
  const pr = f.replace('-report.json', '');
  const rep = JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8'));
  console.log(`\n##### ${pr}`);
  const walk = (suite) => {
    (suite.specs || []).forEach((sp) => sp.tests.forEach((t) => {
      const r = t.results.at(-1);
      const notes = (r.annotations || t.annotations || []).filter((a) => a.type !== 'info' || process.env.INFO);
      console.log(`  [${t.projectName}] ${sp.title}: ${t.status}${r.status === 'failed' ? ' (soft-fail)' : ''}`);
      notes.forEach((a) => console.log(`      ${a.type}: ${a.description}`));
    }));
    (suite.suites || []).forEach(walk);
  };
  rep.suites.forEach(walk);
}
