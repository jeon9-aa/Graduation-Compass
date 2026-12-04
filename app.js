'use strict';

const $ = (selector) => document.querySelector(selector);
const esc = (str) => String(str).replace(/[&<>"']/g, (ch) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[ch]));

const demo = {
  completedCourses: [
    '프로그래밍기초1', '프로그래밍기초2', '객체지향프로그래밍', '데이터통신', '웹프로그래밍',
    '이산수학', '인공지능입문', '오픈소스소프트웨어', '자료구조', '컴퓨터구조',
    '컴퓨터네트워크', '정보보호론', '대학생활과진로설계', '컴퓨팅사고-자연기술', '프론티어리더십',
    '사유와표현-자연기술', '생존수영과사회안전', '글로벌외국어-대학영어',
    '전공탐색과진로설계-정보융합대학', '수리적사고와문제해결', '골프와동작분석',
    '선형대수', '미적분학', '통계학', '생활법률', '통계학개론1', '과학사'
  ],
  customCourses: [
    { id: 'user-demo-statistics-1', name: '통계학개론1', credits: 3,
      category: 'free', year: 2, semester: '1', area: '', competencies: [] }
  ],
  categories: [
    { id: 'common', name: '전공공통', color: '#245f55' },
    { id: 'required', name: '전공필수', color: '#245f55' },
    { id: 'elective', name: '전공선택', color: '#78a88a' },
    { id: 'essential', name: '필수교양', color: '#d6a550' },
    { id: 'balance', name: '균형교양', color: '#a18ab6' },
    { id: 'teaching', name: '교직필수', color: '#b17e62' },
    { id: 'free', name: '자유선택', color: '#91a3b3' }
  ]
};

const DATA = { ...demo };
let graduationRequirements = { entries: [], creditRules: [] };
let directory = {};
let generalEducation = { competencies: [], courses: [] };
let generalEducationByYear = {};
let courseCompletionYears = {};
const generalCourseIndexes = new WeakMap();

function findCourseInCurriculum(data, id) {
  if (!data) return undefined;
  if (!generalCourseIndexes.has(data.courses)) {
    generalCourseIndexes.set(data.courses, new Map(data.courses.map(course => [course.id, course])));
  }
  return generalCourseIndexes.get(data.courses).get(id);
}

function latestGeneralEducation() {
  return Object.values(generalEducationByYear).sort((a, b) => b.year - a.year)[0] || generalEducation;
}

function latestCourseCompetencies(course) {
  const source = Object.values(generalEducationByYear).sort((a, b) => b.year - a.year)
    .find(data => findCourseInCurriculum(data, course.id));
  if (!source) return course.competencies || [];
  const version = findCourseInCurriculum(source, course.id);
  const current = latestGeneralEducation().competencies;
  return (version.competencies || []).map(name => {
    const index = source.competencies.indexOf(name);
    return current.includes(name) || index < 0 ? name : current[index] || name;
  });
}

function courseYears(id) {
  return Object.keys(generalEducationByYear).filter(year => generalEducationByYear[year].courses.some(c => c.id === id)).sort();
}

function completedCourse(course) {
  const year = courseCompletionYears[course.id];
  const version = generalEducationByYear[year]?.courses.find(c => c.id === course.id);
  return version ? { ...version, completionYear: year } : course;
}

function hasCompetency(course, name) {
  const index = activeCompetencies().indexOf(name);
  return course.competencies?.some(tag => tag === name || (index >= 0 && Object.values(generalEducationByYear).some(data => data.competencies[index] === tag)));
}

function belongsToCompetencyGroup(course, name) {
  return latestCourseCompetencies(course).includes(name);
}

function chooseCompletionYear(id) {
  const course = DATA.courses.find(c => c.id === id);
  const years = courseYears(id);
  if (!course || !years.length) return;
  openDialog(`<h2>${esc(course.name)}</h2><p>이수한 연도를 선택하세요. 그 해의 역량·학점·이수구분으로 반영합니다.</p>
    <div class="completion-year-options">${years.map(year => {
      const version = generalEducationByYear[year].courses.find(c => c.id === id);
      return `<button type="button" class="outline" data-completion-year="${year}" aria-pressed="${courseCompletionYears[id] === year}">${year}년 · ${esc(version.competencies.join(', '))} · ${version.credits}학점 · ${version.category === 'essential' ? '필수교양' : '균형교양'}</button>`;
    }).join('')}</div>`, '이수 내역 저장');
  $('#dialog-content').querySelectorAll('[data-completion-year]').forEach(button => button.addEventListener('click', () => {
    setCompletionYear(id, button.dataset.completionYear);
    $('#dialog').close();
    const input = document.querySelector(`[data-course="${id}"]`);
    input?.focus?.({ preventScroll: true });
  }));
}

function setCompletionYear(id, year) {
  if (!courseYears(id).includes(String(year))) return;
  courseCompletionYears[id] = String(year);
  selected.add(id);
  saveSelectedCourses();
  render();
}

function activeCompetencies() {
  const current = latestGeneralEducation().competencies;
  return current.length ? current : ['주도적사고', '융합적탐색', '창의적해결', '소통형리더십', '글로벌감각', '사회적기여'];
}

function saveSelectedCourses() {
  const visibleIds = new Set(DATA.courses.map(c => c.id));
  const hidden = read(storageKey(profile), []).filter(id => !visibleIds.has(id));
  save(storageKey(profile), [...new Set([...hidden, ...selected])]);
  save(`${storageKey(profile)}:completion-years`, courseCompletionYears);
}
let rule, unit, program;
let profile = null;
let selected = new Set();
let demoMode = false;
let opened = new Set([]);

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    document.querySelectorAll('.save-note').forEach((el) => {
      el.textContent = '이 브라우저에서는 자동 저장을 사용할 수 없어요. 창을 닫으면 기록이 사라져요.';
    });
    $('#live').textContent = '자동 저장을 사용할 수 없습니다.';
  }
}

function storageKey(p) {
  return 'pknu-dashboard-v3:' + (demoMode ? 'demo:' : 'student:') + JSON.stringify(normalizeProfile(p));
}

function normalizeProfile(p) {
  return { entry: p.entry, college: p.college, department: p.department, major: p.major || '' };
}

function migrateCourseStorage(p) {
  const target = storageKey(p);
  const prefix = 'pknu-dashboard-v3:' + (demoMode ? 'demo:' : 'student:');
  let keys;
  try {
    keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));
  } catch {
    return;
  }
  for (const key of keys) {
    if (!key?.startsWith(prefix) || key === target) continue;
    const suffix = key.endsWith(':custom') ? ':custom' : '';
    const rawProfile = key.slice(prefix.length, suffix ? -suffix.length : undefined);
    let previous;
    try { previous = JSON.parse(rawProfile); } catch { continue; }
    if (!previous || typeof previous !== 'object') continue;
    if (Object.entries(previous).some(([field, value]) =>
      !['entry', 'college', 'department', 'major'].includes(field) && value)) continue;
    if (storageKey(previous) !== target || read(target + suffix, null) !== null) continue;
    const saved = read(key, null);
    if (Array.isArray(saved)) save(target + suffix, saved);
  }
}

