# Lá Stay — Hotel Booking App

Ứng dụng đặt phòng cho nhiều khách sạn, hỗ trợ tìm phòng theo giờ, gửi yêu cầu đặt phòng, theo dõi booking, đánh giá và quản lý hoạt động khách sạn.

Hệ thống có bốn vai trò: **CUSTOMER, STAFF, MANAGER và ADMIN**. Cả bốn vai trò đều có thể đặt phòng cá nhân tại bất kỳ khách sạn có phòng khả dụng sau khi đăng nhập bằng tài khoản đang hoạt động.

## Công nghệ

| Thành phần | Công nghệ |
| --- | --- |
| Giao diện | React, TypeScript, Vite |
| Backend | NestJS, TypeORM, TypeScript |
| Database | PostgreSQL |
| Xác thực và phân quyền | JWT, PasswordHasher, AuthenticationContext, policy theo vai trò và khách sạn |
| Kiểm thử | Jest, Supertest, Playwright |
| Chạy đồng thời | concurrently |

## Chức năng

### Chức năng chung

- Xem, tìm kiếm và lọc khách sạn theo tên, thành phố, địa chỉ; xem chi tiết khách sạn và loại phòng.
- Đăng ký tài khoản CUSTOMER, đăng nhập, đăng xuất; xem/sửa họ tên, email, số điện thoại.
- Chọn khách sạn, loại phòng, thời gian nhận/trả, số khách; kiểm tra phòng trống và gửi yêu cầu đặt phòng.
- Xem lịch sử, chi tiết booking cá nhân; xem phí hủy dự kiến và xác nhận hủy.
- Xem/viết đánh giá khách sạn, xem và chỉnh sửa đánh giá của chính mình.
- Giao diện dùng được trên điện thoại, tablet và desktop; có phân trang, thông báo lỗi và thử lại.

Khách chưa đăng nhập có thể tìm khách sạn, xem thông tin, đánh giá và tra phòng trống. Đặt phòng, viết đánh giá và quản lý dữ liệu cá nhân yêu cầu đăng nhập.

### Chức năng theo vai trò

| Vai trò | Chức năng |
| --- | --- |
| **CUSTOMER** | Các chức năng chung dành cho tài khoản đăng nhập: đặt phòng, quản lý booking/đánh giá cá nhân, cập nhật hồ sơ. |
| **STAFF** | Các chức năng chung; xem/lọc booking của khách sạn phụ trách, duyệt hoặc từ chối booking đang chờ; cập nhật tên/trạng thái phòng trong khách sạn. |
| **MANAGER** | Các chức năng chung; sửa thông tin/trạng thái/chính sách hủy khách sạn phụ trách; tạo/sửa loại phòng, thêm và cập nhật phòng; xem danh sách nhân viên có phân trang, tạo STAFF và bật/tắt tài khoản STAFF thuộc khách sạn. |
| **ADMIN** | Các chức năng chung; tìm/tạo/sửa khách sạn toàn hệ thống; tạo MANAGER cho khách sạn được chọn; xem/lọc tài khoản theo vai trò, trạng thái, khách sạn và bật/tắt tài khoản. |

STAFF và MANAGER được gắn với một khách sạn; phạm vi quản trị lấy từ tài khoản trên server. Quyền đặt phòng cá nhân áp dụng cho cả bốn vai trò. Quyền duyệt booking, quản lý phòng và quản lý nhân viên được kiểm tra riêng theo bảng trên.

### Các trang chính

