/* ==================== STATE & UTILITIES ==================== */
const state = {
  token: localStorage.getItem('toanthi_token') || '',
  user: null,
  meta: null,
  activeTab: '',
  charts: [],
  examSession: null, // { exam, items, answers, startedAt, timerInterval, remainingSec }
};

function $(sel, root = document) { return root.querySelector(sel); }
function $$(sel, root = document) { return Array.from(root.querySelectorAll(sel)); }

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toast(msg, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('#toast-container').appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

function renderMath(container = document.body) {
  if (typeof window.renderMathInElement === 'function') {
    window.renderMathInElement(container, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '$', right: '$', display: false },
        { left: '\\(', right: '\\)', display: false },
        { left: '\\[', right: '\\]', display: true },
      ],
      throwOnError: false,
    });
  }
}

function destroyCharts() {
  state.charts.forEach((c) => { try { c.destroy(); } catch {} });
  state.charts = [];
}

async function api(url, opts = {}) {
  const headers = opts.headers ? { ...opts.headers } : {};
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  if (!(opts.body instanceof FormData) && opts.body && typeof opts.body === 'object') {
    headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(opts.body);
  }
  const res = await fetch(url, { ...opts, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && url !== '/api/auth/login') {
      logout();
    }
    throw new Error(data.error || `Lỗi máy chủ (${res.status})`);
  }
  return data;
}

function diffBadge(diff) {
  const map = {
    NB: ['Nhận biết', 'badge-emerald'],
    TH: ['Thông hiểu', 'badge-navy'],
    VD: ['Vận dụng', 'badge-amber'],
    VDC: ['Vận dụng cao', 'badge-crimson'],
  };
  const [label, cls] = map[diff] || [diff, 'badge-slate'];
  return `<span class="badge ${cls}">${label}</span>`;
}

function typeLabel(t) {
  if (t === 'MCQ') return 'Phần I · MCQ';
  if (t === 'TRUE_FALSE') return 'Phần II · Đúng/Sai';
  return 'Phần III · Trả lời ngắn';
}

function formatSec(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function openModal(title, htmlContent) {
  $('#modal-title').textContent = title;
  $('#modal-body').innerHTML = htmlContent;
  $('#modal-backdrop').hidden = false;
  renderMath($('#modal-body'));
}

function closeModal() {
  $('#modal-backdrop').hidden = true;
  $('#modal-body').innerHTML = '';
}

/* ==================== AUTH FLOW ==================== */
async function performLogin(username, password) {
  const errEl = $('#login-error');
  errEl.hidden = true;
  try {
    const data = await api('/api/auth/login', { method: 'POST', body: { username, password } });
    state.token = data.token;
    state.user = data.user;
    localStorage.setItem('toanthi_token', data.token);
    await enterApp();
    toast(`Chào mừng ${data.user.full_name}!`, 'success');
  } catch (err) {
    errEl.textContent = err.message;
    errEl.hidden = false;
  }
}

function logout() {
  clearExamTimer();
  state.token = '';
  state.user = null;
  state.examSession = null;
  localStorage.removeItem('toanthi_token');
  destroyCharts();
  $('#app-shell').hidden = true;
  $('#auth-view').hidden = false;
}

async function enterApp() {
  state.meta = await api('/api/meta');
  $('#auth-view').hidden = true;
  $('#app-shell').hidden = false;

  const isTeacher = state.user.role === 'TEACHER' || state.user.role === 'ADMIN';
  $('#sidebar-role-label').textContent = isTeacher ? 'Cổng Giáo viên Toán' : `Cổng Học sinh · Mục tiêu ${state.user.target_tier}`;
  $('#user-fullname').textContent = state.user.full_name;
  $('#user-handle').textContent = `@${state.user.username}`;
  $('#user-avatar').textContent = isTeacher ? 'GV' : 'HS';

  renderSidebar();
  navigate(isTeacher ? 'teacher-overview' : 'student-overview');
}

function renderSidebar() {
  const isTeacher = state.user.role === 'TEACHER' || state.user.role === 'ADMIN';
  const pendingCount = state.meta?.bankStats?.pending || 0;

  const items = isTeacher
    ? [
        { id: 'teacher-overview', label: 'Theo dõi lớp & Học sinh' },
        { id: 'teacher-accounts', label: 'Lớp học & Cấp tài khoản' },
        { id: 'teacher-bank', label: 'Ngân hàng & Thu thập Web', badge: pendingCount > 0 ? pendingCount : null },
        { id: 'teacher-exams', label: 'Tạo & Giao đề 12–4–6' },
      ]
    : [
        { id: 'student-overview', label: 'Tiến độ & Sổ điểm yếu' },
        { id: 'student-practice', label: 'Tạo đề & Luyện thi 12–4–6' },
        { id: 'student-history', label: 'Lịch sử làm bài' },
      ];

  $('#sidebar-nav').innerHTML = items
    .map(
      (it) => `
      <button type="button" class="nav-item ${state.activeTab === it.id ? 'active' : ''}" data-tab="${it.id}">
        <span>${it.label}</span>
        ${it.badge ? `<span class="nav-badge">${it.badge}</span>` : ''}
      </button>`
    )
    .join('');

  $$('#sidebar-nav .nav-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.examSession && !confirm('Bạn đang trong phòng thi. Rời khỏi sẽ hủy bài làm hiện tại?')) return;
      clearExamTimer();
      state.examSession = null;
      navigate(btn.dataset.tab);
    });
  });
}

async function navigate(tabId) {
  state.activeTab = tabId;
  destroyCharts();
  renderSidebar();
  $('#topbar-actions').innerHTML = '';

  const content = $('#page-content');
  content.innerHTML = '<div class="card muted">Đang tải dữ liệu...</div>';

  try {
    if (tabId === 'student-overview') await renderStudentOverview();
    else if (tabId === 'student-practice') await renderStudentPractice();
    else if (tabId === 'student-history') await renderStudentHistory();
    else if (tabId === 'teacher-overview') await renderTeacherOverview();
    else if (tabId === 'teacher-accounts') await renderTeacherAccounts();
    else if (tabId === 'teacher-bank') await renderTeacherBank();
    else if (tabId === 'teacher-exams') await renderTeacherExams();
  } catch (err) {
    content.innerHTML = `<div class="card form-error">${escHtml(err.message)}</div>`;
  }
}

