# Thiết Kế Hệ Thống & Lộ Trình Xây Dựng Phần Mềm Tạo Đề Ôn Thi Tốt Nghiệp THPT Môn Toán (Cấu Trúc 12 - 4 - 6)

Tài liệu thiết kế chốt phạm vi chuyên biệt cho **môn Toán THPT (Chương trình GDPT 2018)**, bao gồm: chuẩn cấu trúc đề & thang điểm Bộ GD&ĐT, cây chuyên đề Toán 10–11–12, kiến trúc tổng thể, pipeline nhập liệu đa định dạng (**Word/MathType, LaTeX `ex_test`, PDF**), danh sách & cơ chế thu thập tự động từ các nguồn web Toán, thuật toán sinh đề luyện lỗi sai bằng **câu tương tự cùng chuyên đề & mức độ**, mô hình cơ sở dữ liệu và sơ đồ công việc cần làm (WBS).

---

## 1. Quy Chuẩn Nghiệp Vụ Môn Toán THPT (Bộ GD&ĐT)

### 1.1. Cấu trúc đề & Thang điểm chuẩn (90 phút — Tổng 10,0 điểm)

| Phần | Dạng câu hỏi Toán | Số câu | Quy tắc tính điểm của Bộ GD&ĐT | Điểm tối đa |
| :--- | :--- | :---: | :--- | :---: |
| **Phần I** | Trắc nghiệm nhiều lựa chọn (4 phương án A, B, C, D) | **12 câu** | Đúng mỗi câu được **0,25 điểm** | **3,0 điểm** |
| **Phần II** | Trắc nghiệm Đúng / Sai (mỗi câu gồm 4 mệnh đề a, b, c, d) | **4 câu** | Tính lũy tiến theo số ý đúng trong từng câu:<br>- Đúng 1 ý: **0,10 điểm**<br>- Đúng 2 ý: **0,25 điểm**<br>- Đúng 3 ý: **0,50 điểm**<br>- Đúng 4 ý: **1,00 điểm** | **4,0 điểm** |
| **Phần III** | Trắc nghiệm trả lời ngắn (điền giá trị số thực) | **6 câu** | Đúng mỗi câu được **0,50 điểm** (tối đa 4 ký tự kể cả dấu `-` và dấu phẩy `,` theo phiếu tô chuẩn) | **3,0 điểm** |
| **Tổng cộng** | **3 dạng chuẩn Bộ GD&ĐT** | **22 câu** | Chấm tự động tức thì, ghi nhận lỗi đến từng ý a/b/c/d | **10,0 điểm** |

### 1.2. Ma trận phân bổ độ khó cho các mức đề 5+, 7+, 9+

Sử dụng 4 mức độ nhận thức: **NB** (Nhận biết), **TH** (Thông hiểu), **VD** (Vận dụng), **VDC** (Vận dụng cao):

| Mức độ đề | Mục tiêu | Phần I (12 câu MCQ) | Phần II (4 câu — 16 ý Đ/S) | Phần III (6 câu TL ngắn) |
| :--- | :--- | :--- | :--- | :--- |
| **Đề 5+** | Nắm chắc kiến thức nền, đạt 5,0 – 6,5đ | 9 NB, 3 TH | 10 NB, 6 TH | 3 NB, 3 TH |
| **Đề 7+** | Mục tiêu khá giỏi, đạt 7,0 – 8,5đ | 6 NB, 5 TH, 1 VD | 6 NB, 6 TH, 4 VD | 1 NB, 2 TH, 3 VD |
| **Đề 9+** | Phân hóa cao, sát đề thi thật, đạt 8,5 – 10đ | 4 NB, 5 TH, 3 VD | 4 NB, 5 TH, 5 VD, 2 VDC | 1 TH, 3 VD, 2 VDC |

### 1.3. Cây Chuyên Đề Chuẩn Môn Toán THPT (GDPT 2018)

Để thuật toán **sinh câu tương tự cùng chuyên đề & mức độ** hoạt động chính xác, câu hỏi Toán được gắn nhãn theo 3 tầng: **`Lớp -> Chuyên đề -> Dạng toán (Skill Tag)`**.

