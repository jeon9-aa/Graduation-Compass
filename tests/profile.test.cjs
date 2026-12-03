const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');

function app(mobile = false) {
  const elements = new Map();
  const storage = new Map();
  const element = key => {
    if (!elements.has(key)) elements.set(key, {
      value: '', style: {}, innerHTML: '', listeners: {}, addEventListener(type, handler) { this.listeners[type] = handler; }, setAttribute() {},
      querySelectorAll() { return []; }, showModal() { this.open = true; }, close() { this.open = false; }
    });
    return elements.get(key);
  };
  const context = vm.createContext({
    document: { querySelector: element, addEventListener() {} },
    window: { matchMedia() { return { matches: mobile }; }, scrollTo() {} },
    localStorage: { length: 0, getItem(k) { return storage.get(k) ?? null; }, setItem(k, v) { storage.set(k, v); } },
    fixture: JSON.parse(fs.readFileSync('data/graduationData.json', 'utf8')),
    generalEducation26: JSON.parse(fs.readFileSync('data/generalEducation26.json', 'utf8')),
    generalEducation25: JSON.parse(fs.readFileSync('data/generalEducation25.json', 'utf8')),
    historical: Object.fromEntries([2023, 2024].map(year => [year, JSON.parse(fs.readFileSync(`data/generalEducation${String(year).slice(-2)}.json`, 'utf8'))]))
  });
  const script = fs.readFileSync('app.js', 'utf8');
  const run = code => vm.runInContext(code, context);
  run(script.replace(/\binit\(\);\s*$/, ''));
  run(`graduationRequirements = fixture.catalog; directory = fixture.directory; generalEducation = generalEducation26;
    DATA.colleges = {};
    for (const r of graduationRequirements.entries) {
      const deps = DATA.colleges[r.college] ??= {};
      const majors = deps[r.department || r.college] ??= [];
      majors.push(...r.majors);
    }`);
  return { run, element };
}

test('computer and AI majors share electives without duplicates or changing their own requirements', () => {
  for (const [major, sharedName] of [['컴퓨터공학전공', '자연어처리'], ['인공지능전공', '네트워크보안']]) {
    const { run, element } = app();
    run(`const own = directory[${JSON.stringify(major)}];
      start({...own, entry: '2026'});
      const shared = DATA.courses.find(c => c.name === ${JSON.stringify(sharedName)});`);
    assert.equal(run('shared.category'), 'elective');
    assert.equal(run('new Set(DATA.courses.map(c => c.id)).size === DATA.courses.length'), true);
    assert.equal(run('DATA.courses.filter(c => c.name === "프로그래밍기초1").length'), 1);
    assert.equal(run('own.courses.every(c => DATA.courses.some(actual => actual.id === c.id && actual.name === c.name && actual.category === c.category))'), true);
    assert.equal(run('DATA.courses.filter(c => c.category === "required").length === own.courses.filter(c => c.category === "required").length'), true);
    assert.equal(run('calculate(new Set([shared.id])).byCategory.elective'), run('shared.credits'));
    assert.equal(run('calculate(new Set([shared.id])).total'), run('shared.credits'));
    assert.match(element('#course-note').textContent, /전공선택 과목을 함께 이수/);
    run('selected.add(shared.id); saveSelectedCourses(); start(profile);');
    assert.equal(run('selected.has(shared.id)'), true);
    assert.equal(run('own.courses.some(c => c.name === shared.name)'), false);
  }
});

test('shared computer electives do not appear for other departments or an undecided major', () => {
  const { run } = app();
  assert.equal(run(`programCourses({department: '컴퓨터·인공지능공학부', major: ''}, undefined).length`), 0);
  assert.equal(run(`programCourses({department: '다른학부', major: '컴퓨터공학전공'}, directory['컴퓨터공학전공']).length === directory['컴퓨터공학전공'].courses.length`), true);
});