/* ==================== STUDENT PORTAL ==================== */
async function renderStudentOverview() {
  const data = await api('/api/student/dashboard');
  $('#page-title').textContent = 'Quá trình học tập của tôi';
  $('#page-subtitle').textContent = `Theo dõi điểm số theo thang Bộ GD&ĐT (3,0 + 4,0 + 3,0) và khắc phục dạng toán còn sai.`;

  $('#topbar-actions').innerHTML = `
    <div class="row-wrap">
      <span class="text-sm muted">Mục tiêu:</span>
      <select id="student-tier-select" style="padding:7px 10px;border-radius:8px;border:1px solid var(--border-strong);font-family:inherit;font-weight:600">
        <option value="5+" ${data.student.target_tier === '5+' ? 'selected' : ''}>Mức 5+</option>
        <option value="7+" ${data.student.target_tier === '7+' ? 'selected' : ''}>Mức 7+</option>
        <option value="9+" ${data.student.target_tier === '9+' ? 'selected' : ''}>Mức 9+</option>
      </select>
      <button type="button" class="btn btn-amber btn-sm" id="btn-quick-remedial">Luyện lại lỗi sai (Câu tương tự)</button>
      <button type="button" class="btn btn-primary btn-sm" id="btn-go-practice">+ Tạo đề mới</button>
    </div>
  `;

  $('#student-tier-select').addEventListener('change', async (e) => {
    const val = e.target.value;
    await api('/api/auth/target-tier', { method: 'PATCH', body: { target_tier: val } });
    state.user.target_tier = val;
    $('#sidebar-role-label').textContent = `Cổng Học sinh · Mục tiêu ${val}`;
    toast(`Đã cập nhật mục tiêu ôn thi: ${val}`, 'success');
  });

  $('#btn-go-practice').addEventListener('click', () => navigate('student-practice'));
  $('#btn-quick-remedial').addEventListener('click', startSimilarMistakeExam);

  const s = data.summary;
  const activeWeak = data.weaknesses.filter((w) => w.status === 'ACTIVE');
  const masteredWeak = data.weaknesses.filter((w) => w.status === 'MASTERED');

  $('#page-content').innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Điểm trung bình</div>
        <div class="kpi-value">${s.avgScore}<span class="text-sm muted"> / 10</span></div>
        <div class="kpi-sub">Cao nhất: <strong>${s.bestScore}đ</strong> (${s.totalAttempts} đề)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">TB Phần I · II · III</div>
        <div class="kpi-value" style="font-size:1.3rem">${s.avgPart1} · ${s.avgPart2} · ${s.avgPart3}</div>
        <div class="kpi-sub">Chuẩn tối đa: 3,0 · 4,0 · 3,0</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Dạng toán đang yếu</div>
        <div class="kpi-value" style="color:${s.activeWeaknessCount > 0 ? 'var(--crimson)' : 'var(--emerald)'}">${s.activeWeaknessCount}</div>
        <div class="kpi-sub">Đúng 2 câu tương tự liên tiếp để gỡ</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Đã khắc phục</div>
        <div class="kpi-value" style="color:var(--emerald)">${s.masteredWeaknessCount}</div>
        <div class="kpi-sub">Mục tiêu hiện tại: <strong>${data.student.target_tier}</strong></div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Biểu đồ tiến bộ điểm số</h2>
          <span class="badge badge-navy">Thang 10 Bộ GD&ĐT</span>
        </div>
        <div class="chart-box"><canvas id="chart-student-trend"></canvas></div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Năng lực theo Chuyên đề Toán (%)</h2>
          <span class="badge badge-emerald">Độ vững kiến thức</span>
        </div>
        <div class="chart-box"><canvas id="chart-student-radar"></canvas></div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Sổ Điểm Yếu — Luyện lại bằng câu tương tự cùng chuyên đề & mức độ</h2>
          <p class="muted text-sm">Hệ thống ghi nhận các dạng toán bạn còn sai. Khi làm đúng liên tiếp 2 câu tương tự, điểm yếu sẽ chuyển sang Đã khắc phục.</p>
        </div>
        ${activeWeak.length > 0 ? `<button type="button" class="btn btn-amber" id="btn-weak-retry-now">Sinh đề ${Math.min(10, activeWeak.length)} câu tương tự ngay</button>` : ''}
      </div>

      ${data.weaknesses.length === 0
        ? '<p class="muted">Bạn chưa có lỗi sai nào được ghi nhận. Hãy làm đề thi thử để bắt đầu theo dõi!</p>'
        : `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Chuyên đề</th>
                  <th>Dạng toán cụ thể</th>
                  <th>Dạng câu</th>
                  <th>Mức độ</th>
                  <th>Số lần sai</th>
                  <th>Tiến độ khắc phục</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                ${data.weaknesses.map((w) => `
                  <tr>
                    <td><strong>${escHtml(w.topic_short)}</strong></td>
                    <td>${escHtml(w.skill_name)}</td>
                    <td><span class="badge badge-slate">${typeLabel(w.question_type)}</span></td>
                    <td>${diffBadge(w.difficulty)}</td>
                    <td><strong>${w.wrong_count}</strong></td>
                    <td>${w.status === 'MASTERED' ? '2 / 2 câu tương tự' : `${w.consecutive_correct} / 2 câu tương tự`}</td>
                    <td>${w.status === 'MASTERED'
                      ? '<span class="badge badge-emerald">Đã khắc phục</span>'
                      : '<span class="badge badge-crimson">Cần luyện lại</span>'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
    </div>
  `;

  if ($('#btn-weak-retry-now')) {
    $('#btn-weak-retry-now').addEventListener('click', startSimilarMistakeExam);
  }

  // Render Charts
  if (data.scoreTrend.length > 0 && window.Chart) {
    const c1 = new Chart($('#chart-student-trend'), {
      type: 'line',
      data: {
        labels: data.scoreTrend.map((x, idx) => `Lần ${idx + 1} (${x.date})`),
        datasets: [
          {
            label: 'Tổng điểm (/10)',
            data: data.scoreTrend.map((x) => x.score),
            borderColor: '#173463',
            backgroundColor: 'rgba(23, 52, 99, 0.12)',
            fill: true,
            tension: 0.25,
            borderWidth: 2.5,
          },
          {
            label: 'Phần II Đ/S (/4)',
            data: data.scoreTrend.map((x) => x.p2),
            borderColor: '#0e7a60',
            borderDash: [5, 4],
            tension: 0.25,
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { y: { min: 0, max: 10 } },
      },
    });
    state.charts.push(c1);
  }

  if (data.topicMastery.length > 0 && window.Chart) {
    const c2 = new Chart($('#chart-student-radar'), {
      type: 'radar',
      data: {
        labels: data.topicMastery.map((t) => t.short_name),
        datasets: [
          {
            label: 'Tỷ lệ điểm đạt được (%)',
            data: data.topicMastery.map((t) => t.mastery_pct),
            borderColor: '#0e7a60',
            backgroundColor: 'rgba(14, 122, 96, 0.18)',
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { r: { min: 0, max: 100, ticks: { stepSize: 25 } } },
      },
    });
    state.charts.push(c2);
  }
}

async function renderStudentPractice() {
  const dash = await api('/api/student/dashboard');
  const { topics, tierMatrices } = state.meta;
  const activeWeakCount = dash.summary.activeWeaknessCount;

  $('#page-title').textContent = 'Tạo đề & Luyện thi Toán THPT';
  $('#page-subtitle').textContent = 'Chọn đề thi thử tốt nghiệp chuẩn 12–4–6 ở mức 5+, 7+, 9+, đề theo chuyên đề hoặc đề luyện lỗi sai.';

  $('#page-content').innerHTML = `
    <div class="stack-lg">
      <!-- 1. ĐỀ THI THỬ TỐT NGHIỆP 5+ / 7+ / 9+ -->
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">1. Đề thi thử Tốt nghiệp THPT chuẩn Bộ GD&ĐT (12–4–6 · 90 phút)</h2>
            <p class="muted text-sm">Hệ thống bốc tự động 12 câu MCQ, 4 câu Đúng/Sai và 6 câu Trả lời ngắn theo ma trận mục tiêu, ưu tiên câu chưa từng làm.</p>
          </div>
        </div>
        <div class="grid-3" style="margin-bottom:0">
          ${['5+', '7+', '9+'].map((tier) => {
            const m = tierMatrices[tier];
            const colorCls = tier === '5+' ? 'btn-emerald' : tier === '7+' ? 'btn-primary' : 'btn-amber';
            return `
              <div class="tier-card">
                <div class="tier-card-title">
                  <span>Đề mức ${tier}</span>
                  <span class="badge ${tier === '5+' ? 'badge-emerald' : tier === '7+' ? 'badge-navy' : 'badge-amber'}">90 phút</span>
                </div>
                <div class="text-sm">${escHtml(m.label)}</div>
                <div class="matrix-mini">
                  • Phần I (12 MCQ): ${m.part1.NB} NB, ${m.part1.TH} TH${m.part1.VD ? `, ${m.part1.VD} VD` : ''}<br/>
                  • Phần II (4 Đ/S): ${m.part2.NB} NB, ${m.part2.TH} TH${m.part2.VD ? `, ${m.part2.VD} VD` : ''}${m.part2.VDC ? `, ${m.part2.VDC} VDC` : ''}<br/>
                  • Phần III (6 TLN): ${m.part3.NB} NB, ${m.part3.TH} TH${m.part3.VD ? `, ${m.part3.VD} VD` : ''}${m.part3.VDC ? `, ${m.part3.VDC} VDC` : ''}
                </div>
                <button type="button" class="btn ${colorCls} btn-block btn-gen-mock" data-tier="${tier}">Bắt đầu đề mức ${tier}</button>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <!-- 2. ĐỀ LUYỆN THEO 1 HOẶC NHIỀU CHUYÊN ĐỀ + ĐỀ LUYỆN LỖI SAI -->
      <div class="grid-2" style="margin-bottom:0">
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">2. Đề luyện theo 1 hoặc nhiều Chuyên đề</h2>
              <p class="muted text-sm">Tick chọn chuyên đề muốn ôn tập (Toán 10, 11, 12).</p>
            </div>
          </div>

          <div class="topic-check-grid" id="topic-checklist">
            ${topics.map((t) => `
              <label class="topic-check-item">
                <input type="checkbox" value="${t.id}" ${t.grade === 12 && t.display_order <= 4 ? 'checked' : ''} />
                <span><strong>Lớp ${t.grade}:</strong> ${escHtml(t.short_name)}</span>
              </label>
            `).join('')}
          </div>

          <div class="row-wrap" style="margin-top:14px">
            <label class="field" style="flex:1">
              <span>Mức độ</span>
              <select id="topic-tier">
                <option value="5+">Mức 5+ (Cơ bản)</option>
                <option value="7+" selected>Mức 7+ (Khá giỏi)</option>
                <option value="9+">Mức 9+ (Phân hóa cao)</option>
              </select>
            </label>
            <label class="field" style="flex:1">
              <span>Cấu trúc đề</span>
              <select id="topic-compact">
                <option value="false">Chuẩn 12–4–6 (90 phút)</option>
                <option value="true" selected>Luyện nhanh 6–2–3 (45 phút)</option>
              </select>
            </label>
          </div>
          <button type="button" class="btn btn-primary btn-block" style="margin-top:14px" id="btn-gen-topic">Sinh đề luyện Chuyên đề</button>
        </div>

        <div class="card" style="display:flex;flex-direction:column;justify-content:space-between">
          <div>
            <div class="card-header">
              <h2 class="card-title">3. Sinh đề luyện lại Lỗi sai (Câu tương tự)</h2>
              <span class="badge ${activeWeakCount > 0 ? 'badge-crimson' : 'badge-emerald'}">${activeWeakCount} điểm yếu</span>
            </div>
            <p class="text-sm" style="color:var(--ink-secondary);margin-bottom:12px">
              Hệ thống không lặp lại câu cũ để tránh học vẹt, mà tự động chọn <strong>câu hỏi khác cùng Chuyên đề, cùng Dạng toán và cùng Mức độ</strong> (hoặc sinh biến thể tham số toán học mới kèm đáp án chuẩn).
            </p>
            <div class="highlight-item" style="margin-bottom:16px">
              <strong>Cơ chế gỡ lỗi sai:</strong> Khi bạn làm đúng <strong>2 câu tương tự liên tiếp</strong> thuộc cùng dạng toán & mức độ, hệ thống tự động đánh dấu <em>Đã khắc phục</em>.
            </div>
          </div>
          <button type="button" class="btn btn-amber btn-block" id="btn-gen-remedial" ${activeWeakCount === 0 ? 'disabled' : ''}>
            ${activeWeakCount > 0 ? `Sinh đề câu tương tự khắc phục ${activeWeakCount} điểm yếu` : 'Chưa có lỗi sai nào cần luyện lại'}
          </button>
        </div>
      </div>

      <!-- 4. ĐỀ GIÁO VIÊN GIAO & ĐỀ ĐÃ SINH -->
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Đề Giáo viên giao & Danh sách đề của bạn</h2>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Tên đề thi</th>
                <th>Phân loại</th>
                <th>Mức</th>
                <th>Thời gian</th>
                <th>Đã làm</th>
                <th>Điểm cao nhất</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${dash.exams.map((ex) => `
                <tr>
                  <td><strong>${escHtml(ex.title)}</strong><div class="text-xs muted">Tạo bởi: ${escHtml(ex.creator_name)}</div></td>
                  <td><span class="badge badge-slate">${ex.exam_mode === 'MOCK_GRAD' ? 'Thi thử TN' : ex.exam_mode === 'TOPIC_PRACTICE' ? 'Chuyên đề' : 'Luyện lỗi sai'}</span></td>
                  <td><span class="badge badge-navy">${escHtml(ex.target_tier)}</span></td>
                  <td>${ex.duration_minutes} phút</td>
                  <td>${ex.my_attempts} lượt</td>
                  <td>${ex.my_best !== null ? `<strong>${ex.my_best}đ</strong>` : '<span class="muted">—</span>'}</td>
                  <td><button type="button" class="btn btn-primary btn-sm btn-open-exam" data-id="${ex.id}">Làm bài</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  $$('.btn-gen-mock').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const res = await api('/api/exams/generate', {
          method: 'POST',
          body: { exam_mode: 'MOCK_GRAD', target_tier: btn.dataset.tier, compact: false },
        });
        toast(`Đã sinh ${res.title}`, 'success');
        await enterExamRoom(res.examId);
      } catch (err) { toast(err.message, 'error'); }
    });
  });

  $('#btn-gen-topic').addEventListener('click', async () => {
    const selectedTopics = $$('#topic-checklist input:checked').map((el) => el.value);
    if (selectedTopics.length === 0) {
      toast('Vui lòng chọn ít nhất 1 chuyên đề!', 'error');
      return;
    }
    try {
      const res = await api('/api/exams/generate', {
        method: 'POST',
        body: {
          exam_mode: 'TOPIC_PRACTICE',
          topic_ids: selectedTopics,
          target_tier: $('#topic-tier').value,
          compact: $('#topic-compact').value === 'true',
        },
      });
      toast(`Đã sinh ${res.title}`, 'success');
      await enterExamRoom(res.examId);
    } catch (err) { toast(err.message, 'error'); }
  });

  if ($('#btn-gen-remedial')) {
    $('#btn-gen-remedial').addEventListener('click', startSimilarMistakeExam);
  }

  $$('.btn-open-exam').forEach((btn) => {
    btn.addEventListener('click', () => enterExamRoom(btn.dataset.id));
  });
}

