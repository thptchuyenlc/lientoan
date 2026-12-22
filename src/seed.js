const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { db } = require('./db');
const { hashContent } = require('./parsers');
const { gradeExamSubmission } = require('./grading');

const TOPICS = [
  { id: 't12_hamso', grade: 12, name: 'Ứng dụng đạo hàm khảo sát & vẽ đồ thị hàm số', short_name: 'Hàm số 12', display_order: 1 },
  { id: 't12_oxyz_vecto', grade: 12, name: 'Vectơ và hệ trục tọa độ trong không gian Oxyz', short_name: 'Vectơ Oxyz', display_order: 2 },
  { id: 't12_thongke', grade: 12, name: 'Các số đặc trưng đo mức độ phân tán mẫu số liệu ghép nhóm', short_name: 'Thống kê 12', display_order: 3 },
  { id: 't12_tichphan', grade: 12, name: 'Nguyên hàm và Tích phân — Ứng dụng hình học', short_name: 'Tích phân', display_order: 4 },
  { id: 't12_oxyz_pt', grade: 12, name: 'Phương trình mặt phẳng, đường thẳng và mặt cầu Oxyz', short_name: 'Hình Oxyz', display_order: 5 },
  { id: 't12_xacsuat', grade: 12, name: 'Xác suất có điều kiện và Công thức Bayes', short_name: 'Xác suất Bayes', display_order: 6 },
  { id: 't11_mulog', grade: 11, name: 'Hàm số mũ và Hàm số Lôgarit', short_name: 'Mũ & Lôgarit', display_order: 7 },
  { id: 't11_dayso', grade: 11, name: 'Dãy số, Cấp số cộng và Cấp số nhân', short_name: 'CSC & CSN', display_order: 8 },
  { id: 't11_luonggiac', grade: 11, name: 'Hàm số lượng giác và Phương trình lượng giác', short_name: 'Lượng giác', display_order: 9 },
  { id: 't11_khonggian', grade: 11, name: 'Quan hệ vuông góc, góc & khoảng cách trong không gian', short_name: 'Hình KG 11', display_order: 10 },
  { id: 't10_tohop', grade: 10, name: 'Đại số tổ hợp và Xác suất cổ điển', short_name: 'Tổ hợp & XS', display_order: 11 },
  { id: 't10_hbpt', grade: 10, name: 'Hệ bất phương trình bậc nhất hai ẩn & Tối ưu thực tế', short_name: 'Quy hoạch TT', display_order: 12 },
];

const SKILL_TAGS = [
  { id: 'sk_don_dieu', topic_id: 't12_hamso', code: 'HS_DD', name: 'Tính đơn điệu của hàm số' },
  { id: 'sk_cuctri', topic_id: 't12_hamso', code: 'HS_CT', name: 'Cực trị của hàm số' },
  { id: 'sk_tiemcan', topic_id: 't12_hamso', code: 'HS_TC', name: 'Đường tiệm cận của đồ thị hàm số' },
  { id: 'sk_gtln_gtnn', topic_id: 't12_hamso', code: 'HS_MAXMIN', name: 'GTLN, GTNN & Bài toán tối ưu' },
  { id: 'sk_vecto_oxyz', topic_id: 't12_oxyz_vecto', code: 'OXYZ_VT', name: 'Tọa độ điểm, vectơ & tích vô hướng' },
  { id: 'sk_ghepnhom', topic_id: 't12_thongke', code: 'TK_GN', name: 'Khoảng biến thiên, tứ phân vị, phương sai' },
  { id: 'sk_tichphan_cb', topic_id: 't12_tichphan', code: 'TP_CB', name: 'Nguyên hàm & Tính tích phân xác định' },
  { id: 'sk_ungdung_tp', topic_id: 't12_tichphan', code: 'TP_UD', name: 'Diện tích hình phẳng & Thể tích tròn xoay' },
  { id: 'sk_matphang_dt', topic_id: 't12_oxyz_pt', code: 'OXYZ_MPDT', name: 'Phương trình mặt phẳng, đường thẳng & khoảng cách' },
  { id: 'sk_matcau', topic_id: 't12_oxyz_pt', code: 'OXYZ_MC', name: 'Phương trình mặt cầu & vị trí tương đối' },
  { id: 'sk_bayes', topic_id: 't12_xacsuat', code: 'XS_BAYES', name: 'Xác suất có điều kiện & Công thức Bayes' },
  { id: 'sk_pt_mulog', topic_id: 't11_mulog', code: 'ML_PT', name: 'Phương trình & Bất phương trình Mũ - Lôgarit' },
  { id: 'sk_csc_csn', topic_id: 't11_dayso', code: 'DS_CSC', name: 'Cấp số cộng & Cấp số nhân' },
  { id: 'sk_pt_lg', topic_id: 't11_luonggiac', code: 'LG_PT', name: 'Phương trình lượng giác cơ bản' },
  { id: 'sk_goc_kc_kg', topic_id: 't11_khonggian', code: 'KG_GKC', name: 'Góc, khoảng cách & Thể tích khối đa diện' },
  { id: 'sk_dem_xs', topic_id: 't10_tohop', code: 'TH_XS', name: 'Quy tắc đếm, Tổ hợp & Xác suất cổ điển' },
  { id: 'sk_qhtt', topic_id: 't10_hbpt', code: 'HBPT_OPT', name: 'Miền nghiệm & Bài toán tối ưu tuyến tính' },
];

const WEB_SOURCES = [
  { id: 'mathvn', name: 'MathVN.com', base_url: 'https://www.mathvn.com/p/de-thi-thu-toan.html', adapter_type: 'HTML_MATHJAX', description: 'Đề thi thử Toán THPT 2025–2027 đăng trực tiếp HTML + công thức MathJax/LaTeX.' },
  { id: 'toanmath', name: 'ToanMath.com', base_url: 'https://toanmath.com/de-thi-thu-thpt-mon-toan', adapter_type: 'PDF_OCR', description: 'Kho đề thi thử các trường/Sở GD&ĐT & chuyên đề GDPT 2018 lớn nhất.' },
  { id: 'vndoc', name: 'VnDoc.com', base_url: 'https://vndoc.com/de-thi-thu-tot-nghiep-thpt-mon-toan', adapter_type: 'HTML_DOCX', description: 'Đề ôn thi cấu trúc 12-4-6 kèm đáp án chi tiết dạng HTML, Word và PDF.' },
  { id: 'loigiaihay', name: 'Loigiaihay.com', base_url: 'https://loigiaihay.com/de-thi-thu-thpt-mon-toan-moi-nhat-e38718.html', adapter_type: 'HTML_MATHJAX', description: 'Đề thi thử các Sở GD&ĐT kèm lời giải từng câu chi tiết.' },
  { id: 'toannbv', name: 'ToanNBV.vn (Nguyễn Bảo Vương)', base_url: 'https://www.toannbv.vn/', adapter_type: 'DOCX_BANK', description: 'Ngân hàng câu hỏi tách từ đề thi thử theo từng chuyên đề Toán 10–11–12.' },
];

/**
 * Ngân hàng 68 câu hỏi Toán THPT chuẩn chương trình GDPT 2018 (đủ 3 dạng MCQ, Đúng/Sai, Trả lời ngắn)
 * Thiết kế có cặp/nhóm câu hỏi cùng (Chuyên đề, Dạng toán, Mức độ) để phục vụ sinh câu tương tự!
 */