| Khối lớp | Nhóm Chuyên đề chính (Trọng tâm thi TN THPT) | Ví dụ Dạng toán (Skill Tags) để bắt cặp câu tương tự |
| :--- | :--- | :--- |
| **Toán 12** *(~70% đề thi)* | 1. Ứng dụng đạo hàm khảo sát & vẽ đồ thị hàm số<br>2. Vectơ và Hệ trục tọa độ trong không gian $Oxyz$<br>3. Các số đặc trưng đo mức độ phân tán của mẫu số liệu ghép nhóm<br>4. Nguyên hàm và Tích phân<br>5. Phương trình mặt phẳng, đường thẳng, mặt cầu ($Oxyz$)<br>6. Xác suất có điều kiện & Công thức Bayes | - Đơn điệu / Cực trị / GTLN–GTNN / Tiệm cận / Bài toán tối ưu thực tế<br>- Tọa độ điểm, vectơ, tích vô hướng, góc giữa 2 vectơ<br>- Khoảng biến thiên, Khoảng tứ phân vị, Phương sai, Độ lệch chuẩn<br>- Tính tích phân, Ứng dụng diện tích hình phẳng & thể tích khối tròn xoay<br>- Viết PT mặt phẳng/đường thẳng/mặt cầu, Góc & Khoảng cách $Oxyz$, Bài toán thực tế $Oxyz$<br>- Xác suất có điều kiện $P(A\|B)$, Sơ đồ cây, Công thức xác suất toàn phần & Bayes |
| **Toán 11** *(~20% đề thi)* | 7. Hàm số lượng giác & Phương trình lượng giác<br>8. Dãy số, Cấp số cộng & Cấp số nhân<br>9. Hàm số mũ và Hàm số Lôgarit<br>10. Quan hệ song song & Quan hệ vuông góc trong không gian<br>11. Quy tắc tính xác suất (biến cố hợp, giao, độc lập) | - Giải PT lượng giác cơ bản, nghiệm trên đoạn<br>- Tìm số hạng tổng quát, tổng $n$ số hạng CSC/CSN, bài toán lãi suất<br>- Phương trình & Bất phương trình mũ/logarit, bài toán tăng trưởng<br>- Góc giữa đường thẳng & mặt phẳng, Góc nhị diện, Khoảng cách, Thể tích khối chóp/lăng trụ |
| **Toán 10** *(~10% đề thi)* | 12. Hệ bất phương trình bậc nhất hai ẩn (Quy hoạch tuyến tính)<br>13. Đại số tổ hợp & Xác suất cổ điển<br>14. Hệ thức lượng trong tam giác & Tọa độ phẳng $Oxy$ | - Bài toán tối ưu lợi nhuận/chi phí theo miền nghiệm<br>- Hoán vị, chỉnh hợp, tổ hợp, quy tắc đếm, nhị thức Newton<br>- Định lý Sin/Cosin đo đạc thực tế, PT đường thẳng/đường tròn $Oxy$ |

---

## 2. Sơ Đồ Kiến Trúc Tổng Thể Hệ Thống

