# Ex3 · Fullstack RBAC

Ứng dụng quản lý người dùng và phân quyền theo vai trò cho bài IT4409. Express cung cấp REST API tại `/api/v1` và phục vụ giao diện React. MongoDB lưu người dùng, vai trò và quyền.

## Chạy local

Cần Node.js 22 trở lên và một MongoDB đang chạy.

1. Cài thư viện với `npm ci`.
2. Sao chép `.env.example` thành `.env`. Đặt `MONGODB_URI`, `ADMIN_EMAIL`, `ADMIN_NAME` và `ADMIN_PASSWORD`. Tạo khóa JWT riêng, chẳng hạn bằng `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`.
3. Để có bốn vai trò dùng cho kiểm thử, đặt `SEED_DEMO=true` và `DEMO_PASSWORD` trên CSDL kiểm thử. Các email mẫu là `manager@example.test`, `auditor@example.test` và `member@example.test`. Mật khẩu phải có tối thiểu 8 ký tự, gồm chữ hoa, chữ số và ký tự đặc biệt.
4. Chạy `npm run seed`, `npm run build` và `npm start`.
5. Truy cập `http://localhost:3001/` hoặc cổng `PORT` đã cấu hình.

Seed giữ nguyên các tài khoản đã tồn tại. Dùng một CSDL riêng cho mỗi môi trường. Các trường hợp kiểm thử có thao tác ghi.

## Kiểm thử

Chờ `GET /health` trả `{"status":"ok"}` rồi chạy collection trên cơ sở dữ liệu đã seed. Trên Windows, dùng `npm.cmd` nếu PowerShell chặn script `npm.ps1`.

Chạy `npm run test:api` sau khi khởi động ứng dụng và seed dữ liệu kiểm thử. Bộ test lấy thông tin tài khoản từ `.env`. Có thể đặt `API_BASE_URL` nếu chạy với URL khác. Khi dùng giao diện Postman, nhập `postman/Ex3-RBAC.postman_collection.json` và cấu hình bốn biến `base_url`, `admin_email`, `admin_password` và `demo_password`.

T01–T24 kiểm tra mã HTTP, cấu trúc kết quả và các quy tắc RBAC. T15 tạo một tài khoản quản lý riêng để kiểm thử thu hồi quyền. Bộ test xóa mềm các tài khoản do nó tạo khi chạy hết.

| Vai trò | Điểm cần kiểm tra trên giao diện |
| --- | --- |
| Super-admin | Có trang Người dùng và Vai trò, sửa được bộ quyền của vai trò tùy chỉnh. |
| User-manager | Có nút Vai trò và Khóa, nút Khóa trên dòng của chính mình bị vô hiệu. |
| Auditor | Xem được danh sách người dùng và vai trò. |
| Member | Chỉ có tab Hồ sơ của tôi. |

Đối chiếu trạng thái và mã lỗi trong response API khi chấm. Ví dụ, `WEAK_PASSWORD` và `FIELD_NOT_ALLOWED` nằm trong `error.details[].issue`, còn `error.code` là `VALIDATION_ERROR`.

## Triển khai

- [Giao diện GitHub Pages](https://trung-it4409.id.vn/ex3-rbac/frontend/)
- [API Render](https://it4409-ex3-rbac-tra0.onrender.com/api/v1) và [kiểm tra trạng thái](https://it4409-ex3-rbac-tra0.onrender.com/health).

Giao diện nằm tại `/ex3-rbac/frontend/` trên GitHub Pages của repo IT4409. Giữ cấu hình tên miền hiện có. Sau khi dịch vụ API hoạt động, đặt URL HTTPS kèm `/api/v1` vào thẻ `pages-api-base` của `frontend/index.html`. Chạy `npm run build` và commit cả `frontend/app.js` cùng `frontend/vendor/` để Pages có đủ tệp tĩnh.

Có thể chạy ứng dụng dưới dạng Web Service của Render với **Root Directory** là `ex3-rbac` khi mã nằm trong repo IT4409.

- Build Command: `npm ci --include=dev && npm run build`
- Start Command: `npm start`
- Health Check Path: `/health`
- Đặt `MONGODB_URI` và `JWT_SECRET` trong cấu hình dịch vụ. Với giao diện trên Pages, đặt `CORS_ORIGINS=https://trung-it4409.id.vn`.
- Dùng `npm run seed` với cấu hình MongoDB của môi trường đích để tạo quản trị viên. Giữ `SEED_DEMO=false` trên môi trường chứa dữ liệu thật. Môi trường review với tài khoản thử phải có dữ liệu riêng.
- Giữ dịch vụ một instance. Hàng đợi ghi hiện tại bảo vệ các bất biến RBAC trong cùng tiến trình Express.

Thông tin hồ sơ trong báo cáo Word nằm ngoài thư mục mã nguồn công khai.
