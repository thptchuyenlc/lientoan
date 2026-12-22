# ToánThi 12–4–6 — Hệ Thống Tạo Đề & Luyện Thi Toán THPT (GDPT 2018)

Phần mềm tạo đề ôn thi tốt nghiệp THPT môn Toán theo đúng cấu trúc **12–4–6** và thang điểm của Bộ Giáo dục & Đào tạo, hỗ trợ phân mức **5+ / 7+ / 9+**, sinh đề theo chuyên đề, tự động luyện lại lỗi sai bằng câu tương tự và cổng riêng cho **Giáo viên** & **Học sinh**.

## Tính năng nổi bật

- **Cấu trúc & thang điểm chuẩn Bộ GD&ĐT (10,00 điểm):**
  - **Phần I (12 câu trắc nghiệm nhiều lựa chọn):** `0,25đ / câu` (tối đa `3,00đ`).
  - **Phần II (4 câu Đúng / Sai, mỗi câu 4 ý a, b, c, d):** chấm lũy tiến đúng 1 ý `0,10đ`, 2 ý `0,25đ`, 3 ý `0,50đ`, 4 ý `1,00đ` (tối đa `4,00đ`).
  - **Phần III (6 câu trả lời ngắn):** `0,50đ / câu`, chấp nhận cả dấu `,` và `.` (tối đa `3,00đ`).
- **Ma trận độ khó mục tiêu:** Tạo đề thi thử tổng hợp ở 3 mức **5+**, **7+**, **9+** hoặc đề luyện theo 1 hay nhiều chuyên đề Toán THPT.
- **Luyện lại lỗi sai 3 tầng:** Ghi nhận từng câu làm sai theo chuyên đề + mức độ nhận thức và sinh đề gồm các câu tương tự (cùng chuyên đề, cùng độ khó) để học sinh khắc phục dứt điểm.
- **Cổng Giáo viên:** Cấp tài khoản cho học sinh, theo dõi điểm & điểm yếu từng em/cả lớp, nhập đề từ Word (`.docx`), LaTeX `ex_test` (`.tex`), PDF hoặc thu thập câu hỏi từ nguồn web Toán, xuất & in đề A4 kèm đáp án.
- **Cổng Học sinh:** Phòng thi trực tuyến có đồng hồ đếm ngược, phiếu nhảy câu nhanh, xem lời giải chi tiết và biểu đồ tiến độ học tập cá nhân.

## Cấu trúc thư mục

```text
.
├── server.js                         # Máy chủ Express API + phục vụ ứng dụng web
├── src/
│   ├── db.js                         # Khởi tạo SQLite và schema
│   ├── grading.js                    # Thuật toán chấm thang điểm Bộ GD&ĐT 12–4–6
│   ├── examGenerator.js              # Sinh đề theo ma trận 5+/7+/9+ & câu tương tự
│   ├── parsers.js                    # Phân tích file Word (.docx), LaTeX ex_test, PDF & web
│   └── seed.js                       # Dữ liệu mẫu chuyên đề, ngân hàng câu hỏi & lớp học
├── public/                           # Giao diện web kết nối trực tiếp API Express
├── tests/
│   └── grading.test.js               # Unit test thang điểm Bộ GD&ĐT
└── docs/
    ├── index.html                    # Trang giới thiệu (Landing Page) nối liền web ToánThi 12–4–6 (sẵn sàng GitHub Pages)
    ├── app.html                      # Bản web độc lập mở thẳng cổng đăng nhập ToánThi 12–4–6
    └── system_design_and_roadmap.md  # Sơ đồ kiến trúc hệ thống & kế hoạch triển khai
```

## Chạy cục bộ (Node.js + Express + SQLite)

Yêu cầu: **Node.js 22+** (sử dụng `node:sqlite` tích hợp sẵn).

```bash
npm install
npm start
```

Mặc định ứng dụng chạy tại `http://localhost:8080` (có thể đổi qua biến môi trường `PORT`).

### Chạy kiểm thử

```bash
npm test
```

### Tài khoản mẫu

Mật khẩu mặc định cho tất cả tài khoản mẫu: `123456`

| Vai trò | Tên đăng nhập | Ghi chú |
| :--- | :--- | :--- |
| Giáo viên | `giaovien` | Cấp tài khoản HS, nhập đề Word/LaTeX/Web, tạo & in đề A4 |
| Học sinh (7+) | `hs_an` | Có sẵn lịch sử làm bài & sổ lỗi sai để thử luyện lại |
| Học sinh (9+) | `hs_binh` | Tài khoản học sinh mức khá giỏi |

## Xem bản tĩnh / Bật GitHub Pages

Thư mục `docs/` chứa sẵn bản web hoàn chỉnh không cần backend (`docs/index.html` bắt đầu từ Trang giới thiệu nối thẳng CTA sang ứng dụng ToánThi 12–4–6). Bạn có thể mở trực tiếp `docs/index.html` trên trình duyệt hoặc bật **Settings → Pages → Branch: `main` / Folder: `/docs`** trên GitHub.
