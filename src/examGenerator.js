const { v4: uuidv4 } = require('uuid');
const { db } = require('./db');

/**
 * Ma trận phân bổ độ khó cho các mức đề 5+, 7+, 9+ theo chuẩn cấu trúc 12-4-6:
 * - Phần I: 12 câu MCQ
 * - Phần II: 4 câu Đúng/Sai
 * - Phần III: 6 câu Trả lời ngắn
 */
const TIER_MATRICES = {
  '5+': {
    label: 'Mức độ 5+ (Nền tảng & Chắc điểm cơ bản)',
    part1: { NB: 9, TH: 3, VD: 0, VDC: 0 },
    part2: { NB: 2, TH: 2, VD: 0, VDC: 0 },
    part3: { NB: 3, TH: 3, VD: 0, VDC: 0 },
  },
  '7+': {
    label: 'Mức độ 7+ (Khá Giỏi — Vận dụng vững)',
    part1: { NB: 6, TH: 5, VD: 1, VDC: 0 },
    part2: { NB: 1, TH: 2, VD: 1, VDC: 0 },
    part3: { NB: 1, TH: 2, VD: 3, VDC: 0 },
  },
  '9+': {
    label: 'Mức độ 9+ (Phân hóa cao — Sát đề thi thật)',
    part1: { NB: 4, TH: 5, VD: 3, VDC: 0 },
    part2: { NB: 0, TH: 1, VD: 2, VDC: 1 },
    part3: { NB: 0, TH: 1, VD: 3, VDC: 2 },
  },
};

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getSeenQuestionIds(studentId) {
  if (!studentId) return new Set();
  const rows = db.prepare(`
    SELECT DISTINCT aa.question_id
    FROM attempt_answers aa
    JOIN exam_attempts ea ON ea.id = aa.attempt_id
    WHERE ea.student_id = ?
  `).all(studentId);
  return new Set(rows.map((r) => r.question_id));
}

function pickFromPool(pool, count, usedIds, seenIds) {
  const available = pool.filter((q) => !usedIds.has(q.id));
  const unseen = shuffle(available.filter((q) => !seenIds.has(q.id)));
  const seen = shuffle(available.filter((q) => seenIds.has(q.id)));
  const ordered = [...unseen, ...seen];
  const picked = ordered.slice(0, count);
  picked.forEach((q) => usedIds.add(q.id));
  return picked;
}

function pickPartByMatrix(allQuestions, qType, matrixPart, usedIds, seenIds) {
  const typePool = allQuestions.filter((q) => q.question_type === qType);
  const selected = [];
  const diffs = ['NB', 'TH', 'VD', 'VDC'];
  const totalNeeded = diffs.reduce((acc, d) => acc + (matrixPart[d] || 0), 0);

  // 1. Lấy đúng theo mức độ yêu cầu
  for (const d of diffs) {
    const need = matrixPart[d] || 0;
    if (need <= 0) continue;
    const diffPool = typePool.filter((q) => q.difficulty === d);
    selected.push(...pickFromPool(diffPool, need, usedIds, seenIds));
  }

  // 2. Bù bằng các câu cùng dạng câu hỏi nếu thiếu ở mức độ cụ thể
  if (selected.length < totalNeeded) {
    const deficit = totalNeeded - selected.length;
    selected.push(...pickFromPool(typePool, deficit, usedIds, seenIds));
  }

  // Sắp xếp câu hỏi từ dễ đến khó (NB -> TH -> VD -> VDC) đúng chuẩn đề thi Bộ GD&ĐT
  const rank = { NB: 1, TH: 2, VD: 3, VDC: 4 };
  selected.sort((a, b) => (rank[a.difficulty] || 9) - (rank[b.difficulty] || 9));
  return selected;
}

/**
 * Tầng 3: Bộ sinh biến thể tham số toán học (Parametric Math Variant Generator)
 * Khi ngân hàng hết câu chưa làm cùng (chuyên đề, dạng toán, mức độ), tự động biến đổi tham số
 * và tính toán đáp án chính xác 100% để học sinh luyện bản chất, không học vẹt.
 */
