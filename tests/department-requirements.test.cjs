const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');
const general = JSON.parse(fs.readFileSync('general-education.json', 'utf8'));
const data = JSON.parse(fs.readFileSync('graduation-data.json', 'utf8'));
const context = vm.createContext({
  document: { querySelector() { return { addEventListener() {} }; }, addEventListener() {} }, general
});
const script = fs.readFileSync('index.html', 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
vm.runInContext(script.replace(/\binit\(\);\s*$/, ''), context);
vm.runInContext('generalEducation = general', context);
test('legend sums course credits and counts choice groups once and updates with profile and completion changes', () => {
  context.p = { college: '공과대학', department: '화학공학과', major: '', entry: '2026' };
  const progress = names => {
    context.completedCourses = names.map(name => ({ name, credits: 3 }));
    return JSON.parse(vm.runInContext('JSON.stringify(departmentCourseProgress(completedCourses, p, general.courses))', context));
  };
  assert.equal(progress([]).total, 9);
  assert.equal(progress([]).completed, 0);
  assert.equal(progress(['일반화학(Ⅰ)', '공학화학(Ⅰ)']).completed, 3);
  assert.equal(progress(['일반화학(Ⅰ)', '일반화학(Ⅰ)', '미적분학']).completed, 6);
  assert.equal(progress(['일반화학(Ⅰ)', '공학물리(Ⅰ)', '미적분학']).completed, 9);
  assert.equal(progress(['미적분학']).completed, 3);
  assert.equal(progress(['공학화학']).completed, 0);
  context.p.entry = '2025';
  assert.equal(progress(['미적분학']).total, 0);
  assert.equal(progress(['미적분학']).completed, 0);
});
function marks(program, year, name) {
  const rule = general.departmentRequirements.find(r => r.program === program);
  context.p = { college: rule.college, department: program, major: '', entry: String(year) };
  context.course = { name };
  return JSON.parse(vm.runInContext('JSON.stringify(departmentCourseMarks(course, p))', context));
}

test('credit totals use actual lab credits and do not invent missing course credits', () => {
  context.p = { college: '자연과학대학', department: '물리학과', major: '', entry: '2026' };
  context.completedCourses = general.courses.filter(c => ['일반물리학(Ⅰ)', '일반물리학실험(Ⅰ)'].includes(c.name));
  let progress = JSON.parse(vm.runInContext('JSON.stringify(departmentCourseProgress(completedCourses, p, general.courses))', context));
  assert.equal(progress.total, 8);
  assert.equal(progress.completed, 4);
  context.p = { college: '공과대학', department: '전자공학부', major: '디스플레이반도체공학전공', entry: '2026' };
  progress = JSON.parse(vm.runInContext('JSON.stringify(departmentCourseProgress([], p, general.courses))', context));
  assert.equal(progress.total, null);
  assert.match(progress.note, /필요 학점 확인 필요/);
  context.p = { college: '수산과학대학', department: '해양생산학전공', major: '', entry: '2026' };
  context.availableCourses = [...general.courses, { name: '미분방정식', credits: 3, category: 'required' }];
  progress = JSON.parse(vm.runInContext('JSON.stringify(departmentCourseProgress([], p, availableCourses))', context));
  assert.equal(progress.total, 12);
});

test('all 22 report programs match selectable profiles and respect admission-year boundaries', () => {
  assert.equal(general.departmentRequirements.length, 22);
  for (const r of general.departmentRequirements) {
    assert.ok(data.catalog.creditRules.some(p => p.college === r.college && (p.major || p.department) === r.program));
    assert.equal(marks(r.program, r.fromYear - 1, r.groups[0][0]).length, 0, r.program);
    assert.ok(marks(r.program, r.fromYear, r.groups[0][0]).length, r.program);
    if (r.toYear) assert.equal(marks(r.program, r.toYear + 1, r.groups[0][0]).length, 0);
  }
  assert.equal(marks('경영학전공', 2025, '경영통계').length, 0);
  assert.equal(marks('물리학과', 2023, '일반물리학(Ⅰ)').length, 0);
  assert.equal(marks('신소재시스템공학전공', 2026, '일반화학실험(Ⅰ)').length, 0);
});

test('alternative routes, course choices and uncertain equivalences retain their meaning', () => {
  assert.equal(marks('환경대기과학전공', 2026, '선형대수')[0].label, '선택 인증경로');
  assert.equal(marks('화학공학과', 2026, '일반화학(Ⅰ)')[0].label, '학과 지정 · 택1');
  assert.equal(marks('화학공학과', 2026, '공학화학')[0].needsCheck, true);
  assert.equal(marks('기계공학전공', 2026, '공학화학')[0].label, '학과 지정 필수');
  assert.equal(marks('기계공학전공', 2026, '미적분학(Ⅰ)').length, 0);
  assert.equal(marks('소방공학과', 2026, '사회봉사(Ⅱ)')[0].needsCheck, true);
  assert.equal(marks('간호학과', 2026, '사회봉사(Ⅱ)')[0].label, '학과 지정 · 택1');
  assert.equal(marks('재료공학전공', 2026, '일반물리학(Ⅰ)')[0].label, '학과 지정 필수');
  assert.equal(marks('해양생산학전공', 2026, '미분방정식')[0].label, '학과 지정 필수');
  assert.equal(marks('전기공학전공', 2026, '캡스톤디자인Ⅰ').length, 0);
});

test('profile switches do not leak badges and undecided majors have no inferred requirements', () => {
  context.p = { college: '경영대학', department: '경영학부', major: '경영학전공', entry: '2026' };
  context.course = { name: '경영통계' };
  assert.equal(vm.runInContext('departmentCourseMarks(course, p).length', context), 1);
  context.p.major = '';
  assert.equal(vm.runInContext('departmentCourseMarks(course, p).length', context), 0);
  context.p.major = '관광경영학전공';
  assert.equal(vm.runInContext('departmentCourseMarks(course, p).length', context), 1);
  context.p.entry = '2025';
  assert.equal(vm.runInContext('departmentCourseMarks(course, p).length', context), 0);
});