function setSelectOptions(el, values, prompt) {
  el.innerHTML =
    `<option value="">${prompt}</option>` +
    values.map((v) => `<option>${esc(v)}</option>`).join('');
}

function calculate(ids) {
  const unique = new Set(ids);
  const courses = DATA.courses.filter((c) => unique.has(c.id)).map(completedCourse);
  const byCategory = Object.fromEntries(
    DATA.categories.map((cat) => [
      cat.id,
      courses.filter((c) => c.category === cat.id).reduce((sum, c) => sum + c.credits, 0)
    ])
  );
  const total = courses.reduce((sum, c) => sum + c.credits, 0);

  return {
    courses,
    byCategory,
    total,
    remaining: Math.max(0, (DATA.total ?? 0) - total),
    areas: Object.fromEntries(
      (DATA.areas || []).map((a) => [a, courses.filter((c) => c.area === a).length])
    ),
    competencies: Object.fromEntries(
      (DATA.competencies || []).map((a) => [
        a,
        courses.filter((c) => hasCompetency(c, a)).length
      ])
    ),
    mandatory: DATA.courses.filter(
      (c) => ['common', 'required', 'essential', 'teaching'].includes(c.category) && !c.choice && !unique.has(c.id)
    ),
    choiceMet: courses.some((c) => c.choice)
  };
}

function rebuildColleges() {
  const entryYear = Number($('#entry').value);
  const colleges = {};

  const fromRules = graduationRequirements.creditRules
    .filter((r) => String(r.year) === $('#entry').value)
    .map((r) => ({ ...r, majors: r.major ? [r.major] : [] }));

  const fromEntries = graduationRequirements.entries.filter(
    (r) => !r.scheduledOpening || Number(r.scheduledOpening.slice(0, 4)) <= entryYear
  );

  for (const item of [...fromRules, ...fromEntries]) {
    const deps = (colleges[item.college] ??= {});
    const majors = (deps[item.department || item.college] ??= []);
    for (const m of item.majors) {
      if (!majors.includes(m)) majors.push(m);
    }
  }

  DATA.colleges = colleges;
  setSelectOptions($('#college'), Object.keys(colleges), '단과대를 선택하세요');
  $('#college').dispatchEvent(new Event('change'));
}

$('#entry').addEventListener('change', rebuildColleges);

$('#college').addEventListener('change', () => {
  const col = $('#college').value;
  setSelectOptions($('#department'), Object.keys(DATA.colleges[col] || {}), '학과 · 학부를 선택하세요');
  $('#department').disabled = !col;
  $('#major-field').hidden = true;
  $('#major').required = false;
  $('#major').innerHTML = '';
});

$('#department').addEventListener('change', () => {
  const majors = DATA.colleges[$('#college').value]?.[$('#department').value] || [];
  $('#major-field').hidden = !majors.length;
  $('#major').required = false;
  setSelectOptions($('#major'), majors, '미선택 · 아직 정하지 않았어요');
});

function getProfile() {
  return {
    entry: $('#entry').value,
    college: $('#college').value,
    department: $('#department').value,
    major: $('#major-field').hidden ? '' : $('#major').value
  };
}

function fillProfile(p) {
  $('#entry').value = p.entry;
  rebuildColleges();
  $('#college').value = p.college;
  $('#college').dispatchEvent(new Event('change'));
  $('#department').value = p.department;
  $('#department').dispatchEvent(new Event('change'));
  $('#major').value = p.major || '';

}

function electiveTarget(credits) {
  if (credits?.['일반전공 선택'] == null && credits?.['심화전공'] == null) return null;
  return (credits['일반전공 선택'] ?? 0) + (credits['심화전공'] ?? 0);
}

function isMajorUndecided() {
  return !profile?.major && Boolean(DATA.colleges?.[profile?.college]?.[profile?.department]?.length);
}

function programCourses(p, ownProgram) {
  const courses = [...(ownProgram?.courses || [])];
  if (p.department !== '컴퓨터·인공지능공학부' ||
      !['컴퓨터공학전공', '인공지능전공'].includes(p.major)) return courses;

  const otherMajor = p.major === '컴퓨터공학전공' ? '인공지능전공' : '컴퓨터공학전공';
  const otherProgram = directory[`${p.department}::${otherMajor}`] || directory[otherMajor];
  for (const course of otherProgram?.courses || []) {
    if (course.category !== 'elective' || courses.some(existing =>
      existing.name === course.name || (course.code && existing.code === course.code))) continue;
    courses.push({ ...course, id: `shared-${otherMajor}-${course.id}` });
  }
  return courses;
}

