# Black Clover — ExamHub

Nền tảng tạo đề, giao bài, thi trực tuyến và chia sẻ đề thi. Dự án được tổ chức theo kiểu monorepo: React + Vite ở frontend, Express ở backend, PostgreSQL + Prisma làm dữ liệu chính. Giao diện mang nhận diện fantasy/anime nhẹ với biểu tượng cỏ bốn lá nguyên bản; không sử dụng tài sản/nhân vật có bản quyền của một bộ anime khác.

> **Phạm vi phát hành:** Đây là nền tảng full-stack có API và các luồng cốt lõi hoạt động, có thể tự triển khai và mở rộng. Trước khi dùng cho kỳ thi có tính chính thức hoặc quy mô lớn, hãy thực hiện kiểm thử tải, rà soát bảo mật độc lập, cấu hình backup, xác minh email/khôi phục mật khẩu và chính sách lưu trữ dữ liệu theo môi trường triển khai.

## 1. Công nghệ

- Frontend: React 19, Vite 7, React Router, Tailwind CSS, Recharts, Lucide.
- Backend: Node.js 22+, Express 5, Zod, Multer, Helmet, express-rate-limit.
- Data: PostgreSQL, Prisma ORM.
- Auth: bcryptjs (12 rounds), JWT trong cookie `HttpOnly`, `SameSite=Lax`.
- Tài liệu: pdf-parse, Mammoth, Tesseract.js; PDF/DOCX export qua PDFKit và `docx`.
- Deploy: Render Web Service + Render PostgreSQL + Persistent Disk.

## 2. Tính năng đã có trong mã nguồn

### Tài khoản và phân quyền
- Đăng ký/đăng nhập/đăng xuất, hồ sơ cá nhân.
- Vai trò STUDENT, TEACHER, ADMIN; middleware bảo vệ API theo vai trò.
- Mật khẩu băm bcrypt; cookie session HttpOnly; rate limit API và Helmet.

### Đề thi và thư viện
- Tạo/sửa/xóa bản nháp, xuất bản đề riêng tư hoặc công khai.
- 7 loại câu hỏi: một đáp án, nhiều đáp án, đúng/sai, điền khuyết, trả lời ngắn, tự luận và nối cột.
- Thiết lập điểm, giải thích, sắp xếp câu; tạo nhiều mã/đợt kiểm tra qua bài giao.
- Thư viện công khai: tìm kiếm, lọc môn/khối/học kỳ/dạng đề/mức độ, sắp xếp theo mới/độ phổ biến/đánh giá, xem danh sách đề đã lưu, đánh giá, bình luận và báo cáo vi phạm.
- Xuất đề PDF/DOCX; đáp án chỉ kèm khi người tạo hoặc admin tải.

### Upload và nhập đề
- Upload PDF, DOCX, DOC, PNG/JPG với giới hạn dung lượng.
- Trích xuất PDF có text layer và DOCX; OCR ảnh bằng Tesseract.js. File DOC định dạng cũ vẫn được lưu nguyên bản để tải xuống nhưng cần chuyển sang DOCX/PDF hoặc nhập văn bản thủ công trước khi chuyển thành câu hỏi.
- Với PDF scan: có nút OCR tại trình duyệt (tối đa 30 trang mỗi lượt để hạn chế quá tải thiết bị).
- Cho phép sửa văn bản đã nhận diện, sau đó chuyển thành đề nháp. Bộ phân đoạn câu hỏi dựa trên heuristic và **không tự suy đoán đáp án**; giáo viên phải rà soát, bổ sung đáp án trước khi xuất bản.
- File gốc được lưu riêng, chỉ chủ sở hữu/admin hoặc người xem đề công khai liên quan mới tải được.

### Kiểm tra và chấm điểm
- Giáo viên tạo bài giao, tùy chọn thời gian mở/đóng, thời lượng, công bố kết quả và đảo câu/đảo phương án.
- Học sinh tham gia bằng mã hoặc link; có đồng hồ đếm ngược, lưu câu trả lời tự động, nộp bài thủ công hoặc tự động khi hết giờ.
- Chấm tự động câu có đáp án xác định; câu tự luận chờ giáo viên nhập điểm.
- Học sinh và giáo viên xem kết quả theo quyền được cấp; giáo viên có thể xem bài và chấm tự luận.

