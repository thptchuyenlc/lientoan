const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeShortAnswer,
  gradeMcq,
  gradeTrueFalse,
  gradeShortAnswer,
  gradeExamSubmission,
} = require('../src/grading');
const { parseLatexExTest, parseVietnameseMathText } = require('../src/parsers');

test('Phần I (MCQ): đúng 0.25 điểm, sai 0 điểm', () => {
  const payload = { correct: 'A' };
  assert.equal(gradeMcq(payload, 'A').earnedScore, 0.25);
  assert.equal(gradeMcq(payload, 'a').earnedScore, 0.25);
  assert.equal(gradeMcq(payload, 'B').earnedScore, 0);
  assert.equal(gradeMcq(payload, null).earnedScore, 0);
});

test('Phần II (Đúng/Sai): thang điểm lũy tiến Bộ GD&ĐT (0 / 0.10 / 0.25 / 0.50 / 1.00)', () => {
  const payload = {
    statements: [
      { key: 'a', isTrue: true },
      { key: 'b', isTrue: true },
      { key: 'c', isTrue: false },
      { key: 'd', isTrue: false },
    ],
  };
  assert.equal(gradeTrueFalse(payload, { a: false, b: false, c: true, d: true }).earnedScore, 0);
  assert.equal(gradeTrueFalse(payload, { a: true, b: false, c: true, d: true }).earnedScore, 0.1);
  assert.equal(gradeTrueFalse(payload, { a: true, b: true, c: true, d: true }).earnedScore, 0.25);
  assert.equal(gradeTrueFalse(payload, { a: true, b: true, c: false, d: true }).earnedScore, 0.5);
  assert.equal(gradeTrueFalse(payload, { a: true, b: true, c: false, d: false }).earnedScore, 1.0);
});

test('Phần III (Trả lời ngắn): chuẩn hóa dấu phẩy/chấm, phân số, 0.50 điểm', () => {
  assert.equal(normalizeShortAnswer(' 10,7 '), 10.7);
  assert.equal(normalizeShortAnswer('-0,5'), -0.5);
  assert.equal(normalizeShortAnswer('3/2'), 1.5);

  assert.equal(gradeShortAnswer({ answer: '10.7', tolerance: 0.01 }, '10,7').earnedScore, 0.5);
  assert.equal(gradeShortAnswer({ answer: '-2.5', tolerance: 0.01 }, '-2,5').earnedScore, 0.5);
  assert.equal(gradeShortAnswer({ answer: '12', tolerance: 0.01 }, '13').earnedScore, 0);
});

test('Tổng điểm đề chuẩn 12-4-6 đạt tối đa 10.0 điểm', () => {
  const items = [];
  const answers = {};
  for (let i = 1; i <= 12; i += 1) {
    items.push({ question_id: `m${i}`, part_number: 1, question_type: 'MCQ', payload_json: { correct: 'A' } });
    answers[`m${i}`] = 'A';
  }
  for (let i = 1; i <= 4; i += 1) {
    items.push({
      question_id: `t${i}`, part_number: 2, question_type: 'TRUE_FALSE',
      payload_json: {
        statements: [
          { key: 'a', isTrue: true }, { key: 'b', isTrue: false },
          { key: 'c', isTrue: true }, { key: 'd', isTrue: false },
        ],
      },
    });
    answers[`t${i}`] = { a: true, b: false, c: true, d: false };
  }
  for (let i = 1; i <= 6; i += 1) {
    items.push({ question_id: `s${i}`, part_number: 3, question_type: 'SHORT_ANSWER', payload_json: { answer: '12', tolerance: 0.01 } });
    answers[`s${i}`] = '12';
  }
  const res = gradeExamSubmission(items, answers);
  assert.equal(res.scorePart1, 3.0);
  assert.equal(res.scorePart2, 4.0);
  assert.equal(res.scorePart3, 3.0);
  assert.equal(res.totalScore, 10.0);
});

test('Parser LaTeX ex_test bóc tách đúng 3 dạng câu hỏi (\\choice, \\choiceTF, \\shortans)', () => {
  const sample = `
    \\begin{ex}
    Tính đạo hàm của $y = x^2$.
    \\choice{\\True $2x$}{$x$}{$x^2$}{$2$}
    \\loigiai{$(x^2)'=2x$.}
    \\end{ex}
    \\begin{ex}
    Cho $f(x)=x^2$.
    \\choiceTF{\\True $f(0)=0$}{$f(1)=2$}{\\True $f(-1)=1$}{$f(2)=3$}
    \\end{ex}
    \\begin{ex}
    Tính $\\int_0^2 2x\\,\\mathrm{d}x$.
    \\shortans{4}
    \\end{ex}
  `;
  const parsed = parseLatexExTest(sample);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].question_type, 'MCQ');
  assert.equal(parsed[0].payload_json.correct, 'A');
  assert.equal(parsed[1].question_type, 'TRUE_FALSE');
  assert.equal(parsed[1].payload_json.statements[0].isTrue, true);
  assert.equal(parsed[1].payload_json.statements[1].isTrue, false);
  assert.equal(parsed[2].question_type, 'SHORT_ANSWER');
  assert.equal(parsed[2].payload_json.answer, '4');
});