| Đường dẫn | Nội dung |
| --- | --- |
| `/` | Trang khám phá khách sạn |
| `/dang-ky`, `/dang-nhap` | Đăng ký, đăng nhập |
| `/khach-san/:hotelId` | Chi tiết khách sạn, loại phòng và đánh giá |
| `/dat-phong` | Tìm khách sạn và đặt phòng |
| `/lich-su-dat-phong` | Booking cá nhân và hủy booking |
| `/danh-gia-cua-toi` | Đánh giá cá nhân |
| `/tai-khoan` | Hồ sơ cá nhân |
| `/nhan-vien/booking`, `/nhan-vien/phong` | Công việc STAFF |
| `/quan-ly/khach-san`, `/quan-ly/phong`, `/quan-ly/nhan-vien` | Công việc MANAGER |
| `/quan-tri/khach-san` | Danh sách và tạo khách sạn cho ADMIN |
| `/quan-tri/khach-san/:hotelId` | Sửa khách sạn và thêm MANAGER |
| `/quan-tri/nguoi-dung` | Danh sách, bộ lọc và trạng thái tài khoản |

## Nghiệp vụ đặt phòng

- Booking mới có trạng thái **PENDING**, chờ STAFF của khách sạn duyệt **ACCEPT** hoặc từ chối **CANCEL**.
- Chủ booking được xác định từ phiên đăng nhập; client chỉ gửi `roomId`, `guestCount`, `startTime`, `endTime`.
- Backend kiểm tra phòng/loại phòng/khách sạn đang hoạt động, giờ nhận phòng ở tương lai, giờ trả sau giờ nhận, sức chứa và lịch trùng.
- Tra phòng trống dùng một SELECT có `NOT EXISTS` để loại phòng có booking PENDING/ACCEPT trùng giờ; không gọi kiểm tra booking riêng cho từng phòng. Hai khoảng chỉ chạm mốc nhận/trả được phép. Bao gồm kiểm tra loại phòng và khách sạn, luồng hợp lệ dùng 3 truy vấn dù có nhiều phòng. Khi tạo booking vẫn khóa phòng và kiểm tra lại trong transaction.
- Tổng tiền = số giờ sử dụng **làm tròn lên** × giá theo giờ. Giá được server tính và lưu khi đặt.
- Tạo booking, duyệt và hủy dùng transaction/khóa bản ghi để kiểm tra dữ liệu khi xử lý.
- Booking **PENDING hoặc ACCEPT** tự chuyển sang **EXPIRED** khi đã qua giờ trả phòng (`endTime < giờ hiện tại của PostgreSQL`). Tác vụ chạy nền khi backend khởi động và mỗi 60 giây; không cần gọi API. Đúng mốc `endTime` chưa hết hạn, sau mốc đó trạng thái được cập nhật ở lượt quét tiếp theo. Booking CANCEL/EXPIRED và booking chưa qua giờ trả phòng giữ nguyên; không tính thêm phí hoặc sửa tổng tiền.
- Duyệt/từ chối, xem phí hủy và hủy booking đã quá giờ trả phòng trả 409 ngay cả khi lượt quét nền chưa chạy. Khởi động lại backend sẽ quét bù các booking quá hạn trong thời gian tắt; khi backend tắt thì tác vụ cũng dừng. Giao diện đã hỗ trợ nhãn **Hết hạn**, xem được trạng thái mới sau khi làm mới/tải lại danh sách.

### Phí hủy

| Trường hợp | Phí hủy |
| --- | --- |
| Chủ booking hủy đơn PENDING | Miễn phí |
| STAFF từ chối đơn PENDING | Miễn phí |
| Hủy đơn ACCEPT trước hoặc đúng hạn miễn phí | Miễn phí |
| Hủy đơn ACCEPT sau hạn miễn phí | Tổng tiền đã lưu × tỷ lệ phí hủy của khách sạn, làm tròn số nguyên |

Hạn miễn phí = giờ nhận phòng − `freeCancellationHours`. Tỷ lệ phí là `cancellationFeePercent` của khách sạn tại thời điểm xử lý hủy.

Ví dụ: nhận phòng lúc 14:00 ngày 10/12, hạn miễn phí 24 giờ, phí 30%, tổng tiền 1.000.000đ. Hủy trước hoặc đúng 14:00 ngày 09/12 miễn phí; sau đó phí là 300.000đ.

Giao diện lấy phí dự kiến từ API trước khi khách xác nhận. Backend tính lại khi hủy; nếu phí thay đổi, trả lỗi 409 để khách xem và xác nhận lại. Chính sách mới áp dụng cho các yêu cầu hủy sau khi lưu, kể cả booking đã đặt trước đó; phí của booking đã hủy được giữ nguyên.

