# Backend — Hotel Booking App

Backend NestJS + TypeORM + PostgreSQL của ứng dụng đặt phòng khách sạn.

Tài liệu đầy đủ nằm trong [README tại thư mục gốc](../README.md), gồm:

- Cấu hình môi trường và cách chạy local.
- Migration và seed dữ liệu mẫu.
- Endpoint đã triển khai, body mẫu và cách test bằng Postman.
- Danh sách API nghiệp vụ cần triển khai và quyền truy cập dự kiến.
- Validation, response lỗi, kiểm thử và các yêu cầu còn lại của bài tập.

Các lệnh thường dùng khi đang ở thư mục `backend`:

```powershell
npm.cmd ci
npm.cmd run start:dev
```

Cần cấu hình `.env` và chuẩn bị schema PostgreSQL theo README chính trước khi chạy.

Kiểm tra mã nguồn:

```powershell
npx.cmd tsc --noEmit
npm.cmd test -- --runInBand
npm.cmd run test:auth
npm.cmd run build
```

Base URL mặc định là `http://localhost:3000`. Hiện có:

| Method | Endpoint          | Truy cập     |
| ------ | ----------------- | ------------ |
| GET    | `/`               | Public       |
| POST   | `/users/register` | Public       |
| POST   | `/auth/login`     | Public       |
| GET    | `/users/me`       | Bearer token |
| PATCH  | `/users/me` | Bearer token |
| GET    | `/users/staff?page=1` | MANAGER có khách sạn, chỉ STAFF trong khách sạn phụ trách |
| GET    | `/users?page=1` | ADMIN, tất cả tài khoản; lọc tùy chọn role/status/hotelId |
| PATCH  | `/users/:userId/status` | ADMIN, tài khoản thuộc mọi vai trò/khách sạn |
| PATCH  | `/users/staff/:userId/status` | MANAGER có khách sạn, chỉ STAFF của khách sạn phụ trách |
| POST   | `/bookings` | CUSTOMER |
| GET    | `/bookings/me` | Bearer token |
| PATCH  | `/bookings/:id/status` | STAFF thuộc khách sạn của booking |
| PATCH  | `/bookings/:id/cancel` | Chủ booking |
| GET    | `/bookings/:id/cancellation-quote` | Chủ booking, xem chính sách và phí hủy dự kiến |

Người dùng mới xác nhận kiểm thử bằng Postman cho đăng ký, đăng nhập, lấy hồ sơ và cập nhật hồ sơ cá nhân. Các method booking chưa được xác nhận. Chi tiết input, phí hủy và các endpoint còn dự kiến nằm trong README chính.

Hủy booking dùng `Hotel.freeCancellationHours` và `Hotel.cancellationFeePercent` hiện tại của đúng khách sạn. PENDING miễn phí; ACCEPT miễn phí đến `startTime - freeCancellationHours` (bao gồm đúng mốc), sau đó tính phần trăm trên `totalPrice` đã lưu và làm tròn số nguyên. Quote lấy giờ server, không ghi dữ liệu; PATCH hủy tính lại trong transaction có khóa booking/chính sách. Frontend gửi `expectedCancellationFee` từ quote; phí thay đổi trả 409, không hủy và không tự xác nhận mức mới. Chính sách thay đổi không sửa phí của đơn đã hủy. Chi tiết và ví dụ trong [hướng dẫn booking](../README.md#booking--hướng-dẫn-kiểm-thử-bằng-postman). Chưa nghiệm thu bằng Postman/database thật; không có luồng thu tiền hoặc hoàn tiền trong chức năng này.

Hai API danh sách tài khoản trả `{ users, total }`, phân trang cố định 10 tài khoản/trang, thứ tự `username ASC, id ASC`. Mặc định trang 1; trang rỗng trả `200` với mảng rỗng và tổng phù hợp. MANAGER chỉ gửi `page`, backend tự lấy `hotelId` từ tài khoản. ADMIN có thể lọc `role`, `status`, `hotelId` (kết hợp AND). DTO trả về không chứa mật khẩu/hash hoặc relation. Các API mới chưa được xác nhận kiểm thử bằng Postman; xem ví dụ và quy tắc trong [README chính](../README.md#danh-sách-nhân-viên-và-tài-khoản--hướng-dẫn-kiểm-thử-bằng-postman).

Kiểm tra ngày 02/12/2026 cho hai API danh sách: TypeScript (`tsc --noEmit`), ESLint trên các file thay đổi và build đạt; **58/58 ca users service/controller** và **116/116 ca tích hợp API/xác thực** đạt. Bao gồm phân trang/tổng số, trang rỗng, bộ lọc ADMIN, quyền MANAGER/ADMIN, nhân viên khác khách sạn, query giả mạo phạm vi, token có role/hotelId cũ, tài khoản không hoạt động và response không lộ mật khẩu/hash. Kiểm thử dùng repository mô phỏng, không thay thế nghiệm thu với database thật; không chạy migration hoặc seed trong lần này.

Đổi trạng thái tài khoản nhận body chỉ có `status: ACTIVE | INACTIVE`. Hai method public `updateUserStatusByAdmin` và `updateStaffStatus` xử lý quyền riêng; method private `updateUserStatus` dùng chung phần kiểm tra trạng thái và cập nhật. MANAGER bị giới hạn STAFF và khách sạn trong chính điều kiện UPDATE. Tài khoản INACTIVE bị chặn đăng nhập và sử dụng token cũ ở request tiếp theo. API mới chưa được xác nhận bằng Postman/database thật; xem [hướng dẫn kiểm thử trạng thái tài khoản](../README.md#trạng-thái-tài-khoản--hướng-dẫn-kiểm-thử-bằng-postman).