```mermaid
flowchart TD
    subgraph UI["1. Tang Giao Dien (Next.js + KaTeX + Chart)"]
        TeacherUI["Cong Giao Vien (Lop hoc, Cap TK HS, Upload Word/LaTeX/PDF, Duyet Web, Theo doi HS)"]
        StudentUI["Cong Hoc Sinh (Phong thi 12-4-6, Luyen de Chuyen de/5+/7+/9+, Luyen loi sai, Tien do)"]
    end

    subgraph AUTH["2. Xac Thuc & Phan Quyen"]
        AuthSvc["Auth & RBAC Service (GV/HS/Admin, Cap TK thu cong & Excel, Reset MK)"]
    end

    subgraph INGEST["3. Pipeline Thu Thap & Chuan Hoa Cau Hoi Toan"]
        WordP["Word Parser (Docx + MathType/OMML -> LaTeX)"]
        TexP["LaTeX Parser (ex_test + Bien dich TikZ -> SVG)"]
        PdfP["PDF Parser (PyMuPDF + Math OCR/VLM)"]
        WebCrawl["Web Scraper Adapters (ToanMath, MathVN, VnDoc, Loigiaihay, ToanNBV)"]
        Norm["Chuan hoa JSON 3 dang + Chong trung lap + AI Auto-Tag Chuyen de/Dang toan/Muc do"]
        ModQueue["Hang Doi Kiem Duyet Giao Vien (Preview KaTeX)"]
    end

    subgraph CORE["4. Nghiep Vu Cot Loi"]
        QBank["Ngan Hang Cau Hoi Toan (Chuyen de -> Dang toan -> Muc do)"]
        ExamGen["Bo Sinh De (Chuyen de, Thi thu 5+/7+/9+, Sinh cau tuong tu luyen loi sai)"]
        Grading["Phong Thi & Cham Diem Bo GD&DT (3.0 + 4.0 luy tien + 3.0)"]
        Analytics["Theo Doi Hoc Tap & Ho So Diem Yeu (Skill Weakness Tracking)"]
    end

    subgraph DATA["5. Luu Tru & Hang Doi Nen"]
        PG[("PostgreSQL + pgvector (Du lieu & Vector tim cau tuong tu)")]
        Redis[("Redis + Worker Queue (Crawl nen, OCR PDF, Luu nhap bai lam)")]
        S3[("Object Storage S3/R2 (Hinh ve SVG/PNG, File goc)")]
    end

    TeacherUI --> AuthSvc
    StudentUI --> AuthSvc

    AuthSvc --> WordP
    AuthSvc --> TexP
    AuthSvc --> PdfP
    AuthSvc --> WebCrawl
    AuthSvc --> QBank
    AuthSvc --> ExamGen
    AuthSvc --> Grading
    AuthSvc --> Analytics

    WordP --> Norm
    TexP --> Norm
    PdfP --> Norm
    WebCrawl --> Norm
    Norm --> ModQueue
    ModQueue -->|"Giao vien duyet"| QBank

    QBank --> ExamGen
    Analytics -->|"Ho so diem yeu (Chuyen de + Dang toan + Muc do)"| ExamGen
    Grading -->|"Cap nhat diem & diem yeu"| Analytics

    QBank --> PG
    QBank --> S3
    Norm --> Redis
    Grading --> PG
    Grading --> Redis
    Analytics --> PG
```

---

## 3. Thiết Kế Chuyên Sâu 3 Mô-đun Trọng Tâm

### 3.1. Pipeline Nhập Liệu Đa Định Dạng (Word + LaTeX + PDF) & Nguồn Web Toán

#### A. Xử lý 3 định dạng tài liệu Giáo viên tải lên

| Định dạng đầu vào | Công nghệ / Cơ chế bóc tách | Chi tiết xử lý đặc thù môn Toán |
| :--- | :--- | :--- |
| **1. File Word (`.docx`)** | `python-docx` + XSLT chuyển OMML sang LaTeX + bộ giải mã **MathType OLE** (`olefile` / `mtef` hoặc `Pandoc`) | - Chuyển toàn bộ công thức MathType/Equation sang LaTeX (`$...$`).<br>- Tách ảnh hình học không gian/đồ thị hàm số upload lên S3/R2.<br>- Tự động nhận diện đáp án đúng qua định dạng in đậm/gạch chân/màu đỏ hoặc bảng đáp án cuối file. |
| **2. File LaTeX (`.tex`)** | Parser chuyên biệt cho gói **`ex_test`** (chuẩn phổ biến nhất của giáo viên Toán VN) | - Bóc chuẩn các môi trường `\begin{ex}...\end{ex}`, `\choice` (Phần I), `\choiceTF` (Phần II Đúng/Sai), `\shortans` (Phần III Trả lời ngắn), `\loigiai{...}`.<br>- Nhận diện các đoạn vẽ hình `tikzpicture` và tự động biên dịch nền sang ảnh **SVG** sắc nét bằng `pdflatex` + `dvisvgm` để hiển thị trên web. |
| **3. File PDF (Text & Scan)** | `PyMuPDF` (kiểm tra lớp text) + **Math OCR** (`Pix2Text` / `Mathpix API` / Vision LLM) | - Cắt trang PDF thành vùng văn bản + vùng hình vẽ (`crop` đồ thị/hình không gian).<br>- Chuyển công thức toán học sang LaTeX, tự tách Phần I / II / III và ghép với bảng đáp án/lời giải ở cuối đề. |

#### B. Nguồn Web Toán THPT gợi ý & Kiến trúc Adapter thu thập tự động