Hiện chỉ ghi nhận phí hủy vào booking, chưa có cổng thu tiền hoặc hoàn tiền.

## Cấu trúc dự án

```text
app_booking/                       # Trong workspace hiện tại: TypeScript_core/assigment/
├── package.json                   # Lệnh chạy chung backend + frontend
├── backend/
│   ├── src/
│   │   ├── auth/                  # Đăng nhập, JWT và xác thực tài khoản
│   │   ├── authorization/         # Policy phân quyền
│   │   ├── users/                 # Hồ sơ, nhân viên và quản lý tài khoản
│   │   ├── hotels/                # Khách sạn và chính sách hủy
│   │   ├── room-types/            # Loại phòng, sức chứa, giá theo giờ
│   │   ├── rooms/                 # Phòng
│   │   ├── bookings/              # Đặt phòng, duyệt, lịch sử và hủy
│   │   ├── reviews/               # Đánh giá
│   │   ├── common/                # Enum, DTO, validator, pipe, exception filter
│   │   ├── config/                # Cấu hình database
│   │   └── database/              # DataSource, migration, seed
│   └── test/                      # Kiểm thử tích hợp API
└── frontend/
    ├── src/components/            # Header, sidebar, form dùng chung
    ├── src/features/              # Màn hình theo chức năng và vai trò
    ├── src/lib/                   # HTTP, router và tiện ích
    └── tests/                     # Kiểm thử giao diện Playwright
```

## Cài đặt và chạy local

### 1. Yêu cầu

- Node.js **22.12+ hoặc 24.x** và npm.
- PostgreSQL đang chạy, có tài khoản kết nối và database cho ứng dụng.
- Microsoft Edge để chạy Playwright trên Windows; cấu hình hiện tại dùng Chromium trên hệ điều hành khác.

Các lệnh dưới đây chạy bằng **PowerShell tại thư mục gốc dự án**, nơi có `package.json`, `backend/` và `frontend/`. Trong workspace hiện tại, đó là `TypeScript_core/assigment`, không phải `TypeScript_core`. Dùng `npm.cmd` để tránh lỗi PowerShell chặn `npm.ps1`; trên shell khác có thể dùng `npm`.

### 2. Cài thư viện

Nếu chưa có mã nguồn:

```powershell
git clone https://github.com/youngboiseetinh-2602/app_booking.git
cd app_booking
```

Tại thư mục gốc dự án:

```powershell
npm.cmd ci
npm.cmd run install:all
```

Lệnh đầu cài công cụ chạy chung; lệnh thứ hai cài dependencies của backend và frontend từ lockfile.

### 3. Cấu hình môi trường

Tạo file cấu hình từ mẫu nếu chưa có:

```powershell
if (-not (Test-Path backend/.env)) {
    Copy-Item backend/.env.example backend/.env
}
```

Điền thông tin PostgreSQL và khóa JWT trong `backend/.env` (xem [file mẫu](backend/.env.example)):

| Biến | Ý nghĩa |
| --- | --- |
| `PORT` | Cổng backend, mặc định 3000 |
| `DB_HOST` | Địa chỉ PostgreSQL |
| `DB_PORT` | Cổng PostgreSQL, thường là 5432 |
| `DB_USERNAME` | Tài khoản database |
| `DB_PASSWORD` | Mật khẩu database |
| `DB_DATABASE` | Tên database, ví dụ hotel_booking |
| `JWT_SECRET` | Khóa JWT ngẫu nhiên, ít nhất 32 ký tự |
| `SEED_USER_PASSWORD` | Tùy chọn; mật khẩu cho tài khoản demo được tạo mới khi seed, mặc định `Demo@123456` |

Có thể tạo khóa JWT bằng lệnh sau, rồi điền kết quả vào `JWT_SECRET`:

```powershell
node -e "console.log(require('node:crypto').randomBytes(64).toString('hex'))"
```

