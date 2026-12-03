const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');
const data = JSON.parse(fs.readFileSync('general-education.json', 'utf8'));

test('2023 and 2024 source tables preserve full titles, classifications and shared identities', () => {
  const catalogs = [2023, 2024, 2025].map(year => JSON.parse(fs.readFileSync(`general-education-${year}.json`, 'utf8')));
  const identities = new Map(data.courses.map(c => [c.name, c.id]));
  for (const catalog of catalogs) {
    assert.equal(new Set(catalog.courses.map(c => c.id)).size, catalog.courses.length);
    for (const c of catalog.courses) {
      if (identities.has(c.name)) assert.equal(c.id, identities.get(c.name), c.name);
      else identities.set(c.name, c.id);
      assert.ok(catalog.competencies.includes(c.competencies[0]));
      assert.ok([1, 2, 3].includes(c.credits));
    }
  }
  assert.deepEqual(catalogs.slice(0, 2).map(c => c.courses.length), [302, 312]);
  assert.deepEqual(catalogs.slice(0, 2).map(c => c.courses.filter(c => c.category === 'essential').length), [6, 13]);
  const old = name => catalogs[0].courses.find(c => c.name === name);
  assert.equal(old('한국근현대사와법').credits, 3);
  assert.equal(old('생활속의화학').credits, 3);
  assert.equal(old('지구환경변화와해양도시부산').credits, 3);
  assert.equal(old('성인학습과상담').credits, 2);
  assert.equal(old('스포츠데이터의이해').credits, 3);
  assert.equal(old('정치참여,꿈을짓는부산청년').credits, 3);
  assert.equal(old('사회봉사(Ⅰ)').category, 'balance');
  assert.equal(catalogs[1].courses.find(c => c.name === '사회봉사(Ⅰ)').category, 'essential');
});

test('2025 catalog preserves historical classifications, separate offerings and shared course IDs', () => {
  const legacy = JSON.parse(fs.readFileSync('general-education-2025.json', 'utf8'));
  assert.equal(legacy.courses.length, 331);
  assert.equal(new Set(legacy.courses.map(c => c.id)).size, 331);
  assert.equal(legacy.courses.filter(c => c.category === 'essential').length, 15);
  for (const c of legacy.courses) {
    assert.ok(legacy.competencies.includes(c.competencies[0]));
    const shared = data.courses.find(n => n.name === c.name && n.category === c.category);
    if (shared) assert.equal(c.id, shared.id);
  }
  const oldPhysics = legacy.courses.find(c => c.name === '일반물리학실험(Ⅰ)');
  assert.deepEqual(oldPhysics.competencies, ['협력적소통']);
  assert.deepEqual(data.courses.find(c => c.id === oldPhysics.id).competencies, ['주도적사고']);
  for (const name of ['사랑,결혼그리고부모됨', '부산,장소와건축', '정치참여,꿈을짓는부산청년', '수리적사고와문제해결', '공학화학(Ⅰ)']) {
    assert.ok(legacy.courses.some(c => c.name === name), name);
  }
});

test('historical matrix uses its own competencies and preserves hidden selections across catalogs', () => {
  const legacy = JSON.parse(fs.readFileSync('general-education-2025.json', 'utf8'));
  const elements = new Map();
  const storage = new Map();
  const element = s => {
    if (!elements.has(s)) elements.set(s, { innerHTML: '', addEventListener() {}, querySelectorAll() { return []; } });
    return elements.get(s);
  };
  const context = vm.createContext({ document: { querySelector: element, addEventListener() {} },
    localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k,v) => storage.set(k,v) }, legacy, data, console });
  const script = fs.readFileSync('index.html', 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
  vm.runInContext(script.replace(/\binit\(\);\s*$/, ''), context);
  const run = code => vm.runInContext(code, context);
  run(`generalEducation = legacy; renderGeneralCompletion(legacy.courses);`);
  assert.match(element('#general-competency-headings').innerHTML, /협력적소통/);
  assert.doesNotMatch(element('#general-competency-headings').innerHTML, /소통형리더십/);
  assert.equal(run('generalChecklist(legacy.courses).every(g => g.items.every(i => i.done))'), true);
  run(`profile = {entry:'2025',college:'C',department:'D',major:''};
    DATA.courses = [{id:'shared'}, {id:'new'}]; selected = new Set(['shared','new']); saveSelectedCourses();
    DATA.courses = [{id:'shared'}, {id:'old'}]; selected = new Set(['old']); saveSelectedCourses();`);
  assert.deepEqual(JSON.parse(run('JSON.stringify(read(storageKey(profile), []).sort())')), ['new', 'old']);
  run(`generalEducation = data; renderGeneralCompletion([]);`);
  assert.match(element('#general-competency-headings').innerHTML, /소통형리더십/);
});