function start(p, seed = false) {
  p = normalizeProfile(p);
  migrateCourseStorage(p);
  profile = p;
  if (Object.keys(generalEducationByYear).length) {
    const merged = new Map(Object.values(generalEducationByYear).sort((a, b) => a.year - b.year).flatMap(data => data.courses).map(c => [c.id, c]));
    generalEducation = { ...latestGeneralEducation(), courses: [...merged.values()] };
  }
  courseCompletionYears = read(`${storageKey(p)}:completion-years`, {});
  rule =
    graduationRequirements.creditRules.find(
      (r) => String(r.year) === p.entry &&
        r.college === p.college &&
        r.department === p.department &&
        r.major === p.major
    ) ||
    graduationRequirements.creditRules.find(
      (r) => String(r.year) === p.entry &&
        r.college === p.college &&
        r.department === p.department &&
        !r.major
    ) || (isMajorUndecided() ? graduationRequirements.creditRules.find(
      (r) => String(r.year) === p.entry && r.college === p.college && r.department === p.department
    ) : undefined);

  program = directory[`${p.department}::${p.major || p.department}`] || directory[p.major || p.department];
  unit = graduationRequirements.entries.find(
    (r) => r.college === p.college &&
      (r.department || r.college) === p.department &&
      (r.majors.includes(p.major) || !r.majors.length || isMajorUndecided())
  );

  DATA.total = rule?.credits['졸업 필요학점'] ?? null;
  DATA.categories = demo.categories
    .filter((c) => c.id !== 'teaching' || program?.courses.some((course) => course.category === 'teaching'))
    .map((c) => ({
    ...c,
    target: c.id === 'elective'
      ? electiveTarget(rule?.credits)
      : rule?.credits[{
          required: '전공 공통·필수',
          essential: '필수교양',
          balance: '균형교양',
          free: '자유선택 등',
          teaching: '교직과목'
        }[c.id]] ?? null,
    method: '체크한 과목의 학점을 합산해요.'
  }));
  DATA.courses = programCourses(p, program)
    .map((c, idx) => ({ ...c, id: c.id || `course-${idx}` }))
    .concat(generalEducation.courses)
    .concat(seed ? demo.customCourses.map((c) => ({ ...c })) : read(`${storageKey(p)}:custom`, []));
  DATA.areas = [...new Set(DATA.courses.map((c) => c.area).filter(Boolean))];
  DATA.competencies = [...new Set(DATA.courses.flatMap((c) => c.competencies || []))];

  const saved = seed
    ? demo.completedCourses.map((name) => DATA.courses.find((c) => c.name === name)?.id).filter(Boolean)
    : read(storageKey(p), []);
  if (seed) save(`${storageKey(p)}:custom`, demo.customCourses);
  $('#goal').textContent = DATA.total ?? '미확인';
  $('#course-note').textContent = isMajorUndecided()
    ? '세부 전공 미선택 시 교양 과목만 표시해요. 목록에 없는 이수 과목은 ‘내 과목 추가’로 등록할 수 있어요. 추가한 전공 과목도 학점 계산에 반영되지만, 과목 목록에는 표시되지 않아요.'
    : program
    ? '편성표에 없는 과목(타 전공, ocu 등)은 직접 추가할 수 있어요.'
    : '이 전공은 과목별 자료가 아직 등록되지 않았어요. 성적표에 있는 과목을 추가해 주세요.';

  selected = new Set(
    Array.isArray(saved) ? saved.filter((id) => DATA.courses.some((c) => c.id === id)) : []
  );
  courseCompletionYears = Object.fromEntries(Object.entries(courseCompletionYears).filter(([id]) => selected.has(id)));
  const previousYear = String(read(`${storageKey(p)}:general-curriculum`, '2026'));
  for (const id of selected) {
    const years = courseYears(id);
    if (years.length && !years.includes(courseCompletionYears[id])) {
      courseCompletionYears[id] = years.includes(previousYear) ? previousYear : years[years.length - 1];
    }
  }

  if (!demoMode) save('pknu-last-v3', p);
  saveSelectedCourses();

  $('#setup').hidden = true;
  $('#dashboard').hidden = false;
  $('#header-source').hidden = false;
  $('#profile-label').textContent = `${p.entry}학번 · ${p.major || p.department} · ${p.college}`;
  $('#profile-calculation-note').hidden = !isMajorUndecided();
  $('#profile-calculation-note').textContent = isMajorUndecided()
    ? rule?.major
      ? `학점 계산은 ${rule.major} 기준이며, 세부 전공을 선택하면 해당 기준으로 바뀌어요.`
      : '전공을 포함한 학점 계산은 학부 기준으로 유지해요.'
    : '';

  $('.general-matrix').open = !window.matchMedia('(max-width: 800px)').matches;

  $('#search').value = '';
  $('#grade-filter').value = 'all';
  $('#status-filter').value = 'all';

  render();
  window.scrollTo(0, 0);
  setActiveNavigation('#credit-summary');
}

$('#profile-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const p = getProfile();
  demoMode = false;
  start(p);
});

$('#try-demo').addEventListener('click', () => {
  const r = graduationRequirements.creditRules.find((item) =>
    String(item.year) === '2025' && item.college === '정보융합대학' && item.major === '컴퓨터공학전공');
  if (!r) return;
  demoMode = true;
  const p = {
    entry: String(r.year),
    college: r.college,
    department: r.department,
    major: r.major
  };
  fillProfile(p);
  start(p, true);
});

function openSetup() {
  if (profile) fillProfile(profile);
  $('#setup').hidden = false;
  $('#dashboard').hidden = true;
  $('#header-source').hidden = true;
  window.scrollTo(0, 0);
}

$('#home').addEventListener('click', openSetup);

function toggleCourse(id) {
  if (!DATA.courses.some((c) => c.id === id)) return;
  if (!selected.has(id) && courseYears(id).length) {
    render();
    chooseCompletionYear(id);
    return false;
  }
  if (selected.has(id)) {
    selected.delete(id);
    delete courseCompletionYears[id];
  } else {
    selected.add(id);
  }
  saveSelectedCourses();
  render();
  const s = calculate(selected);
  $('#live').textContent = `${s.total}학점 이수, ${s.remaining}학점 남음.`;
  return true;
}

function matchingCourses() {
  const query = $('#search').value.trim().toLowerCase();
  const grade = $('#grade-filter').value;
  const status = $('#status-filter').value;
  return (DATA.courses || []).filter(c =>
    (!isMajorUndecided() || ['essential', 'balance'].includes(c.category)) &&
    (!query || c.name.toLowerCase().includes(query)) &&
    (grade === 'all' || (c.years || [c.year]).some((year) => String(year) === grade)) &&
    (status === 'all' || (status === 'done' ? selected.has(c.id) : !selected.has(c.id)))
  );
}

function closeSearchSuggestions() {
  $('#search-suggestions').hidden = true;
  $('#search').setAttribute('aria-expanded', 'false');
}

function renderSearchSuggestions() {
  if (!$('#search').value.trim()) {
    closeSearchSuggestions();
    return;
  }
  const matches = matchingCourses();
  $('#search-suggestions').innerHTML = matches.length
    ? `<p>${matches.length}개 과목 · 선택하면 목록으로 이동해요${matches.length > 8 ? ' (상위 8개 표시)' : ''}</p><ul>${matches.slice(0, 8).map(listedCourse => {
        const c = completedCourse(listedCourse);
        const category = DATA.categories.find(cat => cat.id === c.category)?.name || '';
        return `<li><button type="button" data-search-course="${esc(c.id)}"><span>${esc(c.name)}</span><small>${esc(category)} · ${c.credits}학점${c.year ? ` · ${(c.years || [c.year]).join('·')}학년` : ''}${selected.has(c.id) ? ' · 이수' : ''}</small></button></li>`;
      }).join('')}</ul>`
    : '<p>일치하는 과목이 없어요. 검색어나 필터를 바꿔 보세요.</p>';
  $('#search-suggestions').hidden = false;
  $('#search').setAttribute('aria-expanded', 'true');
}

function goToSearchCourse(id) {
  const course = DATA.courses.find(c => c.id === id);
  if (!course) return;
  $('#search').value = '';
  $('#grade-filter').value = 'all';
  $('#status-filter').value = 'all';
  opened.add(course.category === 'common' ? 'required' : course.category);
  if (['essential', 'balance'].includes(course.category)) {
    const index = generalEducation.competencies.findIndex(name => belongsToCompetencyGroup(course, name));
    opened.add(`${course.category}-competency-${index < 0 ? 'other' : index}`);
  }
  closeSearchSuggestions();
  renderCourses(calculate(selected));
  const target = [...$('#courses').querySelectorAll('[data-course]')].find(input => input.dataset.course === id);
  target?.focus({ preventScroll: true });
  target?.closest('.course-row')?.scrollIntoView({
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    block: 'center'
  });
}

$('#search-suggestions').addEventListener('click', event => {
  const button = event.target.closest('[data-search-course]');
  if (button) goToSearchCourse(button.dataset.searchCourse);
});
$('#search').addEventListener('focus', renderSearchSuggestions);
$('#search').addEventListener('keydown', event => {
  if (event.key === 'ArrowDown' && !$('#search-suggestions').hidden) {
    event.preventDefault();
    $('#search-suggestions').querySelector('button')?.focus();
  }
  if (event.key === 'Escape') closeSearchSuggestions();
});
$('#search-suggestions').addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    $('#search').focus();
    closeSearchSuggestions();
  }
});
document.addEventListener('click', event => {
  if (!event.target.closest('.course-search')) closeSearchSuggestions();
});
document.addEventListener('focusin', event => {
  if (!event.target.closest('.course-search')) closeSearchSuggestions();
});

