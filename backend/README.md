# Backend — Lá Stay

API NestJS + TypeScript, dùng TypeORM và PostgreSQL. Backend quản lý tài khoản, khách sạn, loại phòng, phòng, booking, đánh giá và thống kê; xác thực JWT và phân quyền theo vai trò/phạm vi khách sạn.

Xem [README chính](../README.md) để cài toàn bộ ứng dụng, cấu hình môi trường và thử với bốn vai trò demo.

## Chạy riêng backend

Chuẩn bị PostgreSQL, tạo database và `backend/.env` theo [.env.example](.env.example). `JWT_SECRET` phải ngẫu nhiên, ít nhất 32 ký tự. Các biến kết nối gồm `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_DATABASE`; `PORT` mặc định là `3000`.

Các lệnh sau chạy trong **thư mục `backend`**:

```powershell
npm.cmd ci
npm.cmd run db:setup
npm.cmd run start:dev
```

Nếu không cần dữ liệu demo, thay `db:setup` bằng `migration:run`. Nếu database đã được chuẩn bị, chỉ cần chạy `start:dev`.

API mặc định: **http://127.0.0.1:3000**. Backend không có tiền tố `/api`; Vite/Nginx của frontend xử lý tiền tố này. Gọi API yêu cầu đăng nhập bằng header `Authorization: Bearer <accessToken>`.

## Các lệnh

Chạy trong **thư mục `backend`**:

| Lệnh | Công dụng |
| --- | --- |
| `npm.cmd run start:dev` | Chạy và theo dõi thay đổi |
| `npm.cmd run start:debug` | Chạy ở chế độ debug |
| `npm.cmd run build` | Biên dịch TypeScript vào `dist/` |
| `npm.cmd run start:prod` | Chạy bản build; cần database và biến môi trường |
| `npm.cmd run migration:show` | Xem migration đã/chưa áp dụng |
| `npm.cmd run migration:run` | Áp dụng migration chưa chạy |
| `npm.cmd run migration:generate -- src/database/migrations/TenMigration` | Sinh migration từ Entity và database |
| `npm.cmd run migration:revert` | Hoàn tác migration gần nhất, có thể xóa cấu trúc/dữ liệu |
| `npm.cmd run db:setup` | Migration thành công rồi mới seed |
| `npm.cmd run seed` | Bổ sung dữ liệu demo trên schema đã có |
| `npm.cmd test -- --runInBand` | Chạy Jest tuần tự |
| `npm.cmd run test:auth` | Kiểm thử HTTP, JWT, phân quyền và API nghiệp vụ |
| `npm.cmd run test:watch` | Chạy Jest và theo dõi thay đổi |
| `npm.cmd run test:cov -- --runInBand` | Chạy Jest và xuất coverage |
| `npm.cmd run lint` | ESLint, có tự sửa mã |
| `npm.cmd run format` | Định dạng mã bằng Prettier |

## Database và seed

Schema được quản lý bằng migration trong `src/database/migrations/`; `synchronize: false`, backend local không tự chạy migration khi khởi động. Migration phục vụ CLI qua `src/database/data-source.ts`; bản Docker dùng DataSource/migration đã biên dịch trong `dist/`.

Migration `1796518800000-AddQueryIndexes` bổ sung các index ghép theo truy vấn hiện tại; database đã có dữ liệu cần chạy `npm.cmd run migration:run` để áp dụng.

| Index | Cột theo thứ tự | Truy vấn được hỗ trợ |
| --- | --- | --- |
| `idx_bookings_user_created` | `userId, createdAt, id` | Lịch sử booking cá nhân, mới nhất trước |
| `idx_bookings_room_created` | `roomId, createdAt, id` | Liên kết booking theo phòng và lọc ngày tạo trong báo cáo khách sạn |
| `idx_bookings_status_end` | `status, endTime` | Quét booking PENDING/ACCEPT đã quá giờ trả phòng |
| `idx_hotels_name` | `name, id` | Phân trang danh sách khách sạn theo tên |
| `idx_room_types_hotel_name` | `hotelId, name, id` | Danh sách loại phòng và liên kết theo khách sạn |
| `idx_rooms_type_name` | `roomTypeId, name, id` | Danh sách phòng theo loại phòng, sắp xếp tên |
| `idx_reviews_hotel_id` | `hotelId, id` | Phân trang đánh giá của khách sạn |
| `idx_reviews_user_id` | `userId, id` | Phân trang đánh giá của người đăng nhập |
| `idx_users_hotel_role_username` | `hotelId, role, username, id` | Danh sách STAFF của khách sạn và lọc tài khoản theo khách sạn/vai trò |

Các index B-tree trên đặt cột lọc bằng trước cột sắp xếp hoặc khoảng thời gian. PostgreSQL có thể quét ngược index để phục vụ `createdAt DESC, id DESC` hoặc `id DESC` khi các cột đứng trước được lọc bằng. Index `idx_bookings_room_created` hỗ trợ lọc theo từng phòng; báo cáo nhiều phòng vẫn có thể cần sắp xếp kết quả chung. Giữ các index kiểm tra trùng lịch hiện có; không tạo lại index cho khóa chính, `username` hay `email` đã có ràng buộc UNIQUE. Index sắp xếp tên không tối ưu tìm chuỗi con `ILIKE '%...%'`. Hiệu năng thực tế cần đo bằng `EXPLAIN (ANALYZE, BUFFERS)` trên dữ liệu đại diện; index cũng tăng chi phí ghi và dung lượng lưu trữ.

