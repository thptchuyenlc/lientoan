const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'toanthi.sqlite');
const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      plain_hint TEXT,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('TEACHER', 'STUDENT', 'ADMIN')),
      target_tier TEXT DEFAULT '7+',
      created_by TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS classes (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      academic_year TEXT DEFAULT '2026-2027',
      teacher_id TEXT NOT NULL,
      join_code TEXT UNIQUE NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (teacher_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS class_enrollments (
      class_id TEXT NOT NULL,
      student_id TEXT NOT NULL,
      enrolled_at TEXT DEFAULT (datetime('now')),
      PRIMARY KEY (class_id, student_id),
      FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE,
      FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS topics (
      id TEXT PRIMARY KEY,
      grade INTEGER NOT NULL CHECK(grade IN (10, 11, 12)),
      name TEXT NOT NULL,
      short_name TEXT NOT NULL,
      display_order INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS skill_tags (
      id TEXT PRIMARY KEY,
      topic_id TEXT NOT NULL,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS web_sources (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      base_url TEXT NOT NULL,
      adapter_type TEXT NOT NULL,
      description TEXT,
      is_active INTEGER DEFAULT 1,
      last_fetched_at TEXT
    );

    CREATE TABLE IF NOT EXISTS ingestion_jobs (
      id TEXT PRIMARY KEY,
      input_type TEXT NOT NULL CHECK(input_type IN ('WORD', 'LATEX', 'PDF', 'WEB', 'MANUAL')),
      source_label TEXT NOT NULL,
      uploaded_by TEXT,
      status TEXT NOT NULL DEFAULT 'DONE',
      extracted_count INTEGER DEFAULT 0,
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY,
      topic_id TEXT NOT NULL,
      skill_tag_id TEXT NOT NULL,
      question_type TEXT NOT NULL CHECK(question_type IN ('MCQ', 'TRUE_FALSE', 'SHORT_ANSWER')),
      difficulty TEXT NOT NULL CHECK(difficulty IN ('NB', 'TH', 'VD', 'VDC')),
      content_latex TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      explanation_latex TEXT DEFAULT '',
      source_type TEXT NOT NULL DEFAULT 'TEACHER',
      source_url TEXT DEFAULT '',
      content_hash TEXT,
      status TEXT NOT NULL DEFAULT 'APPROVED' CHECK(status IN ('PENDING', 'APPROVED', 'REJECTED')),
      created_by TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (topic_id) REFERENCES topics(id),
      FOREIGN KEY (skill_tag_id) REFERENCES skill_tags(id)
    );

    CREATE TABLE IF NOT EXISTS exams (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      exam_mode TEXT NOT NULL CHECK(exam_mode IN ('TOPIC_PRACTICE', 'MOCK_GRAD', 'SIMILAR_MISTAKE_RETRY')),
      target_tier TEXT NOT NULL DEFAULT '7+',
      duration_minutes INTEGER NOT NULL DEFAULT 90,
      matrix_config_json TEXT NOT NULL,
      created_by TEXT NOT NULL,
      assigned_class_id TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS exam_questions (
      exam_id TEXT NOT NULL,
      question_id TEXT NOT NULL,
      part_number INTEGER NOT NULL CHECK(part_number IN (1, 2, 3)),
      order_index INTEGER NOT NULL,
      is_generated_variant INTEGER DEFAULT 0,
      variant_json TEXT,
      PRIMARY KEY (exam_id, part_number, order_index),
      FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS exam_attempts (
      id TEXT PRIMARY KEY,
      exam_id TEXT NOT NULL,
      student_id TEXT NOT NULL,
      score_part1 REAL NOT NULL DEFAULT 0,
      score_part2 REAL NOT NULL DEFAULT 0,
      score_part3 REAL NOT NULL DEFAULT 0,
      total_score REAL NOT NULL DEFAULT 0,
      correct_part1 INTEGER NOT NULL DEFAULT 0,
      total_part1 INTEGER NOT NULL DEFAULT 0,
      correct_part2_items INTEGER NOT NULL DEFAULT 0,
      total_part2_items INTEGER NOT NULL DEFAULT 0,
      correct_part3 INTEGER NOT NULL DEFAULT 0,
      total_part3 INTEGER NOT NULL DEFAULT 0,
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      started_at TEXT NOT NULL,
      submitted_at TEXT NOT NULL,
      FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE,
      FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS attempt_answers (
      id TEXT PRIMARY KEY,
      attempt_id TEXT NOT NULL,
      question_id TEXT NOT NULL,
      part_number INTEGER NOT NULL,
      student_answer_json TEXT,
      earned_score REAL NOT NULL DEFAULT 0,
      max_score REAL NOT NULL DEFAULT 0,
      is_fully_correct INTEGER NOT NULL DEFAULT 0,
      detail_json TEXT,
      FOREIGN KEY (attempt_id) REFERENCES exam_attempts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS student_skill_weakness (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL,
      topic_id TEXT NOT NULL,
      skill_tag_id TEXT NOT NULL,
      question_type TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      wrong_count INTEGER NOT NULL DEFAULT 0,
      consecutive_correct INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'MASTERED')),
      last_question_id TEXT,
      last_wrong_at TEXT,
      last_practiced_at TEXT DEFAULT (datetime('now')),
      UNIQUE(student_id, topic_id, skill_tag_id, question_type, difficulty),
      FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (topic_id) REFERENCES topics(id),
      FOREIGN KEY (skill_tag_id) REFERENCES skill_tags(id)
    );
  `);
}

initSchema();

module.exports = { db, DB_PATH };