const SEED_QUESTIONS = [
  // ================= PHẦN I: TRẮC NGHIỆM NHIỀU LỰA CHỌN (34 CÂU: NB, TH, VD) =================
  // --- NB (14 câu) ---
  {
    id: 'q_mcq_01', topic_id: 't12_hamso', skill_tag_id: 'sk_don_dieu', question_type: 'MCQ', difficulty: 'NB',
    content_latex: 'Cho hàm số $y = f(x)$ có đạo hàm $f\'(x) = x(x - 2)$ với mọi $x \\in \\mathbb{R}$. Hàm số đã cho nghịch biến trên khoảng nào dưới đây?',
    payload: { options: [{ key: 'A', text: '$(0; 2)$' }, { key: 'B', text: '$(-\\infty; 0)$' }, { key: 'C', text: '$(2; +\\infty)$' }, { key: 'D', text: '$(-2; 0)$' }], correct: 'A' },
    explanation_latex: 'Ta có $f\'(x) < 0 \\Leftrightarrow x(x-2) < 0 \\Leftrightarrow 0 < x < 2$. Vậy hàm số nghịch biến trên $(0; 2)$.',
  },
  {
    id: 'q_mcq_02', topic_id: 't12_hamso', skill_tag_id: 'sk_don_dieu', question_type: 'MCQ', difficulty: 'NB',
    content_latex: 'Cho hàm số $y = g(x)$ có đạo hàm $g\'(x) = (x + 1)(x - 3)$ với mọi $x \\in \\mathbb{R}$. Hàm số đã cho nghịch biến trên khoảng nào dưới đây?',
    payload: { options: [{ key: 'A', text: '$(-1; 3)$' }, { key: 'B', text: '$(3; +\\infty)$' }, { key: 'C', text: '$(-\\infty; -1)$' }, { key: 'D', text: '$(0; 4)$' }], correct: 'A' },
    explanation_latex: 'Ta có $g\'(x) < 0 \\Leftrightarrow (x+1)(x-3) < 0 \\Leftrightarrow -1 < x < 3$.',
  },
  {
    id: 'q_mcq_03', topic_id: 't12_hamso', skill_tag_id: 'sk_tiemcan', question_type: 'MCQ', difficulty: 'NB',
    content_latex: 'Tiệm cận đứng của đồ thị hàm số $y = \\dfrac{2x + 1}{x - 3}$ là đường thẳng có phương trình:',
    payload: { options: [{ key: 'A', text: '$x = 3$' }, { key: 'B', text: '$x = 2$' }, { key: 'C', text: '$y = 2$' }, { key: 'D', text: '$x = -3$' }], correct: 'A' },
    explanation_latex: 'Nghiệm mẫu là $x = 3$ không phải nghiệm tử, nên tiệm cận đứng là $x = 3$.',
  },
  {
    id: 'q_mcq_04', topic_id: 't12_hamso', skill_tag_id: 'sk_tiemcan', question_type: 'MCQ', difficulty: 'NB',
    content_latex: 'Tiệm cận ngang của đồ thị hàm số $y = \\dfrac{3x - 5}{x + 2}$ là đường thẳng có phương trình:',
    payload: { options: [{ key: 'A', text: '$y = 3$' }, { key: 'B', text: '$y = -2$' }, { key: 'C', text: '$x = -2$' }, { key: 'D', text: '$y = -\\dfrac{5}{2}$' }], correct: 'A' },
    explanation_latex: 'Ta có $\\lim_{x \\to \\pm\\infty} \\dfrac{3x-5}{x+2} = 3$, suy ra tiệm cận ngang là $y = 3$.',
  },
  {
    id: 'q_mcq_05', topic_id: 't12_tichphan', skill_tag_id: 'sk_tichphan_cb', question_type: 'MCQ', difficulty: 'NB',
    content_latex: 'Họ tất cả các nguyên hàm của hàm số $f(x) = 3x^2 + 2$ là:',
    payload: { options: [{ key: 'A', text: '$x^3 + 2x + C$' }, { key: 'B', text: '$6x + C$' }, { key: 'C', text: '$3x^3 + 2x + C$' }, { key: 'D', text: '$x^3 + 2 + C$' }], correct: 'A' },
    explanation_latex: '$\\int (3x^2 + 2)\\,\\mathrm{d}x = x^3 + 2x + C$.',
  },
  {
    id: 'q_mcq_06', topic_id: 't12_tichphan', skill_tag_id: 'sk_tichphan_cb', question_type: 'MCQ', difficulty: 'NB',
    content_latex: 'Họ tất cả các nguyên hàm của hàm số $f(x) = \\cos x + 4x^3$ là:',
    payload: { options: [{ key: 'A', text: '$\\sin x + x^4 + C$' }, { key: 'B', text: '$-\\sin x + x^4 + C$' }, { key: 'C', text: '$\\sin x + 12x^2 + C$' }, { key: 'D', text: '$-\\sin x + 4x^4 + C$' }], correct: 'A' },
    explanation_latex: '$\\int (\\cos x + 4x^3)\\,\\mathrm{d}x = \\sin x + x^4 + C$.',
  },
  {
    id: 'q_mcq_07', topic_id: 't12_oxyz_vecto', skill_tag_id: 'sk_vecto_oxyz', question_type: 'MCQ', difficulty: 'NB',
    content_latex: 'Trong không gian $Oxyz$, cho hai vectơ $\\vec{a} = (1; -2; 3)$ và $\\vec{b} = (2; 1; -1)$. Tọa độ của vectơ $\\vec{a} + \\vec{b}$ là:',
    payload: { options: [{ key: 'A', text: '$(3; -1; 2)$' }, { key: 'B', text: '$(-1; -3; 4)$' }, { key: 'C', text: '$(3; 1; 2)$' }, { key: 'D', text: '$(2; -2; -3)$' }], correct: 'A' },
    explanation_latex: '$\\vec{a} + \\vec{b} = (1+2; -2+1; 3-1) = (3; -1; 2)$.',
  },
  {
    id: 'q_mcq_08', topic_id: 't12_oxyz_vecto', skill_tag_id: 'sk_vecto_oxyz', question_type: 'MCQ', difficulty: 'NB',
    content_latex: 'Trong không gian $Oxyz$, cho điểm $M(2; -3; 5)$ và $N(4; 1; -1)$. Tọa độ vectơ $\\overrightarrow{MN}$ là:',
    payload: { options: [{ key: 'A', text: '$(2; 4; -6)$' }, { key: 'B', text: '$(-2; -4; 6)$' }, { key: 'C', text: '$(6; -2; 4)$' }, { key: 'D', text: '$(3; -1; 2)$' }], correct: 'A' },
    explanation_latex: '$\\overrightarrow{MN} = (4-2; 1-(-3); -1-5) = (2; 4; -6)$.',
  },
  {
    id: 'q_mcq_09', topic_id: 't12_oxyz_pt', skill_tag_id: 'sk_matphang_dt', question_type: 'MCQ', difficulty: 'NB',
    content_latex: 'Trong không gian $Oxyz$, một vectơ pháp tuyến của mặt phẳng $(P): 3x - 2y + z - 5 = 0$ là:',
    payload: { options: [{ key: 'A', text: '$\\vec{n} = (3; -2; 1)$' }, { key: 'B', text: '$\\vec{n} = (3; 2; 1)$' }, { key: 'C', text: '$\\vec{n} = (3; -2; -5)$' }, { key: 'D', text: '$\\vec{n} = (-2; 1; -5)$' }], correct: 'A' },
    explanation_latex: 'Hệ số của $x, y, z$ lần lượt là $3, -2, 1$ nên $\\vec{n} = (3; -2; 1)$.',
  },
  {
    id: 'q_mcq_10', topic_id: 't12_oxyz_pt', skill_tag_id: 'sk_matcau', question_type: 'MCQ', difficulty: 'NB',
    content_latex: 'Trong không gian $Oxyz$, mặt cầu $(S): (x - 1)^2 + (y + 2)^2 + (z - 3)^2 = 16$ có tọa độ tâm $I$ và bán kính $R$ là:',
    payload: { options: [{ key: 'A', text: '$I(1; -2; 3),\\; R = 4$' }, { key: 'B', text: '$I(-1; 2; -3),\\; R = 4$' }, { key: 'C', text: '$I(1; -2; 3),\\; R = 16$' }, { key: 'D', text: '$I(-1; 2; -3),\\; R = 16$' }], correct: 'A' },
    explanation_latex: 'Từ phương trình chính tắc suy ra tâm $I(1; -2; 3)$ và bán kính $R = \\sqrt{16} = 4$.',
  },
  {
    id: 'q_mcq_11', topic_id: 't12_thongke', skill_tag_id: 'sk_ghepnhom', question_type: 'MCQ', difficulty: 'NB',
    content_latex: 'Cho mẫu số liệu ghép nhóm gồm 5 nhóm có đầu mút nhỏ nhất là $10$ và đầu mút lớn nhất là $60$. Khoảng biến thiên của mẫu số liệu ghép nhóm này bằng:',
    payload: { options: [{ key: 'A', text: '$50$' }, { key: 'B', text: '$70$' }, { key: 'C', text: '$35$' }, { key: 'D', text: '$10$' }], correct: 'A' },
    explanation_latex: 'Khoảng biến thiên $R = u_{k+1} - u_1 = 60 - 10 = 50$.',
  },
  {
    id: 'q_mcq_12', topic_id: 't11_mulog', skill_tag_id: 'sk_pt_mulog', question_type: 'MCQ', difficulty: 'NB',
    content_latex: 'Tập xác định của hàm số $y = \\log_2(x - 3)$ là:',
    payload: { options: [{ key: 'A', text: '$(3; +\\infty)$' }, { key: 'B', text: '$[3; +\\infty)$' }, { key: 'C', text: '$(0; +\\infty)$' }, { key: 'D', text: '$\\mathbb{R} \\setminus \\{3\\}$' }], correct: 'A' },
    explanation_latex: 'Điều kiện xác định: $x - 3 > 0 \\Leftrightarrow x > 3$.',
  },
  {
    id: 'q_mcq_13', topic_id: 't11_dayso', skill_tag_id: 'sk_csc_csn', question_type: 'MCQ', difficulty: 'NB',
    content_latex: 'Cho cấp số cộng $(u_n)$ có $u_1 = 3$ và công sai $d = 4$. Giá trị của $u_5$ bằng:',
    payload: { options: [{ key: 'A', text: '$19$' }, { key: 'B', text: '$23$' }, { key: 'C', text: '$15$' }, { key: 'D', text: '$12$' }], correct: 'A' },
    explanation_latex: '$u_5 = u_1 + 4d = 3 + 4\\cdot 4 = 19$.',
  },
  {
    id: 'q_mcq_14', topic_id: 't11_luonggiac', skill_tag_id: 'sk_pt_lg', question_type: 'MCQ', difficulty: 'NB',
    content_latex: 'Nghiệm của phương trình $\\sin x = 1$ là:',
    payload: { options: [{ key: 'A', text: '$x = \\dfrac{\\pi}{2} + k2\\pi\\; (k \\in \\mathbb{Z})$' }, { key: 'B', text: '$x = \\dfrac{\\pi}{2} + k\\pi\\; (k \\in \\mathbb{Z})$' }, { key: 'C', text: '$x = k2\\pi\\; (k \\in \\mathbb{Z})$' }, { key: 'D', text: '$x = -\\dfrac{\\pi}{2} + k2\\pi\\; (k \\in \\mathbb{Z})$' }], correct: 'A' },
    explanation_latex: 'Phương trình đặc biệt $\\sin x = 1 \\Leftrightarrow x = \\dfrac{\\pi}{2} + k2\\pi\\; (k \\in \\mathbb{Z})$.',
  },

  // --- TH (12 câu) ---
  {
    id: 'q_mcq_15', topic_id: 't12_hamso', skill_tag_id: 'sk_cuctri', question_type: 'MCQ', difficulty: 'TH',
    content_latex: 'Giá trị cực tiểu của hàm số $y = x^3 - 3x^2 + 4$ bằng:',
    payload: { options: [{ key: 'A', text: '$0$' }, { key: 'B', text: '$4$' }, { key: 'C', text: '$2$' }, { key: 'D', text: '$-2$' }], correct: 'A' },
    explanation_latex: '$y\' = 3x^2 - 6x = 0 \\Leftrightarrow x = 0$ (CĐ) hoặc $x = 2$ (CT). Giá trị cực tiểu $y_{\\text{CT}} = y(2) = 8 - 12 + 4 = 0$.',
  },
  {
    id: 'q_mcq_16', topic_id: 't12_hamso', skill_tag_id: 'sk_cuctri', question_type: 'MCQ', difficulty: 'TH',
    content_latex: 'Giá trị cực đại của hàm số $y = -x^3 + 3x + 2$ bằng:',
    payload: { options: [{ key: 'A', text: '$4$' }, { key: 'B', text: '$0$' }, { key: 'C', text: '$1$' }, { key: 'D', text: '$2$' }], correct: 'A' },
    explanation_latex: '$y\' = -3x^2 + 3 = 0 \\Leftrightarrow x = \\pm 1$. Hàm đạt cực đại tại $x = 1$, $y_{\\text{CĐ}} = y(1) = -1 + 3 + 2 = 4$.',
  },
  {
    id: 'q_mcq_17', topic_id: 't12_hamso', skill_tag_id: 'sk_gtln_gtnn', question_type: 'MCQ', difficulty: 'TH',
    content_latex: 'Giá trị lớn nhất của hàm số $y = x^3 - 3x + 1$ trên đoạn $[0; 2]$ là:',
    payload: { options: [{ key: 'A', text: '$3$' }, { key: 'B', text: '$1$' }, { key: 'C', text: '$-1$' }, { key: 'D', text: '$5$' }], correct: 'A' },
    explanation_latex: '$y\' = 3x^2 - 3 = 0 \\Rightarrow x = 1 \\in [0;2]$. Ta có $y(0)=1, y(1)=-1, y(2)=3$. Vậy $\\max_{[0;2]} y = 3$.',
  },
  {
    id: 'q_mcq_18', topic_id: 't12_tichphan', skill_tag_id: 'sk_tichphan_cb', question_type: 'MCQ', difficulty: 'TH',
    content_latex: 'Nếu $\\int_1^3 f(x)\\,\\mathrm{d}x = 5$ và $\\int_1^3 g(x)\\,\\mathrm{d}x = -2$ thì $\\int_1^3 [2f(x) - 3g(x)]\\,\\mathrm{d}x$ bằng:',
    payload: { options: [{ key: 'A', text: '$16$' }, { key: 'B', text: '$4$' }, { key: 'C', text: '$13$' }, { key: 'D', text: '$-4$' }], correct: 'A' },
    explanation_latex: '$\\int_1^3 [2f(x) - 3g(x)]\\,\\mathrm{d}x = 2(5) - 3(-2) = 10 + 6 = 16$.',
  },
  {
    id: 'q_mcq_19', topic_id: 't12_tichphan', skill_tag_id: 'sk_tichphan_cb', question_type: 'MCQ', difficulty: 'TH',
    content_latex: 'Giá trị của tích phân $I = \\int_0^2 (3x^2 + 1)\\,\\mathrm{d}x$ bằng:',
    payload: { options: [{ key: 'A', text: '$10$' }, { key: 'B', text: '$8$' }, { key: 'C', text: '$12$' }, { key: 'D', text: '$6$' }], correct: 'A' },
    explanation_latex: '$I = \\left.(x^3 + x)\\right|_0^2 = 8 + 2 = 10$.',
  },
  {
    id: 'q_mcq_20', topic_id: 't12_oxyz_pt', skill_tag_id: 'sk_matphang_dt', question_type: 'MCQ', difficulty: 'TH',
    content_latex: 'Trong không gian $Oxyz$, khoảng cách từ điểm $M(1; 2; -1)$ đến mặt phẳng $(P): 2x - 2y + z + 5 = 0$ bằng:',
    payload: { options: [{ key: 'A', text: '$\\dfrac{2}{3}$' }, { key: 'B', text: '$2$' }, { key: 'C', text: '$\\dfrac{4}{3}$' }, { key: 'D', text: '$1$' }], correct: 'A' },
    explanation_latex: '$d(M,(P)) = \\dfrac{|2(1) - 2(2) + (-1) + 5|}{\\sqrt{2^2 + (-2)^2 + 1^2}} = \\dfrac{|2|}{3} = \\dfrac{2}{3}$.',
  },
  {
    id: 'q_mcq_21', topic_id: 't12_oxyz_pt', skill_tag_id: 'sk_matphang_dt', question_type: 'MCQ', difficulty: 'TH',
    content_latex: 'Trong không gian $Oxyz$, phương trình mặt phẳng đi qua điểm $A(1; -1; 2)$ và có vectơ pháp tuyến $\\vec{n} = (2; 1; -3)$ là:',
    payload: { options: [{ key: 'A', text: '$2x + y - 3z + 5 = 0$' }, { key: 'B', text: '$2x + y - 3z - 5 = 0$' }, { key: 'C', text: '$2x - y - 3z + 3 = 0$' }, { key: 'D', text: '$x - y + 2z + 5 = 0$' }], correct: 'A' },
    explanation_latex: '$2(x-1) + 1(y+1) - 3(z-2) = 0 \\Leftrightarrow 2x + y - 3z + 5 = 0$.',
  },
  {
    id: 'q_mcq_22', topic_id: 't12_xacsuat', skill_tag_id: 'sk_bayes', question_type: 'MCQ', difficulty: 'TH',
    content_latex: 'Cho hai biến cố $A$ và $B$ có $P(A) = 0,4$, $P(B) = 0,5$ và $P(A \\cap B) = 0,2$. Xác suất có điều kiện $P(A|B)$ bằng:',
    payload: { options: [{ key: 'A', text: '$0,4$' }, { key: 'B', text: '$0,5$' }, { key: 'C', text: '$0,2$' }, { key: 'D', text: '$0,8$' }], correct: 'A' },
    explanation_latex: '$P(A|B) = \\dfrac{P(A \\cap B)}{P(B)} = \\dfrac{0,2}{0,5} = 0,4$.',
  },
  {
    id: 'q_mcq_23', topic_id: 't12_xacsuat', skill_tag_id: 'sk_bayes', question_type: 'MCQ', difficulty: 'TH',
    content_latex: 'Cho hai biến cố $A, B$ có $P(B) = 0,6$ và $P(A \\cap B) = 0,18$. Khi đó xác suất có điều kiện $P(A|B)$ bằng:',
    payload: { options: [{ key: 'A', text: '$0,3$' }, { key: 'B', text: '$0,42$' }, { key: 'C', text: '$0,18$' }, { key: 'D', text: '$0,78$' }], correct: 'A' },
    explanation_latex: '$P(A|B) = \\dfrac{0,18}{0,6} = 0,3$.',
  },
  {
    id: 'q_mcq_24', topic_id: 't11_mulog', skill_tag_id: 'sk_pt_mulog', question_type: 'MCQ', difficulty: 'TH',
    content_latex: 'Nghiệm của phương trình $2^{2x-1} = 32$ là:',
    payload: { options: [{ key: 'A', text: '$x = 3$' }, { key: 'B', text: '$x = 2$' }, { key: 'C', text: '$x = \\dfrac{5}{2}$' }, { key: 'D', text: '$x = 4$' }], correct: 'A' },
    explanation_latex: '$2^{2x-1} = 2^5 \\Leftrightarrow 2x - 1 = 5 \\Leftrightarrow x = 3$.',
  },
  {
    id: 'q_mcq_25', topic_id: 't11_khonggian', skill_tag_id: 'sk_goc_kc_kg', question_type: 'MCQ', difficulty: 'TH',
    content_latex: 'Cho hình lập phương $ABCD.A\'B\'C\'D\'$ cạnh $a$. Góc giữa đường thẳng $A\'C$ và mặt phẳng $(ABCD)$ có giá trị $\\tan$ bằng:',
    payload: { options: [{ key: 'A', text: '$\\dfrac{\\sqrt{2}}{2}$' }, { key: 'B', text: '$\\sqrt{2}$' }, { key: 'C', text: '$1$' }, { key: 'D', text: '$\\dfrac{1}{2}$' }], correct: 'A' },
    explanation_latex: 'Hình chiếu của $A\'C$ lên $(ABCD)$ là $AC = a\\sqrt{2}$. Do đó $\\tan\\widehat{(A\'C,(ABCD))} = \\dfrac{AA\'}{AC} = \\dfrac{a}{a\\sqrt{2}} = \\dfrac{\\sqrt{2}}{2}$.',
  },
  {
    id: 'q_mcq_26', topic_id: 't10_tohop', skill_tag_id: 'sk_dem_xs', question_type: 'MCQ', difficulty: 'TH',
    content_latex: 'Gieo một con xúc xắc cân đối đồng chất hai lần. Xác suất để tổng số chấm xuất hiện trong hai lần gieo bằng $7$ là:',
    payload: { options: [{ key: 'A', text: '$\\dfrac{1}{6}$' }, { key: 'B', text: '$\\dfrac{1}{12}$' }, { key: 'C', text: '$\\dfrac{5}{36}$' }, { key: 'D', text: '$\\dfrac{7}{36}$' }], correct: 'A' },
    explanation_latex: 'Không gian mẫu $n(\\Omega) = 36$. Có 6 cặp cho tổng 7: $(1,6),(2,5),(3,4),(4,3),(5,2),(6,1)$. Xác suất là $\\dfrac{6}{36} = \\dfrac{1}{6}$.',
  },

  // --- VD (8 câu) ---
  {
    id: 'q_mcq_27', topic_id: 't12_hamso', skill_tag_id: 'sk_tiemcan', question_type: 'MCQ', difficulty: 'VD',
    content_latex: 'Đường tiệm cận xiên của đồ thị hàm số $y = \\dfrac{2x^2 - 3x + 4}{x - 1}$ là đường thẳng:',
    payload: { options: [{ key: 'A', text: '$y = 2x - 1$' }, { key: 'B', text: '$y = 2x + 1$' }, { key: 'C', text: '$y = 2x - 3$' }, { key: 'D', text: '$y = x - 1$' }], correct: 'A' },
    explanation_latex: 'Chia đa thức: $y = 2x - 1 + \\dfrac{3}{x-1}$. Vậy tiệm cận xiên là $y = 2x - 1$.',
  },
  {
    id: 'q_mcq_28', topic_id: 't12_hamso', skill_tag_id: 'sk_tiemcan', question_type: 'MCQ', difficulty: 'VD',
    content_latex: 'Đường tiệm cận xiên của đồ thị hàm số $y = \\dfrac{x^2 + 3x + 5}{x + 1}$ có phương trình là:',
    payload: { options: [{ key: 'A', text: '$y = x + 2$' }, { key: 'B', text: '$y = x + 3$' }, { key: 'C', text: '$y = x - 2$' }, { key: 'D', text: '$y = 2x + 1$' }], correct: 'A' },
    explanation_latex: 'Ta có $y = x + 2 + \\dfrac{3}{x+1}$. Do đó tiệm cận xiên là $y = x + 2$.',
  },
  {
    id: 'q_mcq_29', topic_id: 't12_tichphan', skill_tag_id: 'sk_ungdung_tp', question_type: 'MCQ', difficulty: 'VD',
    content_latex: 'Thể tích khối tròn xoay tạo thành khi quay hình phẳng giới hạn bởi đồ thị $y = \\sqrt{x}$, trục hoành và hai đường thẳng $x = 1, x = 4$ quanh trục $Ox$ bằng:',
    payload: { options: [{ key: 'A', text: '$\\dfrac{15\\pi}{2}$' }, { key: 'B', text: '$\\dfrac{15}{2}$' }, { key: 'C', text: '$\\dfrac{14\\pi}{3}$' }, { key: 'D', text: '$8\\pi$' }], correct: 'A' },
    explanation_latex: '$V = \\pi \\int_1^4 (\\sqrt{x})^2\\,\\mathrm{d}x = \\pi \\left.\\dfrac{x^2}{2}\\right|_1^4 = \\pi\\left(8 - \\dfrac{1}{2}\\right) = \\dfrac{15\\pi}{2}$.',
  },
  {
    id: 'q_mcq_30', topic_id: 't12_tichphan', skill_tag_id: 'sk_ungdung_tp', question_type: 'MCQ', difficulty: 'VD',
    content_latex: 'Diện tích hình phẳng giới hạn bởi hai đồ thị hàm số $y = x^2$ và $y = 2x$ bằng:',
    payload: { options: [{ key: 'A', text: '$\\dfrac{4}{3}$' }, { key: 'B', text: '$\\dfrac{8}{3}$' }, { key: 'C', text: '$2$' }, { key: 'D', text: '$\\dfrac{2}{3}$' }], correct: 'A' },
    explanation_latex: 'Giao điểm $x = 0, x = 2$. $S = \\int_0^2 (2x - x^2)\\,\\mathrm{d}x = \\left.(x^2 - \\dfrac{x^3}{3})\\right|_0^2 = 4 - \\dfrac{8}{3} = \\dfrac{4}{3}$.',
  },
  {
    id: 'q_mcq_31', topic_id: 't12_oxyz_pt', skill_tag_id: 'sk_matcau', question_type: 'MCQ', difficulty: 'VD',
    content_latex: 'Trong không gian $Oxyz$, mặt cầu có tâm $I(1; 2; -1)$ và tiếp xúc với mặt phẳng $(P): x - 2y + 2z - 4 = 0$ có phương trình là:',
    payload: { options: [{ key: 'A', text: '$(x-1)^2 + (y-2)^2 + (z+1)^2 = 9$' }, { key: 'B', text: '$(x-1)^2 + (y-2)^2 + (z+1)^2 = 3$' }, { key: 'C', text: '$(x+1)^2 + (y+2)^2 + (z-1)^2 = 9$' }, { key: 'D', text: '$(x-1)^2 + (y-2)^2 + (z+1)^2 = 4$' }], correct: 'A' },
    explanation_latex: '$R = d(I,(P)) = \\dfrac{|1 - 4 - 2 - 4|}{\\sqrt{1+4+4}} = \\dfrac{9}{3} = 3 \\Rightarrow R^2 = 9$.',
  },
  {
    id: 'q_mcq_32', topic_id: 't12_xacsuat', skill_tag_id: 'sk_bayes', question_type: 'MCQ', difficulty: 'VD',
    content_latex: 'Một nhà máy có hai phân xưởng I và II sản xuất lần lượt $60\\%$ và $40\\%$ tổng sản phẩm. Tỉ lệ phế phẩm của phân xưởng I là $2\\%$, của phân xưởng II là $5\\%$. Chọn ngẫu nhiên 1 sản phẩm, xác suất để sản phẩm đó là phế phẩm bằng:',
    payload: { options: [{ key: 'A', text: '$0,032$' }, { key: 'B', text: '$0,035$' }, { key: 'C', text: '$0,07$' }, { key: 'D', text: '$0,028$' }], correct: 'A' },
    explanation_latex: 'Theo công thức xác suất toàn phần: $P(E) = 0,6\\cdot 0,02 + 0,4\\cdot 0,05 = 0,012 + 0,02 = 0,032$.',
  },
  {
    id: 'q_mcq_33', topic_id: 't11_mulog', skill_tag_id: 'sk_pt_mulog', question_type: 'MCQ', difficulty: 'VD',
    content_latex: 'Tổng các nghiệm của phương trình $\\log_2^2 x - 5\\log_2 x + 6 = 0$ bằng:',
    payload: { options: [{ key: 'A', text: '$12$' }, { key: 'B', text: '$5$' }, { key: 'C', text: '$32$' }, { key: 'D', text: '$10$' }], correct: 'A' },
    explanation_latex: 'Đặt $t = \\log_2 x$: $t^2 - 5t + 6 = 0 \\Leftrightarrow t = 2$ hoặc $t = 3 \\Rightarrow x = 4$ hoặc $x = 8$. Tổng $4 + 8 = 12$.',
  },
  {
    id: 'q_mcq_34', topic_id: 't12_hamso', skill_tag_id: 'sk_don_dieu', question_type: 'MCQ', difficulty: 'VD',
    content_latex: 'Có bao nhiêu giá trị nguyên của tham số $m$ để hàm số $y = \\dfrac{1}{3}x^3 - mx^2 + (m + 2)x - 1$ đồng biến trên $\\mathbb{R}$?',
    payload: { options: [{ key: 'A', text: '$4$' }, { key: 'B', text: '$3$' }, { key: 'C', text: '$5$' }, { key: 'D', text: '$2$' }], correct: 'A' },
    explanation_latex: '$y\' = x^2 - 2mx + m + 2 \\ge 0\\; \\forall x \\Leftrightarrow \\Delta\' = m^2 - m - 2 \\le 0 \\Leftrightarrow -1 \\le m \\le 2$. Có 4 giá trị nguyên: $-1, 0, 1, 2$.',
  },

  // ================= PHẦN II: TRẮC NGHIỆM ĐÚNG / SAI (14 CÂU — MỖI CÂU 4 Ý) =================
  // --- NB (4 câu) ---
  {
    id: 'q_tf_01', topic_id: 't12_hamso', skill_tag_id: 'sk_cuctri', question_type: 'TRUE_FALSE', difficulty: 'NB',
    content_latex: 'Cho hàm số $f(x) = x^3 - 3x^2 + 2$. Xét tính đúng sai của các mệnh đề sau:',
    payload: {
      statements: [
        { key: 'a', text: 'Đạo hàm của hàm số là $f\'(x) = 3x^2 - 6x$.', isTrue: true, difficulty: 'NB' },
        { key: 'b', text: 'Phương trình $f\'(x) = 0$ có hai nghiệm phân biệt $x = 0$ và $x = 2$.', isTrue: true, difficulty: 'NB' },
        { key: 'c', text: 'Hàm số đồng biến trên khoảng $(0; 2)$.', isTrue: false, difficulty: 'TH' },
        { key: 'd', text: 'Giá trị cực tiểu của hàm số bằng $-2$.', isTrue: true, difficulty: 'TH' },
      ],
    },
    explanation_latex: 'a) Đúng. b) Đúng. c) Sai vì trên $(0;2)$ có $f\'(x)<0$ (nghịch biến). d) Đúng vì $f(2)=8-12+2=-2$.',
  },
  {
    id: 'q_tf_02', topic_id: 't12_hamso', skill_tag_id: 'sk_cuctri', question_type: 'TRUE_FALSE', difficulty: 'NB',
    content_latex: 'Cho hàm số $g(x) = x^3 - 6x^2 + 9x + 1$. Xét tính đúng sai của các mệnh đề sau:',
    payload: {
      statements: [
        { key: 'a', text: 'Đạo hàm của hàm số là $g\'(x) = 3x^2 - 12x + 9$.', isTrue: true, difficulty: 'NB' },
        { key: 'b', text: 'Hàm số đạt cực đại tại $x = 1$.', isTrue: true, difficulty: 'NB' },
        { key: 'c', text: 'Hàm số nghịch biến trên khoảng $(3; +\\infty)$.', isTrue: false, difficulty: 'TH' },
        { key: 'd', text: 'Giá trị cực đại của hàm số bằng $5$.', isTrue: true, difficulty: 'TH' },
      ],
    },
    explanation_latex: '$g\'(x)=3(x-1)(x-3)$. a) Đúng. b) Đúng. c) Sai vì $g\'(x)>0$ trên $(3;+\\infty)$. d) Đúng vì $g(1)=1-6+9+1=5$.',
  },
  {
    id: 'q_tf_03', topic_id: 't12_oxyz_vecto', skill_tag_id: 'sk_vecto_oxyz', question_type: 'TRUE_FALSE', difficulty: 'NB',
    content_latex: 'Trong không gian $Oxyz$, cho hai điểm $A(1; 0; 2)$ và $B(3; -2; 4)$. Xét tính đúng sai của các khẳng định sau:',
    payload: {
      statements: [
        { key: 'a', text: 'Tọa độ vectơ $\\overrightarrow{AB}$ là $(2; -2; 2)$.', isTrue: true, difficulty: 'NB' },
        { key: 'b', text: 'Trung điểm $I$ của đoạn thẳng $AB$ có tọa độ $(2; -1; 3)$.', isTrue: true, difficulty: 'NB' },
        { key: 'c', text: 'Độ dài đoạn thẳng $AB$ bằng $2\\sqrt{2}$.', isTrue: false, difficulty: 'TH' },
        { key: 'd', text: 'Phương trình mặt cầu đường kính $AB$ là $(x-2)^2+(y+1)^2+(z-3)^2 = 3$.', isTrue: true, difficulty: 'TH' },
      ],
    },
    explanation_latex: 'a) Đúng. b) Đúng. c) Sai vì $AB = \\sqrt{4+4+4} = 2\\sqrt{3}$. d) Đúng vì $R = AB/2 = \\sqrt{3} \\Rightarrow R^2 = 3$.',
  },
  {
    id: 'q_tf_04', topic_id: 't12_tichphan', skill_tag_id: 'sk_tichphan_cb', question_type: 'TRUE_FALSE', difficulty: 'NB',
    content_latex: 'Cho hàm số $f(x) = 2x + 3$. Gọi $F(x)$ là một nguyên hàm của $f(x)$ thỏa mãn $F(0) = 1$. Xét tính đúng sai:',
    payload: {
      statements: [
        { key: 'a', text: '$F(x) = x^2 + 3x + 1$.', isTrue: true, difficulty: 'NB' },
        { key: 'b', text: '$F(2) = 11$.', isTrue: true, difficulty: 'NB' },
        { key: 'c', text: '$\\int_0^2 f(x)\\,\\mathrm{d}x = 12$.', isTrue: false, difficulty: 'TH' },
        { key: 'd', text: '$\\int_0^1 (f(x) - 3)\\,\\mathrm{d}x = 1$.', isTrue: true, difficulty: 'TH' },
      ],
    },
    explanation_latex: 'a) Đúng. b) Đúng ($4+6+1=11$). c) Sai vì $F(2)-F(0) = 11-1 = 10$. d) Đúng vì $\\int_0^1 2x\\,\\mathrm{d}x = 1$.',
  },

  // --- TH (5 câu) ---
  {
    id: 'q_tf_05', topic_id: 't12_thongke', skill_tag_id: 'sk_ghepnhom', question_type: 'TRUE_FALSE', difficulty: 'TH',
    content_latex: 'Thời gian tự học (phút) trong ngày của 40 học sinh lớp 12A được thống kê theo 4 nhóm đều nhau: $[30; 60)$ có 8 HS, $[60; 90)$ có 12 HS, $[90; 120)$ có 14 HS, $[120; 150)$ có 6 HS. Xét tính đúng sai:',
    payload: {
      statements: [
        { key: 'a', text: 'Khoảng biến thiên của mẫu số liệu ghép nhóm là $120$ phút.', isTrue: true, difficulty: 'NB' },
        { key: 'b', text: 'Nhóm chứa tứ phân vị thứ nhất $Q_1$ là nhóm $[60; 90)$.', isTrue: true, difficulty: 'TH' },
        { key: 'c', text: 'Giá trị trung bình của mẫu số liệu ghép nhóm là $90$ phút.', isTrue: false, difficulty: 'TH' },
        { key: 'd', text: 'Tứ phân vị thứ nhất $Q_1 = 65$ phút.', isTrue: true, difficulty: 'VD' },
      ],
    },
    explanation_latex: 'a) Đúng ($150-30=120$). b) Đúng ($n/4=10$, tần số tích lũy đến nhóm 1 là 8, nhóm 2 là 20). c) Sai vì $\\bar{x} = (8\\cdot 45 + 12\\cdot 75 + 14\\cdot 105 + 6\\cdot 135)/40 = 88,5$. d) Đúng: $Q_1 = 60 + \\dfrac{10-8}{12}\\cdot 30 = 65$.',
  },
  {
    id: 'q_tf_06', topic_id: 't12_oxyz_pt', skill_tag_id: 'sk_matphang_dt', question_type: 'TRUE_FALSE', difficulty: 'TH',
    content_latex: 'Trong không gian $Oxyz$, cho đường thẳng $d: \\dfrac{x - 1}{2} = \\dfrac{y + 1}{-1} = \\dfrac{z - 2}{2}$ và mặt phẳng $(P): 2x - y + 2z - 9 = 0$. Xét tính đúng sai:',
    payload: {
      statements: [
        { key: 'a', text: 'Đường thẳng $d$ có một vectơ chỉ phương là $\\vec{u} = (2; -1; 2)$.', isTrue: true, difficulty: 'NB' },
        { key: 'b', text: 'Điểm $M(1; -1; 2)$ nằm trên đường thẳng $d$.', isTrue: true, difficulty: 'NB' },
        { key: 'c', text: 'Đường thẳng $d$ vuông góc với mặt phẳng $(P)$.', isTrue: true, difficulty: 'TH' },
        { key: 'd', text: 'Giao điểm của $d$ và $(P)$ là điểm $H(3; -2; 4)$.', isTrue: false, difficulty: 'VD' },
      ],
    },
    explanation_latex: 'a) Đúng. b) Đúng. c) Đúng vì $\\vec{u} = \\vec{n}_P = (2;-1;2)$. d) Thay $x=1+2t, y=-1-t, z=2+2t$ vào $(P)$: $9t - 2 = 0 \\Rightarrow t = 2/9$, nên $H(3;-2;4)$ sai.',
  },
  {
    id: 'q_tf_07', topic_id: 't12_oxyz_pt', skill_tag_id: 'sk_matphang_dt', question_type: 'TRUE_FALSE', difficulty: 'TH',
    content_latex: 'Trong không gian $Oxyz$, cho mặt phẳng $(Q): x + 2y - 2z + 3 = 0$ và điểm $A(2; 1; -1)$. Xét tính đúng sai:',
    payload: {
      statements: [
        { key: 'a', text: 'Vectơ $\\vec{n} = (1; 2; -2)$ là một vectơ pháp tuyến của $(Q)$.', isTrue: true, difficulty: 'NB' },
        { key: 'b', text: 'Khoảng cách từ gốc tọa độ $O$ đến $(Q)$ bằng $1$.', isTrue: true, difficulty: 'TH' },
        { key: 'c', text: 'Khoảng cách từ $A$ đến $(Q)$ bằng $3$.', isTrue: true, difficulty: 'TH' },
        { key: 'd', text: 'Mặt phẳng đi qua $A$ và song song với $(Q)$ có phương trình $x + 2y - 2z - 6 = 0$.', isTrue: true, difficulty: 'TH' },
      ],
    },
    explanation_latex: 'a) Đúng. b) Đúng: $|3|/3=1$. c) Đúng: $|2+2+2+3|/3 = 9/3 = 3$. d) Đúng: $1(2)+2(1)-2(-1)-6=0$.',
  },
  {
    id: 'q_tf_08', topic_id: 't12_tichphan', skill_tag_id: 'sk_ungdung_tp', question_type: 'TRUE_FALSE', difficulty: 'TH',
    content_latex: 'Một vật chuyển động thẳng với vận tốc $v(t) = 3t^2 + 2t$ (m/s), trong đó $t$ tính bằng giây ($t \\ge 0$). Xét tính đúng sai:',
    payload: {
      statements: [
        { key: 'a', text: 'Gia tốc của vật tại thời điểm $t$ là $a(t) = 6t + 2\\; (\\text{m/s}^2)$.', isTrue: true, difficulty: 'NB' },
        { key: 'b', text: 'Vận tốc của vật tại thời điểm $t = 2$ giây là $16$ m/s.', isTrue: true, difficulty: 'NB' },
        { key: 'c', text: 'Quãng đường vật đi được trong $2$ giây đầu tiên là $12$ m.', isTrue: true, difficulty: 'TH' },
        { key: 'd', text: 'Quãng đường vật đi được từ giây thứ $1$ đến giây thứ $3$ là $36$ m.', isTrue: false, difficulty: 'VD' },
      ],
    },
    explanation_latex: 'a) Đúng. b) Đúng ($3\\cdot 4 + 4=16$). c) Đúng ($S = \\int_0^2 (3t^2+2t)\\,\\mathrm{d}t = [t^3+t^2]_0^2 = 8+4=12$). d) Sai vì $[t^3+t^2]_1^3 = 36 - 2 = 34$ m.',
  },
  {
    id: 'q_tf_09', topic_id: 't11_mulog', skill_tag_id: 'sk_pt_mulog', question_type: 'TRUE_FALSE', difficulty: 'TH',
    content_latex: 'Cho hàm số $y = \\log_3(2x - 1)$. Xét tính đúng sai của các mệnh đề sau:',
    payload: {
      statements: [
        { key: 'a', text: 'Tập xác định của hàm số là $D = \\left(\\dfrac{1}{2}; +\\infty\\right)$.', isTrue: true, difficulty: 'NB' },
        { key: 'b', text: 'Hàm số đồng biến trên tập xác định của nó.', isTrue: true, difficulty: 'NB' },
        { key: 'c', text: 'Đồ thị hàm số đi qua điểm $M(5; 2)$.', isTrue: true, difficulty: 'TH' },
        { key: 'd', text: 'Nghiệm của bất phương trình $\\log_3(2x - 1) \\le 2$ là $x \\le 5$.', isTrue: false, difficulty: 'VD' },
      ],
    },
    explanation_latex: 'a) Đúng. b) Đúng vì cơ số $3>1$. c) Đúng vì $\\log_3(9)=2$. d) Sai vì thiếu điều kiện $x > \\dfrac{1}{2}$ (đúng phải là $\\dfrac{1}{2} < x \\le 5$).',
  },

  // --- VD (3 câu) ---
  {
    id: 'q_tf_10', topic_id: 't12_xacsuat', skill_tag_id: 'sk_bayes', question_type: 'TRUE_FALSE', difficulty: 'VD',
    content_latex: 'Trong một đợt kiểm tra sức khỏe, tỉ lệ người mắc bệnh $X$ trong dân số là $2\\%$. Một bộ test nhanh có độ nhạy $95\\%$ (người mắc bệnh cho kết quả dương tính với xác suất $0,95$) và tỉ lệ dương tính giả là $5\\%$ (người không mắc bệnh vẫn cho kết quả dương tính với xác suất $0,05$). Chọn ngẫu nhiên một người đi test:',
    payload: {
      statements: [
        { key: 'a', text: 'Xác suất người đó không mắc bệnh là $0,98$.', isTrue: true, difficulty: 'NB' },
        { key: 'b', text: 'Xác suất người đó mắc bệnh và có kết quả dương tính là $0,019$.', isTrue: true, difficulty: 'TH' },
        { key: 'c', text: 'Xác suất để bộ test cho kết quả dương tính là $0,068$.', isTrue: true, difficulty: 'VD' },
        { key: 'd', text: 'Biết kết quả test dương tính, xác suất người đó thực sự mắc bệnh lớn hơn $50\\%$.', isTrue: false, difficulty: 'VDC' },
      ],
    },
    explanation_latex: 'a) Đúng. b) Đúng ($0,02\\cdot 0,95=0,019$). c) Đúng ($0,019 + 0,98\\cdot 0,05 = 0,068$). d) Sai vì theo Bayes $P(B|+) = 0,019/0,068 \\approx 27,94\\% < 50\\%$.',
  },
  {
    id: 'q_tf_11', topic_id: 't12_xacsuat', skill_tag_id: 'sk_bayes', question_type: 'TRUE_FALSE', difficulty: 'VD',
    content_latex: 'Một công ty có hai dây chuyền A và B đóng gói sản phẩm với tỉ lệ sản lượng lần lượt là $70\\%$ và $30\\%$. Tỉ lệ sản phẩm đạt chuẩn của dây chuyền A là $96\\%$, của dây chuyền B là $90\\%$. Chọn ngẫu nhiên một sản phẩm của công ty:',
    payload: {
      statements: [
        { key: 'a', text: 'Xác suất sản phẩm được chọn do dây chuyền A sản xuất là $0,7$.', isTrue: true, difficulty: 'NB' },
        { key: 'b', text: 'Xác suất sản phẩm không đạt chuẩn biết nó do dây chuyền B sản xuất là $0,1$.', isTrue: true, difficulty: 'TH' },
        { key: 'c', text: 'Xác suất để sản phẩm được chọn đạt chuẩn là $0,942$.', isTrue: true, difficulty: 'VD' },
        { key: 'd', text: 'Biết sản phẩm không đạt chuẩn, xác suất nó do dây chuyền A sản xuất lớn hơn $0,5$.', isTrue: false, difficulty: 'VD' },
      ],
    },
    explanation_latex: 'a) Đúng. b) Đúng. c) Đúng ($0,7\\cdot 0,96 + 0,3\\cdot 0,9 = 0,672 + 0,27 = 0,942$). d) Sai vì $P(A|\\text{lỗi}) = \\dfrac{0,7\\cdot 0,04}{0,058} = \\dfrac{0,028}{0,058} \\approx 0,483 < 0,5$.',
  },
  {
    id: 'q_tf_12', topic_id: 't12_hamso', skill_tag_id: 'sk_gtln_gtnn', question_type: 'TRUE_FALSE', difficulty: 'VD',
    content_latex: 'Một trang trại cần xây một bể chứa nước hình trụ không nắp có thể tích $V = 64\\pi\\; (\\text{m}^3)$. Gọi $r$ (m) là bán kính đáy và $h$ (m) là chiều cao của bể ($r > 0, h > 0$). Xét tính đúng sai:',
    payload: {
      statements: [
        { key: 'a', text: 'Chiều cao của bể biểu diễn theo $r$ là $h = \\dfrac{64}{r^2}$.', isTrue: true, difficulty: 'NB' },
        { key: 'b', text: 'Tổng diện tích cần xây (đáy và mặt xung quanh) là $S(r) = \\pi r^2 + \\dfrac{128\\pi}{r}$.', isTrue: true, difficulty: 'TH' },
        { key: 'c', text: 'Để diện tích vật liệu xây dựng nhỏ nhất thì bán kính đáy phải bằng $r = 4\\text{ m}$.', isTrue: true, difficulty: 'VD' },
        { key: 'd', text: 'Khi diện tích vật liệu nhỏ nhất thì chiều cao của bể gấp đôi bán kính đáy.', isTrue: false, difficulty: 'VD' },
      ],
    },
    explanation_latex: 'a) Đúng. b) Đúng ($S = \\pi r^2 + 2\\pi r h$). c) Đúng: $S\'(r) = 2\\pi r - \\dfrac{128\\pi}{r^2} = 0 \\Leftrightarrow r^3 = 64 \\Leftrightarrow r = 4$. d) Sai vì khi $r=4$ thì $h = 64/16 = 4 = r$.',
  },

  // --- VDC (2 câu) ---
  {
    id: 'q_tf_13', topic_id: 't12_oxyz_pt', skill_tag_id: 'sk_matcau', question_type: 'TRUE_FALSE', difficulty: 'VDC',
    content_latex: 'Trong không gian $Oxyz$ (đơn vị mỗi trục là $1$ km), một trạm radar đặt tại tâm $I(1; -2; 3)$ có bán kính phủ sóng $R = 5$ km. Một máy bay bay thẳng từ $A(-2; 2; 3)$ hướng tới $B(4; 2; 3)$:',
    payload: {
      statements: [
        { key: 'a', text: 'Vùng phủ sóng của radar được giới hạn bởi mặt cầu $(x-1)^2+(y+2)^2+(z-3)^2 = 25$.', isTrue: true, difficulty: 'NB' },
        { key: 'b', text: 'Tại vị trí xuất phát $A(-2; 2; 3)$, máy bay nằm đúng trên biên vùng phủ sóng.', isTrue: true, difficulty: 'TH' },
        { key: 'c', text: 'Khoảng cách ngắn nhất từ radar tới đường bay $AB$ bằng $4$ km.', isTrue: true, difficulty: 'VD' },
        { key: 'd', text: 'Quãng đường máy bay nằm trong vùng phủ sóng của radar dài $8$ km.', isTrue: false, difficulty: 'VDC' },
      ],
    },
    explanation_latex: 'a) Đúng. b) Đúng ($IA = \\sqrt{9+16+0}=5=R$). c) Đúng: đường bay $y=2, z=3$, hình chiếu của $I(1;-2;3)$ là $H(1;2;3)$, $IH = 4$ km. d) Sai: độ dài dây cung $2\\sqrt{R^2 - IH^2} = 2\\sqrt{25-16} = 6$ km.',
  },
  {
    id: 'q_tf_14', topic_id: 't12_hamso', skill_tag_id: 'sk_gtln_gtnn', question_type: 'TRUE_FALSE', difficulty: 'VDC',
    content_latex: 'Một chiếc tàu đánh cá xuất phát từ cảng $A$ cách bờ biển thẳng $4$ km muốn đến trạm thu mua $C$ nằm trên bờ biển cách hình chiếu $B$ của $A$ trên bờ $10$ km. Biết tàu chạy trên biển với vận tốc $12$ km/h và chạy xe tải trên bờ với vận tốc $20$ km/h. Gọi $M$ là điểm cập bờ nằm giữa $B$ và $C$ với $BM = x$ (km):',
    payload: {
      statements: [
        { key: 'a', text: 'Quãng đường tàu chạy trên biển là $AM = \\sqrt{x^2 + 16}$ (km).', isTrue: true, difficulty: 'NB' },
        { key: 'b', text: 'Tổng thời gian vận chuyển từ $A$ đến $C$ là $T(x) = \\dfrac{\\sqrt{x^2+16}}{12} + \\dfrac{10-x}{20}$ (giờ).', isTrue: true, difficulty: 'TH' },
        { key: 'c', text: 'Thời gian vận chuyển ngắn nhất đạt được khi $x = 3$ km.', isTrue: true, difficulty: 'VD' },
        { key: 'd', text: 'Thời gian vận chuyển ngắn nhất là $45$ phút.', isTrue: false, difficulty: 'VDC' },
      ],
    },
    explanation_latex: 'a) Đúng. b) Đúng. c) Đúng: $T\'(x) = \\dfrac{x}{12\\sqrt{x^2+16}} - \\dfrac{1}{20} = 0 \\Leftrightarrow 5x = 3\\sqrt{x^2+16} \\Leftrightarrow 16x^2 = 144 \\Leftrightarrow x = 3$. d) Sai: $T(3) = 5/12 + 7/20 = 23/30$ giờ $= 46$ phút.',
  },

  // ================= PHẦN III: TRẮC NGHIỆM TRẢ LỜI NGẮN (18 CÂU: NB, TH, VD, VDC) =================
  // --- NB (5 câu) ---
  {
    id: 'q_sa_01', topic_id: 't12_tichphan', skill_tag_id: 'sk_tichphan_cb', question_type: 'SHORT_ANSWER', difficulty: 'NB',
    content_latex: 'Tính giá trị của tích phân $I = \\int_0^2 (3x^2 + 2x)\\,\\mathrm{d}x$.',
    payload: { answer: '12', tolerance: 0.01 },
    explanation_latex: '$I = \\left.(x^3 + x^2)\\right|_0^2 = 8 + 4 = 12$.',
  },
  {
    id: 'q_sa_02', topic_id: 't12_tichphan', skill_tag_id: 'sk_tichphan_cb', question_type: 'SHORT_ANSWER', difficulty: 'NB',
    content_latex: 'Tính giá trị của tích phân $J = \\int_1^3 (2x + 1)\\,\\mathrm{d}x$.',
    payload: { answer: '10', tolerance: 0.01 },
    explanation_latex: '$J = \\left.(x^2 + x)\\right|_1^3 = (9+3) - (1+1) = 10$.',
  },
  {
    id: 'q_sa_03', topic_id: 't12_oxyz_vecto', skill_tag_id: 'sk_vecto_oxyz', question_type: 'SHORT_ANSWER', difficulty: 'NB',
    content_latex: 'Trong không gian $Oxyz$, cho hai vectơ $\\vec{u} = (2; -1; 3)$ và $\\vec{v} = (4; 2; -1)$. Tính tích vô hướng $\\vec{u} \\cdot \\vec{v}$.',
    payload: { answer: '3', tolerance: 0.01 },
    explanation_latex: '$\\vec{u}\\cdot\\vec{v} = 2\\cdot 4 + (-1)\\cdot 2 + 3\\cdot(-1) = 8 - 2 - 3 = 3$.',
  },
  {
    id: 'q_sa_04', topic_id: 't12_oxyz_vecto', skill_tag_id: 'sk_vecto_oxyz', question_type: 'SHORT_ANSWER', difficulty: 'NB',
    content_latex: 'Trong không gian $Oxyz$, cho hai vectơ $\\vec{a} = (3; 2; -2)$ và $\\vec{b} = (1; -3; -4)$. Tính tích vô hướng $\\vec{a} \\cdot \\vec{b}$.',
    payload: { answer: '5', tolerance: 0.01 },
    explanation_latex: '$\\vec{a}\\cdot\\vec{b} = 3\\cdot 1 + 2\\cdot(-3) + (-2)\\cdot(-4) = 3 - 6 + 8 = 5$.',
  },
  {
    id: 'q_sa_05', topic_id: 't11_dayso', skill_tag_id: 'sk_csc_csn', question_type: 'SHORT_ANSWER', difficulty: 'NB',
    content_latex: 'Cho cấp số cộng $(u_n)$ có $u_1 = 2$ và công sai $d = 3$. Tính tổng $10$ số hạng đầu tiên $S_{10}$ của cấp số cộng đó.',
    payload: { answer: '155', tolerance: 0.01 },
    explanation_latex: '$S_{10} = \\dfrac{10(2u_1 + 9d)}{2} = 5(4 + 27) = 155$.',
  },

  // --- TH (5 câu) ---
  {
    id: 'q_sa_06', topic_id: 't12_hamso', skill_tag_id: 'sk_cuctri', question_type: 'SHORT_ANSWER', difficulty: 'TH',
    content_latex: 'Cho hàm số $y = x^3 - 3x^2 - 9x + 5$. Gọi $x_1, x_2$ là hai điểm cực trị của hàm số. Tính giá trị $P = x_1^2 + x_2^2$.',
    payload: { answer: '10', tolerance: 0.01 },
    explanation_latex: '$y\' = 3x^2 - 6x - 9 = 0 \\Leftrightarrow x = -1$ hoặc $x = 3$. Suy ra $P = (-1)^2 + 3^2 = 10$.',
  },
  {
    id: 'q_sa_07', topic_id: 't12_hamso', skill_tag_id: 'sk_cuctri', question_type: 'SHORT_ANSWER', difficulty: 'TH',
    content_latex: 'Cho hàm số $y = x^3 - 6x^2 + 9x + 2$. Tính hiệu giữa giá trị cực đại và giá trị cực tiểu của hàm số.',
    payload: { answer: '4', tolerance: 0.01 },
    explanation_latex: '$y\' = 3x^2 - 12x + 9 = 0 \\Leftrightarrow x = 1$ (CĐ) hoặc $x = 3$ (CT). Ta có $y(1) = 6$, $y(3) = 2$. Hiệu $6 - 2 = 4$.',
  },
  {
    id: 'q_sa_08', topic_id: 't12_thongke', skill_tag_id: 'sk_ghepnhom', question_type: 'SHORT_ANSWER', difficulty: 'TH',
    content_latex: 'Kết quả đo chiều cao (cm) của 20 cây non được ghép nhóm: $[10; 20)$ có 4 cây, $[20; 30)$ có 10 cây, $[30; 40)$ có 6 cây. Tính chiều cao trung bình (cm) của mẫu số liệu ghép nhóm trên.',
    payload: { answer: '26', tolerance: 0.01 },
    explanation_latex: 'Giá trị đại diện là $15, 25, 35$. $\\bar{x} = \\dfrac{4\\cdot 15 + 10\\cdot 25 + 6\\cdot 35}{20} = \\dfrac{520}{20} = 26$.',
  },
  {
    id: 'q_sa_09', topic_id: 't12_oxyz_pt', skill_tag_id: 'sk_matphang_dt', question_type: 'SHORT_ANSWER', difficulty: 'TH',
    content_latex: 'Trong không gian $Oxyz$, tính khoảng cách từ điểm $A(2; -1; 3)$ đến mặt phẳng $(P): 2x - y + 2z - 5 = 0$.',
    payload: { answer: '2', tolerance: 0.01 },
    explanation_latex: '$d(A,(P)) = \\dfrac{|2(2) - (-1) + 2(3) - 5|}{\\sqrt{4+1+4}} = \\dfrac{|6|}{3} = 2$.',
  },
  {
    id: 'q_sa_10', topic_id: 't11_mulog', skill_tag_id: 'sk_pt_mulog', question_type: 'SHORT_ANSWER', difficulty: 'TH',
    content_latex: 'Anh Minh gửi tiết kiệm $100$ triệu đồng vào ngân hàng với lãi suất $6\\%$/năm theo thể thức lãi kép. Hỏi sau $5$ năm anh Minh nhận được tổng cộng bao nhiêu triệu đồng (làm tròn đến hàng phần mười)?',
    payload: { answer: '133.8', tolerance: 0.1 },
    explanation_latex: 'Số tiền nhận được $T = 100(1 + 0,06)^5 \\approx 133,82 \\approx 133,8$ triệu đồng.',
  },

  // --- VD (5 câu) ---
  {
    id: 'q_sa_11', topic_id: 't12_tichphan', skill_tag_id: 'sk_ungdung_tp', question_type: 'SHORT_ANSWER', difficulty: 'VD',
    content_latex: 'Một cổng chào hình parabol có chiều rộng chân cổng là $4$ m và chiều cao đỉnh cổng là $4$ m. Người ta muốn lắp một tấm kính che kín toàn bộ mặt cổng. Tính diện tích tấm kính cần dùng (đơn vị: $\\text{m}^2$, làm tròn đến hàng phần mười).',
    payload: { answer: '10.7', tolerance: 0.1 },
    explanation_latex: 'Chọn hệ trục có đỉnh $(0;4)$, parabol $y = 4 - x^2$ cắt $Ox$ tại $x = \\pm 2$. $S = \\int_{-2}^2 (4 - x^2)\\,\\mathrm{d}x = \\dfrac{32}{3} \\approx 10,7\\;\\text{m}^2$.',
  },
  {
    id: 'q_sa_12', topic_id: 't12_tichphan', skill_tag_id: 'sk_ungdung_tp', question_type: 'SHORT_ANSWER', difficulty: 'VD',
    content_latex: 'Tính diện tích hình phẳng giới hạn bởi parabol $y = 6x - x^2$ và trục hoành $Ox$.',
    payload: { answer: '36', tolerance: 0.01 },
    explanation_latex: 'Parabol cắt $Ox$ tại $x=0$ và $x=6$. $S = \\int_0^6 (6x - x^2)\\,\\mathrm{d}x = \\left.(3x^2 - \\dfrac{x^3}{3})\\right|_0^6 = 108 - 72 = 36$.',
  },
  {
    id: 'q_sa_13', topic_id: 't12_xacsuat', skill_tag_id: 'sk_bayes', question_type: 'SHORT_ANSWER', difficulty: 'VD',
    content_latex: 'Có hai hộp bi: Hộp I có $3$ bi đỏ và $7$ bi xanh; Hộp II có $6$ bi đỏ và $4$ bi xanh. Chọn ngẫu nhiên một hộp rồi từ hộp đó lấy ra $1$ viên bi. Biết viên bi lấy ra là bi đỏ, tính xác suất để viên bi đó thuộc Hộp II (làm tròn đến hàng phần trăm).',
    payload: { answer: '0.67', tolerance: 0.01 },
    explanation_latex: 'Theo Bayes: $P(H_2|\\text{Đ}) = \\dfrac{0,5\\cdot 0,6}{0,5\\cdot 0,3 + 0,5\\cdot 0,6} = \\dfrac{6}{9} = \\dfrac{2}{3} \\approx 0,67$.',
  },
  {
    id: 'q_sa_14', topic_id: 't11_khonggian', skill_tag_id: 'sk_goc_kc_kg', question_type: 'SHORT_ANSWER', difficulty: 'VD',
    content_latex: 'Cho hình chóp $S.ABCD$ có đáy $ABCD$ là hình chữ nhật với $AB = 3, AD = 4$, cạnh bên $SA \\perp (ABCD)$ và $SA = 6$. Tính thể tích khối chóp $S.ABCD$.',
    payload: { answer: '24', tolerance: 0.01 },
    explanation_latex: '$V = \\dfrac{1}{3} \\cdot SA \\cdot S_{ABCD} = \\dfrac{1}{3} \\cdot 6 \\cdot (3\\cdot 4) = 24$.',
  },
  {
    id: 'q_sa_15', topic_id: 't10_hbpt', skill_tag_id: 'sk_qhtt', question_type: 'SHORT_ANSWER', difficulty: 'VD',
    content_latex: 'Một hộ nông dân trồng hai loại cây $A$ và $B$ trên tối đa $8$ ha đất. Cây $A$ cần $2$ công/ha và cho lãi $4$ triệu/ha; cây $B$ cần $1$ công/ha và cho lãi $3$ triệu/ha. Tổng số công tối đa có thể huy động là $10$ công. Hỏi lợi nhuận tối đa hộ nông dân có thể thu được là bao nhiêu triệu đồng?',
    payload: { answer: '26', tolerance: 0.01 },
    explanation_latex: 'Hệ $x,y \\ge 0; x+y \\le 8; 2x+y \\le 10$. Các đỉnh $(0;0), (5;0), (2;6), (0;8)$. Tại $(2;6)$: $L = 4(2) + 3(6) = 26$ triệu đồng.',
  },

  // --- VDC (3 câu) ---
  {
    id: 'q_sa_16', topic_id: 't12_hamso', skill_tag_id: 'sk_gtln_gtnn', question_type: 'SHORT_ANSWER', difficulty: 'VDC',
    content_latex: 'Một tấm nhôm hình vuông cạnh $12$ cm. Người ta cắt ở bốn góc bốn hình vuông bằng nhau có cạnh $x$ (cm), rồi gập tấm nhôm lại để tạo thành một cái hộp không nắp. Tìm thể tích lớn nhất của cái hộp thu được (đơn vị: $\\text{cm}^3$).',
    payload: { answer: '128', tolerance: 0.01 },
    explanation_latex: 'Thể tích $V(x) = x(12 - 2x)^2$ với $0 < x < 6$. $V\'(x) = (12-2x)(12-6x) = 0 \\Leftrightarrow x = 2$. Khi đó $V_{\\max} = 2\\cdot 8^2 = 128\\;\\text{cm}^3$.',
  },
  {
    id: 'q_sa_17', topic_id: 't12_oxyz_pt', skill_tag_id: 'sk_matphang_dt', question_type: 'SHORT_ANSWER', difficulty: 'VDC',
    content_latex: 'Trong không gian $Oxyz$, cho hai điểm $A(1; 1; 2)$, $B(3; 5; 2)$ và mặt phẳng $(P): z = 0$. Điểm $M$ di động trên mặt phẳng $(P)$ sao cho $MA + MB$ đạt giá trị nhỏ nhất. Tính giá trị nhỏ nhất đó (làm tròn đến hàng phần trăm).',
    payload: { answer: '6', tolerance: 0.01 },
    explanation_latex: '$A, B$ cùng phía so với $(P)$. Lấy $A\'(1; 1; -2)$ đối xứng với $A$ qua $z=0$. Khi đó $(MA+MB)_{\\min} = A\'B = \\sqrt{(3-1)^2 + (5-1)^2 + (2-(-2))^2} = \\sqrt{4+16+16} = 6$.',
  },
  {
    id: 'q_sa_18', topic_id: 't12_hamso', skill_tag_id: 'sk_gtln_gtnn', question_type: 'SHORT_ANSWER', difficulty: 'VDC',
    content_latex: 'Một khách sạn có $50$ phòng. Nếu giá thuê mỗi phòng là $400$ nghìn đồng/ngày thì tất cả các phòng đều được thuê hết. Cứ tăng giá thêm $20$ nghìn đồng mỗi phòng thì sẽ có thêm $2$ phòng bị bỏ trống. Hỏi khách sạn nên niêm yết giá thuê mỗi phòng là bao nhiêu nghìn đồng/ngày để tổng doanh thu lớn nhất?',
    payload: { answer: '450', tolerance: 0.01 },
    explanation_latex: 'Gọi số lần tăng $20$ nghìn là $x$. Doanh thu $R(x) = (400 + 20x)(50 - 2x) = -40x^2 + 200x + 20000$. Đỉnh parabol $x = 2,5$. Giá tối ưu $400 + 20(2,5) = 450$ nghìn đồng.',
  },
];