### Lớp học và quản trị
- Tạo lớp, mã tham gia, học sinh vào lớp bằng mã, xem danh sách thành viên.
- Dashboard theo vai trò; quản trị xem người dùng, báo cáo, đổi vai trò và ẩn/xuất bản đề.

## 3. Chạy local

Yêu cầu Node.js 22+, npm 10+ và PostgreSQL 14+. File `.node-version` ghim runtime Node 22; build Render cài cả devDependencies vì Vite/Prisma CLI được dùng trong bước build/deploy.

```bash
# 1. Cài dependency
npm install

# 2. Tạo file môi trường
cp .env.example .env
# Chỉnh DATABASE_URL và JWT_SECRET trong .env

# 3. Tạo Prisma Client và đồng bộ schema
npx prisma generate
npx prisma migrate deploy
# Nếu chưa có migration được tạo (ví dụ vừa chỉnh schema local):
npx prisma db push

# 4. Tạo dữ liệu mẫu
npm run db:seed

# 5. Chạy frontend + API ở chế độ dev
npm run dev
```

Frontend chạy tại `http://localhost:5173`, API tại `http://localhost:10000`.

### Tài khoản demo

Nếu `SEED_DEMO=true`, script seed tạo ba tài khoản:

| Vai trò | Email | Mật khẩu mặc định |
|---|---|---|
| Admin | `admin@blackclover.local` | `Demo@123456` |
| Giáo viên | `teacher@blackclover.local` | `Demo@123456` |
| Học sinh | `student@blackclover.local` | `Demo@123456` |

Có thể thay mật khẩu bằng `SEED_ADMIN_PASSWORD`, `SEED_TEACHER_PASSWORD`, `SEED_STUDENT_PASSWORD` trước khi chạy seed. **Không giữ mật khẩu mẫu khi deploy thật.** Tài liệu người dùng tải lên được đóng gói trong `server/sample-materials/` và seed vào tủ tài liệu riêng của giáo viên demo; chúng không tự động công khai trong thư viện.

## 4. Environment Variables

| Biến | Bắt buộc | Ý nghĩa |
|---|---:|---|
| `DATABASE_URL` | Có | URL PostgreSQL cho Prisma. |
| `JWT_SECRET` | Có trên production | Secret ngẫu nhiên dài tối thiểu 32 ký tự. |
| `JWT_EXPIRES_IN` | Không | Thời hạn token, mặc định `7d`. |
| `NODE_ENV` | Không | Đặt `production` trên Render. |
| `PORT` | Render cung cấp | Cổng Express. |
| `APP_URL` | Nên có | Origin website, dùng cho CORS và tạo link chia sẻ. |
| `UPLOAD_DIR` | Nên có | Thư mục lưu file. Render dùng `/var/data/uploads`. |
| `MAX_UPLOAD_MB` | Không | Giới hạn file, mặc định 20 MB. |
| `OCR_ENABLED` | Không | Bật OCR ảnh phía server, mặc định true. |
| `SEED_DEMO` | Không | Bật/tắt dữ liệu mẫu. Nên đặt false sau khi đã seed. |
| `SEED_*_PASSWORD` | Không | Mật khẩu riêng cho tài khoản demo khi seed. |
| `PDF_FONT_PATH` | Không | Đường dẫn tới font Unicode trên máy chủ để PDF xuất ra hiển thị tiếng Việt đầy đủ. |

## 5. Deploy lên Render

### Cách A — Blueprint (khuyến nghị)

1. Đẩy toàn bộ repo lên GitHub.
2. Trên Render chọn **New → Blueprint**, kết nối repo chứa `render.yaml`.
3. Render tạo Web Service và PostgreSQL theo Blueprint. Đặt `APP_URL` là URL public của Web Service sau khi tạo.
4. Kiểm tra `JWT_SECRET` được generate tự động; `UPLOAD_DIR=/var/data/uploads` phải khớp mount path của persistent disk.
5. Trong lần đầu, có thể bật `SEED_DEMO=true` và tự đặt ba mật khẩu demo qua Environment Variables. Sau khi seed xong, chuyển `SEED_DEMO=false` và redeploy.
6. Health check: `https://<your-service>.onrender.com/api/health`.