Hệ thống thiết kế theo mẫu **Source Adapter** (mỗi trang web là 1 bộ cấu hình crawler độc lập, giáo viên/admin có thể bật/tắt hoặc thêm URL mới):

| Nguồn Web Toán | Dạng nội dung chính | Cách thu thập (Adapter) | Độ thuận lợi & Lưu ý kỹ thuật |
| :--- | :--- | :--- | :--- |
| **`mathvn.com`** | Đề thi thử THPT 2025–2027, chuyên đề Toán 10–12 | HTML Scraper (`Playwright`/`BS4`) bóc trực tiếp text + công thức **MathJax/LaTeX** + PDF | **Rất cao** — Nhiều đề đăng trực tiếp dạng HTML có sẵn công thức LaTeX, độ chính xác bóc tách rất tốt. |
| **`toanmath.com`** | Kho lớn nhất về đề thi thử các trường/Sở GD&ĐT & chuyên đề GDPT 2018 | Crawl RSS/danh mục -> Lấy metadata + link tài liệu PDF -> Đưa qua **PDF Math OCR Pipeline** | **Nguồn phong phú nhất** — Cập nhật hàng ngày đề thi thử cấu trúc 12–4–6 kèm lời giải chi tiết. |
| **`vndoc.com`** | Đề ôn thi & đề thi thử THPT Toán chuẩn 12–4–6 (HTML + Word + PDF) | HTML Scraper đọc trực tiếp cấu trúc Phần I / II / III & đáp án (hoặc tải file đính kèm) | Cấu trúc DOM rõ ràng, phân tách sẵn 3 phần câu hỏi và bảng đáp án. |
| **`loigiaihay.com`** | Đề thi thử các Sở GD&ĐT kèm lời giải chi tiết từng câu | HTML Scraper đọc từng khối câu hỏi & lời giải | Lời giải chi tiết tốt, phù hợp làm nguồn tham khảo lời giải khi giáo viên duyệt. |
| **`toannbv.vn`** & **`thuvienhoclieu.com`** | Ngân hàng câu hỏi tách từ đề thi thử theo từng chuyên đề (Word/PDF) | Crawler lấy bài viết chuyên đề -> Đưa vào **Word/PDF Parser** | Đã được phân loại sẵn theo chuyên đề Toán 12/11/10, giảm công sức gán nhãn. |

> [!IMPORTANT]
> **Nguyên tắc pháp lý & kiểm soát chất lượng khi thu thập từ Web:**
> 1. Tuân thủ `robots.txt` và giới hạn tốc độ truy vấn (`rate limit`, chạy lịch nền ban đêm qua Worker Queue).
> 2. Lưu rõ trường `source_url` để trích nguồn và cho phép gỡ bỏ nhanh nếu có yêu cầu bản quyền.
> 3. **100% câu hỏi từ Web phải đi qua Hàng đợi kiểm duyệt (`PENDING`)** để giáo viên xem trước công thức KaTeX, kiểm tra hình vẽ & đáp án trước khi bấm "Duyệt" vào ngân hàng chính thức.

---

### 3.2. Luồng Thuật Toán Luyện Lỗi Sai: Sinh Câu Tương Tự Cùng Chuyên Đề & Mức Độ

Thay vì bắt học sinh nhớ máy móc đáp án của câu cũ đã sai, hệ thống theo dõi **Hồ sơ điểm yếu theo kỹ năng (`STUDENT_SKILL_WEAKNESS`)** gồm bộ 4 thuộc tính:
`[Chuyên đề (topic_id) + Dạng toán (skill_tag_id) + Mức độ (NB/TH/VD/VDC) + Dạng câu hỏi (MCQ/TF/SA)]`