Nếu backend dùng địa chỉ khác mặc định, tạo `frontend/.env.local` từ [frontend/.env.example](frontend/.env.example) và sửa `BACKEND_URL`. Không lưu secret vào biến `VITE_*` vì các biến này được đưa vào mã frontend. Các file `.env` riêng không đưa lên Git.

### 4. Tạo database, chạy migration và seed

Nếu chưa có database, chạy trong PostgreSQL hoặc pgAdmin:

```sql
CREATE DATABASE hotel_booking;
```

Sau khi tên database và thông tin kết nối trong `backend/.env` đã đúng, chạy migration và seed trong một bước:

```powershell
npm.cmd run db:setup
```

`db:setup` chạy migration trước, chỉ chạy seed khi migration thành công. Backend không tự đồng bộ schema hoặc chạy migration khi khởi động. Các migration hiện có khởi tạo schema, bổ sung vai trò/ràng buộc khách sạn cho MANAGER và thêm index phục vụ tra phòng trống.

Database đã có dữ liệu chỉ cần chạy `npm.cmd --prefix backend run migration:run` để áp dụng migration mới `AddBookingOverlapIndexes1795592558770`: index `bookings(roomId, status, startTime, endTime)` và `rooms(roomTypeId, status)`. Không cần chạy seed lại để tối ưu truy vấn. Hiệu năng thực tế cần đo bằng `EXPLAIN (ANALYZE, BUFFERS)` trên PostgreSQL sau khi áp dụng migration.

Nếu database đã chạy migration và chỉ cần bổ sung dữ liệu mẫu:

```powershell
npm.cmd --prefix backend run seed
```

Bộ seed gồm **5 khách sạn, 25 loại phòng, 100 phòng và 4 tài khoản demo**, chỉ thêm dữ liệu còn thiếu trong một transaction. Seed không tạo Booking hoặc Review. Dữ liệu demo dùng cho môi trường phát triển; lệnh seed bị chặn khi `NODE_ENV=production`.

### 5. Chạy ứng dụng

```powershell
npm.cmd run dev
```

| Thành phần | Địa chỉ mặc định |
| --- | --- |
| Frontend | http://127.0.0.1:5173 |
| Backend API | http://127.0.0.1:3000 |
| Xem thử frontend sau khi build | http://127.0.0.1:4173 |

Lệnh `dev` chạy đồng thời NestJS và Vite, có nhãn log riêng. Nhấn **Ctrl+C** để dừng cả hai; nếu một tiến trình kết thúc, tiến trình còn lại cũng dừng. Lệnh này không tự tạo database, chạy migration hoặc seed.

Frontend gọi `/api/*`; Vite chuyển tiếp sang backend và bỏ tiền tố `/api`. Khi gọi backend trực tiếp bằng Postman, dùng đường dẫn không có tiền tố này, ví dụ `http://127.0.0.1:3000/auth/login`.

### 6. Đăng nhập bằng tài khoản demo

Sau khi chạy `db:setup` hoặc `seed` trên database mới, có sẵn:

| Username | Vai trò | Khách sạn phụ trách |
| --- | --- | --- |
| `admin_demo` | ADMIN | Toàn hệ thống, không gắn khách sạn |
| `customer_demo` | CUSTOMER | Không gắn khách sạn |
| `manager_demo` | MANAGER | The Aurora Hotel — Hà Nội |
| `staff_demo` | STAFF | The Aurora Hotel — Hà Nội |

Mật khẩu mặc định cho cả bốn tài khoản mới: **`Demo@123456`**. Có thể đặt `SEED_USER_PASSWORD` trong `backend/.env` trước khi chạy seed để dùng mật khẩu khác (8–128 ký tự). Mật khẩu được băm bằng cùng `PasswordHasher` dùng cho đăng ký/đăng nhập; không lưu mật khẩu thô trong database hoặc log seed. Tài khoản mới có trạng thái ACTIVE.