function departmentRequirements(p = profile) {
  if (!p) return [];
  return (generalEducation.departmentRequirements || []).filter(r =>
    r.college === p.college && r.program === (p.major || p.department) &&
    Number(p.entry) >= r.fromYear && (!r.toYear || Number(p.entry) <= r.toYear));
}

function requirementCourseName(name) {
  return name.normalize('NFKC').replace(/[\s()]/g, '')
    .replace(/^일반물리(?=I)/, '일반물리학')
    .replace(/^일반화학학/, '일반화학');
}

function departmentCourseMarks(course, p = profile) {
  const name = requirementCourseName(course.name);
  return departmentRequirements(p).flatMap(r => r.groups.flatMap(group => {
    const exact = group.some(n => requirementCourseName(n) === name);
    const needsCheck = (name === '공학화학' && group.includes('공학화학(Ⅰ)')) ||
      (r.program === '소방공학과' && exact);
    if (!exact && !needsCheck) return [];
    const label = needsCheck ? '학과 지정 · 확인 필요' : r.optional ? '선택 인증경로' :
      group.length > 1 ? '학과 지정 · 택1' : '학과 지정 필수';
    return [{ label, note: `${group.join(' 또는 ')} · ${r.note}`, optional: r.optional, needsCheck }];
  }));
}

function departmentCourseProgress(courses, p = profile, availableCourses = DATA.courses) {
  const rules = departmentRequirements(p);
  const groups = rules.flatMap(r => r.groups);
  const creditsFor = (group, list) => list.filter(c =>
    group.some(name => requirementCourseName(name) === requirementCourseName(c.name)) &&
    Number.isFinite(c.credits) && c.credits > 0).map(c => c.credits);
  const totals = groups.map(group => {
    const credits = creditsFor(group, availableCourses);
    return credits.length ? Math.min(...credits) : null;
  });
  const missing = groups.filter((group, index) => totals[index] === null).map(group => group.join(' 또는 '));
  return {
    completed: groups.reduce((sum, group) => sum + Math.max(0, ...creditsFor(group, courses)), 0),
    total: missing.length ? null : totals.reduce((sum, credits) => sum + credits, 0),
    note: (rules.length ? rules.map(r => r.note).join(' ') : '현재 전공·학번에 등록된 학과 지정 교양 조건이 없습니다.') +
      (missing.length ? ` 필요 학점 확인 필요: ${missing.join(', ')}.` : '')
  };
}

function renderDepartmentRequirements() {
  const rules = departmentRequirements();
  const expanded = $('#department-requirements').querySelector?.('details')?.open ?? true;
  $('#department-requirements').innerHTML = rules.map(r => {
    const includesMajor = r.groups.flat().some(name => DATA.courses.some(c =>
      requirementCourseName(c.name) === requirementCourseName(name) && !['balance', 'essential'].includes(c.category)));
    const description = r.optional
      ? `${r.program}, ${profile.entry}학번이 선택할 수 있는 졸업 인증경로의 균형 교양 과목입니다.`
      : `${r.program}, ${profile.entry}학번이 ${r.groups.some(group => group.length > 1) ? '아래 선택 조건에 따라 ' : ''}반드시 이수해야 졸업이 가능한 ${includesMajor ? '지정 기초과목' : '균형 교양 과목'}입니다.`;
    return `<details class="panel department-requirements" ${expanded ? 'open' : ''}><summary>학과 지정교양·인증 기초과목 · ${r.optional ? '선택 인증경로' : '이수 조건'}</summary>
      <p class="department-description">${esc(description).replace('반드시 이수해야 졸업이 가능한', '<strong>반드시 이수해야 졸업이 가능한</strong>')}</p>
      <div class="department-course-list">${r.groups.map(group => `<div class="department-choice-group">${group.map(name => {
        const exact = DATA.courses.find(c => requirementCourseName(c.name) === requirementCourseName(name));
        const found = exact || (name === '공학화학(Ⅰ)' ? DATA.courses.find(c => c.name === '공학화학') : null);
        const course = found ? completedCourse(found) : null;
        const category = DATA.categories.find(c => c.id === course?.category)?.name;
        const tags = [course?.category === 'balance' ? '' : category, course?.area, ...(course?.competencies || []),
          group.length > 1 ? '택1' : '', r.optional ? '선택 인증경로' : '',
          !exact ? '과목 확인 필요' : ''].filter(Boolean);
        return `<label class="department-course">
          <input type="checkbox" ${course ? `data-department-course="${esc(course.id)}" ${selected.has(course.id) ? 'checked' : ''}` : 'disabled'} aria-label="${esc(name)} 이수">
          <span class="course-info"><span class="course-name">${esc(name)}</span><span class="course-meta">${tags.map(tag => `<i>${esc(tag)}</i>`).join(' ')}</span></span>
          <span class="credit">${course ? `${course.credits}학점` : '미등록'}</span>
        </label>`;
      }).join('')}</div>`).join('')}</div>
    </details>`;
  }).join('');
}

function positionDepartmentRequirements() {
  const host = window.matchMedia('(max-width: 800px)').matches
    ? $('#department-requirements-mobile') : $('.side');
  host.prepend($('#department-requirements'));
}

$('#department-requirements').addEventListener('change', event => {
  const id = event.target.dataset.departmentCourse;
  if (!id) return;
  if (toggleCourse(id) === false) return;
  $('#department-requirements').querySelector(`[data-department-course="${id}"]`)?.focus({ preventScroll: true });
});

function categorySummary(category, courses, earned) {
  return Number.isFinite(category.target)
    ? `${earned} / ${category.target}학점`
    : `${courses.filter(c => selected.has(c.id)).reduce((sum, c) => sum + (Number.isFinite(c.credits) ? c.credits : 0), 0)} / ${courses.reduce((sum, c) => sum + (Number.isFinite(c.credits) ? c.credits : 0), 0)}학점`;
}

