const path = require('node:path');
const express = require('express');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');

const { db } = require('./src/db');
const { seedIfNeeded } = require('./src/seed');
const { gradeExamSubmission } = require('./src/grading');
const { TIER_MATRICES, generateStandardOrTopicExam, generateSimilarMistakeExam } = require('./src/examGenerator');
const {
  autoClassifyMathQuestion,
  hashContent,
  parseLatexExTest,
  parseVietnameseMathText,
  parseWordDocx,
  parsePdfBuffer,
  fetchFromWebSource,
} = require('./src/parsers');

seedIfNeeded();

const app = express();
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
const JWT_SECRET = process.env.JWT_SECRET || 'toanthi-1246-local-dev-secret';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

app.use(express.json({ limit: '5mb' }));

// Phục vụ KaTeX và Chart.js nội bộ từ node_modules (không lệ thuộc CDN ngoài)
app.use('/vendor/katex', express.static(path.join(__dirname, 'node_modules/katex/dist')));
app.use('/vendor/chartjs', express.static(path.join(__dirname, 'node_modules/chart.js/dist')));
app.use(express.static(path.join(__dirname, 'public')));

// ================= AUTH MIDDLEWARE =================
function signToken(user) {
  return jwt.sign({ id: user.id, username: user.username, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
}

function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = db.prepare('SELECT id, username, full_name, role, target_tier FROM users WHERE id = ?').get(decoded.id);
    if (!user) return res.status(401).json({ error: 'Tài khoản không tồn tại.' });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Phiên đăng nhập hết hạn, vui lòng đăng nhập lại.' });
  }
}

function teacherOnly(req, res, next) {
  if (req.user.role !== 'TEACHER' && req.user.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Chức năng này chỉ dành cho Giáo viên.' });
  }
  next();
}

// ================= AUTH ROUTES =================
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Vui lòng nhập tên đăng nhập và mật khẩu.' });
  }
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(String(username).trim().toLowerCase());
  if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
    return res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu.' });
  }
  const token = signToken(user);
  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
      target_tier: user.target_tier,
    },
  });
});

app.get('/api/auth/me', authRequired, (req, res) => {
  res.json({ user: req.user });
});

app.patch('/api/auth/target-tier', authRequired, (req, res) => {
  const { target_tier } = req.body || {};
  if (!['5+', '7+', '9+'].includes(target_tier)) {
    return res.status(400).json({ error: 'Mức mục tiêu phải là 5+, 7+ hoặc 9+.' });
  }
  db.prepare('UPDATE users SET target_tier = ? WHERE id = ?').run(target_tier, req.user.id);
  res.json({ ok: true, target_tier });
});

// ================= METADATA (TOPICS, SKILLS, WEB SOURCES, MATRICES) =================
app.get('/api/meta', (req, res) => {
  const topics = db.prepare('SELECT * FROM topics ORDER BY display_order ASC').all();
  const skillTags = db.prepare('SELECT * FROM skill_tags ORDER BY id ASC').all();
  const webSources = db.prepare('SELECT * FROM web_sources ORDER BY id ASC').all();
  const counts = db.prepare(`
    SELECT
      SUM(CASE WHEN status = 'APPROVED' THEN 1 ELSE 0 END) AS approved,
      SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN status = 'APPROVED' AND question_type = 'MCQ' THEN 1 ELSE 0 END) AS mcq,
      SUM(CASE WHEN status = 'APPROVED' AND question_type = 'TRUE_FALSE' THEN 1 ELSE 0 END) AS tf,
      SUM(CASE WHEN status = 'APPROVED' AND question_type = 'SHORT_ANSWER' THEN 1 ELSE 0 END) AS sa
    FROM questions
  `).get();

  res.json({ topics, skillTags, webSources, tierMatrices: TIER_MATRICES, bankStats: counts });
});

// ================= TEACHER: CLASSES & STUDENT ACCOUNT PROVISIONING =================
app.get('/api/teacher/classes', authRequired, teacherOnly, (req, res) => {
  const classes = db.prepare(`
    SELECT c.*,
      (SELECT COUNT(*) FROM class_enrollments ce WHERE ce.class_id = c.id) AS student_count
    FROM classes c
    WHERE c.teacher_id = ?
    ORDER BY c.created_at DESC
  `).all(req.user.id);
  res.json({ classes });
});

