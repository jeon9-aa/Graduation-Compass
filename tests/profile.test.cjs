const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');

function app(mobile = false) {
  const elements = new Map();
  const element = key => {
    if (!elements.has(key)) elements.set(key, {
      value: '', style: {}, innerHTML: '', addEventListener() {}, setAttribute() {},
      querySelectorAll() { return []; }
    });
    return elements.get(key);
  };
  const context = vm.createContext({
    document: { querySelector: element, addEventListener() {} },
    window: { matchMedia() { return { matches: mobile }; }, scrollTo() {} },
    localStorage: { length: 0, getItem() { return null; }, setItem() {} },
    fixture: JSON.parse(fs.readFileSync('graduation-data.json', 'utf8')),
    general: JSON.parse(fs.readFileSync('general-education.json', 'utf8'))
  });
  const script = fs.readFileSync('index.html', 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
  const run = code => vm.runInContext(code, context);
  run(script.replace(/\binit\(\);\s*$/, ''));
  run(`catalog = fixture.catalog; directory = fixture.directory; generalEducation = general;
    DATA.colleges = {};
    for (const r of catalog.entries) {
      const deps = DATA.colleges[r.college] ??= {};
      const majors = deps[r.department || r.college] ??= [];
      majors.push(...r.majors);
    }`);
  return { run, element };
}

test('selected program displays major courses and respects viewport default', () => {
  for (const mobile of [false, true]) {
    const { run, element } = app(mobile);
    run(`const computer = catalog.creditRules.find(r => r.major === '컴퓨터공학전공');
      start({ ...computer, entry: String(computer.year) });`);
    assert.equal(element('.general-matrix').open, !mobile);
    assert.equal(run('DATA.categories.length'), 6);
    assert.match(element('#legend').innerHTML, /전공선택 이수 0학점 \/ 필요 53학점/);
    assert.equal(run('DATA.courses.some(c => c.category === "elective")'), true);
  }
});

test('computer engineering elective target includes advanced credits for each entry year', () => {
  const { run } = app();
  assert.equal(run(`catalog.creditRules.filter(r => r.major === '컴퓨터공학전공')
    .every(r => electiveTarget(r.credits) === 53)`), true);
  assert.equal(run('electiveTarget(null)'), null);
});