test('Parser văn bản đề thi Việt Nam tách đúng Phần I, II, III', () => {
  const txt = `
PHẦN I. Trắc nghiệm nhiều lựa chọn
Câu 1. Giá trị của $2^3$ là:
A. 8
B. 6
C. 9
D. 4
Đáp án: A

PHẦN III. Trắc nghiệm trả lời ngắn
Câu 2. Tính $3 + 4$.
Đáp án: 7
`;
  const parsed = parseVietnameseMathText(txt);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].question_type, 'MCQ');
  assert.equal(parsed[1].question_type, 'SHORT_ANSWER');
  assert.equal(parsed[1].payload_json.answer, '7');
});

const { shuffleExamVariant, generateShuffledExamBatch } = require('../src/examGenerator');

test('Đảo đề: đảo câu hỏi & phương án A/B/C/D luôn giữ chính xác nội dung đáp án đúng và không sửa mảng gốc', () => {
  const baseItems = [
    {
      id: 'q1', question_type: 'MCQ', difficulty: 'NB',
      payload_json: {
        options: [
          { key: 'A', text: '$x = 1$' },
          { key: 'B', text: '$x = 2$' },
          { key: 'C', text: '$x = 3$' },
          { key: 'D', text: '$x = 4$' },
        ],
        correct: 'B',
      },
    },
    {
      id: 'q2', question_type: 'MCQ', difficulty: 'TH',
      payload_json: {
        options: [
          { key: 'A', text: 'Khẳng định 1' },
          { key: 'B', text: 'Khẳng định 2' },
          { key: 'C', text: 'Khẳng định 3' },
          { key: 'D', text: 'Tất cả đều đúng' },
        ],
        correct: 'D',
      },
    },
    {
      id: 'q3', question_type: 'TRUE_FALSE', difficulty: 'TH',
      payload_json: {
        statements: [
          { key: 'a', text: 'Mệnh đề 1', isTrue: true },
          { key: 'b', text: 'Mệnh đề 2', isTrue: false },
          { key: 'c', text: 'Mệnh đề 3', isTrue: true },
          { key: 'd', text: 'Mệnh đề 4', isTrue: false },
        ],
      },
    },
    {
      id: 'q4', question_type: 'SHORT_ANSWER', difficulty: 'VD',
      payload_json: { answer: '42', tolerance: 0.01 },
    },
  ];

  const origCopy = JSON.stringify(baseItems);
  const v = shuffleExamVariant(baseItems, {
    examCode: '201',
    shuffleQuestions: true,
    keepDifficultyOrder: true,
    shuffleMcqOptions: true,
    shuffleTfStatements: true,
  });

  // Never mutates baseItems
  assert.equal(JSON.stringify(baseItems), origCopy);
  assert.equal(v.examCode, '201');
  assert.equal(v.items.length, 4);

  // q1 (NB) stays before q2 (TH) when keepDifficultyOrder = true
  assert.equal(v.items[0].id, 'q1');
  assert.equal(v.items[1].id, 'q2');

  // q1 correct option text MUST still be "$x = 2$"
  const q1CorOpt = v.items[0].payload_json.options.find((o) => o.key === v.items[0].payload_json.correct);
  assert.equal(q1CorOpt.text, '$x = 2$');

  // q2 contains "Tất cả đều đúng" -> option order must stay locked!
  assert.equal(v.items[1].payload_json.options[3].text, 'Tất cả đều đúng');
  assert.equal(v.items[1].payload_json.correct, 'D');

  // q3 TF statements re-labeled a,b,c,d and keep true/false pairing with text
  const sts = v.items[2].payload_json.statements;
  assert.deepEqual(sts.map((s) => s.key), ['a', 'b', 'c', 'd']);
  for (const s of sts) {
    const expectedTrue = s.text === 'Mệnh đề 1' || s.text === 'Mệnh đề 3';
    assert.equal(s.isTrue, expectedTrue);
  }
});

test('Sinh hàng loạt 4 mã đề đảo (101–104) tạo đủ 4 mã đề chuẩn đáp án', () => {
  const sample = [];
  for (let i = 1; i <= 6; i += 1) {
    sample.push({
      id: `m${i}`, question_type: 'MCQ', difficulty: i <= 3 ? 'NB' : 'TH',
      payload_json: {
        options: [
          { key: 'A', text: `Val ${i}-A` },
          { key: 'B', text: `Val ${i}-B` },
          { key: 'C', text: `Val ${i}-C` },
          { key: 'D', text: `Val ${i}-D` },
        ],
        correct: 'A',
      },
    });
  }
  const batch = generateShuffledExamBatch(sample, { count: 4, startCode: 101 });
  assert.equal(batch.length, 4);
  assert.deepEqual(batch.map((b) => b.examCode), ['101', '102', '103', '104']);
  for (const variant of batch) {
    for (const q of variant.items) {
      const corOpt = q.payload_json.options.find((o) => o.key === q.payload_json.correct);
      assert.ok(corOpt && corOpt.text.endsWith('-A'), `Expected correct answer text to end with -A, got ${corOpt?.text}`);
    }
  }
});