### Cách B — Tạo tài nguyên thủ công

- Tạo PostgreSQL tại Render, copy **Internal Database URL** vào `DATABASE_URL` của Web Service.
- Tạo Web Service từ GitHub, Runtime Node.
- Build command: `npm install --include=dev && npx prisma generate && npm run build`.
- Start command: `npx prisma migrate deploy && npm start`.
- Environment: `NODE_ENV=production`, `JWT_SECRET=<random secret >=32 chars>`, `APP_URL=https://<your-service>.onrender.com`, `UPLOAD_DIR=/var/data/uploads`, `MAX_UPLOAD_MB=20`, `OCR_ENABLED=true`, `SEED_DEMO=false`.
- Blueprint dùng Singapore region, Web Service `0.5c-512mb`, PostgreSQL `0.5c-1g` và Persistent Disk 2 GB. Đây là cấu hình khởi điểm có chi phí; kiểm tra bảng giá Render trước khi xác nhận tạo tài nguyên. Nếu đổi sang free plan thì disk và khả năng lưu bền có thể không đáp ứng cấu hình này.
- Persistent Disk được gắn tại `/var/data`. Render không cho scale ngang một service đang gắn persistent disk; khi cần nhiều instance, chuyển upload sang S3-compatible object storage, bỏ disk và cấu hình lại dịch vụ. Nếu không gắn disk/object storage, file upload trên filesystem có thể mất khi Render thay instance.
- Chạy seed bằng Render Shell hoặc tạm cấu hình `SEED_DEMO=true` cùng mật khẩu mạnh, chạy `npm run db:seed`, rồi tắt seed demo.

## 6. Prisma migration

Schema chính nằm ở `prisma/schema.prisma`. Tạo migration mới khi chỉnh schema:

```bash
npx prisma migrate dev --name describe-your-change
```

Triển khai migration đã commit:

```bash
npx prisma migrate deploy
```

Đối với môi trường thử nghiệm không cần migration history, `npx prisma db push` có thể đồng bộ schema trực tiếp; production nên dùng migrations.

## 6.1. Sao lưu PostgreSQL thủ công

Script `scripts/backup-postgres.sh` tạo file dump định dạng custom bằng `pg_dump`:

```bash
DATABASE_URL="<internal-or-local-postgres-url>" BACKUP_DIR="./backups" ./scripts/backup-postgres.sh
```

Cần cài PostgreSQL client tools trên máy chạy script. Hãy lưu bản sao ở nơi khác máy chủ và kiểm thử khôi phục định kỳ; script này là lệnh chạy thủ công, không tự lên lịch.

## 7. API chính

| Method | Endpoint | Mô tả |
|---|---|---|
| POST | `/api/auth/register` | Đăng ký học sinh/giáo viên |
| POST | `/api/auth/login` | Đăng nhập |
| GET | `/api/dashboard` | Dashboard theo vai trò |
| GET/POST | `/api/exams` | Liệt kê/tạo đề |
| GET/PUT/DELETE | `/api/exams/:id` | Xem/sửa/xóa đề |
| POST | `/api/assignments` | Tạo bài giao và mã tham gia |
| POST | `/api/assignments/:code/start` | Bắt đầu làm bài bằng mã |
| PATCH | `/api/attempts/:id/answers` | Lưu câu trả lời |
| POST | `/api/attempts/:id/submit` | Nộp bài và chấm tự động |
| PATCH | `/api/attempts/:id/grade` | Giáo viên chấm tự luận |
| GET | `/api/library` | Tìm đề công khai |
| POST | `/api/uploads` | Upload và trích xuất tài liệu |
| POST | `/api/uploads/:id/convert` | Chuyển nội dung thành đề nháp |
| GET | `/api/exams/:id/export/:format` | Xuất PDF/DOCX |
| GET | `/api/admin/reports` | Kiểm duyệt báo cáo |

Các route yêu cầu đăng nhập sử dụng cookie `bc_session`. Khi gọi API từ frontend, `fetch` luôn gửi `credentials: include`.

## 8. Ghi chú triển khai và bảo mật

