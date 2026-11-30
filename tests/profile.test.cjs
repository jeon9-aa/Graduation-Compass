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

test('bottom navigation follows scroll position and handles desktop columns', () => {
  const { run } = app();
  run(`const navSections = [
    { href: '#credit-summary', top: -500, bottom: -200 },
    { href: '#course-selection', top: 100, bottom: 1600 },
    { href: '#completed-courses', top: 1700, bottom: 2100 }
  ];`);
  assert.equal(run(`navigationSection(navSections, '#credit-summary', 160)`), '#course-selection');
  assert.equal(run(`navigationSection(navSections, '#course-selection', 160, true)`), '#completed-courses');
  run(`navSections[2] = { href: '#completed-courses', top: 100, bottom: 500 };`);
  assert.equal(run(`navigationSection(navSections, '#credit-summary', 160)`), '#course-selection');
  assert.equal(run(`navigationSection(navSections, '#completed-courses', 160)`), '#completed-courses');
  run(`navSections[1].top = -500; navSections[2].top = -500; navSections[2].bottom = -100;`);
  assert.equal(run(`navigationSection(navSections, '#completed-courses', 160)`), '#course-selection');
  run(`navSections[1].top = 500; navSections[2].top = 500; navSections[0].top = 16;`);
  assert.equal(run(`navigationSection(navSections, '#course-selection', 160)`), '#credit-summary');
});

test('undecided major retains credit calculations while listing only general education', () => {
  const { run, element } = app();
  run(`const computer = catalog.creditRules.find(r => r.year === 2026 && r.major === '컴퓨터공학전공');
    start({ ...computer, entry: '2026', major: '' });`);
  assert.equal(run('profile.major'), '');
  assert.equal(run('DATA.total'), 132);
  assert.equal(run('electiveTarget(rule.credits)'), 53);
  assert.match(element('#course-note').textContent, /컴퓨터공학전공 기준/);
  run(`DATA.courses.push({ id: 'user-major', name: '직접 추가한 전공', credits: 3, category: 'elective' });
    selected.add('user-major'); render();`);
  assert.equal(run('calculate(selected).byCategory.elective'), 3);
  assert.equal(run('calculate(selected).total'), 3);
  assert.equal(run('matchingCourses().length > 0'), true);
  assert.equal(run('matchingCourses().every(c => ["essential", "balance"].includes(c.category))'), true);
  assert.doesNotMatch(element('#courses').innerHTML, /직접 추가한 전공/);
  run(`start({ ...computer, entry: '2026' });`);
  assert.equal(run('matchingCourses().some(c => c.category === "elective")'), true);
});

test('undecided departments use their own rule when available and all retain a credit target', () => {
  const { run } = app();
  assert.equal(run(`catalog.entries.filter(e => e.majors.length).every(e => {
    start({ entry: '2026', college: e.college, department: e.department, major: '' });
    const departmentRule = catalog.creditRules.find(r => r.year === 2026 && r.college === e.college && r.department === e.department && !r.major);
    return DATA.total > 0 && (!departmentRule || rule === departmentRule)
      && matchingCourses().every(c => ['essential', 'balance'].includes(c.category));
  })`), true);
});

test('all catalog programs load the correct department, credits and every course category', () => {
  const { run } = app();
  const results = JSON.parse(run(`JSON.stringify(catalog.entries.flatMap(entry =>
    (entry.majors.length ? entry.majors : ['']).map(major => {
      start({ entry: '2026', college: entry.college, department: entry.department, major });
      return { department: entry.department, major, actualDepartment: program?.department,
        actualMajor: program?.major, total: DATA.total, goal: program?.credits['졸업 필요학점'],
        courses: program?.courses.length, visible: DATA.courses.every(c => DATA.categories.some(k => k.id === c.category)),
        stableIds: program?.courses.every(c => DATA.courses.some(loaded => loaded.id === c.id && loaded.name === c.name)) };
    })))`));
  assert.equal(results.length, 90);
  for (const result of results) {
    assert.equal(result.actualDepartment, result.department);
    assert.equal(result.actualMajor, result.major);
    assert.equal(result.total, result.goal);
    assert.ok(result.courses > 0);
    assert.equal(result.visible, true);
    assert.equal(result.stableIds, true);
  }
});

test('combined academic years are searchable in either year and counted once', () => {
  const { run, element } = app();
  run(`const r = catalog.creditRules.find(r => r.year === 2026 && r.major === '국제학전공');
    start({ ...r, entry: '2026' });`);
  element('#search').value = '국제지역학세미나';
  for (const year of ['3', '4']) {
    element('#grade-filter').value = year;
    assert.equal(run('matchingCourses().length'), 1);
  }
  run('selected.add(matchingCourses()[0].id);');
  assert.equal(run('calculate(selected).total'), 3);
});

test('education majors use advanced elective credits even when the general elective column is a dash', () => {
  const { run } = app();
  run(`const r = catalog.creditRules.find(r => r.year === 2026 && r.major === '기관공학전공');
    start({ ...r, entry: '2026' });`);
  assert.equal(run('electiveTarget(rule.credits)'), 48);
  assert.equal(run('DATA.courses.filter(c => c.category === "teaching").reduce((sum,c) => sum+c.credits,0)'), 28);
});
