const assert = require('node:assert/strict');
const test = require('node:test');
const { catalog: graduationRequirements, directory } = require('../data/graduationData.json');

test('every existing program has a sourced 2026 curriculum and credit rule', () => {
  assert.equal(Object.keys(directory).length, 90);
  let count = 0;
  for (const [key, program] of Object.entries(directory)) {
    const rule = graduationRequirements.creditRules.find(r => r.year === 2026 && r.college === program.college &&
      r.department === program.department && r.major === program.major);
    assert.ok(rule, key);
    assert.deepEqual(program.credits, rule.credits);
    assert.ok([862, 863].includes(rule.pdfSource.page));
    assert.equal(program.curriculumYear, 2026);
    assert.ok(program.pdfSource.pages.length);
    const ids = new Set();
    const offerings = new Set();
    for (const c of program.courses) {
      assert.ok(c.name && !/^\d+$/.test(c.name), key);
      assert.ok(!/\d학기|\d-\d-\d/.test(c.name), c.name);
      assert.ok(c.credits > 0 && c.credits <= 18, c.name);
      assert.ok(c.year >= 1 && c.year <= 5, c.name);
      assert.match(c.semester, /^(1|2|1,2)$/);
      assert.ok(['common', 'required', 'elective', 'teaching'].includes(c.category));
      assert.ok(program.pdfSource.pages.includes(c.sourcePage));
      assert.ok(!ids.has(c.id), `${key}: ${c.id}`);
      ids.add(c.id);
      const offering = `${c.name}|${c.category}|${c.credits}`;
      assert.ok(!offerings.has(offering), `${key}: ${offering}`);
      offerings.add(offering);
      count++;
    }
  }
  assert.equal(count, 3976);
});

test('same-named food engineering programs retain separate courses and credit requirements', () => {
  const food = directory['식품과학부::식품공학전공'];
  const education = directory['수해양산업교육과::식품공학전공'];
  assert.equal(food.credits['졸업 필요학점'], 132);
  assert.equal(education.credits['졸업 필요학점'], 140);
  assert.equal(food.courses.some(c => c.category === 'teaching'), false);
  assert.ok(education.courses.some(c => c.category === 'teaching'));
});

test('merged years, five-year architecture and open codeshare courses survive extraction', () => {
  assert.deepEqual(directory['국제학전공'].courses.find(c => c.name === '국제지역학세미나').years, [3, 4]);
  assert.ok(directory['건축학전공'].courses.some(c => c.year === 5 && c.credits === 6));
  const computer = directory['컴퓨터공학전공'];
  assert.equal(computer.courses.filter(c => c.category === 'required').reduce((s, c) => s + c.credits, 0), 28);
  for (const code of ['103392', '105856', '111366']) assert.ok(computer.courses.some(c => c.code === code));
  assert.equal(directory['응용수학과'].courses.filter(c => c.name === '고급선형대수학').length, 1);
  assert.equal(directory['중국학과'].courses.filter(c => c.category === 'elective').reduce((s, c) => s + c.credits, 0), 108);
});

test('source arithmetic inconsistencies remain explicit without inventing course credits', () => {
  assert.deepEqual(directory['영어문화·산업전공'].sourceIssues, [{ page: 31, category: 'elective', expected: 108, actual: 105 }]);
  assert.deepEqual(directory['스마트모빌리티공학과'].sourceIssues, [{ page: 206, category: 'elective', expected: 99, actual: 102 }]);
});

test('legacy selections retain their identifiers, including corrected extraction artifacts', () => {
  assert.equal(directory['국제경영학전공'].courses.find(c => c.name === '국제경영론').id, 'course-2');
  assert.equal(directory['에너지자원공학과'].courses.find(c => c.name === '암석역학및실습').id, 'course-4');
  assert.equal(directory['언론정보전공'].courses.find(c => c.name === '미디어커뮤니케이션의세계').id, 'course-2');
});