test('selecting a historical year keeps the course in place while updating its tags and completion', () => {
  const { run, element } = app();
  element('#grade-filter').value = 'all';
  element('#status-filter').value = 'all';
  run(`generalEducationByYear = {'2026': generalEducation26, '2025': generalEducation25};
    const computer = graduationRequirements.creditRules.find(r => r.major === '컴퓨터공학전공');
    start({...computer, entry: String(computer.year)});
    const course = DATA.courses.find(c => c.name === '시사로보는한국사회Ⅰ');
    opened.clear(); opened.add('balance'); opened.add('balance-competency-4');
    setCompletionYear(course.id, '2025');`);
  assert.equal(run("opened.has('balance-competency-2')"), false);
  assert.equal(run('opened.size'), 2);
  const html = element('#courses').innerHTML;
  const group = html.match(/data-group="balance-competency-4" open[\s\S]*?<\/details>/)[0];
  assert.match(group, /시사로보는한국사회Ⅰ/);
  assert.match(group, new RegExp(`data-course="${run('course.id')}" checked`));
  const row = group.match(new RegExp(`<label class="course-row">\\s*<input[^>]*data-course="${run('course.id')}"[\\s\\S]*?<\\/label>`))[0];
  assert.match(row, /2025년 이수/);
  assert.match(row, /확산적연계/);
  assert.equal(run('generalChecklist(calculate(selected).courses)[2].items[2].done'), true);
  assert.equal(run('generalChecklist(calculate(selected).courses)[2].items[4].done'), false);
  assert.equal(run('calculate(selected).total'), 3);
});

test('completion years mix historical classifications in one matrix and persist per profile', () => {
  const { run, element } = app();
  run(`generalEducationByYear = {'2026': generalEducation26, '2025': generalEducation25};
    const computer = graduationRequirements.creditRules.find(r => r.major === '컴퓨터공학전공');
    start({...computer, entry: String(computer.year)});
    const physics = generalEducation26.courses.find(c => c.name === '일반물리학실험(Ⅰ)');
    const other = generalEducation26.courses.find(c => c.name === '대학생활과진로설계');
    setCompletionYear(physics.id, '2025'); setCompletionYear(other.id, '2026');`);
  const target = run('DATA.total');
  assert.equal(run(`calculate(selected).courses.find(c => c.id === physics.id).competencies[0]`), '협력적소통');
  assert.equal(run(`generalChecklist(calculate(selected).courses)[2].items[3].done`), true);
  assert.equal(run(`generalChecklist(calculate(selected).courses)[2].items[0].done`), false);
  assert.equal(run('calculate(selected).total'), 2);
  const completedText = element('#completed').innerHTML.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ');
  assert.match(completedText, /2025년\s*· 협력적소통/);
  assert.match(completedText, /2026년\s*· 주도적사고/);
  run('start(profile);');
  assert.equal(run('courseCompletionYears[physics.id]'), '2025');
  run(`setCompletionYear(physics.id, '2026');`);
  assert.equal(run(`generalChecklist(calculate(selected).courses)[2].items[3].done`), false);
  assert.equal(run(`generalChecklist(calculate(selected).courses)[2].items[0].done`), true);
  assert.equal(run('calculate(selected).total'), 2);
  run(`setCompletionYear(physics.id, '2024');`);
  assert.equal(run('courseCompletionYears[physics.id]'), '2026');
  assert.equal(run('DATA.total'), target);
  run(`start({...profile, entry: profile.entry === '2023' ? '2026' : '2023'});`);
  assert.equal(run('selected.size'), 0);
  assert.equal(run('Object.keys(courseCompletionYears).length'), 0);
});

test('checking a catalog course asks for its completion year before adding credits', () => {
  const { run, element } = app();
  run(`generalEducationByYear = {'2026': generalEducation26, '2025': generalEducation25};
    const computer = graduationRequirements.creditRules.find(r => r.major === '컴퓨터공학전공');
    start({...computer, entry: String(computer.year)});
    const id = generalEducation26.courses.find(c => c.name === '일반물리학실험(Ⅰ)').id;
    toggleCourse(id);`);
  assert.equal(run('selected.size'), 0);
  assert.equal(element('#dialog').open, true);
  assert.match(element('#dialog-content').innerHTML, /2025년 · 협력적소통/);
  assert.match(element('#dialog-content').innerHTML, /2026년 · 주도적사고/);
  element('#dialog').close();
  assert.equal(run('calculate(selected).total'), 0);
  const button = { dataset: { completionYear: '2025' }, addEventListener(type, handler) { this.click = handler; } };
  element('#dialog-content').querySelectorAll = () => [button];
  run('toggleCourse(id);');
  button.click();
  assert.equal(element('#dialog').open, false);
  assert.equal(run('calculate(selected).total'), 1);
  assert.equal(run('courseCompletionYears[id]'), '2025');
  run('toggleCourse(id);');
  assert.equal(run('calculate(selected).total'), 0);
  assert.equal(run('courseCompletionYears[id]'), undefined);
  assert.equal(run('read(`${storageKey(profile)}:completion-years`, {})[id]'), undefined);
  run('start(profile); toggleCourse(id);');
  assert.doesNotMatch(element('#dialog-content').innerHTML, /aria-pressed="true"/);
  assert.equal(run('selected.has(id)'), false);
});