app.post('/api/teacher/classes', authRequired, teacherOnly, (req, res) => {
  const { name, academic_year } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ error: 'Vui lòng nhập tên lớp.' });
  const id = `cls_${uuidv4().slice(0, 8)}`;
  const joinCode = `TOAN${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
  db.prepare('INSERT INTO classes (id, name, academic_year, teacher_id, join_code) VALUES (?, ?, ?, ?, ?)').run(
    id, String(name).trim(), academic_year || '2026-2027', req.user.id, joinCode
  );
  res.status(201).json({ id, name: String(name).trim(), join_code: joinCode });
});

app.get('/api/teacher/students', authRequired, teacherOnly, (req, res) => {
  const students = db.prepare(`
    SELECT u.id, u.username, u.full_name, u.plain_hint, u.target_tier, u.created_at,
      GROUP_CONCAT(DISTINCT c.name) AS class_names,
      (SELECT COUNT(*) FROM exam_attempts ea WHERE ea.student_id = u.id) AS attempt_count,
      (SELECT ROUND(AVG(ea.total_score), 2) FROM exam_attempts ea WHERE ea.student_id = u.id) AS avg_score,
      (SELECT ROUND(MAX(ea.total_score), 2) FROM exam_attempts ea WHERE ea.student_id = u.id) AS best_score,
      (SELECT COUNT(*) FROM student_skill_weakness w WHERE w.student_id = u.id AND w.status = 'ACTIVE') AS active_weaknesses,
      (SELECT COUNT(*) FROM student_skill_weakness w WHERE w.student_id = u.id AND w.status = 'MASTERED') AS mastered_weaknesses
    FROM users u
    LEFT JOIN class_enrollments ce ON ce.student_id = u.id
    LEFT JOIN classes c ON c.id = ce.class_id
    WHERE u.role = 'STUDENT'
    GROUP BY u.id
    ORDER BY u.created_at DESC
  `).all();
  res.json({ students });
});

function slugifyUsername(fullName) {
  const normalized = String(fullName || 'hocsinh')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .trim();
  const parts = normalized.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return `hs_${Math.floor(100 + Math.random() * 900)}`;
  const last = parts[parts.length - 1];
  const initials = parts.slice(0, -1).map((p) => p[0]).join('');
  return `hs_${last}${initials}`.slice(0, 18);
}

function createStudentAccount({ fullName, username, password, targetTier, classId, teacherId }) {
  const baseUser = (username ? String(username).trim().toLowerCase() : slugifyUsername(fullName)).replace(/[^a-z0-9_]/g, '');
  let finalUsername = baseUser || `hs_${Math.floor(1000 + Math.random() * 9000)}`;
  let suffix = 1;
  while (db.prepare('SELECT 1 FROM users WHERE username = ?').get(finalUsername)) {
    finalUsername = `${baseUser}${suffix}`;
    suffix += 1;
  }
  const rawPass = password && String(password).trim() ? String(password).trim() : `Toan@${Math.floor(100 + Math.random() * 900)}`;
  const hash = bcrypt.hashSync(rawPass, 8);
  const id = `u_stu_${uuidv4().slice(0, 8)}`;

  db.prepare(`
    INSERT INTO users (id, username, password_hash, plain_hint, full_name, role, target_tier, created_by)
    VALUES (?, ?, ?, ?, ?, 'STUDENT', ?, ?)
  `).run(id, finalUsername, hash, rawPass, String(fullName).trim(), ['5+', '7+', '9+'].includes(targetTier) ? targetTier : '7+', teacherId);

  if (classId) {
    db.prepare('INSERT OR IGNORE INTO class_enrollments (class_id, student_id) VALUES (?, ?)').run(classId, id);
  }
  return { id, full_name: String(fullName).trim(), username: finalUsername, password: rawPass, target_tier: targetTier || '7+' };
}

app.post('/api/teacher/students', authRequired, teacherOnly, (req, res) => {
  const { full_name, username, password, target_tier, class_id } = req.body || {};
  if (!full_name || !String(full_name).trim()) {
    return res.status(400).json({ error: 'Vui lòng nhập họ tên học sinh.' });
  }
  const created = createStudentAccount({
    fullName: full_name,
    username,
    password,
    targetTier: target_tier,
    classId: class_id || 'cls_12a1',
    teacherId: req.user.id,
  });
  res.status(201).json({ student: created });
});

app.post('/api/teacher/students/bulk', authRequired, teacherOnly, (req, res) => {
  const { lines, class_id, default_tier } = req.body || {};
  const rawLines = String(lines || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (rawLines.length === 0) {
    return res.status(400).json({ error: 'Danh sách học sinh đang trống.' });
  }
  const createdList = [];
  for (const line of rawLines.slice(0, 100)) {
    const cols = line.split(/[,;\t]+/).map((c) => c.trim());
    const fullName = cols[0];
    if (!fullName) continue;
    const tier = ['5+', '7+', '9+'].includes(cols[1]) ? cols[1] : (default_tier || '7+');
    const customPass = cols[2] || '';
    createdList.push(createStudentAccount({
      fullName,
      password: customPass,
      targetTier: tier,
      classId: class_id || 'cls_12a1',
      teacherId: req.user.id,
    }));
  }
  res.status(201).json({ created: createdList });
});

app.post('/api/teacher/students/:id/reset-password', authRequired, teacherOnly, (req, res) => {
  const newPass = req.body?.password ? String(req.body.password).trim() : `Toan@${Math.floor(100 + Math.random() * 900)}`;
  const hash = bcrypt.hashSync(newPass, 8);
  const info = db.prepare(`UPDATE users SET password_hash = ?, plain_hint = ? WHERE id = ? AND role = 'STUDENT'`).run(hash, newPass, req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Không tìm thấy học sinh.' });
  res.json({ ok: true, new_password: newPass });
});

// ================= TEACHER ANALYTICS & STUDENT PROGRESS DETAIL =================
function buildStudentProgressData(studentId) {
  const student = db.prepare('SELECT id, username, full_name, target_tier FROM users WHERE id = ?').get(studentId);
  if (!student) return null;

  const attempts = db.prepare(`
    SELECT ea.*, e.title AS exam_title, e.exam_mode, e.target_tier AS exam_tier
    FROM exam_attempts ea
    JOIN exams e ON e.id = ea.exam_id
    WHERE ea.student_id = ?
    ORDER BY ea.submitted_at ASC
  `).all(studentId);

  const topicStats = db.prepare(`
    SELECT t.id AS topic_id, t.short_name, t.name,
      COUNT(aa.id) AS total_answered,
      SUM(aa.earned_score) AS earned_sum,
      SUM(aa.max_score) AS max_sum
    FROM attempt_answers aa
    JOIN exam_attempts ea ON ea.id = aa.attempt_id
    LEFT JOIN questions q ON q.id = aa.question_id
    LEFT JOIN topics t ON t.id = q.topic_id
    WHERE ea.student_id = ? AND t.id IS NOT NULL
    GROUP BY t.id
    ORDER BY t.display_order ASC
  `).all(studentId);

  const weaknesses = db.prepare(`
    SELECT w.*, t.short_name AS topic_short, t.name AS topic_name, s.name AS skill_name
    FROM student_skill_weakness w
    JOIN topics t ON t.id = w.topic_id
    JOIN skill_tags s ON s.id = w.skill_tag_id
    WHERE w.student_id = ?
    ORDER BY CASE WHEN w.status = 'ACTIVE' THEN 0 ELSE 1 END, w.wrong_count DESC, w.last_practiced_at DESC
  `).all(studentId);

  const summary = attempts.reduce(
    (acc, a) => {
      acc.totalAttempts += 1;
      acc.scoreSum += a.total_score;
      acc.p1Sum += a.score_part1;
      acc.p2Sum += a.score_part2;
      acc.p3Sum += a.score_part3;
      if (a.total_score > acc.bestScore) acc.bestScore = a.total_score;
      return acc;
    },
    { totalAttempts: 0, scoreSum: 0, p1Sum: 0, p2Sum: 0, p3Sum: 0, bestScore: 0 }
  );

  const avgScore = summary.totalAttempts ? Number((summary.scoreSum / summary.totalAttempts).toFixed(2)) : 0;
  const avgP1 = summary.totalAttempts ? Number((summary.p1Sum / summary.totalAttempts).toFixed(2)) : 0;
  const avgP2 = summary.totalAttempts ? Number((summary.p2Sum / summary.totalAttempts).toFixed(2)) : 0;
  const avgP3 = summary.totalAttempts ? Number((summary.p3Sum / summary.totalAttempts).toFixed(2)) : 0;

  return {
    student,
    summary: {
      totalAttempts: summary.totalAttempts,
      avgScore,
      bestScore: Number(summary.bestScore.toFixed(2)),
      avgPart1: avgP1,
      avgPart2: avgP2,
      avgPart3: avgP3,
      activeWeaknessCount: weaknesses.filter((w) => w.status === 'ACTIVE').length,
      masteredWeaknessCount: weaknesses.filter((w) => w.status === 'MASTERED').length,
    },
    attempts: [...attempts].reverse(),
    scoreTrend: attempts.map((a) => ({
      date: a.submitted_at.slice(0, 10),
      title: a.exam_title,
      score: a.total_score,
      p1: a.score_part1,
      p2: a.score_part2,
      p3: a.score_part3,
    })),
    topicMastery: topicStats.map((t) => ({
      topic_id: t.topic_id,
      short_name: t.short_name,
      name: t.name,
      total_answered: t.total_answered,
      mastery_pct: t.max_sum > 0 ? Math.round((t.earned_sum / t.max_sum) * 100) : 0,
    })),
    weaknesses,
  };
}

app.get('/api/student/dashboard', authRequired, (req, res) => {
  const data = buildStudentProgressData(req.user.id);
  const assignedExams = db.prepare(`
    SELECT e.*, u.full_name AS creator_name,
      (SELECT COUNT(*) FROM exam_attempts ea WHERE ea.exam_id = e.id AND ea.student_id = ?) AS my_attempts,
      (SELECT MAX(ea.total_score) FROM exam_attempts ea WHERE ea.exam_id = e.id AND ea.student_id = ?) AS my_best
    FROM exams e
    JOIN users u ON u.id = e.created_by
    WHERE e.assigned_class_id IN (SELECT class_id FROM class_enrollments WHERE student_id = ?)
       OR e.created_by = ?
    ORDER BY e.created_at DESC
    LIMIT 25
  `).all(req.user.id, req.user.id, req.user.id, req.user.id);

  res.json({ ...data, exams: assignedExams });
});

app.get('/api/teacher/students/:id/progress', authRequired, teacherOnly, (req, res) => {
  const data = buildStudentProgressData(req.params.id);
  if (!data) return res.status(404).json({ error: 'Không tìm thấy học sinh.' });
  res.json(data);
});

app.get('/api/teacher/analytics', authRequired, teacherOnly, (req, res) => {
  const overview = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM users WHERE role = 'STUDENT') AS total_students,
      (SELECT COUNT(*) FROM exam_attempts) AS total_attempts,
      (SELECT ROUND(AVG(total_score), 2) FROM exam_attempts) AS class_avg_score,
      (SELECT COUNT(*) FROM questions WHERE status = 'APPROVED') AS approved_questions,
      (SELECT COUNT(*) FROM questions WHERE status = 'PENDING') AS pending_questions
  `).get();

  const scoreBands = db.prepare(`
    SELECT
      SUM(CASE WHEN total_score < 5 THEN 1 ELSE 0 END) AS below_5,
      SUM(CASE WHEN total_score >= 5 AND total_score < 7 THEN 1 ELSE 0 END) AS tier_5_7,
      SUM(CASE WHEN total_score >= 7 AND total_score < 9 THEN 1 ELSE 0 END) AS tier_7_9,
      SUM(CASE WHEN total_score >= 9 THEN 1 ELSE 0 END) AS tier_9_plus
    FROM exam_attempts
  `).get();

  const topWeakSkills = db.prepare(`
    SELECT t.short_name AS topic_short, s.name AS skill_name, w.difficulty,
      COUNT(DISTINCT w.student_id) AS student_count,
      SUM(w.wrong_count) AS total_wrongs
    FROM student_skill_weakness w
    JOIN topics t ON t.id = w.topic_id
    JOIN skill_tags s ON s.id = w.skill_tag_id
    WHERE w.status = 'ACTIVE'
    GROUP BY w.topic_id, w.skill_tag_id, w.difficulty
    ORDER BY total_wrongs DESC
    LIMIT 8
  `).all();

  res.json({ overview, scoreBands, topWeakSkills });
});