async function startSimilarMistakeExam() {
  try {
    const res = await api('/api/exams/generate', {
      method: 'POST',
      body: { exam_mode: 'SIMILAR_MISTAKE_RETRY' },
    });
    const ts = res.tierStats || {};
    toast(
      `Đã sinh ${res.counts.part1 + res.counts.part2 + res.counts.part3} câu tương tự (Cùng dạng toán: ${ts.tier1ExactSkill || 0}, Cùng chuyên đề: ${ts.tier2SameTopic || 0}, Biến thể mới: ${ts.tier3ParametricVariant || 0})`,
      'success'
    );
    await enterExamRoom(res.examId);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function renderStudentHistory() {
  const dash = await api('/api/student/dashboard');
  $('#page-title').textContent = 'Lịch sử làm bài & Điểm chi tiết';
  $('#page-subtitle').textContent = 'Xem lại từng bài làm, phân tích điểm Phần I / II / III và lời giải chi tiết.';

  $('#page-content').innerHTML = `
    <div class="card">
      ${dash.attempts.length === 0
        ? '<p class="muted">Bạn chưa nộp bài thi nào.</p>'
        : `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Ngày nộp</th>
                  <th>Đề thi</th>
                  <th>Phần I (/3,0)</th>
                  <th>Phần II (/4,0)</th>
                  <th>Phần III (/3,0)</th>
                  <th>Tổng điểm</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${dash.attempts.map((a) => `
                  <tr>
                    <td>${a.submitted_at.slice(0, 16).replace('T', ' ')}</td>
                    <td><strong>${escHtml(a.exam_title)}</strong></td>
                    <td>${a.score_part1}đ <span class="text-xs muted">(${a.correct_part1}/${a.total_part1})</span></td>
                    <td>${a.score_part2}đ <span class="text-xs muted">(${a.correct_part2_items}/${a.total_part2_items} ý)</span></td>
                    <td>${a.score_part3}đ <span class="text-xs muted">(${a.correct_part3}/${a.total_part3})</span></td>
                    <td><strong style="font-size:1.05rem;color:var(--navy)">${a.total_score}đ</strong></td>
                    <td><button type="button" class="btn btn-outline btn-sm btn-view-attempt" data-id="${a.id}">Xem lời giải</button></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
    </div>
  `;

  $$('.btn-view-attempt').forEach((btn) => {
    btn.addEventListener('click', () => renderAttemptReview(btn.dataset.id));
  });
}

/* ==================== EXAM ROOM (12-4-6) & MOET REVIEW ==================== */
function clearExamTimer() {
  if (state.examSession?.timerInterval) {
    clearInterval(state.examSession.timerInterval);
  }
}

async function enterExamRoom(examId) {
  clearExamTimer();
  destroyCharts();
  const data = await api(`/api/exams/${examId}`);
  const totalSec = (data.exam.duration_minutes || 90) * 60;

  state.examSession = {
    exam: data.exam,
    items: data.items,
    answers: {},
    startedAt: Date.now(),
    remainingSec: totalSec,
    timerInterval: null,
  };

  $('#page-title').textContent = data.exam.title;
  $('#page-subtitle').textContent = 'Phòng thi trực tuyến chuẩn Bộ GD&ĐT — Thang điểm Phần I (0,25đ) · Phần II lũy tiến (0,1/0,25/0,5/1,0đ) · Phần III (0,5đ).';
  $('#topbar-actions').innerHTML = `
    <button type="button" class="btn btn-outline btn-sm" id="btn-exit-exam">Thoát phòng thi</button>
    <button type="button" class="btn btn-emerald btn-sm" id="btn-submit-exam-top">Nộp bài & Chấm điểm</button>
  `;

  const p1 = data.items.filter((i) => i.part_number === 1);
  const p2 = data.items.filter((i) => i.part_number === 2);
  const p3 = data.items.filter((i) => i.part_number === 3);

  const renderQuestionCard = (item) => {
    const qid = item.question_id;
    let controlHtml = '';

    if (item.part_number === 1) {
      controlHtml = `
        <div class="mcq-options">
          ${(item.payload.options || []).map((opt) => `
            <label class="mcq-opt" data-qid="${qid}" data-val="${opt.key}">
              <span class="opt-letter">${opt.key}</span>
              <span>${opt.text}</span>
            </label>
          `).join('')}
        </div>
      `;
    } else if (item.part_number === 2) {
      controlHtml = `
        <div class="tf-list">
          ${(item.payload.statements || []).map((st) => `
            <div class="tf-row">
              <div><strong>${st.key})</strong> ${st.text}</div>
              <div class="tf-toggles">
                <button type="button" class="tf-btn" data-qid="${qid}" data-key="${st.key}" data-val="true">Đúng</button>
                <button type="button" class="tf-btn" data-qid="${qid}" data-key="${st.key}" data-val="false">Sai</button>
              </div>
            </div>
          `).join('')}
        </div>
      `;
    } else {
      controlHtml = `
        <div class="sa-input-row">
          <input type="text" class="sa-input" data-qid="${qid}" maxlength="8" placeholder="Nhập số..." aria-label="Đáp án trả lời ngắn Câu ${item.order_index}" />
          <div class="sa-slots" id="slots-${qid}">
            <span class="sa-slot"></span><span class="sa-slot"></span><span class="sa-slot"></span><span class="sa-slot"></span>
          </div>
          <span class="text-xs muted">Chuẩn phiếu tô tối đa 4 ký tự (gồm dấu <code>-</code> và <code>,</code> hoặc <code>.</code>)</span>
        </div>
      `;
    }

    return `
      <article class="question-card" id="card-${qid}">
        <div class="question-head">
          <div class="row-wrap">
            <strong>Câu ${item.order_index}</strong>
            <span class="badge badge-slate">${escHtml(item.topic_short)}</span>
            ${diffBadge(item.difficulty)}
            ${item.is_generated_variant ? '<span class="badge badge-amber">Biến thể tương tự</span>' : ''}
          </div>
          <span class="text-xs muted">${escHtml(item.skill_name || '')}</span>
        </div>
        <div class="question-stem">${item.content_latex}</div>
        ${controlHtml}
      </article>
    `;
  };

  $('#page-content').innerHTML = `
    <div class="exam-banner">
      <div>
        <div style="font-weight:700;font-size:1.05rem">${escHtml(data.exam.title)}</div>
        <div style="font-size:0.84rem;opacity:0.88">Gồm ${p1.length} câu Phần I · ${p2.length} câu Phần II · ${p3.length} câu Phần III</div>
      </div>
      <div class="row-wrap">
        <div class="exam-timer" id="exam-timer">${formatSec(totalSec)}</div>
        <button type="button" class="btn btn-emerald" id="btn-submit-exam-main">Nộp bài</button>
      </div>
    </div>

    <div class="exam-room-layout">
      <div>
        ${p1.length ? `
          <div class="part-header">
            <h3>PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (${p1.length} câu)</h3>
            <p>Thí sinh chọn một phương án đúng nhất A, B, C hoặc D. Mỗi câu đúng được 0,25 điểm.</p>
          </div>
          ${p1.map(renderQuestionCard).join('')}
        ` : ''}

        ${p2.length ? `
          <div class="part-header">
            <h3>PHẦN II. Câu trắc nghiệm đúng sai (${p2.length} câu — mỗi câu 4 ý a, b, c, d)</h3>
            <p>Thang điểm Bộ GD&ĐT: Đúng 1 ý = 0,10đ · Đúng 2 ý = 0,25đ · Đúng 3 ý = 0,50đ · Đúng 4 ý = 1,00đ.</p>
          </div>
          ${p2.map(renderQuestionCard).join('')}
        ` : ''}

        ${p3.length ? `
          <div class="part-header">
            <h3>PHẦN III. Câu trắc nghiệm trả lời ngắn (${p3.length} câu)</h3>
            <p>Điền kết quả số học (dùng dấu phẩy hoặc dấu chấm cho số thập phân). Mỗi câu đúng được 0,50 điểm.</p>
          </div>
          ${p3.map(renderQuestionCard).join('')}
        ` : ''}
      </div>

      <aside class="exam-nav-panel">
        <h4 style="font-size:0.95rem">Phiếu trả lời nhanh</h4>
        <p class="text-xs muted" id="exam-progress-text" style="margin-top:4px">Đã trả lời: 0 / ${data.items.length} câu</p>
        ${p1.length ? `<div class="text-xs" style="margin-top:12px;font-weight:700;color:var(--navy)">Phần I (MCQ)</div>
          <div class="nav-dots">${p1.map((i) => `<button type="button" class="nav-dot" data-jump="${i.question_id}">I.${i.order_index}</button>`).join('')}</div>` : ''}
        ${p2.length ? `<div class="text-xs" style="font-weight:700;color:var(--navy)">Phần II (Đúng/Sai)</div>
          <div class="nav-dots">${p2.map((i) => `<button type="button" class="nav-dot" data-jump="${i.question_id}">II.${i.order_index}</button>`).join('')}</div>` : ''}
        ${p3.length ? `<div class="text-xs" style="font-weight:700;color:var(--navy)">Phần III (Trả lời ngắn)</div>
          <div class="nav-dots">${p3.map((i) => `<button type="button" class="nav-dot" data-jump="${i.question_id}">III.${i.order_index}</button>`).join('')}</div>` : ''}
        <button type="button" class="btn btn-primary btn-block" style="margin-top:10px" id="btn-submit-exam-side">Nộp bài ngay</button>
      </aside>
    </div>
  `;

  renderMath($('#page-content'));

  const updateNavDots = () => {
    let done = 0;
    for (const item of state.examSession.items) {
      const qid = item.question_id;
      const ans = state.examSession.answers[qid];
      const dot = $(`.nav-dot[data-jump="${qid}"]`);
      if (!dot) continue;
      dot.classList.remove('answered', 'partial');
      if (item.part_number === 2) {
        const cnt = ans ? Object.keys(ans).length : 0;
        if (cnt === 4) { dot.classList.add('answered'); done += 1; }
        else if (cnt > 0) dot.classList.add('partial');
      } else if (ans !== undefined && String(ans).trim() !== '') {
        dot.classList.add('answered');
        done += 1;
      }
    }
    $('#exam-progress-text').textContent = `Đã hoàn thành: ${done} / ${state.examSession.items.length} câu`;
  };

  // Wire MCQ
  $$('.mcq-opt').forEach((el) => {
    el.addEventListener('click', () => {
      const qid = el.dataset.qid;
      const val = el.dataset.val;
      state.examSession.answers[qid] = val;
      $$(`.mcq-opt[data-qid="${qid}"]`).forEach((o) => o.classList.toggle('selected', o.dataset.val === val));
      updateNavDots();
    });
  });

  // Wire True/False
  $$('.tf-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const qid = btn.dataset.qid;
      const key = btn.dataset.key;
      const val = btn.dataset.val === 'true';
      if (!state.examSession.answers[qid]) state.examSession.answers[qid] = {};
      state.examSession.answers[qid][key] = val;

      const siblings = $$(`.tf-btn[data-qid="${qid}"][data-key="${key}"]`);
      siblings.forEach((b) => {
        b.classList.remove('active-true', 'active-false');
        if ((b.dataset.val === 'true') === val) {
          b.classList.add(val ? 'active-true' : 'active-false');
        }
      });
      updateNavDots();
    });
  });

  // Wire Short Answer
  $$('.sa-input').forEach((inp) => {
    inp.addEventListener('input', () => {
      const qid = inp.dataset.qid;
      const val = inp.value.trim();
      state.examSession.answers[qid] = val;
      const chars = val.slice(0, 4).split('');
      const slots = $$(`#slots-${qid} .sa-slot`);
      slots.forEach((sl, idx) => { sl.textContent = chars[idx] || ''; });
      updateNavDots();
    });
  });

  // Wire jump dots
  $$('.nav-dot').forEach((dot) => {
    dot.addEventListener('click', () => {
      const target = $(`#card-${dot.dataset.jump}`);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });

  // Timer
  state.examSession.timerInterval = setInterval(() => {
    if (!state.examSession) return;
    state.examSession.remainingSec -= 1;
    const tEl = $('#exam-timer');
    if (tEl) tEl.textContent = formatSec(Math.max(0, state.examSession.remainingSec));
    if (state.examSession.remainingSec <= 0) {
      clearExamTimer();
      submitCurrentExam(true);
    }
  }, 1000);

  const handleSubmitClick = () => {
    if (!confirm('Bạn chắc chắn muốn nộp bài và chấm điểm theo thang Bộ GD&ĐT?')) return;
    submitCurrentExam(false);
  };
  $('#btn-submit-exam-top').addEventListener('click', handleSubmitClick);
  $('#btn-submit-exam-main').addEventListener('click', handleSubmitClick);
  $('#btn-submit-exam-side').addEventListener('click', handleSubmitClick);
  $('#btn-exit-exam').addEventListener('click', () => {
    if (!confirm('Thoát phòng thi sẽ không lưu bài đang làm?')) return;
    clearExamTimer();
    state.examSession = null;
    navigate('student-practice');
  });
}

async function submitCurrentExam(autoSubmitted) {
  if (!state.examSession) return;
  clearExamTimer();
  const elapsed = Math.max(1, Math.round((Date.now() - state.examSession.startedAt) / 1000));
  const examId = state.examSession.exam.id;
  const answers = state.examSession.answers;
  state.examSession = null;

  try {
    const res = await api(`/api/exams/${examId}/submit`, {
      method: 'POST',
      body: { answers, duration_seconds: elapsed },
    });
    const extra = res.newlyMasteredCount > 0
      ? ` Chúc mừng bạn đã khắc phục hoàn toàn ${res.newlyMasteredCount} dạng toán yếu!`
      : '';
    toast(`${autoSubmitted ? 'Hết giờ! ' : ''}Đã chấm xong: ${res.summary.totalScore} / 10 điểm.${extra}`, 'success');
    await renderAttemptReview(res.attemptId);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function renderAttemptReview(attemptId) {
  destroyCharts();
  const data = await api(`/api/attempts/${attemptId}`);
  const a = data.attempt;

  $('#page-title').textContent = `Kết quả chi tiết: ${a.exam_title}`;
  $('#page-subtitle').textContent = `Chấm theo thang điểm chuẩn Bộ GD&ĐT · Nộp lúc ${a.submitted_at.slice(0, 16).replace('T', ' ')}`;
  $('#topbar-actions').innerHTML = `
    <button type="button" class="btn btn-amber btn-sm" id="btn-review-remedial">Luyện câu tương tự cho các câu sai</button>
    <button type="button" class="btn btn-outline btn-sm" id="btn-review-back">Về tổng quan</button>
  `;

  $('#btn-review-back').addEventListener('click', () => navigate(state.user.role === 'TEACHER' ? 'teacher-overview' : 'student-overview'));
  $('#btn-review-remedial').addEventListener('click', startSimilarMistakeExam);

  $('#page-content').innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card" style="border-left:4px solid var(--navy)">
        <div class="kpi-label">Tổng điểm Bộ GD&ĐT</div>
        <div class="kpi-value">${a.total_score}<span class="text-sm muted"> / 10</span></div>
        <div class="kpi-sub">Thời gian làm: ${Math.ceil(a.duration_seconds / 60)} phút</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Phần I · MCQ (0,25đ/câu)</div>
        <div class="kpi-value">${a.score_part1}<span class="text-sm muted"> / 3,0</span></div>
        <div class="kpi-sub">Đúng ${a.correct_part1} / ${a.total_part1} câu</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Phần II · Đúng/Sai lũy tiến</div>
        <div class="kpi-value">${a.score_part2}<span class="text-sm muted"> / 4,0</span></div>
        <div class="kpi-sub">Đúng ${a.correct_part2_items} / ${a.total_part2_items} ý</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Phần III · Trả lời ngắn (0,5đ)</div>
        <div class="kpi-value">${a.score_part3}<span class="text-sm muted"> / 3,0</span></div>
        <div class="kpi-sub">Đúng ${a.correct_part3} / ${a.total_part3} câu</div>
      </div>
    </div>

    <div class="stack-md">
      ${data.answers.map((row) => {
        const q = row.question;
        if (!q) return '';
        let detailHtml = '';
        if (row.part_number === 1) {
          detailHtml = `
            <div class="mcq-options">
              ${(q.payload.options || []).map((opt) => {
                const isCorr = opt.key === q.payload.correct;
                const isChosen = opt.key === row.student_answer;
                const cls = isCorr ? 'correct' : (isChosen && !isCorr ? 'wrong' : '');
                return `<div class="mcq-opt ${cls}"><span class="opt-letter">${opt.key}</span><span>${opt.text}${isCorr ? ' <strong>(Đáp án đúng)</strong>' : ''}${isChosen && !isCorr ? ' <em>(Bạn chọn)</em>' : ''}</span></div>`;
              }).join('')}
            </div>
          `;
        } else if (row.part_number === 2) {
          const per = row.detail?.perStatement || [];
          detailHtml = `
            <div class="tf-list">
              ${(q.payload.statements || []).map((st) => {
                const info = per.find((x) => x.key === st.key) || {};
                const cls = info.matched ? 'correct' : 'wrong';
                const chosenStr = info.chosen === true ? 'Đúng' : info.chosen === false ? 'Sai' : 'Bỏ trống';
                return `
                  <div class="tf-row ${cls}">
                    <div><strong>${st.key})</strong> ${st.text}</div>
                    <div class="text-xs">
                      Bạn chọn: <strong>${chosenStr}</strong> · Đáp án: <strong>${st.isTrue ? 'Đúng' : 'Sai'}</strong>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
            <div class="text-xs muted" style="margin-top:6px">
              Đúng ${row.detail?.correctCount || 0}/4 ý → Nhận <strong>${row.earned_score} điểm</strong> (Thang Bộ GD&ĐT: 1 ý=0,1 · 2 ý=0,25 · 3 ý=0,5 · 4 ý=1,0).
            </div>
          `;
        } else {
          detailHtml = `
            <div class="row-wrap text-sm">
              <span>Bạn điền: <strong style="color:${row.is_fully_correct ? 'var(--emerald)' : 'var(--crimson)'}">${escHtml(row.student_answer || '(Bỏ trống)')}</strong></span>
              <span>· Đáp án chuẩn: <strong style="color:var(--emerald)">${escHtml(q.payload.answer)}</strong></span>
            </div>
          `;
        }

        return `
          <article class="question-card">
            <div class="question-head">
              <div class="row-wrap">
                <strong>Phần ${row.part_number === 1 ? 'I' : row.part_number === 2 ? 'II' : 'III'} · Câu ${q.order_index}</strong>
                <span class="badge badge-slate">${escHtml(q.topic_short)}</span>
                ${diffBadge(q.difficulty)}
                <span class="badge ${row.is_fully_correct ? 'badge-emerald' : 'badge-crimson'}">+${row.earned_score} / ${row.max_score}đ</span>
              </div>
              <span class="text-xs muted">${escHtml(q.skill_name)}</span>
            </div>
            <div class="question-stem">${q.content_latex}</div>
            ${detailHtml}
            ${q.explanation_latex ? `<div class="explanation-box"><strong>Lời giải chi tiết:</strong> ${q.explanation_latex}</div>` : ''}
          </article>
        `;
      }).join('')}
    </div>
  `;

  renderMath($('#page-content'));
}

/* ==================== TEACHER PORTAL ==================== */
async function renderTeacherOverview() {
  const [analytics, stuData] = await Promise.all([
    api('/api/teacher/analytics'),
    api('/api/teacher/students'),
  ]);
  const ov = analytics.overview;

  $('#page-title').textContent = 'Theo dõi Lớp học & Quá trình học tập';
  $('#page-subtitle').textContent = 'Báo cáo tổng hợp điểm số, phân phổ mục tiêu 5+/7+/9+ và dạng toán học sinh hay sai nhất.';
  $('#topbar-actions').innerHTML = `
    <button type="button" class="btn btn-outline btn-sm" id="btn-t-goto-accounts">+ Cấp tài khoản HS</button>
    <button type="button" class="btn btn-primary btn-sm" id="btn-t-goto-exams">+ Tạo đề giao lớp</button>
  `;
  $('#btn-t-goto-accounts').addEventListener('click', () => navigate('teacher-accounts'));
  $('#btn-t-goto-exams').addEventListener('click', () => navigate('teacher-exams'));

  $('#page-content').innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Tổng học sinh</div>
        <div class="kpi-value">${ov.total_students}</div>
        <div class="kpi-sub">Đang hoạt động trong lớp</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Điểm TB toàn lớp</div>
        <div class="kpi-value">${ov.class_avg_score || 0}<span class="text-sm muted"> / 10</span></div>
        <div class="kpi-sub">Tổng ${ov.total_attempts} lượt nộp bài</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Ngân hàng câu hỏi</div>
        <div class="kpi-value">${ov.approved_questions}</div>
        <div class="kpi-sub">Đã duyệt (đủ 3 dạng 12-4-6)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Hàng đợi duyệt Web</div>
        <div class="kpi-value" style="color:${ov.pending_questions > 0 ? 'var(--amber)' : 'var(--emerald)'}">${ov.pending_questions}</div>
        <div class="kpi-sub">Câu hỏi chờ giáo viên duyệt</div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Phân bổ phổ điểm học sinh</h2>
          <span class="badge badge-navy">Mốc 5+ · 7+ · 9+</span>
        </div>
        <div class="chart-box"><canvas id="chart-class-bands"></canvas></div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Top Dạng toán cả lớp hay sai nhất</h2>
          <span class="badge badge-crimson">Cần ôn tập trung</span>
        </div>
        ${analytics.topWeakSkills.length === 0
          ? '<p class="muted">Chưa có dữ liệu lỗi sai.</p>'
          : `
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr><th>Chuyên đề</th><th>Dạng toán</th><th>Mức</th><th>Số HS sai</th><th>Tổng lỗi</th></tr>
                </thead>
                <tbody>
                  ${analytics.topWeakSkills.map((w) => `
                    <tr>
                      <td><strong>${escHtml(w.topic_short)}</strong></td>
                      <td>${escHtml(w.skill_name)}</td>
                      <td>${diffBadge(w.difficulty)}</td>
                      <td>${w.student_count}</td>
                      <td><strong style="color:var(--crimson)">${w.total_wrongs}</strong></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Bảng theo dõi quá trình học tập từng học sinh</h2>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Họ và tên</th>
              <th>Tài khoản</th>
              <th>Mục tiêu</th>
              <th>Số đề</th>
              <th>Điểm TB</th>
              <th>Cao nhất</th>
              <th>Điểm yếu / Đã gỡ</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${stuData.students.map((st) => `
              <tr>
                <td><strong>${escHtml(st.full_name)}</strong><div class="text-xs muted">${escHtml(st.class_names || 'Chưa phân lớp')}</div></td>
                <td><code>${escHtml(st.username)}</code></td>
                <td><span class="badge badge-navy">${escHtml(st.target_tier)}</span></td>
                <td>${st.attempt_count}</td>
                <td>${st.avg_score !== null ? `<strong style="color:${st.avg_score < 5 ? 'var(--crimson)' : st.avg_score >= 8 ? 'var(--emerald)' : 'var(--navy)'}">${st.avg_score}đ</strong>` : '<span class="muted">Chưa thi</span>'}</td>
                <td>${st.best_score !== null ? `${st.best_score}đ` : '—'}</td>
                <td><span class="badge badge-crimson">${st.active_weaknesses} yếu</span> <span class="badge badge-emerald">${st.mastered_weaknesses} gỡ</span></td>
                <td><button type="button" class="btn btn-outline btn-sm btn-inspect-student" data-id="${st.id}">Xem chi tiết</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  const sb = analytics.scoreBands || {};
  if (window.Chart) {
    const c = new Chart($('#chart-class-bands'), {
      type: 'bar',
      data: {
        labels: ['Dưới 5,0đ', 'Mức 5+ (5,0–6,9)', 'Mức 7+ (7,0–8,9)', 'Mức 9+ (9,0–10)'],
        datasets: [{
          label: 'Số lượt bài thi',
          data: [sb.below_5 || 0, sb.tier_5_7 || 0, sb.tier_7_9 || 0, sb.tier_9_plus || 0],
          backgroundColor: ['#ba3228', '#b76a12', '#173463', '#0e7a60'],
          borderRadius: 6,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } },
      },
    });
    state.charts.push(c);
  }

  $$('.btn-inspect-student').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const p = await api(`/api/teacher/students/${btn.dataset.id}/progress`);
        const html = `
          <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr)">
            <div class="kpi-card"><div class="kpi-label">Điểm TB</div><div class="kpi-value">${p.summary.avgScore}đ</div></div>
            <div class="kpi-card"><div class="kpi-label">Phần I · II · III</div><div class="kpi-value" style="font-size:1.15rem">${p.summary.avgPart1} · ${p.summary.avgPart2} · ${p.summary.avgPart3}</div></div>
            <div class="kpi-card"><div class="kpi-label">Lỗi sai đang yếu</div><div class="kpi-value" style="color:var(--crimson)">${p.summary.activeWeaknessCount}</div></div>
          </div>
          <h4 style="margin-bottom:8px">Lịch sử làm bài</h4>
          ${p.attempts.length === 0 ? '<p class="muted">Chưa có bài làm nào.</p>' : `
            <table class="data-table" style="margin-bottom:18px">
              <thead><tr><th>Ngày</th><th>Đề thi</th><th>I / II / III</th><th>Tổng</th></tr></thead>
              <tbody>
                ${p.attempts.map((a) => `<tr><td>${a.submitted_at.slice(0, 10)}</td><td>${escHtml(a.exam_title)}</td><td>${a.score_part1} · ${a.score_part2} · ${a.score_part3}</td><td><strong>${a.total_score}đ</strong></td></tr>`).join('')}
              </tbody>
            </table>
          `}
          <h4 style="margin-bottom:8px">Điểm yếu theo chuyên đề & dạng toán</h4>
          ${p.weaknesses.length === 0 ? '<p class="muted">Chưa ghi nhận điểm yếu.</p>' : `
            <table class="data-table">
              <thead><tr><th>Chuyên đề</th><th>Dạng toán</th><th>Mức</th><th>Số lỗi</th><th>Trạng thái</th></tr></thead>
              <tbody>
                ${p.weaknesses.map((w) => `<tr><td>${escHtml(w.topic_short)}</td><td>${escHtml(w.skill_name)}</td><td>${diffBadge(w.difficulty)}</td><td>${w.wrong_count}</td><td>${w.status === 'MASTERED' ? '<span class="badge badge-emerald">Đã gỡ</span>' : '<span class="badge badge-crimson">Cần luyện</span>'}</td></tr>`).join('')}
              </tbody>
            </table>
          `}
        `;
        openModal(`Hồ sơ học tập: ${p.student.full_name} (@${p.student.username})`, html);
      } catch (err) { toast(err.message, 'error'); }
    });
  });
}

async function renderTeacherAccounts() {
  const [clsData, stuData] = await Promise.all([
    api('/api/teacher/classes'),
    api('/api/teacher/students'),
  ]);

  $('#page-title').textContent = 'Quản lý Lớp học & Cấp tài khoản Học sinh';
  $('#page-subtitle').textContent = 'Tạo tài khoản lẻ hoặc cấp hàng loạt theo danh sách lớp, đặt lại mật khẩu và xuất file CSV phát cho học sinh.';
  $('#topbar-actions').innerHTML = `
    <button type="button" class="btn btn-outline btn-sm" id="btn-export-csv">Xuất danh sách tài khoản (CSV)</button>
  `;

  const classOptions = clsData.classes.map((c) => `<option value="${c.id}">${escHtml(c.name)} (${c.student_count} HS)</option>`).join('');

  $('#page-content').innerHTML = `
    <div class="stack-lg">
      <div class="grid-2" style="margin-bottom:0">
        <div class="card">
          <div class="card-header"><h2 class="card-title">Cấp 1 tài khoản học sinh mới</h2></div>
          <form id="form-create-student" class="form-stack" style="margin-top:0">
            <label class="field"><span>Họ và tên học sinh *</span><input type="text" id="stu-name" placeholder="Ví dụ: Nguyễn Văn Minh" required /></label>
            <div class="grid-2" style="margin-bottom:0;gap:10px">
              <label class="field"><span>Tên đăng nhập (để trống tự sinh)</span><input type="text" id="stu-user" placeholder="hs_minhnv" /></label>
              <label class="field"><span>Mật khẩu (để trống tự sinh)</span><input type="text" id="stu-pass" placeholder="Toan@123" /></label>
            </div>
            <div class="grid-2" style="margin-bottom:0;gap:10px">
              <label class="field"><span>Lớp học</span><select id="stu-class">${classOptions}</select></label>
              <label class="field"><span>Mục tiêu ôn thi</span>
                <select id="stu-tier"><option value="5+">5+</option><option value="7+" selected>7+</option><option value="9+">9+</option></select>
              </label>
            </div>
            <button type="submit" class="btn btn-primary">Cấp tài khoản học sinh</button>
          </form>
        </div>

        <div class="card">
          <div class="card-header"><h2 class="card-title">Cấp hàng loạt theo danh sách lớp</h2></div>
          <form id="form-bulk-student" class="form-stack" style="margin-top:0">
            <label class="field">
              <span>Dán danh sách (mỗi dòng: Họ tên, Mức mục tiêu — tùy chọn)</span>
              <textarea id="bulk-lines" rows="5" placeholder="Nguyễn Hoàng Nam, 7+&#10;Trần Thị Thu Hà, 9+&#10;Lê Đức Anh, 5+"></textarea>
            </label>
            <div class="row-wrap">
              <select id="bulk-class" style="flex:1;padding:9px;border-radius:8px;border:1px solid var(--border-strong)">${classOptions}</select>
              <button type="submit" class="btn btn-emerald">Cấp hàng loạt ngay</button>
            </div>
          </form>

          <div class="divider" style="margin:16px 0 10px"><span>Tạo lớp học mới</span></div>
          <form id="form-create-class" class="row-wrap">
            <input type="text" id="new-class-name" placeholder="Ví dụ: Lớp 12A2 — Luyện đề 9+" style="flex:1;padding:9px 12px;border-radius:8px;border:1px solid var(--border-strong)" required />
            <button type="submit" class="btn btn-outline btn-sm">+ Tạo lớp</button>
          </form>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Danh sách tài khoản học sinh đã cấp (${stuData.students.length})</h2>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Họ tên</th><th>Lớp</th><th>Tên đăng nhập</th><th>Mật khẩu cấp</th><th>Mục tiêu</th><th></th></tr>
            </thead>
            <tbody>
              ${stuData.students.map((st) => `
                <tr>
                  <td><strong>${escHtml(st.full_name)}</strong></td>
                  <td>${escHtml(st.class_names || '—')}</td>
                  <td><code>${escHtml(st.username)}</code></td>
                  <td><code>${escHtml(st.plain_hint || '••••••')}</code></td>
                  <td><span class="badge badge-navy">${escHtml(st.target_tier)}</span></td>
                  <td><button type="button" class="btn btn-outline btn-xs btn-reset-pw" data-id="${st.id}" data-name="${escHtml(st.full_name)}">Đặt lại MK</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  $('#form-create-student').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/teacher/students', {
        method: 'POST',
        body: {
          full_name: $('#stu-name').value,
          username: $('#stu-user').value,
          password: $('#stu-pass').value,
          class_id: $('#stu-class').value,
          target_tier: $('#stu-tier').value,
        },
      });
      toast(`Đã cấp TK ${res.student.username} / MK: ${res.student.password}`, 'success');
      renderTeacherAccounts();
    } catch (err) { toast(err.message, 'error'); }
  });

  $('#form-bulk-student').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/teacher/students/bulk', {
        method: 'POST',
        body: { lines: $('#bulk-lines').value, class_id: $('#bulk-class').value },
      });
      toast(`Đã cấp thành công ${res.created.length} tài khoản học sinh!`, 'success');
      renderTeacherAccounts();
    } catch (err) { toast(err.message, 'error'); }
  });

  $('#form-create-class').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/teacher/classes', { method: 'POST', body: { name: $('#new-class-name').value } });
      toast(`Đã tạo lớp "${res.name}" (Mã: ${res.join_code})`, 'success');
      renderTeacherAccounts();
    } catch (err) { toast(err.message, 'error'); }
  });

  $$('.btn-reset-pw').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const res = await api(`/api/teacher/students/${btn.dataset.id}/reset-password`, { method: 'POST', body: {} });
        toast(`Mật khẩu mới của ${btn.dataset.name}: ${res.new_password}`, 'success');
        renderTeacherAccounts();
      } catch (err) { toast(err.message, 'error'); }
    });
  });

  $('#btn-export-csv').addEventListener('click', () => {
    const rows = [['Ho va ten', 'Lop', 'Ten dang nhap', 'Mat khau', 'Muc tieu']];
    stuData.students.forEach((s) => rows.push([s.full_name, s.class_names || '', s.username, s.plain_hint || '', s.target_tier]));
    const csv = '\uFEFF' + rows.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'danh_sach_tai_khoan_hoc_sinh.csv';
    a.click();
  });
}

/* ==================== TEACHER: QUESTION BANK, UPLOAD & WEB CRAWLER ==================== */
let bankSubtab = 'approved';

async function renderTeacherBank() {
  state.meta = await api('/api/meta');
  renderSidebar();

  $('#page-title').textContent = 'Ngân hàng Câu hỏi Toán & Nhập liệu Tự động';
  $('#page-subtitle').textContent = 'Quản lý kho câu hỏi chuẩn 12–4–6, tải lên Word/LaTeX/PDF và duyệt câu hỏi thu thập tự động từ web Toán.';

  const stats = state.meta.bankStats;
  $('#page-content').innerHTML = `
    <div class="subtabs">
      <button type="button" class="subtab-btn ${bankSubtab === 'approved' ? 'active' : ''}" data-sub="approved">Kho chính thức (${stats.approved})</button>
      <button type="button" class="subtab-btn ${bankSubtab === 'pending' ? 'active' : ''}" data-sub="pending">Hàng đợi duyệt Web/Import (${stats.pending})</button>
      <button type="button" class="subtab-btn ${bankSubtab === 'upload' ? 'active' : ''}" data-sub="upload">Tải Word / LaTeX / PDF & Soạn tay</button>
      <button type="button" class="subtab-btn ${bankSubtab === 'web' ? 'active' : ''}" data-sub="web">Thu thập tự động từ Web Toán</button>
    </div>
    <div id="bank-sub-stage"></div>
  `;

  $$('.subtab-btn').forEach((b) => {
    b.addEventListener('click', () => {
      bankSubtab = b.dataset.sub;
      renderTeacherBank();
    });
  });

  if (bankSubtab === 'approved') await renderBankList('APPROVED');
  else if (bankSubtab === 'pending') await renderBankList('PENDING');
  else if (bankSubtab === 'upload') await renderBankUploadAndCreate();
  else if (bankSubtab === 'web') await renderWebCrawlerPanel();
}

async function renderBankList(statusFilter) {
  const { topics } = state.meta;
  const stage = $('#bank-sub-stage');

  stage.innerHTML = `
    <div class="card">
      <div class="row-wrap" style="margin-bottom:14px">
        <select id="flt-topic" style="padding:8px 10px;border-radius:8px;border:1px solid var(--border-strong)">
          <option value="">Tất cả chuyên đề</option>
          ${topics.map((t) => `<option value="${t.id}">Lớp ${t.grade} · ${escHtml(t.short_name)}</option>`).join('')}
        </select>
        <select id="flt-type" style="padding:8px 10px;border-radius:8px;border:1px solid var(--border-strong)">
          <option value="">Tất cả 3 dạng</option>
          <option value="MCQ">Phần I · MCQ</option>
          <option value="TRUE_FALSE">Phần II · Đúng/Sai</option>
          <option value="SHORT_ANSWER">Phần III · Trả lời ngắn</option>
        </select>
        <select id="flt-diff" style="padding:8px 10px;border-radius:8px;border:1px solid var(--border-strong)">
          <option value="">Tất cả mức độ</option>
          <option value="NB">Nhận biết (NB)</option>
          <option value="TH">Thông hiểu (TH)</option>
          <option value="VD">Vận dụng (VD)</option>
          <option value="VDC">Vận dụng cao (VDC)</option>
        </select>
        <input type="text" id="flt-search" placeholder="Tìm theo từ khóa đề bài..." style="flex:1;min-width:200px;padding:8px 12px;border-radius:8px;border:1px solid var(--border-strong)" />
        <button type="button" class="btn btn-outline btn-sm" id="btn-flt-apply">Lọc</button>
      </div>
      <div id="question-list-body" class="stack-md"></div>
    </div>
  `;

  const loadList = async () => {
    const q = new URLSearchParams({
      status: statusFilter,
      topic_id: $('#flt-topic').value,
      question_type: $('#flt-type').value,
      difficulty: $('#flt-diff').value,
      search: $('#flt-search').value.trim(),
    });
    const res = await api(`/api/questions?${q.toString()}`);
    const body = $('#question-list-body');
    if (res.questions.length === 0) {
      body.innerHTML = `<p class="muted">${statusFilter === 'PENDING' ? 'Hàng đợi kiểm duyệt đang trống! Hãy sang mục "Thu thập tự động từ Web Toán" hoặc tải file lên.' : 'Không có câu hỏi nào khớp bộ lọc.'}</p>`;
      return;
    }

    body.innerHTML = res.questions.map((item) => {
      let ansPreview = '';
      if (item.question_type === 'MCQ') {
        ansPreview = (item.payload.options || []).map((o) => `<span style="margin-right:12px;${o.key === item.payload.correct ? 'color:var(--emerald);font-weight:700' : ''}">${o.key}. ${o.text}</span>`).join('');
      } else if (item.question_type === 'TRUE_FALSE') {
        ansPreview = (item.payload.statements || []).map((s) => `<div class="text-sm"><strong>${s.key})</strong> ${s.text} — <strong style="color:${s.isTrue ? 'var(--emerald)' : 'var(--crimson)'}">${s.isTrue ? 'Đúng' : 'Sai'}</strong></div>`).join('');
      } else {
        ansPreview = `<div class="text-sm">Đáp án chuẩn: <strong style="color:var(--emerald)">${escHtml(item.payload.answer)}</strong></div>`;
      }

      return `
        <div class="question-card" style="margin-bottom:0">
          <div class="question-head">
            <div class="row-wrap">
              <span class="badge badge-navy">${typeLabel(item.question_type)}</span>
              <span class="badge badge-slate">${escHtml(item.topic_short)}</span>
              ${diffBadge(item.difficulty)}
              ${item.source_type === 'WEB_CRAWLER' ? `<span class="badge badge-amber">Nguồn Web</span>` : ''}
            </div>
            <div class="row-wrap">
              ${statusFilter === 'PENDING' ? `
                <button type="button" class="btn btn-emerald btn-xs btn-approve-q" data-id="${item.id}">Duyệt vào kho</button>
                <button type="button" class="btn btn-danger btn-xs btn-reject-q" data-id="${item.id}">Từ chối</button>
              ` : `
                <button type="button" class="btn btn-ghost btn-xs btn-delete-q" data-id="${item.id}">Xóa</button>
              `}
            </div>
          </div>
          <div class="question-stem">${item.content_latex}</div>
          <div style="margin-bottom:6px">${ansPreview}</div>
          ${item.explanation_latex ? `<div class="text-xs muted"><strong>Lời giải:</strong> ${item.explanation_latex}</div>` : ''}
          ${item.source_url ? `<div class="text-xs muted" style="margin-top:4px">Nguồn: ${escHtml(item.source_url)}</div>` : ''}
        </div>
      `;
    }).join('');

    renderMath(body);

    $$('.btn-approve-q').forEach((b) => b.addEventListener('click', async () => {
      await api(`/api/questions/${b.dataset.id}`, { method: 'PATCH', body: { status: 'APPROVED' } });
      toast('Đã duyệt câu hỏi vào Ngân hàng chính thức!', 'success');
      renderTeacherBank();
    }));
    $$('.btn-reject-q').forEach((b) => b.addEventListener('click', async () => {
      await api(`/api/questions/${b.dataset.id}`, { method: 'PATCH', body: { status: 'REJECTED' } });
      toast('Đã loại bỏ câu hỏi khỏi hàng đợi.', 'info');
      renderTeacherBank();
    }));
    $$('.btn-delete-q').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Xóa vĩnh viễn câu hỏi này khỏi ngân hàng?')) return;
      await api(`/api/questions/${b.dataset.id}`, { method: 'DELETE' });
      toast('Đã xóa câu hỏi.', 'info');
      renderTeacherBank();
    }));
  };

  $('#btn-flt-apply').addEventListener('click', loadList);
  $('#flt-topic').addEventListener('change', loadList);
  $('#flt-type').addEventListener('change', loadList);
  $('#flt-diff').addEventListener('change', loadList);
  await loadList();
}

async function renderBankUploadAndCreate() {
  const { topics, skillTags } = state.meta;
  $('#bank-sub-stage').innerHTML = `
    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Tải lên đề Word (.docx), LaTeX (.tex) hoặc PDF (.pdf)</h2>
        </div>
        <p class="text-sm muted" style="margin-bottom:12px">
          Hỗ trợ tự động bóc tách đề Toán chuẩn gói <code>ex_test</code> (<code>\\choice</code>, <code>\\choiceTF</code>, <code>\\shortans</code>), file Word chứa công thức OMML/MathType và đề PDF 3 phần.
        </p>
        <div class="row-wrap" style="margin-bottom:14px">
          <a class="btn btn-outline btn-xs" href="/api/templates/latex" download>Tải mẫu LaTeX (.tex ex_test)</a>
          <a class="btn btn-outline btn-xs" href="/api/templates/text" download>Tải mẫu Đề 12-4-6 (.txt)</a>
        </div>

        <form id="form-upload-file" class="form-stack" style="margin-top:0">
          <label class="field">
            <span>Chọn tệp (.docx, .tex, .pdf, .txt)</span>
            <input type="file" id="ingest-file" accept=".docx,.tex,.pdf,.txt" />
          </label>
          <label class="field">
            <span>Hoặc dán trực tiếp nội dung LaTeX ex_test / văn bản đề thi</span>
            <textarea id="ingest-paste" rows="6" placeholder="Dán mã \\begin{ex}...\\end{ex} hoặc nội dung Câu 1. A. B. C. D. Đáp án: A ..."></textarea>
          </label>
          <label class="row-wrap text-sm" style="cursor:pointer">
            <input type="checkbox" id="ingest-auto-approve" checked />
            <span>Duyệt thẳng vào Ngân hàng chính thức (bỏ chọn để đưa vào Hàng đợi kiểm duyệt)</span>
          </label>
          <button type="submit" class="btn btn-primary">Phân tích & Nhập câu hỏi</button>
        </form>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Soạn thủ công câu hỏi Toán (Xem trước KaTeX)</h2>
        </div>
        <form id="form-manual-q" class="form-stack" style="margin-top:0">
          <div class="grid-2" style="margin-bottom:0;gap:10px">
            <label class="field">
              <span>Dạng câu hỏi</span>
              <select id="mq-type">
                <option value="MCQ">Phần I · Nhiều lựa chọn (A/B/C/D)</option>
                <option value="TRUE_FALSE">Phần II · Đúng/Sai (4 ý)</option>
                <option value="SHORT_ANSWER">Phần III · Trả lời ngắn</option>
              </select>
            </label>
            <label class="field">
              <span>Mức độ nhận thức</span>
              <select id="mq-diff">
                <option value="NB">Nhận biết (NB)</option>
                <option value="TH" selected>Thông hiểu (TH)</option>
                <option value="VD">Vận dụng (VD)</option>
                <option value="VDC">Vận dụng cao (VDC)</option>
              </select>
            </label>
          </div>
          <div class="grid-2" style="margin-bottom:0;gap:10px">
            <label class="field">
              <span>Chuyên đề</span>
              <select id="mq-topic">
                ${topics.map((t) => `<option value="${t.id}">Lớp ${t.grade} · ${escHtml(t.short_name)}</option>`).join('')}
              </select>
            </label>
            <label class="field">
              <span>Dạng toán (để ghép câu tương tự)</span>
              <select id="mq-skill"></select>
            </label>
          </div>

          <label class="field">
            <span>Đề bài (hỗ trợ LaTeX trong dấu <code>$...$</code>)</span>
            <textarea id="mq-content" rows="3" required placeholder="Ví dụ: Tính tích phân $I = \\int_0^1 2x\\,\\mathrm{d}x$."></textarea>
          </label>

          <div class="katex-preview-box" id="mq-preview"><span class="muted text-xs">Xem trước công thức Toán hiển thị tại đây...</span></div>

          <div id="mq-dynamic-fields"></div>

          <label class="field">
            <span>Lời giải chi tiết (tùy chọn)</span>
            <textarea id="mq-explain" rows="2" placeholder="Nhập lời giải bằng LaTeX..."></textarea>
          </label>
          <button type="submit" class="btn btn-emerald">Lưu câu hỏi vào ngân hàng</button>
        </form>
      </div>
    </div>
  `;

  const syncSkills = () => {
    const tid = $('#mq-topic').value;
    const filtered = skillTags.filter((s) => s.topic_id === tid);
    $('#mq-skill').innerHTML = filtered.map((s) => `<option value="${s.id}">${escHtml(s.name)}</option>`).join('');
  };

  const renderDynamicFields = () => {
    const t = $('#mq-type').value;
    if (t === 'MCQ') {
      $('#mq-dynamic-fields').innerHTML = `
        <div class="grid-2" style="margin-bottom:0;gap:8px">
          <input type="text" id="opt-A" placeholder="Phương án A (ví dụ: $1$)" required style="padding:8px;border:1px solid var(--border-strong);border-radius:6px" />
          <input type="text" id="opt-B" placeholder="Phương án B" required style="padding:8px;border:1px solid var(--border-strong);border-radius:6px" />
          <input type="text" id="opt-C" placeholder="Phương án C" required style="padding:8px;border:1px solid var(--border-strong);border-radius:6px" />
          <input type="text" id="opt-D" placeholder="Phương án D" required style="padding:8px;border:1px solid var(--border-strong);border-radius:6px" />
        </div>
        <label class="field" style="margin-top:8px"><span>Đáp án đúng</span>
          <select id="opt-correct"><option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option></select>
        </label>
      `;
    } else if (t === 'TRUE_FALSE') {
      $('#mq-dynamic-fields').innerHTML = ['a', 'b', 'c', 'd'].map((k) => `
        <div class="row-wrap" style="margin-bottom:6px">
          <strong style="width:22px">${k})</strong>
          <input type="text" id="tf-text-${k}" placeholder="Nội dung mệnh đề ${k}..." required style="flex:1;padding:7px 10px;border:1px solid var(--border-strong);border-radius:6px" />
          <select id="tf-val-${k}" style="padding:7px;border:1px solid var(--border-strong);border-radius:6px">
            <option value="true">Đúng</option><option value="false">Sai</option>
          </select>
        </div>
      `).join('');
    } else {
      $('#mq-dynamic-fields').innerHTML = `
        <label class="field"><span>Đáp án số chuẩn (tối đa 4 ký tự theo phiếu tô)</span>
          <input type="text" id="sa-ans" placeholder="Ví dụ: 12 hoặc -2,5" required />
        </label>
      `;
    }
  };

  syncSkills();
  renderDynamicFields();
  $('#mq-topic').addEventListener('change', syncSkills);
  $('#mq-type').addEventListener('change', renderDynamicFields);
  $('#mq-content').addEventListener('input', () => {
    const val = $('#mq-content').value.trim();
    const box = $('#mq-preview');
    box.innerHTML = val ? val : '<span class="muted text-xs">Xem trước công thức Toán hiển thị tại đây...</span>';
    renderMath(box);
  });

  $('#form-upload-file').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData();
    const file = $('#ingest-file').files[0];
    if (file) fd.append('file', file);
    fd.append('raw_text', $('#ingest-paste').value);
    fd.append('auto_approve', $('#ingest-auto-approve').checked ? 'true' : 'false');

    try {
      const res = await api('/api/ingest/upload', { method: 'POST', body: fd });
      toast(`Nhập thành công ${res.inserted} câu hỏi (${res.inputType})${res.skippedDup ? `, bỏ qua ${res.skippedDup} câu trùng` : ''}!`, 'success');
      bankSubtab = res.statusAssigned === 'PENDING' ? 'pending' : 'approved';
      renderTeacherBank();
    } catch (err) { toast(err.message, 'error'); }
  });

  $('#form-manual-q').addEventListener('submit', async (e) => {
    e.preventDefault();
    const qType = $('#mq-type').value;
    let payload;
    if (qType === 'MCQ') {
      payload = {
        options: ['A', 'B', 'C', 'D'].map((k) => ({ key: k, text: $(`#opt-${k}`).value.trim() })),
        correct: $('#opt-correct').value,
      };
    } else if (qType === 'TRUE_FALSE') {
      payload = {
        statements: ['a', 'b', 'c', 'd'].map((k, idx) => ({
          key: k,
          text: $(`#tf-text-${k}`).value.trim(),
          isTrue: $(`#tf-val-${k}`).value === 'true',
          difficulty: idx < 2 ? 'NB' : idx === 2 ? 'TH' : 'VD',
        })),
      };
    } else {
      payload = { answer: $('#sa-ans').value.trim().replace(',', '.'), tolerance: 0.01 };
    }

    try {
      await api('/api/questions', {
        method: 'POST',
        body: {
          topic_id: $('#mq-topic').value,
          skill_tag_id: $('#mq-skill').value,
          question_type: qType,
          difficulty: $('#mq-diff').value,
          content_latex: $('#mq-content').value,
          explanation_latex: $('#mq-explain').value,
          payload,
        },
      });
      toast('Đã thêm câu hỏi mới vào Ngân hàng!', 'success');
      bankSubtab = 'approved';
      renderTeacherBank();
    } catch (err) { toast(err.message, 'error'); }
  });
}

async function renderWebCrawlerPanel() {
  const { webSources } = state.meta;
  const jobsData = await api('/api/ingest/jobs');

  $('#bank-sub-stage').innerHTML = `
    <div class="stack-lg">
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Các nguồn Web Toán THPT đã cấu hình Adapter</h2>
            <p class="muted text-sm">Mọi câu hỏi thu thập từ web đều tự động lọc trùng lặp, gắn nhãn Chuyên đề/Mức độ và đưa vào <strong>Hàng đợi kiểm duyệt</strong> để giáo viên duyệt trước khi dùng.</p>
          </div>
        </div>

        <div class="grid-3" style="margin-bottom:16px">
          ${webSources.map((src) => `
            <div class="tier-card">
              <div class="tier-card-title">
                <span>${escHtml(src.name)}</span>
                <span class="badge badge-navy">${escHtml(src.adapter_type)}</span>
              </div>
              <p class="text-xs muted">${escHtml(src.description)}</p>
              <div class="text-xs muted">Lần lấy gần nhất: ${src.last_fetched_at ? src.last_fetched_at.slice(0, 16) : 'Chưa chạy'}</div>
              <button type="button" class="btn btn-primary btn-sm btn-crawl-src" data-src="${src.id}">Thu thập câu hỏi mới</button>
            </div>
          `).join('')}
        </div>

        <div class="divider"><span>Hoặc nhập URL bài đề Toán bất kỳ</span></div>
        <form id="form-crawl-custom" class="row-wrap">
          <input type="url" id="custom-crawl-url" placeholder="https://www.mathvn.com/..." required style="flex:1;padding:10px 12px;border-radius:8px;border:1px solid var(--border-strong)" />
          <button type="submit" class="btn btn-amber">Quét URL này</button>
        </form>
      </div>

      <div class="card">
        <div class="card-header"><h2 class="card-title">Nhật ký thu thập & Nhập liệu gần đây</h2></div>
        ${jobsData.jobs.length === 0 ? '<p class="muted">Chưa có lượt nhập liệu nào.</p>' : `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Thời gian</th><th>Loại</th><th>Nguồn</th><th>Số câu mới</th><th>Ghi chú</th></tr></thead>
              <tbody>
                ${jobsData.jobs.map((j) => `
                  <tr>
                    <td>${j.created_at.slice(0, 16)}</td>
                    <td><span class="badge badge-slate">${escHtml(j.input_type)}</span></td>
                    <td>${escHtml(j.source_label)}</td>
                    <td><strong>+${j.extracted_count}</strong></td>
                    <td class="text-xs muted">${escHtml(j.notes || '')}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    </div>
  `;

  $$('.btn-crawl-src').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      btn.textContent = 'Đang thu thập...';
      try {
        const res = await api('/api/ingest/web', { method: 'POST', body: { source_id: btn.dataset.src } });
        toast(`${res.note} (+${res.inserted} câu mới vào Hàng đợi duyệt)`, 'success');
        bankSubtab = 'pending';
        renderTeacherBank();
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
        btn.textContent = 'Thu thập câu hỏi mới';
      }
    });
  });

  $('#form-crawl-custom').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/ingest/web', { method: 'POST', body: { custom_url: $('#custom-crawl-url').value } });
      toast(`Đã lấy +${res.inserted} câu từ URL vào Hàng đợi duyệt!`, 'success');
      bankSubtab = 'pending';
      renderTeacherBank();
    } catch (err) { toast(err.message, 'error'); }
  });
}