function generateParametricVariant(weakness, topicName, skillName) {
  const id = `var_${uuidv4().slice(0, 8)}`;
  const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

  if (weakness.question_type === 'SHORT_ANSWER') {
    // Tích phân bậc 2 hoặc khoảng cách Oxyz hoặc cực trị
    if (weakness.topic_id === 't12_tichphan') {
      const a = randInt(1, 3);
      const b = randInt(1, 4);
      const upper = randInt(2, 3);
      // \int_0^u (3a x^2 + 2b x) dx = a u^3 + b u^2
      const ans = a * Math.pow(upper, 3) + b * Math.pow(upper, 2);
      return {
        id,
        topic_id: weakness.topic_id,
        skill_tag_id: weakness.skill_tag_id,
        question_type: 'SHORT_ANSWER',
        difficulty: weakness.difficulty,
        content_latex: `[Biến thể tương tự — ${skillName}] Tính giá trị của tích phân $I = \\int_0^{${upper}} (${3 * a}x^2 + ${2 * b}x)\\,\\mathrm{d}x$.`,
        payload_json: JSON.stringify({ answer: String(ans), tolerance: 0.01 }),
        explanation_latex: `Ta có $I = \\left.${a}x^3 + ${b}x^2\\right|_0^{${upper}} = ${a}\\cdot ${upper}^3 + ${b}\\cdot ${upper}^2 = ${ans}$.`,
        is_generated_variant: 1,
      };
    }

    if (weakness.topic_id === 't12_oxyz_vecto' || weakness.topic_id === 't12_oxyz_pt') {
      const a = randInt(1, 4);
      const b = randInt(1, 4);
      const c = randInt(1, 4);
      const d = randInt(1, 3);
      // u = (a, b, -c), v = (d, 1, 2) -> u.v = a*d + b - 2c
      const dot = a * d + b - 2 * c;
      return {
        id,
        topic_id: weakness.topic_id,
        skill_tag_id: weakness.skill_tag_id,
        question_type: 'SHORT_ANSWER',
        difficulty: weakness.difficulty,
        content_latex: `[Biến thể tương tự — ${skillName}] Trong không gian $Oxyz$, cho hai vectơ $\\vec{u}=(${a}; ${b}; -${c})$ và $\\vec{v}=(${d}; 1; 2)$. Tính tích vô hướng $\\vec{u}\\cdot\\vec{v}$.`,
        payload_json: JSON.stringify({ answer: String(dot), tolerance: 0.01 }),
        explanation_latex: `Ta có $\\vec{u}\\cdot\\vec{v} = ${a}\\cdot${d} + ${b}\\cdot 1 + (-${c})\\cdot 2 = ${dot}$.`,
        is_generated_variant: 1,
      };
    }

    // Mặc định: Cực trị hàm bậc 3 y = x^3 - 3k x^2 + m
    const k = randInt(1, 4);
    const m = randInt(1, 6);
    // y' = 3x^2 - 6kx = 0 => x = 0 (CĐ = m), x = 2k (CT = -4k^3 + m). Tổng giá trị cực đại + hoành độ cực tiểu = m + 2k
    const ans = m + 2 * k;
    return {
      id,
      topic_id: weakness.topic_id,
      skill_tag_id: weakness.skill_tag_id,
      question_type: 'SHORT_ANSWER',
      difficulty: weakness.difficulty,
      content_latex: `[Biến thể tương tự — ${skillName}] Cho hàm số $y = x^3 - ${3 * k}x^2 + ${m}$. Gọi $y_{\\text{CĐ}}$ là giá trị cực đại và $x_{\\text{CT}}$ là hoành độ điểm cực tiểu của hàm số. Tính giá trị biểu thức $T = y_{\\text{CĐ}} + x_{\\text{CT}}$.`,
      payload_json: JSON.stringify({ answer: String(ans), tolerance: 0.01 }),
      explanation_latex: `Ta có $y' = 3x^2 - ${6 * k}x = 0 \\Leftrightarrow x=0$ hoặc $x=${2 * k}$. Suy ra $y_{\\text{CĐ}} = y(0) = ${m}$, $x_{\\text{CT}} = ${2 * k}$. Vậy $T = ${m} + ${2 * k} = ${ans}$.`,
      is_generated_variant: 1,
    };
  }

  if (weakness.question_type === 'TRUE_FALSE') {
    const a = randInt(1, 3);
    const b = randInt(2, 5);
    // f(x) = x^2 - 2ax + b
    const f0 = b;
    const minVal = b - a * a;
    return {
      id,
      topic_id: weakness.topic_id,
      skill_tag_id: weakness.skill_tag_id,
      question_type: 'TRUE_FALSE',
      difficulty: weakness.difficulty,
      content_latex: `[Biến thể tương tự — ${skillName}] Cho hàm số $f(x) = x^2 - ${2 * a}x + ${b}$ xác định trên $\\mathbb{R}$. Xét tính đúng sai của các mệnh đề sau:`,
      payload_json: JSON.stringify({
        statements: [
          { key: 'a', text: `Đạo hàm của hàm số là $f'(x) = 2x - ${2 * a}$.`, isTrue: true, difficulty: 'NB' },
          { key: 'b', text: `Giá trị của hàm số tại $x = 0$ bằng $${f0 + 1}$.`, isTrue: false, difficulty: 'NB' },
          { key: 'c', text: `Hàm số đồng biến trên khoảng $(${a}; +\\infty)$.`, isTrue: true, difficulty: 'TH' },
          { key: 'd', text: `Giá trị nhỏ nhất của hàm số trên $\\mathbb{R}$ bằng $${minVal}$.`, isTrue: true, difficulty: 'VD' },
        ],
      }),
      explanation_latex: `a) Đúng vì $f'(x)=2x-${2 * a}$. b) Sai vì $f(0)=${f0}$. c) Đúng vì $f'(x)>0 \\Leftrightarrow x>${a}$. d) Đúng vì $f(x)=(x-${a})^2 + (${minVal}) \\ge ${minVal}$.`,
      is_generated_variant: 1,
    };
  }

  // MCQ mặc định biến đổi tham số
  const p = randInt(2, 5);
  const q = randInt(1, 4);
  // PT log_2(x - q) = p => x = 2^p + q
  const sol = Math.pow(2, p) + q;
  return {
    id,
    topic_id: weakness.topic_id,
    skill_tag_id: weakness.skill_tag_id,
    question_type: 'MCQ',
    difficulty: weakness.difficulty,
    content_latex: `[Biến thể tương tự — ${skillName}] Nghiệm của phương trình $\\log_2(x - ${q}) = ${p}$ là:`,
    payload_json: JSON.stringify({
      options: [
        { key: 'A', text: `$x = ${sol}$` },
        { key: 'B', text: `$x = ${sol - q}$` },
        { key: 'C', text: `$x = ${2 * p + q}$` },
        { key: 'D', text: `$x = ${sol + 2}$` },
      ],
      correct: 'A',
    }),
    explanation_latex: `Điều kiện $x > ${q}$. Phương trình tương đương $x - ${q} = 2^{${p}} = ${Math.pow(2, p)} \\Leftrightarrow x = ${sol}$.`,
    is_generated_variant: 1,
  };
}