// ================= QUESTION BANK & MULTI-FORMAT INGESTION =================
app.get('/api/questions', authRequired, teacherOnly, (req, res) => {
  const { status = 'APPROVED', topic_id, question_type, difficulty, search } = req.query;
  const clauses = [];
  const params = [];

  if (status && status !== 'ALL') { clauses.push('q.status = ?'); params.push(status); }
  if (topic_id) { clauses.push('q.topic_id = ?'); params.push(topic_id); }
  if (question_type) { clauses.push('q.question_type = ?'); params.push(question_type); }
  if (difficulty) { clauses.push('q.difficulty = ?'); params.push(difficulty); }
  if (search) { clauses.push('q.content_latex LIKE ?'); params.push(`%${search}%`); }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db.prepare(`
    SELECT q.*, t.short_name AS topic_short, t.name AS topic_name, s.name AS skill_name
    FROM questions q
    JOIN topics t ON t.id = q.topic_id
    JOIN skill_tags s ON s.id = q.skill_tag_id
    ${where}
    ORDER BY q.created_at DESC
    LIMIT 200
  `).all(...params);

  res.json({
    questions: rows.map((r) => ({ ...r, payload: JSON.parse(r.payload_json) })),
  });
});

app.post('/api/questions', authRequired, teacherOnly, (req, res) => {
  const { topic_id, skill_tag_id, question_type, difficulty, content_latex, payload, explanation_latex } = req.body || {};
  if (!topic_id || !skill_tag_id || !question_type || !difficulty || !content_latex || !payload) {
    return res.status(400).json({ error: 'Vui lòng điền đầy đủ nội dung, chuyên đề, dạng toán, mức độ và đáp án.' });
  }
  const id = `q_${uuidv4().slice(0, 10)}`;
  db.prepare(`
    INSERT INTO questions (id, topic_id, skill_tag_id, question_type, difficulty, content_latex, payload_json, explanation_latex, source_type, status, content_hash, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'TEACHER', 'APPROVED', ?, ?)
  `).run(
    id, topic_id, skill_tag_id, question_type, difficulty,
    content_latex.trim(), JSON.stringify(payload), (explanation_latex || '').trim(),
    hashContent(content_latex), req.user.id
  );
  res.status(201).json({ id });
});