test('2023 and 2024 years update course category, credits and competencies without duplicate records', () => {
  const { run, element } = app();
  run(`generalEducationByYear = {...historical, '2025': generalEducation25, '2026': generalEducation26};
    const computer = graduationRequirements.creditRules.find(r => r.major === '컴퓨터공학전공');
    start({...computer, entry: String(computer.year)});
    const service = DATA.courses.find(c => c.name === '사회봉사(Ⅰ)');
    const architecture = DATA.courses.find(c => c.name === '세상을만든건축이야기');
    const algebra = DATA.courses.find(c => c.name === '선형대수');
    setCompletionYear(service.id, '2023'); setCompletionYear(architecture.id, '2024');
    setCompletionYear(algebra.id, '2023');`);
  assert.equal(run('calculate(selected).byCategory.balance'), 6);
  assert.equal(run('calculate(selected).byCategory.essential'), 0);
  assert.equal(run('generalChecklist(calculate(selected).courses)[2].items[2].done'), true);
  run(`chooseCompletionYear(service.id);`);
  for (const year of [2023, 2024, 2025, 2026]) assert.match(element('#dialog-content').innerHTML, new RegExp(`${year}년`));
  assert.match(element('#dialog-content').innerHTML, /2023년 · 사회적실천 · 1학점 · 균형교양/);
  assert.match(element('#dialog-content').innerHTML, /2024년 · 사회적실천 · 1학점 · 필수교양/);
  run(`setCompletionYear(service.id, '2024'); setCompletionYear(architecture.id, '2025'); setCompletionYear(algebra.id, '2025');`);
  assert.equal(run('calculate(selected).byCategory.balance'), 6);
  assert.equal(run('calculate(selected).byCategory.essential'), 1);
  assert.equal(run('calculate(selected).courses.length'), 3);
  assert.equal(run('generalChecklist(calculate(selected).courses)[2].items[2].done'), false);
  assert.equal(run('generalChecklist(calculate(selected).courses)[2].items[3].done'), true);
  run(`start(profile);`);
  assert.equal(run('courseCompletionYears[service.id]'), '2024');
  assert.equal(run('calculate(selected).total'), 7);
  assert.equal(run('DATA.courses.filter(c => c.name === service.name).length'), 1);
  assert.equal(run(`courseYears(DATA.courses.find(c => c.name === '자동차변천사').id).join(',')`), '2023');
});

test('a new curriculum updates summary groups without changing historical competency labels or completion', () => {
  const { run, element } = app();
  run(`generalEducationByYear = {'2025': generalEducation25, '2026': generalEducation26};
    const computer = graduationRequirements.creditRules.find(r => r.major === '컴퓨터공학전공');
    start({...computer, entry: String(computer.year)});
    const target = DATA.courses.find(c => c.name === '시사로보는한국사회Ⅰ');
    setCompletionYear(target.id, '2025');
    const generalEducation27 = JSON.parse(JSON.stringify(generalEducation26));
    generalEducation27.year = 2027;
    generalEducation27.competencies[0] = '테스트용신규역량';
    generalEducation27.courses = generalEducation27.courses.map(c => ({...c, competencies: c.id === target.id ? ['테스트용신규역량'] : c.competencies.map(name => name === generalEducation26.competencies[0] ? '테스트용신규역량' : name)}));
    generalEducationByYear['2027'] = generalEducation27;
    start(profile);`);
  assert.equal(run('generalEducation.year'), 2027);
  assert.equal(run('courseCompletionYears[target.id]'), '2025');
  assert.equal(run('calculate(selected).total'), 3);
  assert.equal(run('calculate(selected).courses[0].competencies[0]'), '확산적연계');
  assert.equal(run("belongsToCompetencyGroup(DATA.courses.find(c => c.id === target.id), '테스트용신규역량')"), true);
  assert.equal(run('generalChecklist(calculate(selected).courses)[2].items[0].done'), false);
  assert.equal(run('generalChecklist(calculate(selected).courses)[2].items[2].done'), true);
  assert.equal(run('generalChecklist(calculate(selected).courses)[2].items[4].done'), false);
  assert.match(element('#general-competency-headings').innerHTML, /테스트용신규역량/);
  run('chooseCompletionYear(target.id);');
  assert.match(element('#dialog-content').innerHTML, /2025년 · 확산적연계/);
});