function renderCourses(s) {
  const q = $('#search').value.trim().toLowerCase();
  const grade = $('#grade-filter').value;
  const status = $('#status-filter').value;
  const filtering = Boolean(q || grade !== 'all' || status !== 'all');
  const matches = matchingCourses();
  let totalMatched = 0;

  $('#courses').innerHTML = DATA.categories
    .filter(cat => cat.id !== 'common')
    .map((cat) => {
      const list = matches.filter(c => c.category === cat.id || (cat.id === 'required' && c.category === 'common'));
      totalMatched += list.length;
      const isGeneral = ['essential', 'balance'].includes(cat.id);
      if (!list.length && !isGeneral) return '';

      const isOpen = filtering || opened.has(cat.id) || (cat.id === 'required' && opened.has('common'));
      const renderRows = (courses) => courses
        .map((listedCourse) => {
          const c = completedCourse(listedCourse);
          const tags = [
            ...departmentCourseMarks(c).map(mark => `<i class="department-course-mark${mark.optional || mark.needsCheck ? ' is-conditional' : ''}" title="${esc(mark.note)}">${esc(mark.label)}</i>`),
            c.year ? `${(c.years || [c.year]).join('·')}학년` : '',
            c.semester ? `${c.semester}학기` : '',
            c.choice
              ? `<i>${esc(c.choiceLabel || '선택 묶음 · 둘 중 1과목')}</i>`
              : '',
            c.area ? `<i>${esc(c.area)}</i>` : '',
            c.note ? `<i>${esc(c.note)}</i>` : '',
            c.category !== listedCourse.category ? `<i>${c.category === 'essential' ? '필수교양' : '균형교양'}으로 인정</i>` : '',
            selected.has(c.id) && c.completionYear ? `<i>${c.completionYear}년 이수</i>` : '',
            ...(c.competencies || []).map((a) => `<i>${esc(a)}</i>`)
          ]
            .filter(Boolean)
            .join(' ');

          return `
            <label class="course-row">
              <input type="checkbox" data-course="${c.id}" ${selected.has(c.id) ? 'checked' : ''}>
              <span class="course-info">
                <span class="course-name">${esc(c.name)}</span>
                <span class="course-meta">${tags}</span>
              </span>
              <span class="credit">${c.credits}학점</span>
            </label>
          `;
        })
        .join('');

      const renderCompetency = (name, courses, index) => {
        const key = `${cat.id}-competency-${index}`;
        return `<details class="competency-group" data-group="${key}" ${opened.has(key) || (filtering && courses.length) ? 'open' : ''}>
          <summary><span>${esc(name)}</span><span class="competency-count">${courses.length}과목</span><span class="competency-chevron" aria-hidden="true">⌄</span></summary>
          ${courses.length ? renderRows(courses) : '<p class="competency-empty">조건에 맞는 교과목이 없어요.</p>'}
        </details>`;
      };
      const unclassified = list.filter((c) => !generalEducation.competencies.some((name) => belongsToCompetencyGroup(c, name)));
      const rowsHtml = isGeneral
        ? generalEducation.competencies.map((name, index) => renderCompetency(name, list.filter((c) => belongsToCompetencyGroup(c, name)), index)).join('')
          + (unclassified.length ? renderCompetency('기타 · 역량 미지정', unclassified, 'other') : '')
        : renderRows(list);

      return `
        <details class="course-group" data-group="${cat.id}" style="--cat:${cat.color}" ${isOpen ? 'open' : ''}>
          <summary>
            <span class="mark"></span>
            <h3>${cat.id === 'required' ? '전공공통·필수' : cat.name}</h3>
            <button class="course-source" type="button" data-source="${cat.id}">학교 공식 자료 ↗</button>
            <span class="category-credit">${categorySummary(cat, list, s.byCategory[cat.id] + (cat.id === 'required' ? s.byCategory.common : 0))}</span>
            <svg class="check-chevron" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </summary>
          ${rowsHtml}
        </details>
      `;
    })
    .join('');

  $('#no-results').hidden = Boolean(totalMatched);
  $('#courses')
    .querySelectorAll('details')
    .forEach((details) => {
      details.addEventListener('toggle', () => {
        if (!filtering) {
          if (details.dataset.group === 'required') opened.delete('common');
          details.open ? opened.add(details.dataset.group) : opened.delete(details.dataset.group);
        }
      });
    });
}

function generalChecklist(courses) {
  const competencies = activeCompetencies();
  const areas = ['인간문화', '사회역사', '자연과학기술'];
  const essential = courses.filter(c => c.category === 'essential');
  const balance = courses.filter(c => c.category === 'balance' && areas.includes(c.area));
  const byCompetency = (list) => competencies.map(name => ({ name, done: list.some(c => hasCompetency(c, name)) }));
  return [
    { title: '필수교양', note: '6개 역량의 칸을 모두 채워요', category: 'essential', items: byCompetency(essential) },
    { title: '균형교양 · 영역', note: '3개 영역마다 1칸 이상 채워요', items: areas.map(name => ({ name, done: balance.some(c => c.area === name && competencies.some(tag => hasCompetency(c, tag))) })) },
    { title: '균형교양 · 핵심역량', note: '6개 역량마다 1칸 이상 채워요', category: 'balance', items: byCompetency(balance) }
  ];
}

function renderGeneralCompletion(courses) {
  const checklistState = new Map(
    [...$('#general-checklist').querySelectorAll('details[data-checklist]')]
      .map(card => [card.dataset.checklist, card.open])
  );
  $('#general-checklist').innerHTML = generalChecklist(courses).map((group, index) => {
    const count = group.items.filter(item => item.done).length;
    return `<details class="general-check-card" data-checklist="${index}" ${checklistState.get(String(index)) === true ? 'open' : ''}>
      <summary class="general-check-heading"><h3>${group.title}</h3><b>${count === group.items.length ? '충족' : '확인 필요'} · ${count}/${group.items.length}</b><svg class="check-chevron" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></summary>
      <p>${group.note}</p>
      <ul>${group.items.map(item => {
        const text = `<span>${item.done ? '✓' : '○'} ${item.name}</span><small>${item.done ? '충족' : '미충족'}</small>`;
        return `<li class="${item.done ? 'check-done' : 'check-pending'}">${group.category
          ? `<button type="button" data-general-category="${group.category}" data-general-competency="${esc(item.name)}" aria-label="${esc(item.name)} ${item.done ? '충족' : '미충족'} · 과목 보기">${text}</button>`
          : `<div>${text}</div>`}</li>`;
      }).join('')}</ul>
      ${group.category ? '<p class="check-help">역량을 누르면 해당 과목으로 이동해요.</p>' : ''}
    </details>`;
  }).join('');
  const competencies = activeCompetencies();
  $('#general-competency-headings').innerHTML = competencies.map((name, index) => {
    const previousNames = [...new Set(Object.values(generalEducationByYear).map(data => data.competencies[index]).filter(previous => previous && previous !== name))];
    return `<th scope="col">${esc(name)}${previousNames.length ? `<small>(${esc(previousNames.join(' · '))})</small>` : ''}</th>`;
  }).join('');
  const rows = [
    { category: 'essential', label: '필수교양', area: '', name: '필수' },
    { category: 'balance', label: '균형교양', area: '인간문화', name: '인간문화영역' },
    { category: 'balance', area: '사회역사', name: '사회역사영역' },
    { category: 'balance', area: '자연과학기술', name: '자연과학기술영역' }
  ];
  $('#general-completion').innerHTML = rows.map((row) => {
    const cells = competencies.map((competency) => {
      const matched = courses.filter((c) => c.category === row.category &&
        (!row.area || c.area === row.area) && hasCompetency(c, competency));
      const description = `${row.label || '균형교양'} ${row.name} · ${competency}: ${matched.length ? `이수 ${matched.length}과목` : '미이수'}`;
      return `<td class="completion-cell"><button type="button" class="completion-link" data-general-category="${row.category}" data-general-competency="${esc(competency)}" data-general-area="${esc(row.area)}" aria-label="${esc(description)} · 해당 영역과 역량 과목 보기" title="${esc(matched.length ? matched.map((c) => `${c.name}${c.completionYear ? ` · ${c.completionYear}년 · ${c.competencies.join(', ')}` : ''}`).join(', ') : description)}"><span class="completion-check ${matched.length ? 'is-complete' : ''}" aria-hidden="true">${matched.length ? '✓' : ''}</span></button></td>`;
    }).join('');
    return `<tr class="${row.category === 'essential' ? 'general-required' : ''}">
      ${row.label ? `<th scope="rowgroup" rowspan="${row.category === 'balance' ? 3 : 1}">${row.label}</th>` : ''}
      <th scope="row">${row.name}</th>${cells}</tr>`;
  }).join('');
}