```mermaid
flowchart TD
    Submit["Hoc sinh nop bai thi 12-4-6"] --> Grade["Cham diem chuan Bo GD&DT (3.0 + 4.0 + 3.0)"]
    Grade --> ExtractErr["Trich xuat cac cau lam sai (voi cau Dung/Sai: lay dung y a/b/c/d bi sai)"]
    ExtractErr --> UpdateWeak["Cap nhat bang STUDENT_SKILL_WEAKNESS (Trang thai ACTIVE, tang error_score)"]

    UpdateWeak --> ClickRetry["Hoc sinh bam 'Tao de luyen loi sai'"]
    ClickRetry --> SelectWeak["Chon top diem yeu ACTIVE (uu tien sai nhieu & gan nhat)"]

    SelectWeak --> Tier1{"Tang 1: Tim cau KHAC cung Dang toan + Muc do + Dang cau hoi (HS chua lam)?"}
    Tier1 -->|"Du cau"| BuildExam["Ghep thanh De luyen loi sai (theo ti le 12-4-6 hoac de ngan 6-2-3)"]
    Tier1 -->|"Thieu cau"| Tier2{"Tang 2: Mo rong tim cau cung Chuyen de + Muc do + Dang cau hoi (HS chua lam)?"}
    Tier2 -->|"Du cau"| BuildExam
    Tier2 -->|"Van thieu"| Tier3["Tang 3: AI bien doi tham so so hoc tu cau goc (kiem tra dap an bang SymPy) hoac goi y GV bo sung"]
    Tier3 --> BuildExam

    BuildExam --> DoRetry["Hoc sinh lam bai luyen lai & nop bai"]
    DoRetry --> CheckMaster{"Lam dung lien tiep 2 cau tuong tu cung Dang toan & Muc do?"}
    CheckMaster -->|"Chua du"| KeepActive["Giu trang thai ACTIVE (giam trong so loi neu dung 1 lan)"]
    CheckMaster -->|"Du 2 lan dung"| Mastered["Chuyen trang thai MASTERED (Da khac phuc diem yeu) & Cap nhat Dashboard"]
```

> [!TIP]
> **Xử lý đặc biệt cho Phần II (Đúng/Sai 4 ý):** Một câu Đúng/Sai thường có độ khó tăng dần từ ý `a)` (NB), `b)` (TH), `c)` (VD) đến `d)` (VDC). Hệ thống lưu độ khó ở cả cấp độ câu và cấp độ từng ý để biết chính xác học sinh đang yếu ở bước vận dụng nào (ví dụ: luôn đúng ý a, b nhưng sai ý d mức VDC -> chỉ cần sinh bài luyện tập trung ở mức VD/VDC cùng dạng toán).

---

## 4. Sơ Đồ Cơ Sở Dữ Liệu (ER Diagram — Chuyên Biệt Môn Toán)