Seed trong `src/database/seeds/` tạo 5 khách sạn, 25 loại phòng, 100 phòng và 4 tài khoản trên database mới; không tạo booking/đánh giá. Chi tiết khách sạn và tài khoản xem [hướng dẫn seed](../README.md#migration-seed-và-tài-khoản-demo).

Các tài khoản `admin_demo`, `customer_demo`, `manager_demo`, `staff_demo` mặc định có mật khẩu `Demo@123456`. MANAGER/STAFF được gắn với The Aurora Hotel tại Hà Nội. `SEED_USER_PASSWORD` tùy chọn chỉ áp dụng khi tạo tài khoản mới, yêu cầu 8–128 ký tự.

Seed chạy trong một transaction, bổ sung dữ liệu còn thiếu và giữ nguyên tài khoản đã tồn tại. Xung đột vai trò/khách sạn/email hoặc phòng mẫu thuộc loại phòng khác làm rollback; không tự ghi đè quyền, mật khẩu hay trạng thái. Seed bị chặn khi `NODE_ENV=production`.

## API và nghiệp vụ

Danh sách endpoint, quyền và luồng nghiệp vụ nằm trong [API chính](../README.md#api-chính) và [nghiệp vụ](../README.md#nghiệp-vụ).

### Xác thực và phạm vi khách sạn

- JWT có hạn 30 phút, chưa có refresh token. Sai thông tin đăng nhập trả 401; tài khoản bị khóa trả 403 và không dùng được token cũ cho API bảo vệ.
- Chủ booking lấy từ `AuthenticationContext`. CUSTOMER/STAFF/MANAGER/ADMIN đang hoạt động đều có thể đặt phòng cá nhân.
- STAFF chỉ xử lý booking/phòng của khách sạn mình; MANAGER quản lý khách sạn, loại phòng/phòng và STAFF đúng phạm vi; ADMIN quản lý khách sạn và tài khoản toàn hệ thống.
- Danh sách tài khoản trả `{ users, total }`, 10 người/trang. ADMIN lọc `role`, `status`, `hotelId` theo AND. Response không chứa mật khẩu/hash.

### Phòng trống, booking và hủy

Tra phòng trống dùng `NOT EXISTS` có tham số để loại các phòng có booking PENDING/ACCEPT giao thời gian. Hai khoảng liền nhau được phép. Các index `idx_bookings_overlap` và `idx_rooms_type_status` hỗ trợ truy vấn; hiệu năng thực tế cần đo trên PostgreSQL với dữ liệu đại diện.

Tạo booking kiểm tra phòng/loại phòng/khách sạn, giờ nhận/trả, số khách, lịch trùng và tính tiền theo số giờ làm tròn lên. Tạo booking khóa phòng và kiểm tra lại trong transaction. STAFF duyệt/từ chối đơn PENDING; chủ đơn được hủy theo trạng thái và chính sách.

Phí hủy dựa trên chính sách hiện tại và giờ server. Client lấy quote trước, gửi `expectedCancellationFee`; backend tính lại và trả 409 nếu mức phí đổi. Hiện chỉ ghi nhận phí, chưa thu/hoàn tiền.

`BookingExpirationService` quét khi khởi động và mỗi 60 giây, đổi PENDING/ACCEPT thành EXPIRED khi `endTime < CURRENT_TIMESTAMP`. Chỉ đổi status; không phát sinh phí hay thay tổng tiền. Tác vụ dừng theo backend và quét bù khi khởi động lại. Các thao tác duyệt/từ chối/quote/hủy đơn quá giờ trả bị từ chối bằng 409 trước cả lượt quét kế tiếp.

### Lọc và thống kê

`GET /bookings/hotel` dành cho STAFF; `GET /reports/bookings` dành cho ADMIN/MANAGER. Query ngày `start`/`end` lọc `createdAt`, gồm start và không gồm end; yêu cầu gửi cả hai mốc ISO 8601 có múi giờ. Nút Hôm nay ở frontend dùng cùng hợp đồng này, không thêm endpoint.

ADMIN phải chọn `hotelId` khi xem báo cáo; MANAGER mặc định dùng khách sạn trong phiên và không được chọn khách sạn khác. Phản hồi báo cáo gồm `hotelId`, `summary: { total, pending, accepted, cancelled, expired }`, `bookings`, `total`.

Summary áp dụng toàn khoảng thời gian, không phụ thuộc trang hay trạng thái lọc của danh sách. Danh sách áp dụng thêm `status`, tối đa 10 booking/trang. CANCEL gộp khách hủy và STAFF từ chối. API chỉ xem, không bổ sung quyền duyệt/hủy booking cho ADMIN/MANAGER và không tính doanh thu đã thu.

## Kiểm thử và triển khai

Test service dùng repository mô phỏng. `test:auth` dùng HTTP và JWT thật cùng repository mô phỏng, không kết nối PostgreSQL. Đăng ký, đăng nhập và xem/sửa hồ sơ đã được người dùng xác nhận bằng Postman; các luồng ghi nghiệp vụ khác còn cần nghiệm thu trên database thật. Script `test:e2e` từ scaffold vẫn có nhưng chưa dùng để xác nhận đầy đủ nghiệp vụ.

Không cần chạy migration/seed trên database thật để chạy các bộ test mô phỏng. Hướng dẫn Docker, migration trước khi khởi động và GHCR nằm trong [README chính](../README.md#chạy-bằng-docker).