test('credit rules use the balance education key and preserve computer engineering targets', () => {
  const rules = JSON.parse(fs.readFileSync('graduation-data.json', 'utf8')).catalog.creditRules;
  assert.ok(rules.length > 0);
  for (const rule of rules) {
    assert.ok('균형교양' in rule.credits);
    assert.equal('교양 선택' in rule.credits, false);
  }
  const computerRules = rules.filter(rule => rule.major === '컴퓨터공학전공');
  assert.equal(computerRules.length, 4);
  for (const rule of computerRules) assert.equal(rule.credits['균형교양'], 31);
});

test('general checklist requires all essential competencies and balance row/column coverage, not all 18 cells', () => {
  const context = vm.createContext({
    document: { querySelector() { return { addEventListener() {} }; }, addEventListener() {} }, console
  });
  const script = fs.readFileSync('index.html', 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
  vm.runInContext(script.replace(/\binit\(\);\s*$/, ''), context);
  const competencies = ['주도적사고', '융합적탐색', '창의적해결', '소통형리더십', '글로벌감각', '사회적기여'];
  const areas = ['인간문화', '사회역사', '자연과학기술'];
  const essential = competencies.map(name => ({ category: 'essential', competencies: [name] }));
  const balance = competencies.map((name, i) => ({ category: 'balance', area: areas[i % 3], competencies: [name] }));
  const counts = courses => {
    context.courses = courses;
    return JSON.parse(vm.runInContext('JSON.stringify(generalChecklist(courses).map(g => g.items.filter(i => i.done).length))', context));
  };
  assert.deepEqual(counts([]), [0, 0, 0]);
  assert.deepEqual(counts(essential), [6, 0, 0]);
  assert.deepEqual(counts([...essential, ...balance]), [6, 3, 6]);
  assert.deepEqual(counts([...essential.slice(1), ...balance]), [5, 3, 6]);
  assert.deepEqual(counts(balance.map(c => ({ ...c, area: areas[0] }))), [0, 1, 6]);
  assert.deepEqual(counts(balance.map(c => ({ ...c, competencies: [competencies[0]] }))), [0, 3, 1]);
  assert.deepEqual(counts([...balance, ...balance]), [0, 3, 6]);
  assert.deepEqual(counts(balance.map(c => ({ ...c, category: 'elective' }))), [0, 0, 0]);
  assert.deepEqual(counts(balance.map(c => ({ ...c, area: 'unknown' }))), [0, 0, 0]);
});

test('ordinary profile records and custom courses survive profile simplification', () => {
  const storage = new Map();
  const p = { entry: '2026', college: 'College', department: 'Department', major: '' };
  const prefix = 'pknu-dashboard-v3:student:';
  const previousKey = prefix + JSON.stringify({ ...p, transfer: null, change: null, multi: null });
  storage.set(previousKey, JSON.stringify(['course-0', 'user-1']));
  storage.set(previousKey + ':custom', JSON.stringify([{ id: 'user-1', credits: 3 }]));
  const context = vm.createContext({
    document: { querySelector() { return { addEventListener() {} }; }, addEventListener() {} },
    localStorage: {
      get length() { return storage.size; },
      key(i) { return [...storage.keys()][i]; },
      getItem(k) { return storage.get(k) ?? null; },
      setItem(k, v) { storage.set(k, v); }
    }, p, console
  });
  const script = fs.readFileSync('index.html', 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
  vm.runInContext(script.replace(/\binit\(\);\s*$/, ''), context);
  vm.runInContext('migrateCourseStorage(p);', context);
  const target = prefix + JSON.stringify(p);
  assert.equal(storage.get(target), storage.get(previousKey));
  assert.equal(storage.get(target + ':custom'), storage.get(previousKey + ':custom'));
  storage.set(target, '[]');
  vm.runInContext('migrateCourseStorage(p);', context);
  assert.equal(storage.get(target), '[]');
  storage.delete(target);
  storage.delete(previousKey);
  storage.set(prefix + JSON.stringify({ ...p, transfer: '2025' }), '["course-2"]');
  vm.runInContext('migrateCourseStorage(p);', context);
  assert.equal(storage.has(target), false);
  assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(normalizeProfile({...p, multi: {name: "Other"}}))', context)), p);
  const catalog = JSON.parse(fs.readFileSync('graduation-data.json', 'utf8'));
  assert.ok(catalog.catalog.creditRules.every(rule => !('복수전공' in rule.credits)));
});

test('PDF catalog has all six competencies and preserves course names and credits', () => {
  assert.equal(data.competencies.length, 6);
  assert.equal(data.courses.length, 341);
  assert.equal(new Set(data.courses.map(c => c.id)).size, 341);
  assert.equal(data.courses.filter(c => c.category === 'essential').length, 15);
  for (const category of ['essential', 'balance']) {
    for (const name of data.competencies) {
      assert.ok(data.courses.some(c => c.category === category && c.competencies.includes(name)));
    }
  }
  for (const c of data.courses) {
    assert.ok([1, 2, 3].includes(c.credits));
    assert.ok(data.competencies.includes(c.competencies[0]));
    assert.ok(c.name && !c.name.includes('\n'));
  }
  assert.equal(data.courses.find(c => c.name === '인간과재난,생존의과학').credits, 3);
  assert.equal(data.courses.find(c => c.name === '사랑,결혼그리고부모됨').credits, 2);
  assert.equal(data.courses.filter(c => c.choice && c.competencies.includes('글로벌감각')).length, 6);
});

test('nested groups, filters, completion and saved expansion work together', () => {
  const elements = new Map();
  const element = selector => {
    if (!elements.has(selector)) elements.set(selector, {
      value: ['#grade-filter', '#status-filter'].includes(selector) ? 'all' : '',
      innerHTML: '', addEventListener() {}, setAttribute() {}, querySelectorAll() { return []; },
      querySelector() { return { focus() {} }; }, scrollIntoView() {}
    });
    return elements.get(selector);
  };
  const context = vm.createContext({
    document: { querySelector: element, addEventListener() {} },
    localStorage: { getItem() { return null; }, setItem() {} },
    console, data, window: { matchMedia() { return { matches: true }; } }
  });
  const script = fs.readFileSync('index.html', 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
  vm.runInContext(script.replace(/\binit\(\);\s*$/, ''), context);
  const run = code => vm.runInContext(code, context);
  run(`generalEducation = data; DATA.courses = data.courses; DATA.areas = []; DATA.competencies = data.competencies; DATA.total = 130; renderCourses(calculate(selected));`);
  assert.equal((element('#courses').innerHTML.match(/class="competency-group"/g) || []).length, 12);
  assert.match(element('#courses').innerHTML, /필수교양/);
  assert.match(element('#courses').innerHTML, /균형교양/);
  run(`selected.add(DATA.courses.find(c => c.name === '대학생활과진로설계').id); opened.add('essential-competency-0'); renderCourses(calculate(selected));`);
  assert.equal(run('calculate(selected).total'), 1);
  assert.equal(run('calculate(selected).byCategory.essential'), 1);
  assert.match(element('#courses').innerHTML, /data-group="essential-competency-0" open/);
  element('#status-filter').value = 'done';
  run('renderCourses(calculate(selected));');
  assert.equal((element('#courses').innerHTML.match(/class="course-row"/g) || []).length, 1);
  element('#status-filter').value = 'all';
  element('#search').value = '미적분학';
  run('renderCourses(calculate(selected));');
  assert.equal((element('#courses').innerHTML.match(/class="course-row"/g) || []).length, 3);
  element('#search').value = '없는 과목 검색';
  run('renderCourses(calculate(selected));');
  assert.equal(element('#no-results').hidden, false);
  assert.equal((element('#courses').innerHTML.match(/class="competency-group"/g) || []).length, 12);
  run('renderGeneralCompletion(calculate(selected).courses);');
  let table = element('#general-completion').innerHTML;
  assert.equal((table.match(/class="completion-link"/g) || []).length, 24);
  for (const area of ['인간문화', '사회역사', '자연과학기술']) {
    assert.equal((table.match(new RegExp(`data-general-area="${area}"`, 'g')) || []).length, 6);
  }
  assert.equal((table.match(/is-complete/g) || []).length, 1);
  assert.match(table, /필수교양 필수 · 주도적사고: 이수 1과목/);
  run(`selected.add(DATA.courses.find(c => c.name === '서양고전의이해').id);
    selected.add(DATA.courses.find(c => c.name === '동양철학고전읽기').id);
    renderGeneralCompletion(calculate(selected).courses);`);
  table = element('#general-completion').innerHTML;
  assert.equal((table.match(/is-complete/g) || []).length, 2);
  assert.match(table, /균형교양 인간문화영역 · 주도적사고: 이수 2과목/);
  run(`renderGeneralCompletion([{category: 'elective', area: '인간문화', competencies: ['주도적사고']}]);`);
  assert.equal((element('#general-completion').innerHTML.match(/is-complete/g) || []).length, 0);
  run('selected.clear(); renderGeneralCompletion(calculate(selected).courses);');
  assert.equal((element('#general-completion').innerHTML.match(/is-complete/g) || []).length, 0);
  element('#search').value = '미적분학';
  run('renderSearchSuggestions();');
  assert.equal(element('#search-suggestions').hidden, false);
  assert.equal((element('#search-suggestions').innerHTML.match(/data-search-course=/g) || []).length, 3);
  element('#status-filter').value = 'done';
  run('renderSearchSuggestions();');
  assert.match(element('#search-suggestions').innerHTML, /일치하는 과목이 없어요/);
  run(`goToSearchCourse(DATA.courses.find(c => c.name.includes('미적분학')).id);`);
  assert.equal(element('#search').value, '');
  assert.equal(element('#status-filter').value, 'all');
  assert.equal(element('#search-suggestions').hidden, true);
  assert.equal(run('selected.size'), 0);
  assert.equal(run(`opened.has(DATA.courses.find(c => c.name.includes('미적분학')).category)`), true);
  assert.equal(run(`(() => {
    const course = DATA.courses.find(c => c.name.includes('미적분학'));
    const index = generalEducation.competencies.findIndex(name => course.competencies.includes(name));
    return opened.has(course.category + '-competency-' + index);
  })()`), true);
  for (const category of ['essential', 'balance']) {
    for (const [index, competency] of data.competencies.entries()) {
      element('#search').value = '없는 과목';
      element('#grade-filter').value = '4';
      element('#status-filter').value = 'done';
      run(`goToGeneralCompetency('${category}', '${competency}');`);
      assert.equal(element('#search').value, '');
      assert.equal(element('#grade-filter').value, 'all');
      assert.equal(element('#status-filter').value, 'all');
      assert.match(element('#courses').innerHTML, new RegExp(`data-group="${category}-competency-${index}" open`));
      assert.equal(run('selected.size'), 0);
    }
  }
  for (const area of ['인간문화', '사회역사', '자연과학기술']) {
    for (const [index, competency] of data.competencies.entries()) {
      const courses = data.courses.filter(c => c.category === 'balance' && c.competencies.includes(competency));
      const expected = courses.find(c => c.area === area);
      let focused = null;
      let scrolled = null;
      const group = element(`[data-group="balance-competency-${index}"]`);
      group.querySelectorAll = () => courses.map(c => ({
        dataset: { course: c.id },
        focus() { focused = c.id; },
        closest() { return { scrollIntoView(options) { scrolled = c.id; assert.equal(options.block, 'start'); } }; }
      }));
      group.querySelector = () => ({ focus() { focused = 'group'; } });
      group.scrollIntoView = () => { scrolled = 'group'; };
      run(`goToGeneralCompetency('balance', '${competency}', '${area}');`);
      assert.equal(focused, expected?.id || 'group');
      assert.equal(scrolled, expected?.id || 'group');
      assert.equal(run('selected.size'), 0);
    }
  }
});