Chạy lại seed giữ nguyên mật khẩu, trạng thái và thông tin của tài khoản đã tồn tại. Đổi `SEED_USER_PASSWORD` không đặt lại mật khẩu cũ. Nếu username demo đã thuộc vai trò/khách sạn khác hoặc email mẫu đã được tài khoản khác sử dụng, seed báo lỗi và transaction rollback; không tự đổi quyền hoặc ghi đè dữ liệu.

ADMIN có thể vào **Quản lý khách sạn → Quản trị khách sạn → Thêm quản lý khách sạn** để tạo thêm MANAGER. MANAGER vào **Nhân viên khách sạn → Tạo nhân viên mới** để tạo STAFF. Đăng ký công khai trên giao diện luôn tạo CUSTOMER.

## Các lệnh thường dùng

Tất cả lệnh trong các bảng sau chạy từ **thư mục gốc dự án**.

### Cài đặt và chạy

| Lệnh | Công dụng |
| --- | --- |
| `npm.cmd ci` | Cài dependencies tại gốc |
| `npm.cmd run install:all` | Cài dependencies backend và frontend |
| `npm.cmd run dev` | Chạy đồng thời backend và frontend |
| `npm.cmd run dev:backend` | Chạy riêng backend, tự nạp lại khi sửa code |
| `npm.cmd run dev:frontend` | Chạy riêng frontend |
| `npm.cmd --prefix backend run start:debug` | Chạy backend ở chế độ debug |
| `npm.cmd --prefix backend run build` | Kiểm tra/biên dịch TypeScript backend |
| `npm.cmd --prefix backend run start:prod` | Chạy backend đã build |
| `npm.cmd --prefix frontend run build` | Kiểm tra TypeScript và build frontend vào frontend/dist |
| `npm.cmd --prefix frontend run preview` | Xem thử frontend đã build trên cổng 4173 |

### Kiểm tra và định dạng mã

| Lệnh | Công dụng |
| --- | --- |
| `npm.cmd --prefix frontend run lint` | Kiểm tra ESLint frontend |
| `npm.cmd --prefix frontend run typecheck` | Kiểm tra TypeScript frontend |
| `npm.cmd --prefix frontend test` | Chạy toàn bộ kiểm thử giao diện |
| `npm.cmd --prefix frontend test -- booking.spec.ts booking-history.spec.ts` | Kiểm thử đặt phòng và lịch sử |
| `npm.cmd --prefix backend run lint` | Kiểm tra ESLint backend và tự sửa lỗi có thể sửa |
| `npm.cmd --prefix backend run format` | Định dạng mã backend bằng Prettier |
| `npm.cmd --prefix backend test -- --runInBand` | Chạy kiểm thử Jest tuần tự |
| `npm.cmd --prefix backend run test:auth` | Kiểm thử HTTP, xác thực, phân quyền và nghiệp vụ API |
| `npm.cmd --prefix backend run test:watch` | Chạy Jest và theo dõi thay đổi |
| `npm.cmd --prefix backend run test:cov -- --runInBand` | Chạy Jest và tạo báo cáo coverage |

Playwright dùng Edge trên Windows. Trên hệ điều hành khác, cài Chromium nếu chưa có:

```powershell
npm.cmd --prefix frontend exec -- playwright install chromium
```