/* ==================== TEACHER: CREATE, ASSIGN & PRINT EXAMS ==================== */
async function renderTeacherExams() {
  const [clsData, examData] = await Promise.all([
    api('/api/teacher/classes'),
    api('/api/exams'),
  ]);
  const { topics } = state.meta;

  $('#page-title').textContent = 'Tạo, Giao đề cho Lớp & In đề A4';
  $('#page-subtitle').textContent = 'Sinh đề thi thử 12–4–6 mức 5+/7+/9+ hoặc đề chuyên đề, giao trực tiếp cho học sinh và xuất bản in PDF.';

  $('#page-content').innerHTML = `
    <div class="stack-lg">
      <div class="card">
        <div class="card-header"><h2 class="card-title">Tạo đề mới & Giao cho lớp</h2></div>
        <form id="form-teacher-gen-exam" class="form-stack" style="margin-top:0">
          <div class="grid-2" style="margin-bottom:0;gap:12px">
            <label class="field">
              <span>Tên đề thi</span>
              <input type="text" id="te-title" placeholder="Ví dụ: Đề thi thử TN THPT Số 02 — Mức 7+" />
            </label>
            <label class="field">
              <span>Loại đề</span>
              <select id="te-mode">
                <option value="MOCK_GRAD">Đề thi thử Tốt nghiệp THPT (Tổng hợp 12–4–6)</option>
                <option value="TOPIC_PRACTICE">Đề luyện theo Chuyên đề chọn lọc</option>
              </select>
            </label>
          </div>

          <div class="grid-3" style="margin-bottom:0;gap:12px">
            <label class="field">
              <span>Mức độ mục tiêu</span>
              <select id="te-tier">
                <option value="5+">Mức 5+ (Nền tảng)</option>
                <option value="7+" selected>Mức 7+ (Khá giỏi)</option>
                <option value="9+">Mức 9+ (Phân hóa cao)</option>
              </select>
            </label>
            <label class="field">
              <span>Cấu trúc</span>
              <select id="te-compact">
                <option value="false">Chuẩn 12–4–6 (90 phút)</option>
                <option value="true">Rút gọn 6–2–3 (45 phút)</option>
              </select>
            </label>
            <label class="field">
              <span>Giao cho lớp</span>
              <select id="te-class">
                ${clsData.classes.map((c) => `<option value="${c.id}">${escHtml(c.name)}</option>`).join('')}
              </select>
            </label>
          </div>

          <div id="te-topics-wrap" hidden>
            <div class="text-sm" style="font-weight:600;margin-bottom:6px">Chọn chuyên đề đưa vào đề:</div>
            <div class="topic-check-grid">
              ${topics.map((t) => `<label class="topic-check-item"><input type="checkbox" class="te-topic-chk" value="${t.id}" checked /><span>Lớp ${t.grade}: ${escHtml(t.short_name)}</span></label>`).join('')}
            </div>
          </div>

          <button type="submit" class="btn btn-primary">Sinh đề & Giao ngay cho lớp</button>
        </form>
      </div>

      <div class="card">
        <div class="card-header"><h2 class="card-title">Danh sách đề đã tạo (${examData.exams.length})</h2></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Tên đề</th><th>Loại</th><th>Mức</th><th>Lớp giao</th><th>Số câu</th><th>Lượt làm</th><th></th></tr>
            </thead>
            <tbody>
              ${examData.exams.map((ex) => `
                <tr>
                  <td><strong>${escHtml(ex.title)}</strong></td>
                  <td><span class="badge badge-slate">${ex.exam_mode === 'MOCK_GRAD' ? 'Thi thử TN' : ex.exam_mode === 'TOPIC_PRACTICE' ? 'Chuyên đề' : 'Luyện lỗi sai'}</span></td>
                  <td><span class="badge badge-navy">${escHtml(ex.target_tier)}</span></td>
                  <td>${escHtml(ex.class_name || 'Tự luyện')}</td>
                  <td>${ex.question_count}</td>
                  <td>${ex.attempt_count}</td>
                  <td><button type="button" class="btn btn-outline btn-sm btn-preview-print" data-id="${ex.id}">Xem đề & In PDF</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  $('#te-mode').addEventListener('change', () => {
    $('#te-topics-wrap').hidden = $('#te-mode').value !== 'TOPIC_PRACTICE';
  });

  $('#form-teacher-gen-exam').addEventListener('submit', async (e) => {
    e.preventDefault();
    const mode = $('#te-mode').value;
    const topicIds = mode === 'TOPIC_PRACTICE' ? $$('.te-topic-chk:checked').map((c) => c.value) : [];
    try {
      const res = await api('/api/exams/generate', {
        method: 'POST',
        body: {
          title: $('#te-title').value.trim() || undefined,
          exam_mode: mode,
          target_tier: $('#te-tier').value,
          compact: $('#te-compact').value === 'true',
          topic_ids: topicIds,
          assign_class_id: $('#te-class').value,
        },
      });
      toast(`Đã tạo và giao đề "${res.title}"!`, 'success');
      renderTeacherExams();
    } catch (err) { toast(err.message, 'error'); }
  });

  $$('.btn-preview-print').forEach((btn) => {
    btn.addEventListener('click', () => renderPrintableExam(btn.dataset.id));
  });
}