function goToGeneralCompetency(category, competency, area = '') {
  const index = generalEducation.competencies.indexOf(competency);
  if (!['essential', 'balance'].includes(category) || index < 0) return;
  $('#search').value = '';
  $('#grade-filter').value = 'all';
  $('#status-filter').value = 'all';
  const key = `${category}-competency-${index}`;
  opened.add(category);
  opened.add(key);
  closeSearchSuggestions();
  renderCourses(calculate(selected));
  const destination = $(`[data-group="${key}"]`);
  const course = area ? DATA.courses.find(c => c.category === category &&
    c.area === area && belongsToCompetencyGroup(c, competency)) : null;
  const input = course && destination
    ? [...destination.querySelectorAll('[data-course]')].find(input => input.dataset.course === course.id)
    : null;
  (input || destination?.querySelector('summary'))?.focus({ preventScroll: true });
  (input?.closest('.course-row') || destination)?.scrollIntoView({
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    block: 'start'
  });
}

$('#general-progress').addEventListener('click', (event) => {
  const button = event.target.closest('[data-general-category]');
  if (button) goToGeneralCompetency(button.dataset.generalCategory, button.dataset.generalCompetency, button.dataset.generalArea);
});

function render() {
  const s = calculate(selected);
  const departmentProgress = departmentCourseProgress(s.courses);
  renderDepartmentRequirements();

  $('#earned-title').textContent = `${s.total}학점`;
  $('#earned').textContent = s.total;
  $('#remaining').textContent = DATA.total ? s.remaining : '—';
  $('#percent').textContent = DATA.total ? `${Math.min(100, Math.round((s.total / DATA.total) * 100))}%` : '—';
  $('#chart-credit').textContent = `${s.total} / ${DATA.total ?? '—'}학점`;

  let cursor = 0;
  const segments = [];
  for (const c of DATA.categories) {
    const end = Math.min(100, cursor + (DATA.total ? s.byCategory[c.id] / DATA.total : 0) * 100);
    if (end > cursor) segments.push(`${c.color} ${cursor}% ${end}%`);
    cursor = end;
  }
  if (cursor < 100) segments.push(`#e2e8f0 ${cursor}% 100%`);

  $('#donut').style.background = `conic-gradient(${segments.join(', ')})`;
  $('#donut').setAttribute('aria-label', `${DATA.total ?? '—'}학점 중 ${s.total}학점 이수, ${s.remaining}학점 남음`);

  $('#legend').innerHTML =
    DATA.categories
      .filter(c => c.id !== 'required')
      .map(c => {
        const creditKeys = { common: '전공 공통·필수', elective: '일반전공 선택', essential: '필수교양', balance: '균형교양', free: '자유선택 등', teaching: '교직과목' };
        const earned = c.id === 'common' ? s.byCategory.common + s.byCategory.required : s.byCategory[c.id];
        const target = (c.id === 'elective' ? electiveTarget(rule?.credits) : rule?.credits[creditKeys[c.id]]) ?? '—';
        const label = c.id === 'common' ? '전공공통·필수' : c.id === 'free' ? '자유선택 등' : c.name;
        const color = c.id === 'common' ? `linear-gradient(90deg, ${c.color} 50%, ${DATA.categories.find(item => item.id === 'required').color} 50%)` : c.color;
        const departmentLine = c.id === 'balance'
          ? `<small class="legend-department" title="${esc(departmentProgress.note)}"><span>학과 지정 교양</span><span aria-label="학과 지정 교양 이수 ${departmentProgress.completed}학점 / 필요 ${departmentProgress.total ?? '확인 필요'}${departmentProgress.total === null ? '' : '학점'}">${departmentProgress.completed} / ${departmentProgress.total ?? '확인 필요'}</span></small>`
          : '';
        return `<div${c.id === 'balance' ? ' class="legend-balance"' : ''}><i style="background:${color}"></i>${label}<b aria-label="${label} 이수 ${earned}학점 / 필요 ${target}학점"><strong class="legend-earned">${earned}</strong><span class="legend-target"> / ${target}</span></b>${departmentLine}</div>`;
      })
      .join('') +
    `<div><i style="background:#e2e8f0"></i>남은 학점<b>${DATA.total ? s.remaining : '—'}</b></div>`;

  renderCourses(s);

  const completedCategoryOrder = { common: 0, required: 0, elective: 1, essential: 2, balance: 3, teaching: 4, free: 5 };
  $('#completed-count').textContent = s.courses.length;
  $('#completed').innerHTML = s.courses.length
    ? [...s.courses]
        .sort((a, b) => (completedCategoryOrder[a.category] ?? 6) - (completedCategoryOrder[b.category] ?? 6))
        .map((c) => {
          const category = DATA.categories.find((k) => k.id === c.category);
          return `
            <div class="completed-item">
              <div>
                ${esc(c.name)}<br>
                <small><span class="completed-category" style="color:${esc(category?.color || '#64748b')}">${esc(category?.name || '')}</span> · ${c.credits}학점${c.completionYear ? ` · ${c.completionYear}년 · ${esc(c.competencies.join(', '))}` : ''}</small>
              </div>
              <button type="button" data-remove="${c.id}" aria-label="${esc(c.name)} 이수 취소">×</button>
            </div>
          `;
        })
        .join('')
    : '<p class="empty">아직 체크한 과목이 없어요.<br>교육과정에서 들은 과목을 선택해 주세요.</p>';

  $('#reset').disabled = !s.courses.length;
  renderGeneralCompletion(s.courses);
}

$('#courses').addEventListener('change', (e) => {
  const id = e.target.dataset.course;
  if (!id) return;
  if (toggleCourse(id) === false) return;
  document.querySelector(`[data-course="${id}"]`)?.focus({ preventScroll: true });
});

$('#completed').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-remove]');
  if (btn) toggleCourse(btn.dataset.remove);
});

for (const id of ['search', 'grade-filter', 'status-filter']) {
  $(`#${id}`).addEventListener(id === 'search' ? 'input' : 'change', () => {
    renderCourses(calculate(selected));
    renderSearchSuggestions();
  });
}

function openDialog(html, buttonLabel = '확인했어요', formId = '') {
  $('#dialog-content').innerHTML = html;
  $('#dialog-ok').textContent = buttonLabel;
  $('#dialog-ok').type = formId ? 'submit' : 'button';
  $('#dialog-ok').setAttribute('form', formId);
  $('#dialog').showModal();
}