Test giao diện dùng API mô phỏng; `test:auth` dùng JWT thật và repository mô phỏng, không kết nối PostgreSQL. Các test này không thay thế nghiệm thu các thao tác ghi với database thật. Kết quả kiểm tra chi tiết nằm trong [README frontend](frontend/README.md#kiểm-tra).

### Migration và seed

| Lệnh | Công dụng |
| --- | --- |
| `npm.cmd run db:setup` | Chạy migration rồi seed khách sạn/phòng và đủ bốn tài khoản demo |
| `npm.cmd --prefix backend run migration:show` | Xem migration đã/chưa chạy |
| `npm.cmd --prefix backend run migration:run` | Áp dụng migration chưa chạy |
| `npm.cmd --prefix backend run migration:generate -- src/database/migrations/TenMigration` | Sinh migration từ thay đổi Entity và database |
| `npm.cmd --prefix backend run migration:revert` | Hoàn tác migration gần nhất; có thể mất cấu trúc/dữ liệu do migration tạo |
| `npm.cmd --prefix backend run seed` | Thêm dữ liệu Hotel, RoomType, Room và User demo còn thiếu |

## API chính

Các đường dẫn dưới đây là đường dẫn backend trực tiếp. API cần đăng nhập dùng header `Authorization: Bearer <accessToken>`. JWT có hạn **30 phút**, hiện chưa có refresh token. ID tài nguyên là UUID.

### Tài khoản

| Method | Endpoint | Quyền / nội dung |
| --- | --- | --- |
| POST | `/users/register` | Public; đăng ký CUSTOMER |
| POST | `/auth/login` | Public; đăng nhập và nhận JWT |
| GET / PATCH | `/users/me` | Người đăng nhập xem/sửa hồ sơ của mình |
| GET | `/users` | ADMIN; danh sách, lọc role/status/hotelId, phân trang |
| PATCH | `/users/:userId/status` | ADMIN; bật/tắt tài khoản |
| GET / POST | `/users/staff` | MANAGER; danh sách STAFF của khách sạn / tạo STAFF |
| PATCH | `/users/staff/:userId/status` | MANAGER; bật/tắt STAFF thuộc khách sạn |
| POST | `/hotels/:hotelId/managers` | ADMIN; tạo MANAGER cho khách sạn |

Danh sách tài khoản trả `{ users, total }`, 10 tài khoản/trang, mặc định `page=1`. ADMIN kết hợp bộ lọc theo AND; MANAGER chỉ gửi `page`, khách sạn lấy từ tài khoản. API không trả mật khẩu/hash.

Đổi trạng thái chỉ gửi `{ "status": "ACTIVE" }` hoặc `{ "status": "INACTIVE" }`. Sai thông tin đăng nhập trả **401**. Đúng mật khẩu nhưng tài khoản bị khóa trả **403 — Tài khoản đã bị khóa**. Tài khoản bị khóa không dùng được token cũ để gọi API bảo vệ.

### Khách sạn, loại phòng và phòng

| Method | Endpoint | Quyền / nội dung |
| --- | --- | --- |
| GET | `/hotels`, `/hotels/filter` | Public; danh sách và tìm kiếm, phân trang |
| POST | `/hotels` | ADMIN; tạo khách sạn |
| GET | `/hotels/:hotelId` | Public; chi tiết khách sạn và loại phòng phân trang |
| PATCH | `/hotels/:hotelId/status` | ADMIN hoặc MANAGER của khách sạn; cập nhật thông tin/trạng thái/chính sách hủy |
| GET | `/hotels/:hotelId/room-types` | Public; loại phòng của khách sạn |
| GET | `/room-types`, `/room-types/:roomTypeId` | Public; danh sách loại phòng / chi tiết và danh sách phòng phân trang |
| POST / PATCH | `/room-types` / `/room-types/:roomTypeId` | MANAGER; tạo/sửa loại phòng của khách sạn phụ trách |
| POST | `/room-types/:roomTypeId/rooms` | MANAGER; thêm một hoặc nhiều phòng |
| GET | `/rooms` | Public; danh sách phòng phân trang |
| PATCH | `/rooms/:roomId/status` | STAFF hoặc MANAGER của khách sạn; cập nhật tên/trạng thái phòng |

### Booking và đánh giá

| Method | Endpoint | Quyền / nội dung |
| --- | --- | --- |
| GET | `/bookings/room-types/:roomTypeId/availability` | Public; tra phòng trống theo startTime/endTime |
| POST | `/bookings` | Mọi tài khoản đăng nhập đang hoạt động; tạo booking cá nhân |
| GET | `/bookings/me` | Danh sách booking của chính người đăng nhập |
| GET | `/bookings/hotel` | STAFF; booking khách sạn phụ trách, lọc trạng thái/ngày tạo, phân trang |
| GET | `/reports/bookings` | ADMIN chọn hotelId; MANAGER xem khách sạn phụ trách; tổng hợp trạng thái và danh sách booking chỉ xem |
| PATCH | `/bookings/:id/status` | STAFF của khách sạn; duyệt/từ chối booking PENDING |
| GET | `/bookings/:id/cancellation-quote` | Chủ booking; xem phí hủy dự kiến |
| PATCH | `/bookings/:id/cancel` | Chủ booking; hủy PENDING/ACCEPT |
| GET / POST | `/reviews/hotel/:hotelId` | Public xem đánh giá; người đăng nhập viết đánh giá |
| GET | `/reviews/me` | Người đăng nhập xem đánh giá của mình |
| PATCH | `/reviews/:reviewId` | Tác giả chỉnh sửa đánh giá |

## Chạy bằng Docker

Yêu cầu Docker Desktop ở chế độ **Linux containers** hoặc Docker Engine, cùng Docker Compose **2.24.4+**. Chạy các lệnh dưới đây tại thư mục gốc dự án.

### Build và chạy trên máy

Tạo cấu hình riêng cho Docker nếu chưa có:

```powershell
if (-not (Test-Path .env.docker)) {
    Copy-Item .env.docker.example .env.docker
}
```

Điền `DB_PASSWORD` và `JWT_SECRET` vào `.env.docker`; JWT cần ít nhất 32 ký tự. Có thể tạo mỗi giá trị bằng `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Đổi `APP_PORT` nếu cổng 8080 đang được dùng.

```powershell
docker compose --env-file .env.docker up --detach --build --wait --wait-timeout 180
```

Mở **http://localhost:8080** theo `APP_PORT`. Compose dùng PostgreSQL trong container và volume `postgres_data`, độc lập với database cấu hình tại `backend/.env`. Backend và PostgreSQL chỉ được truy cập trong mạng Compose; frontend Nginx công bố cổng 8080, phục vụ bản build React, xử lý route SPA và chuyển `/api/*` sang backend. Không cần Node.js/PostgreSQL cài trên máy để chạy bộ container này.

Thứ tự khởi động: database đạt healthcheck → service `migrate` chạy các migration JavaScript đã biên dịch → backend đạt healthcheck → frontend. Migration lỗi sẽ ngăn backend khởi động. Image backend chạy bằng user `node`, chỉ chứa dependencies production và `dist`; frontend chạy bằng user `nginx`. Các file `.env` và dependencies/build trên máy được loại khỏi build context.

Database mới chưa có dữ liệu mẫu. Để thử ứng dụng với bốn tài khoản demo, chạy lệnh riêng trên database Docker dùng cho phát triển:

```powershell
docker compose --env-file .env.docker --profile demo run --rm seed
```

Lệnh này thêm dữ liệu mẫu đã mô tả ở phần seed. `SEED_USER_PASSWORD` trong `.env.docker` chỉ áp dụng cho tài khoản mới. Seed không chạy khi khởi động thông thường hoặc khi delivery. Khi triển khai thật, dùng quy trình cấp tài khoản quản trị của môi trường đó.

```powershell
docker compose --env-file .env.docker ps --all
docker compose --env-file .env.docker logs --tail 100 backend migrate
docker compose --env-file .env.docker down
```

`down` dừng/xóa container và mạng, giữ volume database. Thay đổi `DB_PASSWORD` trong file cấu hình không tự đổi mật khẩu của PostgreSQL đã được khởi tạo trong volume.

### GitHub Actions: Docker delivery lên GHCR

Workflow [.github/workflows/docker-delivery.yml](.github/workflows/docker-delivery.yml) chạy khi tạo/cập nhật pull request, push vào `main`/`master`, push tag `v*`, hoặc chọn **Actions → Docker delivery → Run workflow**. Nếu nhánh chính có tên khác, cập nhật danh sách `push.branches` trong workflow.

- Job `verify` build/chạy cả stack trên database CI mới, kiểm tra healthcheck, migration/schema, trang frontend, route SPA và `/api/`. Pull request chỉ thực hiện bước xác minh.
- Khi xác minh đạt và sự kiện không phải pull request, job `publish` build hai image Linux amd64 và đẩy lên `ghcr.io/<owner>/<repo>-backend` và `ghcr.io/<owner>/<repo>-frontend`; tên image chuyển thành chữ thường.
- Workflow dùng `GITHUB_TOKEN` có quyền `packages: write`, không cần Docker Hub token hoặc thông tin database thật. Repository cần cho phép chạy GitHub Actions và cấp quyền xuất bản package. Với package đã có, cấp quyền truy cập Actions cho repository nếu cần.
- Tag gồm `sha-<full-commit-sha>`, tên nhánh hoặc tag Git như `v1.0.0`; `latest` chỉ cập nhật từ nhánh mặc định. Workflow build/publish image; không tự SSH hoặc triển khai lên server.

Với repository hiện tại, hai image là `ghcr.io/youngboiseetinh-2602/app_booking-backend` và `ghcr.io/youngboiseetinh-2602/app_booking-frontend`.

### Chạy bản delivery trên server

Chép `compose.yaml`, `compose.delivery.yaml` và `.env.docker.example` lên server, tạo `.env.docker`, điền credentials riêng và bật ba biến:

```dotenv
BACKEND_IMAGE=ghcr.io/youngboiseetinh-2602/app_booking-backend
FRONTEND_IMAGE=ghcr.io/youngboiseetinh-2602/app_booking-frontend
IMAGE_TAG=sha-REPLACE_WITH_FULL_COMMIT_SHA
```

Chọn một tag đã được workflow xuất bản cho cả hai image. Nếu package GHCR ở chế độ private, đăng nhập bằng `docker login ghcr.io -u YOUR_GITHUB_USERNAME` và token có quyền đọc package. Sau đó chạy:

```powershell
docker compose --env-file .env.docker -f compose.yaml -f compose.delivery.yaml pull
docker compose --env-file .env.docker -f compose.yaml -f compose.delivery.yaml up --detach --wait --wait-timeout 180
```

File delivery loại bỏ các phần `build`, nên server không cần mã nguồn hoặc npm. Khi đổi sang tag mới, chạy lại hai lệnh trên để tải image và chạy migration đi kèm trước khi khởi động backend. Cấu hình hiện tại phục vụ HTTP; nếu dùng domain/HTTPS, đặt reverse proxy TLS trước cổng `APP_PORT`.

Tham khảo chính thức: [thứ tự khởi động và healthcheck của Compose](https://docs.docker.com/compose/how-tos/startup-order/), [build/push image với GitHub Actions](https://docs.docker.com/build/ci/github-actions/push-multi-registries/).

## Phạm vi hiện tại

Đã có các luồng giao diện và API nêu trên. Đăng ký, đăng nhập, xem/sửa hồ sơ đã được xác nhận kiểm thử bằng Postman; các luồng ghi nghiệp vụ còn cần nghiệm thu với backend và PostgreSQL thật.

Các phần chưa triển khai: thanh toán/hoàn tiền, báo cáo doanh thu, tải ảnh khách sạn, refresh token và Swagger. Chưa có API quản trị để xóa tài khoản, đổi vai trò hoặc chuyển khách sạn cho tài khoản hiện có. Viết đánh giá hiện chưa yêu cầu booking hoặc bằng chứng đã lưu trú.

Khi triển khai frontend tĩnh, cần fallback về `index.html` cho route SPA và reverse proxy `/api`; Vite proxy chỉ phục vụ dev/preview. Nếu cấu hình frontend gọi API khác origin, backend cần cấu hình CORS tương ứng.

## Tài liệu liên quan

- [Backend: cấu hình, nghiệp vụ và kiểm thử](backend/README.md).
- [Frontend: chức năng, hướng dẫn và kết quả kiểm tra](frontend/README.md).
- [Kế hoạch và tiến độ frontend](frontend/ROADMAP.md).
- [Thiết kế và quy ước giao diện](frontend/docs/DESIGN.md).