async function renderPrintableExam(examId) {
  const data = await api(`/api/exams/${examId}?preview=true`);
  const p1 = data.items.filter((i) => i.part_number === 1);
  const p2 = data.items.filter((i) => i.part_number === 2);
  const p3 = data.items.filter((i) => i.part_number === 3);

  $('#page-title').textContent = `Bản xem trước & In đề: ${data.exam.title}`;
  $('#page-subtitle').textContent = 'Định dạng chuẩn A4 kèm bảng đáp án cuối đề dành cho Giáo viên.';
  $('#topbar-actions').innerHTML = `
    <button type="button" class="btn btn-outline btn-sm no-print" id="btn-back-exams">Quay lại</button>
    <button type="button" class="btn btn-primary btn-sm no-print" onclick="window.print()">In / Lưu PDF</button>
  `;
  $('#btn-back-exams').addEventListener('click', () => navigate('teacher-exams'));

  $('#page-content').innerHTML = `
    <div class="card" style="padding:28px">
      <div style="text-align:center;border-bottom:2px solid var(--navy);padding-bottom:14px;margin-bottom:20px">
        <div style="font-weight:700;font-size:1.2rem;text-transform:uppercase">${escHtml(data.exam.title)}</div>
        <div class="text-sm muted" style="margin-top:4px">Môn: TOÁN THPT · Thời gian làm bài: ${data.exam.duration_minutes} phút · Cấu trúc ${p1.length}–${p2.length}–${p3.length} (Mức ${escHtml(data.exam.target_tier)})</div>
      </div>

      ${p1.length ? `
        <h3 style="margin-bottom:10px;color:var(--navy)">PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn (${p1.length} câu)</h3>
        ${p1.map((item) => `
          <div style="margin-bottom:14px">
            <div><strong>Câu ${item.order_index}.</strong> ${item.content_latex}</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px;padding-left:14px">
              ${item.payload.options.map((o) => `<div><strong>${o.key}.</strong> ${o.text}</div>`).join('')}
            </div>
          </div>
        `).join('')}
      ` : ''}

      ${p2.length ? `
        <h3 style="margin:20px 0 10px;color:var(--navy)">PHẦN II. Câu trắc nghiệm đúng sai (${p2.length} câu)</h3>
        ${p2.map((item) => `
          <div style="margin-bottom:14px">
            <div><strong>Câu ${item.order_index}.</strong> ${item.content_latex}</div>
            <div style="padding-left:14px;margin-top:6px">
              ${item.payload.statements.map((st) => `<div><strong>${st.key})</strong> ${st.text}</div>`).join('')}
            </div>
          </div>
        `).join('')}
      ` : ''}

      ${p3.length ? `
        <h3 style="margin:20px 0 10px;color:var(--navy)">PHẦN III. Câu trắc nghiệm trả lời ngắn (${p3.length} câu)</h3>
        ${p3.map((item) => `
          <div style="margin-bottom:12px">
            <strong>Câu ${item.order_index}.</strong> ${item.content_latex}
          </div>
        `).join('')}
      ` : ''}

      <div style="margin-top:26px;padding-top:16px;border-top:1px dashed var(--border-strong)">
        <h3 style="margin-bottom:10px;color:var(--emerald)">BẢNG ĐÁP ÁN CHUẨN (DÀNH CHO GIÁO VIÊN)</h3>
        ${p1.length ? `<p class="text-sm" style="margin-bottom:6px"><strong>Phần I:</strong> ${p1.map((i) => `${i.order_index}.${i.payload.correct}`).join(' · ')}</p>` : ''}
        ${p2.length ? `<p class="text-sm" style="margin-bottom:6px"><strong>Phần II:</strong> ${p2.map((i) => `Câu ${i.order_index}: ${i.payload.statements.map((s) => (s.isTrue ? 'Đ' : 'S')).join('')}`).join(' · ')}</p>` : ''}
        ${p3.length ? `<p class="text-sm"><strong>Phần III:</strong> ${p3.map((i) => `Câu ${i.order_index}: ${i.payload.answer}`).join(' · ')}</p>` : ''}
      </div>
    </div>
  `;

  renderMath($('#page-content'));
}

/* ==================== BOOTSTRAP ==================== */
document.addEventListener('DOMContentLoaded', async () => {
  $('#login-form').addEventListener('submit', (e) => {
    e.preventDefault();
    performLogin($('#login-username').value, $('#login-password').value);
  });

  $$('.demo-btn').forEach((btn) => {
    btn.addEventListener('click', () => performLogin(btn.dataset.user, btn.dataset.pass));
  });

  $('#btn-logout').addEventListener('click', logout);
  $('#modal-close').addEventListener('click', closeModal);
  $('#modal-backdrop').addEventListener('click', (e) => {
    if (e.target === $('#modal-backdrop')) closeModal();
  });

  if (state.token) {
    try {
      const me = await api('/api/auth/me');
      state.user = me.user;
      await enterApp();
    } catch {
      logout();
    }
  }
});
