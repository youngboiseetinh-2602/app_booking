# Backend — Hotel Booking App

Backend NestJS, TypeScript, TypeORM và PostgreSQL của Lá Stay. Có xác thực JWT, phân quyền theo vai trò/phạm vi khách sạn, quản lý tài khoản, khách sạn, loại phòng, phòng, booking và đánh giá.

Xem [README chính](../README.md) để cài toàn bộ dự án, cấu hình môi trường, tạo database và đăng nhập bằng tài khoản demo đủ bốn vai trò.

## Chạy riêng backend

Các lệnh trong file này chạy tại **thư mục backend**:

```powershell
npm.cmd ci
npm.cmd run start:dev
```

Trước khi chạy cần có `.env` theo [.env.example](.env.example), PostgreSQL và các migration đã áp dụng. JWT_SECRET phải là khóa ngẫu nhiên ít nhất 32 ký tự.

API mặc định: http://127.0.0.1:3000. Backend không có tiền tố `/api`; tiền tố này ở frontend được Vite proxy xử lý.

## Các lệnh

| Lệnh | Công dụng |
| --- | --- |
| `npm.cmd run start:dev` | Chạy và nạp lại khi sửa code |
| `npm.cmd run start:debug` | Chạy ở chế độ debug |
| `npm.cmd run build` | Biên dịch và kiểm tra TypeScript |
| `npm.cmd run start:prod` | Chạy bản build |
| `npm.cmd run lint` | ESLint, có tự sửa lỗi |
| `npm.cmd run format` | Định dạng mã bằng Prettier |
| `npm.cmd test -- --runInBand` | Chạy Jest tuần tự |
| `npm.cmd run test:auth` | Kiểm thử HTTP, JWT, phân quyền và API nghiệp vụ |
| `npm.cmd run test:watch` | Chạy Jest khi mã thay đổi |
| `npm.cmd run test:cov -- --runInBand` | Chạy Jest và xuất coverage |
| `npm.cmd run migration:show` | Xem migration |
| `npm.cmd run migration:run` | Áp dụng migration chưa chạy |
| `npm.cmd run migration:generate -- src/database/migrations/TenMigration` | Sinh migration từ Entity và database |
| `npm.cmd run migration:revert` | Hoàn tác migration gần nhất, có thể mất dữ liệu |
| `npm.cmd run db:setup` | Chạy migration rồi seed dữ liệu và bốn tài khoản demo |
| `npm.cmd run seed` | Thêm dữ liệu Hotel, RoomType, Room và User demo còn thiếu |

Backend không tự chạy migration hoặc đồng bộ schema khi khởi động. `db:setup` chỉ seed khi migration thành công. Seed không tạo booking hoặc đánh giá.

