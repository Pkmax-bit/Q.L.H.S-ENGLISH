# Đưa giao diện mới và bán khóa học lên trang thật

Làm đúng thứ tự: **cơ sở dữ liệu → biến trên Render → đẩy mã**. Lệnh viết cho PowerShell, chạy từ thư mục gốc của dự án.

`<trang>` là địa chỉ trang thật, ví dụ `https://ten-dich-vu.onrender.com`.

## 1. Kiểm tra tài khoản mẫu

Kho mã trên GitHub đang công khai và có sẵn mật khẩu của `admin@edu.com`, `teacher1@edu.com`, `student1@edu.com`. Nếu các tài khoản này có trên trang thật thì ai cũng đăng nhập được.

Vào Supabase → SQL Editor, chạy:

```sql
SELECT email, role, is_active FROM profiles WHERE email LIKE '%@edu.com';
```

- Không có dòng nào: xong.
- Có dòng: đăng nhập tài khoản đó để đổi mật khẩu, hoặc khóa nó. Chắc chắn còn một tài khoản admin khác trước khi khóa `admin@edu.com`.

## 2. Thêm bảng khóa học vào cơ sở dữ liệu

Làm trước khi đẩy mã. File chỉ thêm hai bảng mới và một chỉ mục, không sửa hay xóa dữ liệu cũ, nên trang đang chạy không bị ảnh hưởng.

```powershell
node backend/src/migrations/apply-one.js --status
```

Các file còn dấu `[ ]` phải đúng là `031` đến `036` và `058_courses.sql`. Sáu file `031`–`036` thật ra đã có đủ bảng và liên kết (kiểm tra ngày 25/12/2026), chỉ chưa được ghi sổ, nên không chạy lại. Nếu có file khác chưa chạy, dừng lại và xem file đó trước. **Không dùng `--all` hay `--fresh`.**

```powershell
node backend/src/migrations/apply-one.js 058_courses.sql
```

Phải thấy `058_courses.sql ... OK`. Chạy lại lần nữa cũng không hỏng gì.

## 3. Thêm thông tin nhận tiền trên Render

Render → dịch vụ → Environment. Phải tự thêm ba biến này, vì `render.yaml` không hỏi lại với dịch vụ đã có:

| Biến | Điền gì |
|---|---|
| `COURSE_BANK_ID` | mã ngân hàng theo VietQR, ví dụ `VCB`, hoặc BIN 6 số |
| `COURSE_BANK_ACCOUNT_NO` | số tài khoản nhận tiền |
| `COURSE_BANK_ACCOUNT_NAME` | tên chủ tài khoản |

Chọn lưu mà chưa deploy, nếu Render cho chọn. Thiếu một biến thì khách vẫn đặt được đơn nhưng không thấy mã QR.

Xem luôn `VITE_API_URL`, `VITE_SOCKET_URL` và `CORS_ORIGIN` đã trỏ đúng `<trang>`.

## 4. Sao lưu file đã tải lên

`render.yaml` không khai báo ổ đĩa, nên file trong `uploads` (ảnh chuyển khoản, ảnh bài viết, video bài học) **mất sau mỗi lần deploy hoặc khởi động lại**. Mở Render → Disks: nếu dịch vụ chưa gắn ổ đĩa, tải các file còn cần về trước.

Ảnh bìa khóa học nên dán link `https://` thay vì tải lên, cho tới khi có chỗ lưu cố định.

## 5. Đẩy mã

Render tự deploy khi `main` đổi và không chờ CI. Đi qua pull request để CI chạy trước:

```powershell
git push origin main:refs/heads/phat-hanh-khoa-hoc
```

```powershell
gh pr create --base main --head phat-hanh-khoa-hoc --title "Giao dien moi va ban khoa hoc" --body "Xem docs/PHAT_HANH_KHOA_HOC.md"
```

CI xanh cả `backend` và `frontend` thì bấm **Create a merge commit** (không chọn Squash, để `main` trên máy vẫn khớp). Merge ngay khi CI xanh: kho mã công khai nên ai cũng đọc được bản vá lộ dữ liệu trong lúc trang cũ còn chạy.

## 6. Kiểm tra sau khi deploy

```powershell
Invoke-RestMethod <trang>/api/health
```

```powershell
Invoke-RestMethod <trang>/api/courses
```

Lệnh đầu phải có `database: ok`, lệnh sau phải có `success: True`. Rồi bấm thử:

- [ ] Trang chủ và `/khoa-hoc` mở được khi chưa đăng nhập.
- [ ] **Học sinh:** mở một bài học, sang bước Nói, thu âm rồi nghe lại; làm và nộp một bài tập.
- [ ] **Học sinh:** đăng nhập rồi mở `/finances`, không xem được.
- [ ] **Giáo viên:** mở lớp, điểm danh một buổi, chấm một bài.
- [ ] **Admin:** tổng quan, tài chính, danh sách học sinh.
- [ ] Mở thử một link đăng ký lịch `/dk/...` đang dùng.
- [ ] Làm bài trên một điện thoại thật, thử cả iPhone.

Lần thử bán khóa học:

- [ ] Tạo khóa thử gắn với một lớp thử, đăng bán.
- [ ] Mở cửa sổ ẩn danh, đặt mua. Quét mã QR bằng ứng dụng ngân hàng, xem đúng tên, số tài khoản, số tiền và mã đơn. Không cần chuyển tiền.
- [ ] Hủy đơn, đưa khóa thử về nháp.
- [ ] Bấm **Xác nhận** với đơn thử sẽ tạo khoản thu và ghi danh thật, nên chỉ làm nếu sẽ dọn lại sau.

## 7. Nếu hỏng

Render → Deploys → chọn bản chạy tốt gần nhất → **Rollback**. Render tắt tự deploy sau khi rollback, nhớ bật lại khi có bản sửa.

Để nguyên hai bảng mới: mã cũ không dùng tới và xóa đi sẽ mất đơn hàng.

Rollback cũng đưa các lỗi lộ dữ liệu trở lại, nên chỉ dùng khi trang không chạy được.

## Sau khi lên

Cập nhật `main` trên máy:

```powershell
git pull --ff-only origin main
```