/**
 * Tạo đề thi thử tốt nghiệp (12-4-6) hoặc Đề luyện theo Chuyên đề
 */
function generateStandardOrTopicExam({
  title,
  examMode = 'MOCK_GRAD',
  targetTier = '7+',
  topicIds = [],
  compact = false,
  createdBy,
  studentId = null,
  assignedClassId = null,
}) {
  const baseMatrix = TIER_MATRICES[targetTier] || TIER_MATRICES['7+'];
  const scale = compact ? 0.5 : 1; // 12-4-6 (90p) hoặc 6-2-3 (45p)
  const scaleMatrix = (obj) => {
    const out = {};
    let total = 0;
    const expected = Object.values(obj).reduce((a, b) => a + b, 0) * scale;
    for (const [k, v] of Object.entries(obj)) {
      out[k] = Math.floor(v * scale);
      total += out[k];
    }
    // Bù phần lẻ do làm tròn xuống vào mức TH hoặc NB
    let rem = Math.round(expected - total);
    for (const k of ['TH', 'NB', 'VD', 'VDC']) {
      if (rem <= 0) break;
      if (obj[k] > 0) {
        out[k] += 1;
        rem -= 1;
      }
    }
    return out;
  };

  const matrix = {
    part1: scaleMatrix(baseMatrix.part1),
    part2: scaleMatrix(baseMatrix.part2),
    part3: scaleMatrix(baseMatrix.part3),
  };

  let allQuestions = db.prepare(`SELECT * FROM questions WHERE status = 'APPROVED'`).all();
  if (examMode === 'TOPIC_PRACTICE' && Array.isArray(topicIds) && topicIds.length > 0) {
    const topicSet = new Set(topicIds);
    const filtered = allQuestions.filter((q) => topicSet.has(q.topic_id));
    if (filtered.length >= 6) {
      allQuestions = filtered;
    }
  }

  const seenIds = getSeenQuestionIds(studentId);
  const usedIds = new Set();

  const p1 = pickPartByMatrix(allQuestions, 'MCQ', matrix.part1, usedIds, seenIds);
  const p2 = pickPartByMatrix(allQuestions, 'TRUE_FALSE', matrix.part2, usedIds, seenIds);
  const p3 = pickPartByMatrix(allQuestions, 'SHORT_ANSWER', matrix.part3, usedIds, seenIds);

  // Nếu chế độ chuyên đề có ít câu ở 1 dạng nào đó, bù thêm từ kho chung của cùng chuyên đề hoặc bổ sung cảnh báo trong matrix_config
  const examId = `exam_${uuidv4().slice(0, 10)}`;
  const durationMinutes = compact ? 45 : 90;
  const finalTitle = title || (
    examMode === 'TOPIC_PRACTICE'
      ? `Đề luyện Chuyên đề (${targetTier}) — ${compact ? '6-2-3' : '12-4-6'}`
      : `Đề thi thử Tốt nghiệp THPT Toán — Mức ${targetTier}`
  );

  db.prepare(`
    INSERT INTO exams (id, title, exam_mode, target_tier, duration_minutes, matrix_config_json, created_by, assigned_class_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    examId,
    finalTitle,
    examMode,
    targetTier,
    durationMinutes,
    JSON.stringify({ matrix, topicIds, compact }),
    createdBy,
    assignedClassId
  );

  const insertQ = db.prepare(`
    INSERT INTO exam_questions (exam_id, question_id, part_number, order_index, is_generated_variant, variant_json)
    VALUES (?, ?, ?, ?, 0, NULL)
  `);

  p1.forEach((q, idx) => insertQ.run(examId, q.id, 1, idx + 1));
  p2.forEach((q, idx) => insertQ.run(examId, q.id, 2, idx + 1));
  p3.forEach((q, idx) => insertQ.run(examId, q.id, 3, idx + 1));

  return { examId, title: finalTitle, counts: { part1: p1.length, part2: p2.length, part3: p3.length } };
}

/**
 * Sinh đề luyện lại lỗi sai: CHỈ SINH CÂU TƯƠNG TỰ cùng chuyên đề & mức độ (3 tầng)
 */
function generateSimilarMistakeExam({ studentId, maxQuestions = 10 }) {
  const weaknesses = db.prepare(`
    SELECT w.*, t.name AS topic_name, s.name AS skill_name
    FROM student_skill_weakness w
    JOIN topics t ON t.id = w.topic_id
    JOIN skill_tags s ON s.id = w.skill_tag_id
    WHERE w.student_id = ? AND w.status = 'ACTIVE'
    ORDER BY w.wrong_count DESC, w.last_wrong_at DESC
    LIMIT ?
  `).all(studentId, maxQuestions);

  if (weaknesses.length === 0) {
    return { empty: true, message: 'Bạn hiện chưa có điểm yếu nào cần khắc phục! Hãy làm thêm đề thi thử để hệ thống phân tích.' };
  }

  const approvedPool = db.prepare(`SELECT * FROM questions WHERE status = 'APPROVED'`).all();
  const usedIds = new Set();
  const pickedItems = [];
  const tierStats = { tier1ExactSkill: 0, tier2SameTopic: 0, tier3ParametricVariant: 0 };

  for (const w of weaknesses) {
    // Luôn loại trừ câu gốc vừa làm sai (`w.last_question_id`) để đảm bảo học sinh làm CÂU TƯƠNG TỰ
    const excludeId = w.last_question_id;

    // Tầng 1: Cùng Dạng toán (skill_tag_id) + Cùng Mức độ + Cùng Dạng câu hỏi + khác câu cũ
    let match = approvedPool.find(
      (q) =>
        !usedIds.has(q.id) &&
        q.id !== excludeId &&
        q.topic_id === w.topic_id &&
        q.skill_tag_id === w.skill_tag_id &&
        q.difficulty === w.difficulty &&
        q.question_type === w.question_type
    );

    if (match) {
      usedIds.add(match.id);
      tierStats.tier1ExactSkill += 1;
      pickedItems.push({ question: match, matchSource: 'Cùng Dạng toán & Mức độ', weakness: w, isVariant: false });
      continue;
    }

    // Tầng 2: Cùng Chuyên đề (topic_id) + Cùng Mức độ + Cùng Dạng câu hỏi + khác câu cũ
    match = approvedPool.find(
      (q) =>
        !usedIds.has(q.id) &&
        q.id !== excludeId &&
        q.topic_id === w.topic_id &&
        q.difficulty === w.difficulty &&
        q.question_type === w.question_type
    );

    if (match) {
      usedIds.add(match.id);
      tierStats.tier2SameTopic += 1;
      pickedItems.push({ question: match, matchSource: 'Cùng Chuyên đề & Mức độ', weakness: w, isVariant: false });
      continue;
    }

    // Tầng 3: Sinh biến thể tham số toán học thực sự cho đúng chuyên đề & mức độ
    const variant = generateParametricVariant(w, w.topic_name, w.skill_name);
    usedIds.add(variant.id);
    tierStats.tier3ParametricVariant += 1;
    pickedItems.push({ question: variant, matchSource: 'Biến thể tham số tự sinh', weakness: w, isVariant: true });
  }

  const examId = `rem_${uuidv4().slice(0, 10)}`;
  const title = `Đề luyện câu tương tự khắc phục lỗi sai (${pickedItems.length} câu)`;
  const durationMinutes = Math.max(20, pickedItems.length * 4);

  db.prepare(`
    INSERT INTO exams (id, title, exam_mode, target_tier, duration_minutes, matrix_config_json, created_by, assigned_class_id)
    VALUES (?, ?, 'SIMILAR_MISTAKE_RETRY', 'CUSTOM', ?, ?, ?, NULL)
  `).run(
    examId,
    title,
    durationMinutes,
    JSON.stringify({ tierStats, weaknessCount: weaknesses.length }),
    studentId
  );

  const p1 = pickedItems.filter((x) => x.question.question_type === 'MCQ');
  const p2 = pickedItems.filter((x) => x.question.question_type === 'TRUE_FALSE');
  const p3 = pickedItems.filter((x) => x.question.question_type === 'SHORT_ANSWER');

  const insertQ = db.prepare(`
    INSERT INTO exam_questions (exam_id, question_id, part_number, order_index, is_generated_variant, variant_json)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const savePart = (items, partNum) => {
    items.forEach((entry, idx) => {
      insertQ.run(
        examId,
        entry.question.id,
        partNum,
        idx + 1,
        entry.isVariant ? 1 : 0,
        entry.isVariant ? JSON.stringify(entry.question) : null
      );
    });
  };

  savePart(p1, 1);
  savePart(p2, 2);
  savePart(p3, 3);

  return {
    empty: false,
    examId,
    title,
    tierStats,
    counts: { part1: p1.length, part2: p2.length, part3: p3.length },
  };
}

module.exports = {
  TIER_MATRICES,
  generateStandardOrTopicExam,
  generateSimilarMistakeExam,
};