```mermaid
erDiagram
    USERS ||--o{ CLASSES : "giao_vien_quan_ly"
    USERS ||--o{ CLASS_ENROLLMENTS : "hoc_sinh_thuoc_lop"
    CLASSES ||--o{ CLASS_ENROLLMENTS : "danh_sach_hs"
    TOPICS ||--o{ SKILL_TAGS : "chua_dang_toan"
    TOPICS ||--o{ QUESTIONS : "phan_loai_chuyen_de"
    SKILL_TAGS ||--o{ QUESTIONS : "phan_loai_dang_toan"
    WEB_SOURCES ||--o{ INGESTION_JOBS : "cau_hinh_crawl"
    INGESTION_JOBS ||--o{ QUESTIONS : "sinh_cau_hoi_cho_duyet"
    USERS ||--o{ EXAMS : "tao_de"
    EXAMS ||--o{ EXAM_QUESTIONS : "gom_cau_hoi"
    QUESTIONS ||--o{ EXAM_QUESTIONS : "thuoc_de"
    EXAMS ||--o{ EXAM_ATTEMPTS : "luot_lam_bai"
    USERS ||--o{ EXAM_ATTEMPTS : "hoc_sinh_lam"
    EXAM_ATTEMPTS ||--o{ ATTEMPT_ANSWERS : "chi_tiet_tung_cau"
    USERS ||--o{ STUDENT_SKILL_WEAKNESS : "ho_so_diem_yeu"
    SKILL_TAGS ||--o{ STUDENT_SKILL_WEAKNESS : "diem_yeu_theo_dang_toan"

    USERS {
        uuid id PK
        string username
        string password_hash
        string full_name
        string role "TEACHER | STUDENT | ADMIN"
        uuid created_by_teacher_id
    }

    CLASSES {
        uuid id PK
        string name
        uuid teacher_id FK
        string academic_year
    }

    TOPICS {
        uuid id PK
        int grade "10 | 11 | 12"
        string name
        int display_order
    }

    SKILL_TAGS {
        uuid id PK
        uuid topic_id FK
        string code
        string name
    }

    WEB_SOURCES {
        uuid id PK
        string name "ToanMath | MathVN | VnDoc | Loigiaihay | ToanNBV"
        string base_url
        string adapter_type "HTML_MATHJAX | PDF_OCR | DOCX"
        string cron_schedule
        boolean is_active
    }

    INGESTION_JOBS {
        uuid id PK
        string input_type "WORD | LATEX | PDF | WEB"
        uuid web_source_id FK
        uuid uploaded_by FK
        string file_url
        string status "QUEUED | PROCESSING | DONE | FAILED"
        int extracted_count
    }

    QUESTIONS {
        uuid id PK
        uuid topic_id FK
        uuid skill_tag_id FK
        uuid ingestion_job_id FK
        string question_type "MCQ | TRUE_FALSE | SHORT_ANSWER"
        string difficulty "NB | TH | VD | VDC"
        text content_latex
        jsonb payload_json "options_4 | statements_4_with_level | numeric_answer"
        text explanation_latex
        string content_hash
        vector embedding "pgvector_tim_cau_tuong_tu"
        string source_url
        string status "PENDING | APPROVED | REJECTED"
    }

    EXAMS {
        uuid id PK
        string title
        string exam_mode "TOPIC_PRACTICE | MOCK_GRAD | SIMILAR_MISTAKE_RETRY"
        string target_tier "5+ | 7+ | 9+ | CUSTOM"
        int duration_minutes
        jsonb matrix_config
        uuid created_by FK
    }

    EXAM_ATTEMPTS {
        uuid id PK
        uuid exam_id FK
        uuid student_id FK
        float score_part1
        float score_part2
        float score_part3
        float total_score
        timestamp started_at
        timestamp submitted_at
    }

    ATTEMPT_ANSWERS {
        uuid id PK
        uuid attempt_id FK
        uuid question_id FK
        jsonb student_answer
        float earned_score
        boolean is_fully_correct
    }

    STUDENT_SKILL_WEAKNESS {
        uuid id PK
        uuid student_id FK
        uuid topic_id FK
        uuid skill_tag_id FK
        string question_type "MCQ | TRUE_FALSE | SHORT_ANSWER"
        string difficulty "NB | TH | VD | VDC"
        int wrong_count
        int consecutive_correct
        string status "ACTIVE | MASTERED"
        timestamp last_practiced_at
    }
```

---

## 5. Sơ Đồ Hệ Thống Việc Cần Làm (WBS & Lộ Trình 6 Giai Đoạn)

### 5.1. Sơ đồ phân rã công việc (Work Breakdown Structure)

```mermaid
flowchart TD
    Root["PHAN MEM TAO DE ON THI TOAN THPT (12-4-6)"]

    Root --> G1["GD1: Nghiep Vu & Thiet Ke (Tuan 1-2)"]
    Root --> G2["GD2: Tai Khoan & Lop Hoc (Tuan 3-4)"]
    Root --> G3["GD3: Kho Cau Hoi & Import Da Dinh Dang (Tuan 5-7)"]
    Root --> G4["GD4: Sinh De 5+/7+/9+ & Phong Thi (Tuan 8-10)"]
    Root --> G5["GD5: Luyen Cau Tuong Tu & Dashboard (Tuan 11-12)"]
    Root --> G6["GD6: Crawl Web Toan, Kiem Thu & Deploy (Tuan 13-15)"]

    G1 --> G1A["Chot cay Chuyen de + Dang toan 10-11-12"]
    G1 --> G1B["Chot ma tran 5+/7+/9+ & Wireframe GV/HS"]
    G1 --> G1C["Thiet ke CSDL PostgreSQL + pgvector"]

    G2 --> G2A["Dang nhap & Phan quyen GV/HS"]
    G2 --> G2B["GV cap TK HS (Le + Import Excel + Xuat danh sach)"]
    G2 --> G2C["Quan ly Lop hoc & Cay Chuyen de/Dang toan"]

    G3 --> G3A["Trinh soan thao LaTeX/KaTeX cho 3 dang cau hoi"]
    G3 --> G3B["Import Word (.docx + MathType/OMML)"]
    G3 --> G3C["Import LaTeX (.tex ex_test + bien dich TikZ)"]
    G3 --> G3D["Import PDF (PyMuPDF + Math OCR/VLM)"]

    G4 --> G4A["Engine sinh de Chuyen de & Thi thu 5+/7+/9+"]
    G4 --> G4B["Phong thi 90 phut (Timer, Phieu to, Luu nhap)"]
    G4 --> G4C["Bo cham diem Bo GD&DT + Xuat de PDF/Word"]

    G5 --> G5A["Ghi nhan diem yeu theo Dang toan & Muc do"]
    G5 --> G5B["Sinh de luyen loi sai (Cau tuong tu 3 tang)"]
    G5 --> G5C["Dashboard Hoc sinh & Dashboard Giao vien"]

    G6 --> G6A["Crawler Adapters (MathVN, ToanMath, VnDoc, Loigiaihay, ToanNBV)"]
    G6 --> G6B["AI Auto-Tagging + Chong trung lap + Hang doi GV duyet"]
    G6 --> G6C["Unit Test cham diem, Load Test & Trien khai"]
```

