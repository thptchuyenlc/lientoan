/**
 * Bộ chấm điểm chuẩn Bộ Giáo dục & Đào tạo (Cấu trúc 12-4-6 môn Toán THPT)
 * - Phần I (12 câu MCQ): 0.25 điểm / câu (Tối đa 3.0 điểm)
 * - Phần II (4 câu Đúng/Sai, mỗi câu 4 ý a,b,c,d):
 *     1 ý đúng -> 0.10 điểm
 *     2 ý đúng -> 0.25 điểm
 *     3 ý đúng -> 0.50 điểm
 *     4 ý đúng -> 1.00 điểm
 *     (Tối đa 4.0 điểm)
 * - Phần III (6 câu Trả lời ngắn): 0.50 điểm / câu (Tối đa 3.0 điểm)
 */

const MOET_TF_SCORE_TABLE = {
  0: 0,
  1: 0.1,
  2: 0.25,
  3: 0.5,
  4: 1.0,
};

function round2(val) {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

/**
 * Chuẩn hóa đáp án Trả lời ngắn môn Toán:
 * - Chấp nhận cả dấu phẩy "," (chuẩn Việt Nam) lẫn dấu chấm "."
 * - Loại bỏ khoảng trắng thừa, dấu "+" đầu
 * - So sánh giá trị số học (cho phép sai số làm tròn nếu cấu hình, mặc định 1e-6)
 */
function normalizeShortAnswer(raw) {
  if (raw === null || raw === undefined) return null;
  const cleaned = String(raw).trim().replace(/\s+/g, '').replace(/,/g, '.').replace(/^\+/, '');
  if (!cleaned) return null;

  // Hỗ trợ phân số đơn giản dạng "a/b"
  if (/^-?\d+(\.\d+)?\/-?\d+(\.\d+)?$/.test(cleaned)) {
    const [num, den] = cleaned.split('/').map(Number);
    if (den !== 0 && Number.isFinite(num) && Number.isFinite(den)) {
      return num / den;
    }
    return null;
  }

  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function gradeMcq(questionPayload, studentAnswer) {
  const correctKey = String(questionPayload.correct || '').trim().toUpperCase();
  const chosen = studentAnswer ? String(studentAnswer).trim().toUpperCase() : '';
  const isCorrect = Boolean(chosen) && chosen === correctKey;
  return {
    earnedScore: isCorrect ? 0.25 : 0,
    maxScore: 0.25,
    isFullyCorrect: isCorrect,
    detail: { chosen, correctKey },
  };
}

function gradeTrueFalse(questionPayload, studentAnswer) {
  // studentAnswer: { a: true|false|null, b: ..., c: ..., d: ... }
  const ans = studentAnswer && typeof studentAnswer === 'object' ? studentAnswer : {};
  const statements = Array.isArray(questionPayload.statements) ? questionPayload.statements : [];
  let correctCount = 0;
  const perStatement = [];

  for (const st of statements) {
    const key = st.key; // 'a' | 'b' | 'c' | 'd'
    const expected = Boolean(st.isTrue);
    const chosenVal = ans[key];
    const hasAnswered = chosenVal === true || chosenVal === false;
    const matched = hasAnswered && chosenVal === expected;
    if (matched) correctCount += 1;
    perStatement.push({
      key,
      expected,
      chosen: hasAnswered ? chosenVal : null,
      matched,
      difficulty: st.difficulty || null,
    });
  }

  const earnedScore = MOET_TF_SCORE_TABLE[correctCount] ?? 0;
  return {
    earnedScore,
    maxScore: 1.0,
    isFullyCorrect: correctCount === 4,
    correctItemCount: correctCount,
    totalItemCount: statements.length || 4,
    detail: { correctCount, perStatement },
  };
}

function gradeShortAnswer(questionPayload, studentAnswer) {
  const expectedRaw = questionPayload.answer;
  const tolerance = typeof questionPayload.tolerance === 'number' ? questionPayload.tolerance : 0.001;
  const expectedNum = normalizeShortAnswer(expectedRaw);
  const studentNum = normalizeShortAnswer(studentAnswer);

  let isCorrect = false;
  if (expectedNum !== null && studentNum !== null) {
    isCorrect = Math.abs(expectedNum - studentNum) <= tolerance;
  } else if (expectedRaw !== undefined && studentAnswer !== undefined && studentAnswer !== null) {
    isCorrect = String(expectedRaw).trim().toLowerCase() === String(studentAnswer).trim().toLowerCase();
  }

  return {
    earnedScore: isCorrect ? 0.5 : 0,
    maxScore: 0.5,
    isFullyCorrect: isCorrect,
    detail: {
      rawInput: studentAnswer ?? '',
      normalizedInput: studentNum,
      expected: String(expectedRaw ?? ''),
    },
  };
}

function gradeExamSubmission(examItems, answersMap) {
  let scorePart1 = 0;
  let scorePart2 = 0;
  let scorePart3 = 0;
  let correctPart1 = 0;
  let totalPart1 = 0;
  let correctPart2Items = 0;
  let totalPart2Items = 0;
  let correctPart3 = 0;
  let totalPart3 = 0;

  const gradedAnswers = [];

  for (const item of examItems) {
    const payload = typeof item.payload_json === 'string'
      ? JSON.parse(item.payload_json)
      : item.payload_json;
    const studentAnswer = answersMap ? answersMap[item.question_id] : null;

    let result;
    if (item.question_type === 'MCQ' || item.part_number === 1) {
      totalPart1 += 1;
      result = gradeMcq(payload, studentAnswer);
      scorePart1 += result.earnedScore;
      if (result.isFullyCorrect) correctPart1 += 1;
    } else if (item.question_type === 'TRUE_FALSE' || item.part_number === 2) {
      result = gradeTrueFalse(payload, studentAnswer);
      scorePart2 += result.earnedScore;
      correctPart2Items += result.correctItemCount;
      totalPart2Items += result.totalItemCount;
    } else {
      totalPart3 += 1;
      result = gradeShortAnswer(payload, studentAnswer);
      scorePart3 += result.earnedScore;
      if (result.isFullyCorrect) correctPart3 += 1;
    }

    gradedAnswers.push({
      question_id: item.question_id,
      part_number: item.part_number,
      topic_id: item.topic_id,
      skill_tag_id: item.skill_tag_id,
      question_type: item.question_type,
      difficulty: item.difficulty,
      student_answer: studentAnswer ?? null,
      ...result,
    });
  }

  scorePart1 = round2(scorePart1);
  scorePart2 = round2(scorePart2);
  scorePart3 = round2(scorePart3);
  const totalScore = round2(scorePart1 + scorePart2 + scorePart3);

  return {
    scorePart1,
    scorePart2,
    scorePart3,
    totalScore,
    correctPart1,
    totalPart1,
    correctPart2Items,
    totalPart2Items,
    correctPart3,
    totalPart3,
    gradedAnswers,
  };
}

module.exports = {
  MOET_TF_SCORE_TABLE,
  normalizeShortAnswer,
  gradeMcq,
  gradeTrueFalse,
  gradeShortAnswer,
  gradeExamSubmission,
};