function setActiveNavigation(href) {
  $('.mobile-nav').querySelectorAll('a').forEach(item => {
    item.setAttribute('aria-current', String(item.getAttribute('href') === href));
  });
}

function navigationSection(sections, current, threshold, atBottom = false) {
  const last = sections[sections.length - 1];
  const previous = sections[sections.length - 2];
  if (atBottom && last && previous && last.top > previous.top + 2) return last.href;
  const reached = sections.filter(section => section.top <= threshold);
  if (!reached.length) return sections[0]?.href;
  const latestTop = Math.max(...reached.map(section => section.top));
  const nearest = reached.filter(section => Math.abs(section.top - latestTop) < 2);
  // Desktop course selection and completed courses share the same row.
  return (nearest.find(section => section.href === current && section.bottom > threshold)
    || nearest.find(section => section.bottom > threshold) || nearest[0]).href;
}

function syncNavigation() {
  if ($('#dashboard').hidden) return;
  const links = [...$('.mobile-nav').querySelectorAll('a')];
  const sections = links.map(link => {
    const href = link.getAttribute('href');
    const bounds = $(href).getBoundingClientRect();
    return { href, top: bounds.top, bottom: bounds.bottom };
  });
  const current = links.find(link => link.getAttribute('aria-current') === 'true')?.getAttribute('href');
  const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
  setActiveNavigation(navigationSection(sections, current, Math.min(160, window.innerHeight * 0.25), atBottom));
}

$('.mobile-nav').addEventListener('click', (event) => {
  const link = event.target.closest('a');
  if (!link) return;
  const href = link.getAttribute('href');
  const destination = $(href);
  if (!destination) return;
  event.preventDefault();
  setActiveNavigation(href);
  destination.scrollIntoView({
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    block: 'start'
  });
});

$('#back-to-top').addEventListener('click', () => {
  window.scrollTo({
    top: 0,
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
  });
});

for (const id of ['close-dialog', 'dialog-ok']) {
  $(`#${id}`).addEventListener('click', () => {
    if (id === 'dialog-ok' && $('#dialog-ok').type === 'submit') return;
    $('#dialog').close();
  });
}

$('#dialog').addEventListener('click', (event) => {
  const dialog = event.currentTarget;
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) {
    dialog.close();
  }
});

document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-source]')) return;
  if (['essential', 'balance'].includes(e.target.closest('[data-source]').dataset.source)) {
    openDialog(`<div id="#Requirements"><h2>교양 졸업요건 기준</h2>
      <p>필수교양은 9학점이며, 컴퓨팅사고 · 사유와표현은 각각 계열별 1과목, 글로벌외국어는 6과목 중 1과목, 사회적기여는 3과목 중 1과목을 선택해서 이수해야해요.</p>
      <p>균형교양은 3개 영역별 각 1과목 이상 이수, 6개 역량별 각 1과목 이상 이수 기준이 있어요.</p></div>
      <div class="general-examples">
        <figure>
          <figcaption>&lt;필수교양 행을 제외한 뒤, 각 행과 열에 하나 이상 체크 되어있으면 <strong>균형교양 졸업요건</strong> 달성 <span class="example-success">성공</span>입니다.&gt;</figcaption>
          <a href="./assets/generalComplete.png" target="_blank" rel="noopener" aria-label="균형교양 충족 예시 원본 크게 보기 (새 탭)"><img src="./assets/generalComplete.png" alt="균형교양 3개 행과 6개 열에 각각 하나 이상의 체크가 있는 충족 예시"></a>
          </figure>
        <figure>
          <figcaption>&lt;<strong>균형교양 졸업요건</strong> <span class="example-failure">실패</span>, 모든 행에 체크가 하나 이상(필수교양 제외) 있어야 합니다.&gt;</figcaption>
          <a href="./assets/generalMissingArea.png" target="_blank" rel="noopener" aria-label="영역 미충족 예시 원본 크게 보기 (새 탭)"><img src="./assets/generalMissingArea.png" alt="자연과학기술영역 행에 체크가 없어 균형교양 요건을 충족하지 못한 예시"></a>
        </figure>
        <figure>
          <figcaption>&lt;<strong>균형교양 졸업요건</strong> <span class="example-failure">실패</span>, 모든 열에 체크가 하나 이상(필수교양 제외) 있어야 합니다.&gt;</figcaption>
          <a href="./assets/generalMissingCompetency.png" target="_blank" rel="noopener" aria-label="핵심역량 미충족 예시 원본 크게 보기 (새 탭)"><img src="./assets/generalMissingCompetency.png" alt="필수교양을 제외하면 사회적기여 열에 체크가 없어 균형교양 요건을 충족하지 못한 예시"></a>

        </figure>
      </div>
      <p class="example-help">이미지를 누르면 새 탭에서 크게 볼 수 있어요.</p>`);
    return;
  }
  const hasMajorGraduationPage = unit?.majors.length && graduationRequirements.entries.some(
    (entry) => entry.college === unit.college && entry.department === unit.department &&
      entry.graduationPageUrl && entry.graduationPageUrl !== unit.graduationPageUrl
  );
  const graduationPageName = hasMajorGraduationPage
    ? unit.majors.join('·')
    : unit?.department || unit?.college || '';
  const links = [
    [unit?.graduationPageUrl, `${graduationPageName} 졸업안내 공식 홈페이지로 이동`],
    ...(unit?.attachments || []).map((f) => [f.url, f.name]),
    [graduationRequirements.commonGraduationPageUrl, '학교 공통 졸업안내 공식 홈페이지로 이동']
  ];
  const creditsText = Object.entries(rule?.credits || {})
    .map(([k, v]) => `${esc(k)} ${v ?? '—'}`)
    .join(' · ');
  const linksHtml = links
    .filter(([url]) => url)
    .map(([url, label]) => `<p><a target="_blank" rel="noopener" href="${esc(url)}">${esc(label)} ↗</a></p>`)
    .join('');

  const departmentSources = departmentRequirements().map(r => `<p><a href="${esc(r.source)}" target="_blank" rel="noopener">학과 지정 과목 공식 근거 ↗</a> · ${esc(r.sourceLocation)}</p>`).join('');
  openDialog(`<h2>졸업 기준과 공식 자료</h2><p>${creditsText}</p>${linksHtml}${departmentSources}`);
});