### 5.2. Checklist chi tiết các đầu việc cần thực hiện

| Giai đoạn | Thời gian | Các việc cụ thể cần làm | Đầu ra nghiệm thu |
| :--- | :---: | :--- | :--- |
| **GD1: Nghiệp vụ & Thiết kế** | Tuần 1 – 2 | - Chốt danh mục đầy đủ 14 chuyên đề & ~80–100 Dạng toán (`SKILL_TAGS`) Toán 10–11–12.<br>- Chốt ma trận tỉ lệ NB/TH/VD/VDC cho đề **5+**, **7+**, **9+**.<br>- Thiết kế UI/UX cho Phòng thi Toán (hiển thị công thức KaTeX rõ ràng trên máy tính & điện thoại, bảng chọn Đúng/Sai 4 ý, ô nhập số Trả lời ngắn).<br>- Chốt đặc tả API và Schema DB (`PostgreSQL` + `pgvector`). | Tài liệu đặc tả Toán THPT, Wireframe UI, Schema DB |
| **GD2: Tài khoản & Lớp học** | Tuần 3 – 4 | - Dựng khung dự án Frontend (Next.js) + Backend (FastAPI/NestJS) + DB.<br>- Xây dựng đăng nhập JWT/Session & phân quyền (`TEACHER`, `STUDENT`).<br>- Tính năng Giáo viên tạo lớp, **cấp tài khoản học sinh** (tạo từng em hoặc tải lên file Excel danh sách lớp -> tự sinh tài khoản/mật khẩu, xuất Excel để phát cho lớp, khóa/đổi mật khẩu).<br>- Quản trị cây Chuyên đề & Dạng toán. | Cổng đăng nhập & Quản lý lớp/tài khoản chạy hoàn chỉnh |
| **GD3: Ngân hàng câu hỏi & Import 3 định dạng** | Tuần 5 – 7 | - Trình soạn thảo câu hỏi Toán có xem trước **KaTeX** trực tiếp cho cả 3 dạng (12 MCQ, 4 Đúng/Sai 4 ý, 6 Trả lời ngắn) + upload ảnh đồ thị.<br>- **Bộ Import Word (`.docx`)**: chuyển MathType/OMML sang LaTeX + tách hình ảnh + nhận diện đáp án.<br>- **Bộ Import LaTeX (`.tex`)**: parse chuẩn gói `ex_test` (`\choice`, `\choiceTF`, `\shortans`, `\loigiai`) + biên dịch `TikZ` sang SVG.<br>- **Bộ Import PDF**: phân luồng PDF Text & PDF Scan qua Math OCR/VLM.<br>- Màn hình xem trước & chỉnh sửa sau import trước khi lưu kho. | Giáo viên nạp được kho đề Word, LaTeX, PDF vào ngân hàng sạch đẹp |
| **GD4: Sinh đề 5+/7+/9+ & Phòng thi chuẩn** | Tuần 8 – 10 | - **Thuật toán sinh đề**: sinh đề luyện theo 1 hoặc nhiều chuyên đề; sinh đề thi thử 12–4–6 theo mục tiêu 5+, 7+, 9+ (tránh trùng câu học sinh đã làm gần đây).<br>- **Phòng thi trực tuyến**: đếm ngược 90 phút, tự động lưu nháp mỗi 10 giây, bảng đánh dấu câu làm dở, nộp bài & xem lời giải chi tiết.<br>- **Bộ chấm điểm chuẩn Bộ GD&ĐT**: Phần I (0,25đ), Phần II lũy tiến (0,1 / 0,25 / 0,5 / 1,0đ), Phần III chuẩn hóa dấu `,`/`.` & làm tròn (0,5đ).<br>- Trộn mã đề & xuất đề PDF/Word để giáo viên in phát trên lớp. | Luồng tạo đề -> làm bài -> chấm điểm -> xem lời giải chạy trơn tru |
| **GD5: Luyện câu tương tự & Dashboard theo dõi** | Tuần 11 – 12 | - Tự động cập nhật bảng `STUDENT_SKILL_WEAKNESS` sau mỗi lượt nộp bài.<br>- Xây dựng **Bộ sinh đề luyện lỗi sai bằng câu tương tự** (3 tầng: cùng Dạng toán & Mức độ -> cùng Chuyên đề & Mức độ -> AI biến đổi tham số + kiểm tra SymPy; đánh dấu `MASTERED` khi đúng 2 câu tương tự liên tiếp).<br>- **Dashboard Học sinh**: biểu đồ điểm số theo thời gian, biểu đồ radar mức độ vững từng chuyên đề, tiến độ chinh phục mốc 5+/7+/9+, nút "Luyện lỗi sai ngay".<br>- **Dashboard Giáo viên**: bảng theo dõi từng lớp & từng học sinh, cảnh báo học sinh tụt điểm/chưa làm bài, thống kê các dạng toán cả lớp sai nhiều nhất. | Hoàn thiện vòng lặp tự học thích ứng & 2 giao diện theo dõi |
| **GD6: Tự động lấy câu hỏi Web, Kiểm thử & Triển khai** | Tuần 13 – 15 | - Xây dựng **5 Web Crawler Adapters** (`mathvn.com`, `toanmath.com`, `vndoc.com`, `loigiaihay.com`, `toannbv.vn`) chạy nền theo lịch.<br>- Tích hợp **AI Auto-Tagging** (tự gợi ý Chuyên đề, Dạng toán, Mức độ NB/TH/VD/VDC) & **Chống trùng lặp** (`content_hash` + `pgvector` cosine similarity).<br>- Xây dựng **Hàng đợi kiểm duyệt (`Moderation Queue`)** cho Giáo viên duyệt nhanh câu hỏi từ web.<br>- Viết Unit Test bao phủ 100% logic chấm điểm Bộ GD&ĐT & logic sinh câu tương tự; kiểm thử chịu tải khi nhiều học sinh thi cùng lúc; triển khai production. | Hệ thống hoàn chỉnh sẵn sàng đưa vào giảng dạy thực tế |