- Không commit `.env`, mật khẩu, JWT secret hoặc URL database.
- Cookie JWT được cấu hình HttpOnly, Secure trên production và SameSite=Lax. Với custom domain/cross-site auth, cần rà soát lại CORS, cookie, CSRF và HTTPS.
- Multer giới hạn dung lượng, phần mở rộng và MIME; cần bổ sung antivirus/quét file và kiểm tra magic bytes nếu mở upload cho công chúng quy mô lớn.
- File upload được tải thông qua endpoint có kiểm tra quyền, không public trực tiếp từ thư mục storage.
- Đáp án bị loại khỏi API phòng thi; sau nộp bài mới trả đáp án theo quyền và thiết lập công bố kết quả.
- Tự động lưu câu trả lời phía client là best-effort; luôn hiển thị trạng thái lưu và server vẫn kiểm tra deadline khi lưu/nộp.
- OCR và tách câu hỏi là quy trình hỗ trợ, không thay thế việc rà soát bởi giáo viên. Với bảng, công thức, sơ đồ và PDF nhiều cột, cần kiểm tra thủ công.
- Render Persistent Disk phù hợp để bắt đầu. Khi quy mô tăng, chuyển file sang object storage (S3-compatible), dùng CDN, Redis/job queue cho OCR/export, và thêm monitoring/log aggregation.
- Trước vận hành học sinh thật: thêm xác minh email, quên mật khẩu, chính sách retention/xóa dữ liệu, audit log, backup tự động/đã kiểm thử restore, kiểm thử tải, kiểm thử bảo mật và quy trình xử lý sự cố.

## 9. Cấu trúc dự án

```text
black-clover-examhub/
├── prisma/
│   ├── schema.prisma
│   └── seed.js
├── server/
│   ├── index.js
│   └── sample-materials/     # tài liệu mẫu người dùng đã cung cấp
├── src/
│   ├── components/           # App shell, brand, UI primitives
│   ├── lib/                  # API client, Auth context
│   ├── pages/                # Dashboard, editor, upload, library, test, results...
│   ├── App.jsx
│   ├── main.jsx
│   └── styles.css
├── scripts/
│   └── backup-postgres.sh
├── .env.example
├── render.yaml
└── package.json
```

## 10. Kiểm thử nhanh sau khi chạy

1. Đăng nhập `teacher@blackclover.local`, mở Tạo đề thi, thêm vài câu và xuất bản.
2. Vào trang chi tiết đề, tạo bài giao, sao chép mã tham gia.
3. Đăng xuất, đăng nhập `student@blackclover.local`, nhập mã/link, trả lời và nộp bài.
4. Đăng nhập lại giáo viên, vào Kết quả & chấm bài để xem lượt nộp và chấm câu tự luận.
5. Học sinh demo đã được thêm vào lớp `Lớp 12A — Demo`; có thể vào bài mẫu bằng mã `CLOVER1`.
6. Thử upload PDF/DOCX hoặc ảnh, chỉnh văn bản trích xuất, chuyển thành đề nháp và rà soát đáp án.
7. Đăng nhập admin, mở khu vực quản trị để xem báo cáo và tài khoản.

Chúc bạn xây dựng một học viện đề thi thật hữu ích — **Black Clover: Learn. Create. Achieve.**


## 11. Giới hạn cần biết trước khi vận hành thật

- Bộ nhận diện câu hỏi sau OCR dùng quy tắc tách văn bản đơn giản; không đảm bảo nhận diện đúng cấu trúc bảng, công thức hoặc đề hai cột. Mọi câu hỏi chuyển đổi được giữ ở trạng thái nháp và không có đáp án tự suy đoán.
- Tệp `.doc` cũ được lưu để tải lại nhưng cần chuyển sang `.docx`/PDF hoặc nhập văn bản thủ công mới có thể chuyển đổi thành câu hỏi.
- OCR trình duyệt dùng Tesseract.js và ngôn ngữ `vie+eng`; lần đầu có thể cần Internet để lấy worker và dữ liệu ngôn ngữ.
- PDF tiếng Việt cần font TTF Unicode có sẵn trên máy chủ; có thể đặt `PDF_FONT_PATH`.
- Ở môi trường dựng mã nguồn này, kiểm tra cú pháp Node/JSX và parse JSON/YAML đã chạy. Build Vite và kiểm thử API end-to-end cần được thực hiện sau `npm install` với một PostgreSQL đang hoạt động.