test('selected program displays major courses and respects viewport default', () => {
  for (const mobile of [false, true]) {
    const { run, element } = app(mobile);
    run(`const computer = graduationRequirements.creditRules.find(r => r.major === '컴퓨터공학전공');
      start({ ...computer, entry: String(computer.year) });`);
    assert.equal(element('.general-matrix').open, !mobile);
    assert.equal(run('DATA.categories.length'), 6);
    assert.match(element('#legend').innerHTML, /전공선택 이수 0학점 \/ 필요 53학점/);
    assert.equal(run('DATA.courses.some(c => c.category === "elective")'), true);
  }
});

test('computer engineering elective target includes advanced credits for each entry year', () => {
  const { run } = app();
  assert.equal(run(`graduationRequirements.creditRules.filter(r => r.major === '컴퓨터공학전공')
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
  run(`const computer = graduationRequirements.creditRules.find(r => r.year === 2026 && r.major === '컴퓨터공학전공');
    start({ ...computer, entry: '2026', major: '' });`);
  assert.equal(run('profile.major'), '');
  assert.equal(run('DATA.total'), 132);
  assert.equal(run('electiveTarget(rule.credits)'), 53);
  assert.match(element('#profile-calculation-note').textContent, /컴퓨터공학전공 기준/);
  assert.equal(element('#profile-calculation-note').hidden, false);
  run(`DATA.courses.push({ id: 'user-major', name: '직접 추가한 전공', credits: 3, category: 'elective' });
    selected.add('user-major'); render();`);
  assert.equal(run('calculate(selected).byCategory.elective'), 3);
  assert.equal(run('calculate(selected).total'), 3);
  assert.equal(run('matchingCourses().length > 0'), true);
  assert.equal(run('matchingCourses().every(c => ["essential", "balance"].includes(c.category))'), true);
  assert.doesNotMatch(element('#courses').innerHTML, /직접 추가한 전공/);
  run(`start({ ...computer, entry: '2026' });`);
  assert.equal(element('#profile-calculation-note').hidden, true);
  assert.equal(run('matchingCourses().some(c => c.category === "elective")'), true);
});

test('undecided departments use their own rule when available and all retain a credit target', () => {
  const { run } = app();
  assert.equal(run(`graduationRequirements.entries.filter(e => e.majors.length).every(e => {
    start({ entry: '2026', college: e.college, department: e.department, major: '' });
    const departmentRule = graduationRequirements.creditRules.find(r => r.year === 2026 && r.college === e.college && r.department === e.department && !r.major);
    return DATA.total > 0 && (!departmentRule || rule === departmentRule)
      && matchingCourses().every(c => ['essential', 'balance'].includes(c.category));
  })`), true);
});

test('all catalog programs load the correct department, credits and every course category', () => {
  const { run } = app();
  const results = JSON.parse(run(`JSON.stringify(graduationRequirements.entries.flatMap(entry =>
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
  run(`const r = graduationRequirements.creditRules.find(r => r.year === 2026 && r.major === '국제학전공');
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
  run(`const r = graduationRequirements.creditRules.find(r => r.year === 2026 && r.major === '기관공학전공');
    start({ ...r, entry: '2026' });`);
  assert.equal(run('electiveTarget(rule.credits)'), 48);
  assert.equal(run('DATA.courses.filter(c => c.category === "teaching").reduce((sum,c) => sum+c.credits,0)'), 28);
});

test('department card shows selectable course metadata and legend omits the visible credit unit', () => {
  const { run, element } = app();
  run(`start({ entry: '2026', college: '자연과학대학', department: '물리학과', major: '' });`);
  const card = element('#department-requirements').innerHTML;
  assert.equal((card.match(/data-department-course=/g) || []).length, 4);
  assert.doesNotMatch(card, /<i>균형교양<\/i>/);
  assert.match(card.replace(/<[^>]*>/g, ''), /물리학과, 2026학번이 반드시 이수해야 졸업이 가능한 균형\s*교양 과목입니다/);
  assert.equal((card.match(/type="checkbox"/g) || []).length, 4);
  assert.doesNotMatch(card, /↗/);
  assert.match(card, /자연과학기술/);
  assert.doesNotMatch(card, /일반 신입생의 주전공 기준|공식 근거|<a /);
  assert.match(element('#legend').innerHTML, />0 \/ 8<\/span>/);
  run(`selected.add(DATA.courses.find(c => c.name === '일반물리학실험(Ⅰ)').id); render();`);
  assert.match(element('#legend').innerHTML, />1 \/ 8<\/span>/);
  assert.doesNotMatch(element('#department-requirements').innerHTML, /이수 완료/);
});

test('category summary sums credits of contained courses when credit target is missing', () => {
  const { run } = app();
  run(`selected = new Set(['a']);`);
  assert.equal(run(`categorySummary({target: null}, [{id: 'a', credits: 3}, {id: 'b', credits: 1}], 3)`), '3 / 4학점');
  assert.equal(run(`categorySummary({target: null}, [{id: 'b', credits: 1}], 3)`), '0 / 1학점');
  assert.equal(run(`categorySummary({target: null}, [], 0)`), '0 / 0학점');
  assert.equal(run(`categorySummary({target: 12}, [{id: 'a', credits: 3}, {id: 'b', credits: 1}], 3)`), '3 / 12학점');
  assert.equal(run(`categorySummary({target: 0}, [], 0)`), '0 / 0학점');
});

test('department card moves to the mobile slot or the desktop side without duplicating it', () => {
  for (const mobile of [false, true]) {
    const { run, element } = app(mobile);
    let destination;
    for (const selector of ['.side', '#department-requirements-mobile']) {
      element(selector).prepend = node => { destination = selector; assert.equal(node, element('#department-requirements')); };
    }
    run('positionDepartmentRequirements();');
    assert.equal(destination, mobile ? '#department-requirements-mobile' : '.side');
  }
});

test('department checkboxes toggle the shared course record without navigating', () => {
  const { run, element } = app();
  run(`start({ entry: '2026', college: '자연과학대학', department: '물리학과', major: '' });`);
  const id = run(`DATA.courses.find(c => c.name === '일반물리학실험(Ⅰ)').id`);
  const card = element('#department-requirements');
  let focused = false;
  card.querySelector = selector => selector === 'details' ? { open: true } : { focus() { focused = true; } };
  assert.equal(card.listeners.click, undefined);
  card.listeners.change({ target: { dataset: { departmentCourse: id } } });
  assert.equal(run('calculate(selected).total'), 1);
  assert.match(card.innerHTML, /checked/);
  assert.match(element('#courses').innerHTML, new RegExp(`data-course="${id}" checked`));
  assert.equal(focused, true);
  card.listeners.change({ target: { dataset: { departmentCourse: id } } });
  assert.equal(run('calculate(selected).total'), 0);
  assert.doesNotMatch(card.innerHTML, /checked/);
});

test('common courses appear once in the required list and share its earned credits and search navigation', () => {
  const { run, element } = app();
  run(`const mixed = Object.values(directory).find(p => p.courses.some(c => c.category === 'common') && p.courses.some(c => c.category === 'required'));
    const mixedRule = graduationRequirements.creditRules.find(r => r.year === 2026 && r.department === mixed.department && r.major === mixed.major);
    start({ ...mixedRule, entry: '2026' });
    const commonCourse = DATA.courses.find(c => c.category === 'common');
    const requiredCourse = DATA.courses.find(c => c.category === 'required');
    selected = new Set([commonCourse.id, requiredCourse.id]); render();`);
  const markup = element('#courses').innerHTML;
  assert.doesNotMatch(markup, /data-group="common"/);
  const required = markup.match(/<details class="course-group" data-group="required"[\s\S]*?<\/details>/)[0];
  const ids = JSON.parse(run(`JSON.stringify(DATA.courses.filter(c => ['common', 'required'].includes(c.category)).map(c => c.id))`));
  for (const id of ids) {
    assert.ok(required.includes(`data-course="${id}"`));
    assert.equal(markup.split(`data-course="${id}"`).length - 1, 1);
  }
  const earned = run('commonCourse.credits + requiredCourse.credits');
  assert.equal(run('calculate(selected).total'), earned);
  assert.ok(required.includes(`class="category-credit">${earned} / `));
  run(`opened.clear(); goToSearchCourse(commonCourse.id);`);
  assert.equal(run(`opened.has('required')`), true);
  assert.match(element('#courses').innerHTML, /data-group="required"[^>]* open/);
});