function openGlossary() {
  openDialog(`
    <div class="glossary">
    <h2>새내기들을 위한 용어 설명</h2>
    <p><strong>전공필수</strong>: 본인 전공 과목 중에서 반드시 이수해야 하는 과목. 한 과목이라도 빠지면 졸업 불가</p>
    <p><strong>전공공통</strong>: 학부 내 여러 전공이 함께 듣는 <strong>전공필수</strong> 과목</p>
    <p><strong>전공선택</strong>: 본인 전공 과목 중에서 본인이 골라서 듣는 과목. 최소 이수 학점만 채우면 됨</p>
    <p><strong>필수교양</strong>: 전공과 무관하게 대학의 모든 학생이 반드시 들어야 하는 교양. 한 역량이라도 빠지면 졸업 불가</p>
    <p><strong>균형교양</strong>: 교양 중 원하는 것을 골라 듣는 과목. <a href="#Requirements" data-source="balance" onclick="event.preventDefault()">이수 기준</a>과 최소 이수 학점만 채우면 됨</p>
    <p><strong>학과 지정 교양</strong>: 특정 전공 학생들이 반드시 이수해야 하는 <strong>균형교양</strong> 과목. 조건 미충족 시 졸업 불가</p>
    <p><strong>자유선택</strong>: 전공·교양의 필수 학점을 다 채우고도 남은 졸업 학점을 채우는 용. 전공/타전공/교양/ocu 등 자유롭게 이수 가능</p>
    </div>
  `);
}

$('#about').addEventListener('click', openGlossary);
$('#nav-about').addEventListener('click', openGlossary);

$('#reset').addEventListener('click', () => {
  openDialog(`
    <h2>이수 표시를 초기화할까요?</h2>
    <p>현재 선택한 조건의 과목 체크를 모두 해제해요.</p>
    <button class="outline" id="confirm-reset" type="button">이수 표시 모두 해제</button>
  `);
  $('#confirm-reset').addEventListener('click', () => {
    selected.clear();
    courseCompletionYears = {};
    save(storageKey(profile), []);
    save(`${storageKey(profile)}:completion-years`, {});
    render();
    $('#dialog').close();
  });
});

$('#add-course').addEventListener('click', () => {
  const categoryOptions = DATA.categories
    .map((c) => `<option value="${c.id}">${c.name}</option>`)
    .join('');

  openDialog(`
    <h2>내 과목 추가</h2>
    ${isMajorUndecided() ? '<p class="muted">세부 전공을 선택하지 않아도 이수한 과목을 추가할 수 있어요. 전공 과목도 선택한 이수 구분에 따라 학점 계산에 반영돼요. 현재 과목 목록에는 필수교양·균형교양만 표시돼요.</p>' : ''}
    <form id="new-course">
      <label>과목명<input name="title" maxlength="80" required></label>
      <label>학점<input name="credits" type="number" min="0.5" step="0.5" required></label>
      <label>이수 구분<select name="category">${categoryOptions}</select></label>
      <label>학년<input name="year" type="number" min="1" max="6" required></label>
      <label>학기<select name="semester"><option>1</option><option>2</option></select></label>
      <label>교양 영역 (선택)<input name="area" maxlength="40"></label>
      <label>핵심역량 (쉼표로 구분)<input name="tags" maxlength="100"></label>
    </form>
  `, '이수한 과목으로 추가', 'new-course');

  $('#new-course').addEventListener('submit', (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const name = String(formData.get('title') || '').trim();
    if (!name) return;

    let course = DATA.courses.find((c) => c.name === name);
    if (!course) {
      course = {
        name,
        id: `user-${crypto.randomUUID()}`,
        category: formData.get('category'),
        credits: Number(formData.get('credits')),
        year: Number(formData.get('year')),
        semester: formData.get('semester'),
        area: String(formData.get('area') || '').trim(),
        competencies: [
          ...new Set(
            String(formData.get('tags') || '')
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean)
          )
        ]
      };
      DATA.courses.push(course);
      save(`${storageKey(profile)}:custom`, DATA.courses.filter((c) => c.id.startsWith('user-')));
      if (course.area && !DATA.areas.includes(course.area)) DATA.areas.push(course.area);
      for (const tag of course.competencies) {
        if (!DATA.competencies.includes(tag)) DATA.competencies.push(tag);
      }
    }

    selected.add(course.id);
    saveSelectedCourses();
    render();
    $('#dialog').close();
  });
});

function syncCompletedCardHeight() {
  const card = $('#completed-courses');
  if (!window.matchMedia('(min-width: 801px)').matches) {
    card.style.removeProperty('--completed-card-height');
    return;
  }
  const summary = $('#courses > [data-group="free"] > summary')
    || $('#courses > .course-group:last-child > summary');
  if (!summary || !card.getClientRects().length) return;
  const height = Math.max(0, summary.getBoundingClientRect().bottom - card.getBoundingClientRect().top);
  card.style.setProperty('--completed-card-height', `${height}px`);
}

async function init() {
  positionDepartmentRequirements();
  window.matchMedia('(max-width: 800px)').addEventListener('change', positionDepartmentRequirements);
  let completedCardFrame = null;
  const scheduleCompletedCardHeight = () => {
    if (completedCardFrame !== null) return;
    completedCardFrame = window.requestAnimationFrame(() => {
      completedCardFrame = null;
      syncCompletedCardHeight();
    });
  };
  window.addEventListener('resize', scheduleCompletedCardHeight);
  const completedCardResizeObserver = new ResizeObserver(scheduleCompletedCardHeight);
  completedCardResizeObserver.observe($('#course-selection'));
  completedCardResizeObserver.observe($('#department-requirements'));
  const completedCardMutationObserver = new MutationObserver(scheduleCompletedCardHeight);
  completedCardMutationObserver.observe($('#courses'), { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
  let navigationFrame = null;
  const scheduleNavigation = () => {
    if (navigationFrame !== null) return;
    navigationFrame = window.requestAnimationFrame(() => {
      navigationFrame = null;
      syncNavigation();
    });
  };
  window.addEventListener('scroll', scheduleNavigation, { passive: true });
  window.addEventListener('resize', scheduleNavigation);
  const navigationResizeObserver = new ResizeObserver(scheduleNavigation);
  navigationResizeObserver.observe($('#dashboard'));
  try {
    const res = await fetch('./data/graduationData.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const jsonData = await res.json();
    graduationRequirements = jsonData.catalog || jsonData;
    directory = jsonData.directory || {};
    const generalRes = await fetch('./data/generalEducationYears.json');
    if (!generalRes.ok) throw new Error(`HTTP ${generalRes.status}`);
    const { years } = await generalRes.json();
    if (!Array.isArray(years) || !years.length || years.some(year => !Number.isInteger(year))) throw new Error('Invalid curriculum years');
    const loadedYearEntries = await Promise.all(years.map(async year => {
      const response = await fetch(`./data/generalEducation${String(year).slice(-2)}.json`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (data.year !== year) throw new Error(`Curriculum year mismatch: ${year}`);
      return [String(year), data];
    }));
    generalEducationByYear = Object.fromEntries(loadedYearEntries);
    generalEducation = latestGeneralEducation();
  } catch (err) {
    console.error('졸업 데이터를 불러오지 못했습니다:', err);
    $('#live').textContent = '졸업 데이터를 불러오는 데 실패했습니다.';
    return;
  }

  const years = [...new Set(graduationRequirements.creditRules.map((r) => r.year))].reverse();
  setSelectOptions($('#entry'), years, '입학 연도를 선택하세요');
  rebuildColleges();

  const lastProfile = read('pknu-last-v3', null);
  if (lastProfile) {
    profile = normalizeProfile(lastProfile);
    fillProfile(profile);
  }
}

init();