---

## 6. Gợi Ý Công Nghệ Triển Khai Tối Ưu Cho Hệ Thống Toán

- **Frontend**: **Next.js (React + TypeScript)** + Tailwind CSS + **KaTeX** (hiển thị công thức Toán siêu nhẹ, không giật khi có nhiều biểu thức) + Recharts (biểu đồ radar chuyên đề & đường tiến bộ).
- **Backend & AI/Math Pipeline**: **Python (FastAPI)** là lựa chọn rất mạnh cho hệ thống này vì dùng chung 1 hệ sinh thái cho cả API, xử lý **Word/MathType (`python-docx`)**, **LaTeX (`ex_test` regex/AST + `TikZ`)**, **PDF OCR (`PyMuPDF` + `Pix2Text`/VLM)**, **Web Crawler (`Playwright` / `BeautifulSoup`)**, và **kiểm tra đáp án Toán (`SymPy`)**.
- **Database & Vector Search**: **PostgreSQL** kết hợp extension **`pgvector`** (vừa quản lý dữ liệu quan hệ, vừa hỗ trợ tìm câu hỏi tương tự & phát hiện câu hỏi trùng lặp từ web).
- **Task Queue**: **Redis + Celery** để chạy nền các tác vụ nặng (crawl web, OCR PDF, biên dịch hình vẽ TikZ) mà không làm chậm giao diện giáo viên/học sinh.