Sau khi seed trên database mới có `admin_demo`, `customer_demo`, `manager_demo`, `staff_demo`, mật khẩu mặc định `Demo@123456`. STAFF/MANAGER cùng thuộc The Aurora Hotel tại Hà Nội; ADMIN/CUSTOMER không gắn khách sạn. Có thể cấu hình `SEED_USER_PASSWORD` trong `.env` cho tài khoản tạo mới. Tài khoản đã có giữ nguyên mật khẩu, hồ sơ và trạng thái; xung đột vai trò/khách sạn/email sẽ báo lỗi để transaction rollback. Seed dữ liệu demo bị chặn khi `NODE_ENV=production`. Xem [bảng tài khoản demo](../README.md#6-đăng-nhập-bằng-tài-khoản-demo).

## API và nghiệp vụ

- [Danh sách API và quyền truy cập](../README.md#api-chính).
- [Tài khoản, danh sách nhân viên và bật/tắt trạng thái](../README.md#tài-khoản).
- [Đặt phòng và chính sách phí hủy](../README.md#nghiệp-vụ-đặt-phòng).

CUSTOMER, STAFF, MANAGER và ADMIN đang đăng nhập/hoạt động đều có thể tạo booking cá nhân. Chủ booking lấy từ AuthenticationContext. Quyền xử lý booking khách sạn vẫn thuộc STAFF được phân công; quyền quản lý khách sạn/phòng/nhân viên được kiểm tra riêng.

JWT có hạn 30 phút, chưa có refresh token. Đúng mật khẩu nhưng tài khoản bị khóa trả `403 — Tài khoản đã bị khóa`; sai thông tin đăng nhập trả 401. Tài khoản bị khóa không dùng được token cũ để gọi API bảo vệ.

Danh sách tài khoản trả `{ users, total }`, cố định 10 người/trang và sắp theo username, ID. ADMIN lọc role/status/hotelId theo AND; MANAGER chỉ xem STAFF của khách sạn mình. Response không chứa mật khẩu/hash.

Phí hủy dùng chính sách hiện tại của khách sạn và thời gian server; chỉ ghi nhận phí, chưa thu/hoàn tiền. Backend kiểm tra lại mức phí khi hủy; phí khác mức khách đã xác nhận trả 409.

Tra phòng trống dùng `roomsRepository.find` với điều kiện SQL `NOT EXISTS` có tham số để database trả các phòng ACTIVE thuộc đúng loại phòng, không có booking PENDING/ACCEPT giao thời gian. Không tải booking về backend hoặc gọi truy vấn lịch theo từng phòng. Sau hai truy vấn kiểm tra loại phòng/khách sạn, chỉ có một SELECT danh sách; điều kiện trùng vẫn là `booking.startTime < endTime` và `booking.endTime > startTime`, cho phép hai khoảng liền kề. Luồng tạo booking vẫn dùng khóa phòng và `exists` trong transaction để kiểm tra lại trước khi ghi.

Migration `AddBookingOverlapIndexes1795592558770` thêm `idx_bookings_overlap` trên `(roomId, status, startTime, endTime)` và `idx_rooms_type_status` trên `(roomTypeId, status)`; Entity có cùng khai báo index. Chạy `npm.cmd run migration:run` từ `backend` để áp dụng lên database hiện có, không cần seed. Migration có `down` chỉ xóa hai index này. Kiểm thử kiểm tra SQL PostgreSQL được TypeORM sinh ra và các tình huống nghiệp vụ bằng repository mô phỏng; chưa đo tốc độ bằng `EXPLAIN (ANALYZE, BUFFERS)` trên PostgreSQL thật.

Booking PENDING/ACCEPT đã qua giờ trả phòng (`endTime < CURRENT_TIMESTAMP`) tự chuyển sang EXPIRED. `BookingExpirationService` là provider chạy cùng backend: quét ngay khi khởi động và mỗi 60 giây, không thêm endpoint, dependency hoặc migration. Một UPDATE chỉ thay đổi status, có điều kiện trạng thái và thời gian ngay tại database; CANCEL/EXPIRED và booking chưa quá endTime được giữ nguyên. Không tạo phí hủy, không sửa cancelledAt/tổng tiền. Lỗi được ghi log và thử lại ở lượt sau; không chạy chồng lượt quét trong cùng tiến trình, cập nhật có điều kiện cho phép nhiều instance cùng chạy. Khi dừng backend, timer được xóa và chờ truy vấn đang thực hiện kết thúc.

Mốc hết hạn là sau endTime, không phải startTime: quá giờ nhận phòng nhưng chưa qua giờ trả phòng vẫn chưa tự hết hạn. Trước lượt quét kế tiếp, các luồng duyệt/từ chối, lấy quote và hủy từ chối booking quá endTime bằng 409; chỉ tác vụ nền chuyển trạng thái EXPIRED. Backend tắt thì tác vụ dừng, lần khởi động sau quét bù. Thời gian ghi nhận trạng thái có thể chậm một lượt quét, lâu hơn khi database lỗi hoặc truy vấn bị chờ khóa. Không tự thu/hoàn tiền và không đẩy trạng thái realtime lên giao diện.

## Kiểm thử

### Thống kê booking chỉ xem

`GET /reports/bookings` yêu cầu Bearer token. ADMIN phải gửi `hotelId`; MANAGER mặc định dùng khách sạn trong phiên đăng nhập và không được gửi ID khách sạn khác. CUSTOMER/STAFF không có quyền truy cập. API này không thêm quyền duyệt, từ chối hoặc hủy booking của người khác cho ADMIN/MANAGER.

Query hỗ trợ `hotelId`, `page`, `status`, `start`, `end`. Khoảng thời gian theo `createdAt`, gồm start và không gồm end; cần gửi cả hai mốc ISO 8601 có múi giờ. Mặc định xem toàn thời gian. Phản hồi gồm `hotelId`, `summary: { total, pending, accepted, cancelled, expired }`, `bookings` và `total`. Summary thống kê toàn khoảng thời gian của khách sạn, không phụ thuộc trang hay bộ lọc status; `total` và danh sách áp dụng thêm status, tối đa 10 booking mỗi trang. CANCEL gộp đơn khách hủy và đơn STAFF từ chối. Không coi tổng tiền booking là doanh thu đã thu.

### Phạm vi xác minh

`test:auth` dùng JWT thật và repository mô phỏng, không kết nối PostgreSQL. Các test service dùng mock theo từng nghiệp vụ. Kiểm thử tự động không thay thế nghiệm thu bằng Postman/database thật; không tự chạy migration hoặc seed để kiểm thử.

Người dùng đã xác nhận Postman cho đăng ký, đăng nhập và xem/sửa hồ sơ. Các thao tác ghi nghiệp vụ khác còn cần nghiệm thu trên môi trường thật. Bộ `test:e2e` từ scaffold vẫn có trong package.json nhưng chưa được dùng để xác nhận các luồng nghiệp vụ đầy đủ.