app.patch('/api/questions/:id', authRequired, teacherOnly, (req, res) => {
  const existing = db.prepare('SELECT * FROM questions WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Không tìm thấy câu hỏi.' });

  const { status, topic_id, skill_tag_id, difficulty, content_latex, explanation_latex, payload } = req.body || {};
  db.prepare(`
    UPDATE questions
    SET status = ?, topic_id = ?, skill_tag_id = ?, difficulty = ?, content_latex = ?, explanation_latex = ?, payload_json = ?
    WHERE id = ?
  `).run(
    status || existing.status,
    topic_id || existing.topic_id,
    skill_tag_id || existing.skill_tag_id,
    difficulty || existing.difficulty,
    content_latex !== undefined ? content_latex : existing.content_latex,
    explanation_latex !== undefined ? explanation_latex : existing.explanation_latex,
    payload ? JSON.stringify(payload) : existing.payload_json,
    req.params.id
  );
  res.json({ ok: true });
});

app.delete('/api/questions/:id', authRequired, teacherOnly, (req, res) => {
  db.prepare('DELETE FROM questions WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

function insertIngestedQuestions(parsedList, { sourceType, sourceLabel, inputType, defaultStatus, teacherId }) {
  const insQ = db.prepare(`
    INSERT INTO questions (id, topic_id, skill_tag_id, question_type, difficulty, content_latex, payload_json, explanation_latex, source_type, source_url, content_hash, status, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  let inserted = 0;
  let skippedDup = 0;

  for (const q of parsedList) {
    const h = q.content_hash || hashContent(q.content_latex);
    const dup = db.prepare('SELECT 1 FROM questions WHERE content_hash = ?').get(h);
    if (dup) {
      skippedDup += 1;
      continue;
    }
    const id = `q_${uuidv4().slice(0, 10)}`;
    const payloadStr = typeof q.payload_json === 'string' ? q.payload_json : JSON.stringify(q.payload_json);
    insQ.run(
      id,
      q.topic_id || 't12_hamso',
      q.skill_tag_id || 'sk_don_dieu',
      q.question_type || 'MCQ',
      q.difficulty || 'TH',
      q.content_latex,
      payloadStr,
      q.explanation_latex || '',
      sourceType,
      q.source_url || '',
      h,
      defaultStatus,
      teacherId
    );
    inserted += 1;
  }

  db.prepare(`
    INSERT INTO ingestion_jobs (id, input_type, source_label, uploaded_by, status, extracted_count, notes)
    VALUES (?, ?, ?, ?, 'DONE', ?, ?)
  `).run(
    `job_${uuidv4().slice(0, 8)}`,
    inputType,
    sourceLabel,
    teacherId,
    inserted,
    `Thêm mới ${inserted} câu${skippedDup > 0 ? `, bỏ qua ${skippedDup} câu trùng lặp` : ''}.`
  );

  return { inserted, skippedDup };
}

// Upload Word (.docx), LaTeX (.tex ex_test), PDF (.pdf) hoặc file text đề thi
app.post('/api/ingest/upload', authRequired, teacherOnly, upload.single('file'), async (req, res) => {
  try {
    const file = req.file;
    const rawPaste = req.body?.raw_text || '';
    const formatHint = (req.body?.format || '').toUpperCase();
    const autoApprove = req.body?.auto_approve === 'true';

    let questions = [];
    let inputType = 'LATEX';
    let sourceLabel = 'Dán nội dung trực tiếp';

    if (file) {
      const ext = path.extname(file.originalname).toLowerCase();
      sourceLabel = file.originalname;
      if (ext === '.tex') {
        inputType = 'LATEX';
        questions = parseLatexExTest(file.buffer.toString('utf8'));
      } else if (ext === '.docx') {
        inputType = 'WORD';
        const parsed = await parseWordDocx(file.buffer);
        questions = parsed.questions;
      } else if (ext === '.pdf') {
        inputType = 'PDF';
        const parsed = await parsePdfBuffer(file.buffer);
        questions = parsed.questions;
      } else {
        inputType = 'WORD';
        const txt = file.buffer.toString('utf8');
        questions = txt.includes('\\begin{ex}') ? parseLatexExTest(txt) : parseVietnameseMathText(txt);
      }
    } else if (rawPaste.trim()) {
      inputType = formatHint === 'LATEX' || rawPaste.includes('\\begin{ex}') ? 'LATEX' : 'WORD';
      questions = inputType === 'LATEX' ? parseLatexExTest(rawPaste) : parseVietnameseMathText(rawPaste);
    } else {
      return res.status(400).json({ error: 'Vui lòng chọn tệp (.docx, .tex, .pdf) hoặc dán nội dung câu hỏi.' });
    }

    if (questions.length === 0) {
      return res.status(400).json({
        error: 'Không nhận diện được câu hỏi chuẩn từ tệp. Hãy kiểm tra định dạng (Câu 1. / A. B. C. D. hoặc \\begin{ex}...\\end{ex}) hoặc tải tệp mẫu.',
      });
    }

    const result = insertIngestedQuestions(questions, {
      sourceType: `TEACHER_${inputType}`,
      sourceLabel,
      inputType,
      defaultStatus: autoApprove ? 'APPROVED' : 'PENDING',
      teacherId: req.user.id,
    });

    res.json({
      ok: true,
      inputType,
      sourceLabel,
      ...result,
      statusAssigned: autoApprove ? 'APPROVED' : 'PENDING',
    });
  } catch (err) {
    console.error('[Ingest Upload Error]', err);
    res.status(500).json({ error: `Lỗi xử lý tệp tải lên: ${err.message}` });
  }
});

// Tự động thu thập câu hỏi từ nguồn Web Toán THPT -> Hàng đợi kiểm duyệt (PENDING)
app.post('/api/ingest/web', authRequired, teacherOnly, async (req, res) => {
  try {
    const { source_id, custom_url } = req.body || {};
    const src = source_id ? db.prepare('SELECT * FROM web_sources WHERE id = ?').get(source_id) : null;
    const targetUrl = custom_url || src?.base_url || '';

    const fetched = await fetchFromWebSource({ sourceId: source_id, customUrl: targetUrl });
    if (fetched.questions.length === 0) {
      return res.status(400).json({ error: fetched.note || 'Không tìm thấy câu hỏi nào từ nguồn web đã chọn.' });
    }

    const result = insertIngestedQuestions(fetched.questions, {
      sourceType: 'WEB_CRAWLER',
      sourceLabel: src ? `${src.name} (${targetUrl})` : targetUrl,
      inputType: 'WEB',
      defaultStatus: 'PENDING',
      teacherId: req.user.id,
    });

    if (src) {
      db.prepare(`UPDATE web_sources SET last_fetched_at = datetime('now') WHERE id = ?`).run(src.id);
    }

    res.json({
      ok: true,
      modeUsed: fetched.modeUsed,
      note: fetched.note,
      ...result,
    });
  } catch (err) {
    console.error('[Ingest Web Error]', err);
    res.status(500).json({ error: `Lỗi thu thập web: ${err.message}` });
  }
});

app.get('/api/ingest/jobs', authRequired, teacherOnly, (req, res) => {
  const jobs = db.prepare('SELECT * FROM ingestion_jobs ORDER BY created_at DESC LIMIT 20').all();
  res.json({ jobs });
});

// Cung cấp file mẫu LaTeX ex_test và văn bản Word chuẩn để giáo viên tải thử ngay
app.get('/api/templates/:type', (req, res) => {
  if (req.params.type === 'latex') {
    const sampleTex = `% Mau file LaTeX goi ex_test chuan cau truc 12-4-6 Toan THPT
\\begin{ex}
Cho hàm số $y = x^3 - 3x + 2$. Số điểm cực trị của hàm số đã cho là:
\\choice
{\\True $2$}
{$3$}
{$1$}
{$0$}
\\loigiai{Ta có $y' = 3x^2 - 3 = 0 \\Leftrightarrow x = \\pm 1$. Vậy hàm số có $2$ điểm cực trị.}
\\end{ex}

\\begin{ex}
Trong không gian $Oxyz$, cho mặt cầu $(S): (x-2)^2 + (y+1)^2 + z^2 = 9$. Xét tính đúng sai của các mệnh đề sau:
\\choiceTF
{\\True Tâm của mặt cầu $(S)$ là $I(2; -1; 0)$.}
{\\True Bán kính của mặt cầu $(S)$ bằng $3$.}
{Gốc tọa độ $O(0;0;0)$ nằm ngoài mặt cầu $(S)$.}
{\\True Điểm $M(2; 2; 0)$ nằm trên mặt cầu $(S)$.}
\\loigiai{Ta có $OI = \\sqrt{5} < 3$ nên $O$ nằm trong mặt cầu; $IM = 3$ nên $M \\in (S)$.}
\\end{ex}

\\begin{ex}
Tính giá trị tích phân $I = \\int_0^3 (2x + 1)\\,\\mathrm{d}x$.
\\shortans{12}
\\loigiai{$I = \\left.(x^2 + x)\\right|_0^3 = 9 + 3 = 12$.}
\\end{ex}
`;
    res.setHeader('Content-Disposition', 'attachment; filename="mau_de_toan_ex_test.tex"');
    res.type('text/plain; charset=utf-8').send(sampleTex);
    return;
  }

  const sampleText = `PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn
Câu 1. Đạo hàm của hàm số $y = e^{2x}$ là:
A. $2e^{2x}$
B. $e^{2x}$
C. $2xe^{2x-1}$
D. $\\dfrac{1}{2}e^{2x}$
Đáp án: A
Lời giải: Áp dụng $(e^u)' = u' e^u$ ta có $y' = 2e^{2x}$.

PHẦN II. Câu trắc nghiệm đúng sai
Câu 2. Cho cấp số cộng $(u_n)$ có $u_1 = 5$ và công sai $d = 2$.
a) Số hạng thứ hai là $u_2 = 7$. (Đúng)
b) Số hạng tổng quát là $u_n = 2n + 3$. (Đúng)
c) Số hạng thứ mười là $u_{10} = 25$. (Sai)
d) Tổng $5$ số hạng đầu tiên là $S_5 = 45$. (Đúng)
Lời giải: $u_{10} = 5 + 9\\cdot 2 = 23$, $S_5 = \\dfrac{5(5+13)}{2} = 45$.

PHẦN III. Câu trắc nghiệm trả lời ngắn
Câu 3. Tính diện tích hình phẳng giới hạn bởi $y = 3x^2$, trục hoành và hai đường thẳng $x = 0, x = 2$.
Đáp án: 8
Lời giải: $S = \\int_0^2 3x^2\\,\\mathrm{d}x = \\left.x^3\\right|_0^2 = 8$.
`;
  res.setHeader('Content-Disposition', 'attachment; filename="mau_de_toan_1246.txt"');
  res.type('text/plain; charset=utf-8').send(sampleText);
});

// ================= EXAMS: GENERATE, FETCH, SUBMIT & REVIEW =================
app.get('/api/exams', authRequired, (req, res) => {
  const exams = db.prepare(`
    SELECT e.*, u.full_name AS creator_name, c.name AS class_name,
      (SELECT COUNT(*) FROM exam_questions eq WHERE eq.exam_id = e.id) AS question_count,
      (SELECT COUNT(*) FROM exam_attempts ea WHERE ea.exam_id = e.id) AS attempt_count
    FROM exams e
    JOIN users u ON u.id = e.created_by
    LEFT JOIN classes c ON c.id = e.assigned_class_id
    ORDER BY e.created_at DESC
    LIMIT 40
  `).all();
  res.json({ exams });
});

app.post('/api/exams/generate', authRequired, (req, res) => {
  const { exam_mode, target_tier, topic_ids, compact, title, assign_class_id } = req.body || {};

  if (exam_mode === 'SIMILAR_MISTAKE_RETRY') {
    const result = generateSimilarMistakeExam({ studentId: req.user.id, maxQuestions: 10 });
    if (result.empty) return res.status(400).json({ error: result.message });
    return res.status(201).json(result);
  }

  const result = generateStandardOrTopicExam({
    title,
    examMode: exam_mode === 'TOPIC_PRACTICE' ? 'TOPIC_PRACTICE' : 'MOCK_GRAD',
    targetTier: ['5+', '7+', '9+'].includes(target_tier) ? target_tier : '7+',
    topicIds: Array.isArray(topic_ids) ? topic_ids : [],
    compact: Boolean(compact),
    createdBy: req.user.id,
    studentId: req.user.role === 'STUDENT' ? req.user.id : null,
    assignedClassId: req.user.role === 'TEACHER' ? (assign_class_id || null) : null,
  });

  res.status(201).json(result);
});

function loadExamItems(examId) {
  const rows = db.prepare(`
    SELECT eq.part_number, eq.order_index, eq.question_id, eq.is_generated_variant, eq.variant_json,
           q.topic_id, q.skill_tag_id, q.question_type, q.difficulty, q.content_latex, q.payload_json, q.explanation_latex,
           t.short_name AS topic_short, s.name AS skill_name
    FROM exam_questions eq
    LEFT JOIN questions q ON q.id = eq.question_id
    LEFT JOIN topics t ON t.id = q.topic_id
    LEFT JOIN skill_tags s ON s.id = q.skill_tag_id
    WHERE eq.exam_id = ?
    ORDER BY eq.part_number ASC, eq.order_index ASC
  `).all(examId);

  return rows.map((r) => {
    if (r.is_generated_variant && r.variant_json) {
      const v = JSON.parse(r.variant_json);
      const t = db.prepare('SELECT short_name FROM topics WHERE id = ?').get(v.topic_id);
      const s = db.prepare('SELECT name FROM skill_tags WHERE id = ?').get(v.skill_tag_id);
      return {
        ...v,
        question_id: r.question_id,
        part_number: r.part_number,
        order_index: r.order_index,
        is_generated_variant: 1,
        topic_short: t?.short_name || 'Toán THPT',
        skill_name: s?.name || 'Biến thể tương tự',
      };
    }
    return r;
  });
}

app.get('/api/exams/:id', authRequired, (req, res) => {
  const exam = db.prepare('SELECT * FROM exams WHERE id = ?').get(req.params.id);
  if (!exam) return res.status(404).json({ error: 'Không tìm thấy đề thi.' });

  const includeAnswers = req.user.role === 'TEACHER' || req.query.preview === 'true';
  const items = loadExamItems(exam.id).map((item) => {
    const payload = typeof item.payload_json === 'string' ? JSON.parse(item.payload_json) : item.payload_json;
    let safePayload = payload;
    if (!includeAnswers) {
      if (item.question_type === 'MCQ') {
        safePayload = { options: payload.options };
      } else if (item.question_type === 'TRUE_FALSE') {
        safePayload = { statements: payload.statements.map((st) => ({ key: st.key, text: st.text })) };
      } else {
        safePayload = { maxChars: 4 };
      }
    }
    return {
      question_id: item.question_id,
      part_number: item.part_number,
      order_index: item.order_index,
      topic_id: item.topic_id,
      topic_short: item.topic_short,
      skill_name: item.skill_name,
      question_type: item.question_type,
      difficulty: item.difficulty,
      content_latex: item.content_latex,
      is_generated_variant: Boolean(item.is_generated_variant),
      payload: safePayload,
      explanation_latex: includeAnswers ? item.explanation_latex : undefined,
    };
  });

  res.json({
    exam: { ...exam, matrix_config: JSON.parse(exam.matrix_config_json) },
    items,
  });
});

app.post('/api/exams/:id/submit', authRequired, (req, res) => {
  const exam = db.prepare('SELECT * FROM exams WHERE id = ?').get(req.params.id);
  if (!exam) return res.status(404).json({ error: 'Không tìm thấy đề thi.' });

  const { answers = {}, duration_seconds = 0 } = req.body || {};
  const examItems = loadExamItems(exam.id);
  const graded = gradeExamSubmission(examItems, answers);

  const attemptId = `att_${uuidv4().slice(0, 10)}`;
  const nowIso = new Date().toISOString();
  const startedIso = new Date(Date.now() - Number(duration_seconds || 0) * 1000).toISOString();

  db.prepare(`
    INSERT INTO exam_attempts (
      id, exam_id, student_id, score_part1, score_part2, score_part3, total_score,
      correct_part1, total_part1, correct_part2_items, total_part2_items, correct_part3, total_part3,
      duration_seconds, started_at, submitted_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    attemptId, exam.id, req.user.id,
    graded.scorePart1, graded.scorePart2, graded.scorePart3, graded.totalScore,
    graded.correctPart1, graded.totalPart1, graded.correctPart2Items, graded.totalPart2Items,
    graded.correctPart3, graded.totalPart3, Number(duration_seconds || 0), startedIso, nowIso
  );

  const insAA = db.prepare(`
    INSERT INTO attempt_answers (id, attempt_id, question_id, part_number, student_answer_json, earned_score, max_score, is_fully_correct, detail_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const newlyMastered = [];
  const newlyWeak = [];

  for (const a of graded.gradedAnswers) {
    insAA.run(
      `aa_${uuidv4().slice(0, 10)}`, attemptId, a.question_id, a.part_number,
      JSON.stringify(a.student_answer), a.earnedScore, a.maxScore, a.isFullyCorrect ? 1 : 0, JSON.stringify(a.detail)
    );

    if (!a.topic_id || !a.skill_tag_id) continue;

    const existingW = db.prepare(`
      SELECT * FROM student_skill_weakness
      WHERE student_id = ? AND topic_id = ? AND skill_tag_id = ? AND question_type = ? AND difficulty = ?
    `).get(req.user.id, a.topic_id, a.skill_tag_id, a.question_type, a.difficulty);

    if (!a.isFullyCorrect) {
      if (existingW) {
        db.prepare(`
          UPDATE student_skill_weakness
          SET wrong_count = wrong_count + 1, consecutive_correct = 0, status = 'ACTIVE',
              last_question_id = ?, last_wrong_at = ?, last_practiced_at = ?
          WHERE id = ?
        `).run(a.question_id, nowIso, nowIso, existingW.id);
      } else {
        db.prepare(`
          INSERT INTO student_skill_weakness (id, student_id, topic_id, skill_tag_id, question_type, difficulty, wrong_count, consecutive_correct, status, last_question_id, last_wrong_at, last_practiced_at)
          VALUES (?, ?, ?, ?, ?, ?, 1, 0, 'ACTIVE', ?, ?, ?)
        `).run(`wk_${uuidv4().slice(0, 8)}`, req.user.id, a.topic_id, a.skill_tag_id, a.question_type, a.difficulty, a.question_id, nowIso, nowIso);
      }
      newlyWeak.push({ topic_id: a.topic_id, skill_tag_id: a.skill_tag_id, difficulty: a.difficulty });
    } else if (existingW && existingW.status === 'ACTIVE') {
      // Làm đúng câu tương tự thuộc điểm yếu đang ACTIVE -> tăng consecutive_correct; đạt 2 -> MASTERED
      const nextConsec = existingW.consecutive_correct + 1;
      const nextStatus = nextConsec >= 2 ? 'MASTERED' : 'ACTIVE';
      db.prepare(`
        UPDATE student_skill_weakness
        SET consecutive_correct = ?, status = ?, last_practiced_at = ?
        WHERE id = ?
      `).run(nextConsec, nextStatus, nowIso, existingW.id);
      if (nextStatus === 'MASTERED') {
        newlyMastered.push({ topic_id: a.topic_id, skill_tag_id: a.skill_tag_id, difficulty: a.difficulty });
      }
    }
  }

  res.json({
    attemptId,
    summary: {
      scorePart1: graded.scorePart1,
      scorePart2: graded.scorePart2,
      scorePart3: graded.scorePart3,
      totalScore: graded.totalScore,
      correctPart1: graded.correctPart1,
      totalPart1: graded.totalPart1,
      correctPart2Items: graded.correctPart2Items,
      totalPart2Items: graded.totalPart2Items,
      correctPart3: graded.correctPart3,
      totalPart3: graded.totalPart3,
    },
    newlyMasteredCount: newlyMastered.length,
    newlyWeakCount: newlyWeak.length,
  });
});

app.get('/api/attempts/:id', authRequired, (req, res) => {
  const attempt = db.prepare(`
    SELECT ea.*, e.title AS exam_title, e.exam_mode, e.target_tier, u.full_name AS student_name
    FROM exam_attempts ea
    JOIN exams e ON e.id = ea.exam_id
    JOIN users u ON u.id = ea.student_id
    WHERE ea.id = ?
  `).get(req.params.id);

  if (!attempt) return res.status(404).json({ error: 'Không tìm thấy bài làm.' });
  if (req.user.role === 'STUDENT' && attempt.student_id !== req.user.id) {
    return res.status(403).json({ error: 'Bạn không có quyền xem bài làm này.' });
  }

  const examItems = loadExamItems(attempt.exam_id);
  const itemMap = new Map(examItems.map((i) => [i.question_id, i]));
  const answers = db.prepare('SELECT * FROM attempt_answers WHERE attempt_id = ? ORDER BY part_number, rowid').all(attempt.id);

  const detailed = answers.map((a) => {
    const q = itemMap.get(a.question_id);
    const payload = q ? (typeof q.payload_json === 'string' ? JSON.parse(q.payload_json) : q.payload_json) : {};
    return {
      ...a,
      student_answer: a.student_answer_json ? JSON.parse(a.student_answer_json) : null,
      detail: a.detail_json ? JSON.parse(a.detail_json) : {},
      question: q
        ? {
            order_index: q.order_index,
            topic_short: q.topic_short,
            skill_name: q.skill_name,
            question_type: q.question_type,
            difficulty: q.difficulty,
            content_latex: q.content_latex,
            explanation_latex: q.explanation_latex,
            is_generated_variant: Boolean(q.is_generated_variant),
            payload,
          }
        : null,
    };
  });

  res.json({ attempt, answers: detailed });
});

app.listen(PORT, HOST, () => {
  console.log(`ToanThi 12-4-6 dang chay tai http://localhost:${PORT}`);
});