// 2 câu hỏi ở trạng thái PENDING từ Web Crawler để giáo viên thấy ngay Hàng đợi kiểm duyệt hoạt động
const PENDING_WEB_QUESTIONS = [
  {
    id: 'q_web_pending_1', topic_id: 't12_hamso', skill_tag_id: 'sk_cuctri', question_type: 'MCQ', difficulty: 'TH',
    content_latex: '[Chờ duyệt từ MathVN] Số điểm cực trị của hàm số $y = x^4 - 2x^2 + 3$ là:',
    payload: { options: [{ key: 'A', text: '$3$' }, { key: 'B', text: '$1$' }, { key: 'C', text: '$2$' }, { key: 'D', text: '$0$' }], correct: 'A' },
    explanation_latex: '$y\' = 4x^3 - 4x = 0$ có 3 nghiệm phân biệt $x = 0, \\pm 1$ nên hàm số có 3 điểm cực trị.',
    source_type: 'WEB_CRAWLER',
    source_url: 'https://www.mathvn.com/p/de-thi-thu-toan.html',
  },
  {
    id: 'q_web_pending_2', topic_id: 't12_tichphan', skill_tag_id: 'sk_tichphan_cb', question_type: 'SHORT_ANSWER', difficulty: 'TH',
    content_latex: '[Chờ duyệt từ ToanMath] Tính giá trị tích phân $I = \\int_0^1 (4x^3 + 3x^2)\\,\\mathrm{d}x$.',
    payload: { answer: '2', tolerance: 0.01 },
    explanation_latex: '$I = \\left.(x^4 + x^3)\\right|_0^1 = 1 + 1 = 2$.',
    source_type: 'WEB_CRAWLER',
    source_url: 'https://toanmath.com/de-thi-thu-thpt-mon-toan',
  },
];

function seedIfNeeded() {
  const existingUsers = db.prepare('SELECT COUNT(*) AS cnt FROM users').get();
  if (existingUsers.cnt > 0) return;

  console.log('[Seed] Khởi tạo dữ liệu mẫu Toán THPT 12-4-6...');

  // 1. Topics
  const insTopic = db.prepare('INSERT INTO topics (id, grade, name, short_name, display_order) VALUES (?, ?, ?, ?, ?)');
  TOPICS.forEach((t) => insTopic.run(t.id, t.grade, t.name, t.short_name, t.display_order));

  // 2. Skill Tags
  const insSkill = db.prepare('INSERT INTO skill_tags (id, topic_id, code, name) VALUES (?, ?, ?, ?)');
  SKILL_TAGS.forEach((s) => insSkill.run(s.id, s.topic_id, s.code, s.name));

  // 3. Web Sources
  const insWeb = db.prepare('INSERT INTO web_sources (id, name, base_url, adapter_type, description, is_active) VALUES (?, ?, ?, ?, ?, 1)');
  WEB_SOURCES.forEach((w) => insWeb.run(w.id, w.name, w.base_url, w.adapter_type, w.description));

  // 4. Users (1 Teacher + 3 Students)
  const hash123 = bcrypt.hashSync('123456', 8);
  const insUser = db.prepare(`
    INSERT INTO users (id, username, password_hash, plain_hint, full_name, role, target_tier, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insUser.run('u_teacher_1', 'giaovien', hash123, '123456', 'Cô Nguyễn Minh Anh', 'TEACHER', '9+', null);
  insUser.run('u_student_1', 'hs_an', hash123, '123456', 'Trần Quốc An', 'STUDENT', '7+', 'u_teacher_1');
  insUser.run('u_student_2', 'hs_binh', hash123, '123456', 'Lê Thị Thanh Bình', 'STUDENT', '9+', 'u_teacher_1');
  insUser.run('u_student_3', 'hs_chi', hash123, '123456', 'Phạm Hoàng Chi', 'STUDENT', '5+', 'u_teacher_1');

  // 5. Class & Enrollments
  db.prepare(`INSERT INTO classes (id, name, academic_year, teacher_id, join_code) VALUES (?, ?, ?, ?, ?)`).run(
    'cls_12a1', 'Lớp 12A1 — Ôn thi TN THPT Toán', '2026-2027', 'u_teacher_1', 'TOAN12A1'
  );
  const insEnroll = db.prepare('INSERT INTO class_enrollments (class_id, student_id) VALUES (?, ?)');
  ['u_student_1', 'u_student_2', 'u_student_3'].forEach((sid) => insEnroll.run('cls_12a1', sid));

  // 6. Questions (Approved + Pending Web)
  const insQ = db.prepare(`
    INSERT INTO questions (id, topic_id, skill_tag_id, question_type, difficulty, content_latex, payload_json, explanation_latex, source_type, source_url, content_hash, status, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const q of SEED_QUESTIONS) {
    insQ.run(
      q.id, q.topic_id, q.skill_tag_id, q.question_type, q.difficulty,
      q.content_latex, JSON.stringify(q.payload), q.explanation_latex,
      'TEACHER', '', hashContent(q.content_latex), 'APPROVED', 'u_teacher_1'
    );
  }
  for (const q of PENDING_WEB_QUESTIONS) {
    insQ.run(
      q.id, q.topic_id, q.skill_tag_id, q.question_type, q.difficulty,
      q.content_latex, JSON.stringify(q.payload), q.explanation_latex,
      q.source_type, q.source_url, hashContent(q.content_latex), 'PENDING', 'u_teacher_1'
    );
  }

  // 7. Seed 1 Đề thi thử giao lớp 12A1 (12-4-6 mức 7+) & lịch sử làm bài mẫu cho 3 học sinh
  const sampleExamId = 'exam_mock_7plus_01';
  const p1Ids = ['q_mcq_01', 'q_mcq_03', 'q_mcq_05', 'q_mcq_07', 'q_mcq_09', 'q_mcq_11', 'q_mcq_15', 'q_mcq_18', 'q_mcq_20', 'q_mcq_22', 'q_mcq_24', 'q_mcq_27'];
  const p2Ids = ['q_tf_01', 'q_tf_05', 'q_tf_06', 'q_tf_10'];
  const p3Ids = ['q_sa_01', 'q_sa_06', 'q_sa_09', 'q_sa_11', 'q_sa_13', 'q_sa_14'];

  db.prepare(`
    INSERT INTO exams (id, title, exam_mode, target_tier, duration_minutes, matrix_config_json, created_by, assigned_class_id)
    VALUES (?, ?, 'MOCK_GRAD', '7+', 90, ?, 'u_teacher_1', 'cls_12a1')
  `).run(sampleExamId, 'Đề thi thử TN THPT Số 01 — Chuẩn 12-4-6 (Mức 7+)', JSON.stringify({ preset: '7+' }));

  const insEQ = db.prepare('INSERT INTO exam_questions (exam_id, question_id, part_number, order_index) VALUES (?, ?, ?, ?)');
  p1Ids.forEach((qid, i) => insEQ.run(sampleExamId, qid, 1, i + 1));
  p2Ids.forEach((qid, i) => insEQ.run(sampleExamId, qid, 2, i + 1));
  p3Ids.forEach((qid, i) => insEQ.run(sampleExamId, qid, 3, i + 1));

  // Helper tạo lượt nộp bài mẫu chuẩn MOET
  const examItems = db.prepare(`
    SELECT eq.part_number, eq.order_index, eq.question_id, q.*
    FROM exam_questions eq JOIN questions q ON q.id = eq.question_id
    WHERE eq.exam_id = ?
    ORDER BY eq.part_number, eq.order_index
  `).all(sampleExamId);

  function recordSeedAttempt(studentId, answersMap, daysAgo, durationSec) {
    const graded = gradeExamSubmission(examItems, answersMap);
    const attemptId = `att_${uuidv4().slice(0, 8)}`;
    const submitted = new Date(Date.now() - daysAgo * 86400000).toISOString();
    const started = new Date(Date.now() - daysAgo * 86400000 - durationSec * 1000).toISOString();

    db.prepare(`
      INSERT INTO exam_attempts (
        id, exam_id, student_id, score_part1, score_part2, score_part3, total_score,
        correct_part1, total_part1, correct_part2_items, total_part2_items, correct_part3, total_part3,
        duration_seconds, started_at, submitted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      attemptId, sampleExamId, studentId,
      graded.scorePart1, graded.scorePart2, graded.scorePart3, graded.totalScore,
      graded.correctPart1, graded.totalPart1, graded.correctPart2Items, graded.totalPart2Items,
      graded.correctPart3, graded.totalPart3, durationSec, started, submitted
    );

    const insAA = db.prepare(`
      INSERT INTO attempt_answers (id, attempt_id, question_id, part_number, student_answer_json, earned_score, max_score, is_fully_correct, detail_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const upsertWeak = db.prepare(`
      INSERT INTO student_skill_weakness (id, student_id, topic_id, skill_tag_id, question_type, difficulty, wrong_count, consecutive_correct, status, last_question_id, last_wrong_at, last_practiced_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, 0, 'ACTIVE', ?, ?, ?)
      ON CONFLICT(student_id, topic_id, skill_tag_id, question_type, difficulty) DO UPDATE SET
        wrong_count = wrong_count + 1,
        consecutive_correct = 0,
        status = 'ACTIVE',
        last_question_id = excluded.last_question_id,
        last_wrong_at = excluded.last_wrong_at,
        last_practiced_at = excluded.last_practiced_at
    `);

    for (const a of graded.gradedAnswers) {
      insAA.run(
        `aa_${uuidv4().slice(0, 8)}`, attemptId, a.question_id, a.part_number,
        JSON.stringify(a.student_answer), a.earnedScore, a.maxScore, a.isFullyCorrect ? 1 : 0, JSON.stringify(a.detail)
      );
      if (!a.isFullyCorrect) {
        upsertWeak.run(
          `wk_${uuidv4().slice(0, 8)}`, studentId, a.topic_id, a.skill_tag_id,
          a.question_type, a.difficulty, a.question_id, submitted, submitted
        );
      }
    }
  }

  // Xây dựng bài làm mẫu thực tế cho hs_an (2 lượt tiến bộ từ 6.35 -> 7.60), hs_binh (8.85), hs_chi (5.10)
  const buildAnswers = (mcqCorrectCount, tfPattern, saCorrectCount) => {
    const map = {};
    p1Ids.forEach((qid, idx) => { map[qid] = idx < mcqCorrectCount ? 'A' : 'B'; });
    p2Ids.forEach((qid, idx) => {
      const q = SEED_QUESTIONS.find((x) => x.id === qid);
      const ans = {};
      const wantCorrect = tfPattern[idx] ?? 2;
      q.payload.statements.forEach((st, sIdx) => {
        ans[st.key] = sIdx < wantCorrect ? st.isTrue : !st.isTrue;
      });
      map[qid] = ans;
    });
    p3Ids.forEach((qid, idx) => {
      const q = SEED_QUESTIONS.find((x) => x.id === qid);
      map[qid] = idx < saCorrectCount ? q.payload.answer : '999';
    });
    return map;
  };

  recordSeedAttempt('u_student_1', buildAnswers(8, [3, 2, 2, 1], 3), 6, 4620); // An lần 1 (~5.60)
  recordSeedAttempt('u_student_1', buildAnswers(10, [4, 3, 3, 2], 4), 2, 4380); // An lần 2 (~7.25)
  recordSeedAttempt('u_student_2', buildAnswers(11, [4, 4, 3, 3], 5), 3, 4100); // Bình (~8.25)
  recordSeedAttempt('u_student_3', buildAnswers(7, [2, 2, 1, 1], 2), 1, 5100); // Chi (~4.45)

  console.log(`[Seed] Hoàn tất nạp ${SEED_QUESTIONS.length} câu hỏi chuẩn + ${PENDING_WEB_QUESTIONS.length} câu chờ duyệt Web.`);
}

module.exports = { seedIfNeeded };
