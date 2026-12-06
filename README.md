# Lá Stay — Hotel Booking App

Lá Stay là ứng dụng đặt phòng theo giờ cho nhiều khách sạn. Khách hàng có thể tìm khách sạn, tra phòng trống, gửi yêu cầu đặt phòng, theo dõi booking và viết đánh giá. Nhân viên xử lý booking; quản lý vận hành khách sạn, phòng và nhân sự; quản trị viên quản lý khách sạn và tài khoản toàn hệ thống.

**URL giao diện local:** [http://127.0.0.1:5173](http://127.0.0.1:5173) — mở sau khi chạy `npm.cmd run dev` tại thư mục gốc. Nếu chạy bằng Docker, dùng [http://localhost:8080](http://localhost:8080) (hoặc cổng `APP_PORT` đã cấu hình).

## Mục lục

- [Công nghệ và cấu trúc](#công-nghệ-và-cấu-trúc)
- [Chức năng và phân quyền](#chức-năng-và-phân-quyền)
- [Cài đặt và chạy local](#cài-đặt-và-chạy-local)
- [Migration, seed và tài khoản demo](#migration-seed-và-tài-khoản-demo)
- [Nghiệp vụ](#nghiệp-vụ)
- [Các trang giao diện](#các-trang-giao-diện)
- [API chính](#api-chính)
- [Các lệnh thường dùng và kiểm thử](#các-lệnh-thường-dùng-và-kiểm-thử)
- [Chạy bằng Docker](#chạy-bằng-docker)
- [Docker delivery qua GitHub Actions](#docker-delivery-qua-github-actions)
- [Xử lý lỗi thường gặp](#xử-lý-lỗi-thường-gặp)
- [Phạm vi phiên bản v1](#phạm-vi-phiên-bản-v1)

## Công nghệ và cấu trúc

| Thành phần | Công nghệ |
| --- | --- |
| Frontend | React, TypeScript, Vite; CSS và router riêng của dự án |
| Backend | NestJS, TypeScript, TypeORM |
| Database | PostgreSQL |
| Xác thực, phân quyền | JWT, PasswordHasher, AuthenticationContext, policy theo vai trò/khách sạn |
| Kiểm thử | Jest, Supertest, Playwright |
| Chạy và triển khai | concurrently, Docker Compose, Nginx, GitHub Actions, GHCR |

```text
app_booking/
├── package.json                 # Các lệnh chạy chung
├── backend/
│   ├── src/
│   │   ├── auth/                # Đăng nhập và JWT
│   │   ├── authorization/       # Guard và policy
│   │   ├── users/               # Tài khoản và nhân sự
│   │   ├── hotels/              # Khách sạn và chính sách hủy
│   │   ├── room-types/          # Loại phòng, sức chứa và giá theo giờ
│   │   ├── rooms/               # Phòng của từng loại phòng
│   │   ├── bookings/            # Đặt phòng, duyệt, hủy và tự hết hạn
│   │   ├── reports/             # Thống kê booking
│   │   ├── reviews/             # Đánh giá khách sạn
│   │   ├── common/              # DTO, validation, enum và xử lý lỗi
│   │   └── database/            # DataSource, migration và seed
│   └── test/                    # Kiểm thử API
├── frontend/
│   ├── src/components/          # Thành phần giao diện dùng chung
│   ├── src/features/            # Các chức năng theo vai trò
│   ├── src/lib/                 # HTTP, router và tiện ích
│   ├── public/                  # Tài nguyên tĩnh
│   └── tests/                   # Kiểm thử Playwright
├── compose.yaml                 # Build và chạy toàn bộ ứng dụng
├── compose.delivery.yaml        # Chạy image đã xuất bản lên GHCR
└── .github/workflows/           # Kiểm tra Docker và xuất bản image
```

Quan hệ dữ liệu chính: một khách sạn có nhiều loại phòng; mỗi loại phòng có nhiều phòng. Booking gắn với người đặt và một phòng cụ thể. STAFF/MANAGER gắn với khách sạn được phân công; đánh giá gắn với tác giả và khách sạn.

## Chức năng và phân quyền

Khách chưa đăng nhập có thể tìm khách sạn, xem loại phòng/giá, đọc đánh giá và tra phòng trống. Đăng ký công khai luôn tạo tài khoản CUSTOMER.

| Vai trò | Quyền sử dụng |
| --- | --- |
| CUSTOMER | Đặt phòng, xem/hủy booking cá nhân, viết/sửa đánh giá cá nhân, xem/sửa hồ sơ. |
| STAFF | Các chức năng cá nhân; xem/lọc booking của khách sạn phụ trách, duyệt/từ chối booking PENDING, cập nhật tên và trạng thái phòng. |
| MANAGER | Các chức năng cá nhân; sửa thông tin/chính sách khách sạn phụ trách, tạo/sửa loại phòng, thêm/sửa phòng, tạo STAFF và bật/tắt tài khoản STAFF, xem thống kê booking của khách sạn. |
| ADMIN | Các chức năng cá nhân; tạo/sửa khách sạn, tạo MANAGER, lọc và bật/tắt tài khoản toàn hệ thống, xem thống kê booking theo khách sạn được chọn. |

Cả bốn vai trò đang hoạt động đều có thể đặt phòng cá nhân tại bất kỳ khách sạn có phòng khả dụng. Quyền quản trị và xử lý booking được kiểm tra riêng ở backend; ADMIN/MANAGER không có quyền duyệt booking thay STAFF.

## Cài đặt và chạy local

### 1. Chuẩn bị

- Node.js **22.12+ hoặc 24.x**, npm và Git.
- PostgreSQL đang chạy, có tài khoản được phép truy cập database ứng dụng. Docker của dự án dùng PostgreSQL 17.
- Microsoft Edge trên Windows nếu chạy kiểm thử giao diện; các hệ điều hành khác dùng Chromium.

Các lệnh dưới đây chạy bằng **PowerShell tại thư mục gốc dự án**, nơi có `package.json`, `backend/` và `frontend/`. Với workspace hiện tại, đó là `TypeScript_core/assigment`. Dùng `npm.cmd` để tránh PowerShell chặn `npm.ps1`; trên shell khác có thể dùng `npm`.

### 2. Lấy mã nguồn và cài dependencies

Nếu chưa có mã nguồn:

```powershell
git clone https://github.com/youngboiseetinh-2602/app_booking.git
cd app_booking
```

Cài dependencies từ các lockfile:

```powershell
npm.cmd ci
npm.cmd run install:all
```

Lệnh đầu cài công cụ tại gốc; `install:all` chạy `npm ci` lần lượt cho backend và frontend.

### 3. Cấu hình môi trường

Tạo file cấu hình nếu chưa có:

```powershell
if (-not (Test-Path backend/.env)) {
    Copy-Item backend/.env.example backend/.env
}
```

Điền các giá trị trong `backend/.env`:

| Biến | Nội dung |
| --- | --- |
| `PORT` | Cổng backend, mặc định `3000` |
| `DB_HOST` | Host PostgreSQL, ví dụ `localhost` |
| `DB_PORT` | Cổng PostgreSQL, thường là `5432` |
| `DB_USERNAME` | Tài khoản PostgreSQL |
| `DB_PASSWORD` | Mật khẩu PostgreSQL |
| `DB_DATABASE` | Database ứng dụng, ví dụ `hotel_booking` |
| `JWT_SECRET` | Khóa JWT ngẫu nhiên, ít nhất 32 ký tự |
| `SEED_USER_PASSWORD` | Tùy chọn; mật khẩu cho tài khoản demo tạo mới, mặc định `Demo@123456` |

Tạo khóa JWT rồi chép kết quả vào `JWT_SECRET`:

```powershell
node -e "console.log(require('node:crypto').randomBytes(64).toString('hex'))"
```

Frontend mặc định chuyển tiếp `/api/*` đến `http://127.0.0.1:3000`. Nếu backend ở địa chỉ khác, tạo `frontend/.env.local` từ [file mẫu](frontend/.env.example), sửa `BACKEND_URL` và khởi động lại Vite. Các biến `VITE_*` công khai trong mã trình duyệt, vì vậy không dùng để lưu secret. Các file môi trường riêng không đưa lên Git.

### 4. Tạo database và dữ liệu ban đầu

Chạy SQL sau trong pgAdmin hoặc công cụ PostgreSQL bằng tài khoản có quyền tạo database:

```sql
CREATE DATABASE hotel_booking;
```

Đặt `DB_DATABASE` khớp với tên vừa tạo, sau đó chạy tại gốc dự án:

```powershell
npm.cmd run db:setup
```

Lệnh chạy migration trước, sau đó mới seed dữ liệu mẫu. Xem [chi tiết migration và seed](#migration-seed-và-tài-khoản-demo) để biết dữ liệu được tạo và cách chạy riêng.

### 5. Chạy giao diện và API

```powershell
npm.cmd run dev
```

Mở **http://127.0.0.1:5173** để xem giao diện và giữ terminal đang chạy. Nhấn **Ctrl+C** để dừng cả frontend/backend. Nếu một tiến trình kết thúc, `concurrently` dừng tiến trình còn lại. Lệnh `dev` không tự tạo database, chạy migration hoặc seed.

| Chế độ | URL mặc định | Lệnh chạy từ gốc |
| --- | --- | --- |
| Giao diện phát triển | http://127.0.0.1:5173 | `npm.cmd run dev` hoặc `npm.cmd run dev:frontend` |
| Backend API | http://127.0.0.1:3000 | `npm.cmd run dev` hoặc `npm.cmd run dev:backend` |
| Xem bản build frontend | http://127.0.0.1:4173 | Build rồi chạy `npm.cmd --prefix frontend run preview` |
| Ứng dụng Docker | http://localhost:8080 | Chạy Compose theo hướng dẫn Docker bên dưới |

Cổng `4173` chỉ hoạt động khi chạy `preview`. Cổng `8080` phụ thuộc `APP_PORT` của Docker. Khi gọi API bằng Postman, dùng trực tiếp cổng `3000` và bỏ tiền tố `/api`, ví dụ `http://127.0.0.1:3000/auth/login`.

## Migration, seed và tài khoản demo

### Các lệnh database

Tất cả lệnh dưới đây chạy tại thư mục gốc:

| Lệnh | Công dụng |
| --- | --- |
| `npm.cmd run db:setup` | Chạy migration; thành công mới seed dữ liệu |
| `npm.cmd --prefix backend run migration:show` | Xem migration đã/chưa áp dụng |
| `npm.cmd --prefix backend run migration:run` | Chạy migration chưa áp dụng, giữ dữ liệu hiện có theo nội dung migration |
| `npm.cmd --prefix backend run seed` | Bổ sung dữ liệu demo còn thiếu trên schema đã được tạo |
| `npm.cmd --prefix backend run migration:generate -- src/database/migrations/TenMigration` | Sinh migration từ thay đổi Entity so với database |
| `npm.cmd --prefix backend run migration:revert` | Hoàn tác migration gần nhất; có thể xóa cấu trúc/dữ liệu do migration tạo |

Backend đặt `synchronize: false` và không tự chạy migration khi khởi động local. Database đã có dữ liệu chỉ cần chạy `migration:run` để cập nhật schema; không cần seed lại. Migration bao gồm schema ban đầu, ràng buộc vai trò/khách sạn của MANAGER và index cho truy vấn phòng trống.

### Seed tạo những gì?

Trên database mới, seed tạo **5 khách sạn, 25 loại phòng, 100 phòng và 4 tài khoản demo**. Mỗi loại phòng có 4 phòng; dữ liệu có cả phòng tạm ngưng hoạt động để thử bộ lọc phòng khả dụng.

| Khách sạn mẫu | Thành phố |
| --- | --- |
| The Aurora Hotel | Hà Nội |
| The Velvet Residence | Hà Nội |
| Ocean Pearl Hotel | Đà Nẵng |
| Pine Valley Retreat | Đà Lạt |
| The Skyline Hotel | TP. Hồ Chí Minh |

Seed **không tạo booking hoặc đánh giá**. Muốn thử luồng booking, đăng nhập tài khoản khách hàng và tạo đơn trên giao diện trước khi chuyển sang tài khoản STAFF để xử lý.

Seed chạy trong một transaction và chỉ thêm dữ liệu còn thiếu. Chạy lại giữ nguyên mật khẩu, hồ sơ và trạng thái tài khoản đã có. Nếu tài khoản demo xung đột vai trò/khách sạn, email thuộc tài khoản khác hoặc tên phòng mẫu thuộc loại phòng khác, seed báo lỗi và rollback. Seed demo bị chặn khi `NODE_ENV=production`.

### Tài khoản demo

| Username | Vai trò | Phạm vi quản trị |
| --- | --- | --- |
| `customer_demo` | CUSTOMER | Booking, đánh giá và hồ sơ cá nhân |
| `staff_demo` | STAFF | The Aurora Hotel — Hà Nội |
| `manager_demo` | MANAGER | The Aurora Hotel — Hà Nội |
| `admin_demo` | ADMIN | Toàn hệ thống |

Mật khẩu mặc định cho cả bốn tài khoản mới là **`Demo@123456`**. Để dùng mật khẩu khác, đặt `SEED_USER_PASSWORD` trong `backend/.env` trước khi seed; yêu cầu 8–128 ký tự và không chỉ gồm khoảng trắng. Mật khẩu được băm trước khi lưu.

Đổi `SEED_USER_PASSWORD` rồi seed lại **không đặt lại mật khẩu tài khoản đã tồn tại**. Tài khoản mới ở trạng thái ACTIVE. Ngoài dữ liệu demo, ADMIN tạo MANAGER trong trang quản trị khách sạn; MANAGER tạo STAFF trong trang nhân viên khách sạn.

## Nghiệp vụ

### Tìm khách sạn và tra phòng trống

- Tìm theo `name`, `city`, `address`; các điều kiện hiện kết hợp theo **OR**. `page` dùng để phân trang, tối đa 10 khách sạn/trang.
- Form tìm kiếm và gợi ý khách sạn cập nhật sau 300 ms. Hiện chưa hỗ trợ lọc giá `minPrice`/`maxPrice`.
- Giá `pricePerHour` thuộc **loại phòng**. Người đặt chọn khách sạn → loại phòng → giờ nhận/trả và số khách → tra phòng trống → chọn phòng cụ thể.
- Phòng khả dụng phải thuộc phòng/loại phòng/khách sạn đang hoạt động, đủ sức chứa và không có booking PENDING/ACCEPT giao khoảng thời gian.
- Điều kiện giao nhau là `booking.startTime < endTime` và `booking.endTime > startTime`; hai booking có giờ trả/nhận liền nhau được phép.

### Tạo và xử lý booking

Client tạo đơn chỉ gửi `roomId`, `guestCount`, `startTime`, `endTime`; chủ booking lấy từ phiên đăng nhập. Giờ nhận phải ở tương lai và giờ trả phải sau giờ nhận.

```text
PENDING ── STAFF duyệt ────────────────> ACCEPT
PENDING ── STAFF từ chối / chủ hủy ────> CANCEL
ACCEPT  ── chủ hủy theo chính sách ────> CANCEL
PENDING hoặc ACCEPT ── quá giờ trả ────> EXPIRED
```

Tổng tiền do backend tính và lưu khi đặt:

```text
Tổng tiền = ceil((giờ trả - giờ nhận) / 1 giờ) × pricePerHour
```

Ví dụ: 2 giờ 15 phút với giá 100.000đ/giờ được tính thành 3 giờ, tổng 300.000đ. Thay đổi giá loại phòng không thay tổng tiền của booking đã tạo.

Tra phòng trống dùng truy vấn `NOT EXISTS` để loại lịch trùng tại database. Khi tạo booking, backend khóa phòng và kiểm tra lại trong transaction; các thao tác duyệt/hủy cũng kiểm tra trạng thái và dữ liệu tại thời điểm xử lý.

### Hủy booking và phí hủy

| Trường hợp | Phí ghi nhận |
| --- | --- |
| Chủ booking hủy PENDING | 0 |
| STAFF từ chối PENDING | 0 |
| Chủ hủy ACCEPT trước hoặc đúng hạn miễn phí | 0 |
| Chủ hủy ACCEPT sau hạn miễn phí, còn đủ điều kiện hủy | Tổng tiền booking × tỷ lệ phí, làm tròn số nguyên |

Hạn miễn phí = giờ nhận phòng − `freeCancellationHours`. Tỷ lệ phí là `cancellationFeePercent` trong chính sách hiện tại của khách sạn. Ví dụ: nhận 14:00 ngày 10/12, miễn phí trước 24 giờ thì hủy đến đúng 14:00 ngày 09/12 được miễn phí.

Frontend lấy báo giá hủy từ API trước khi xác nhận và gửi `expectedCancellationFee`. Backend dùng giờ server để tính lại; nếu phí thay đổi, trả 409 để người đặt xem và xác nhận mức mới. Phí của đơn đã hủy được giữ nguyên. Phiên bản này chỉ ghi nhận phí, chưa thu tiền hoặc hoàn tiền.

### Booking tự hết hạn

Booking PENDING/ACCEPT chuyển sang EXPIRED khi `endTime < CURRENT_TIMESTAMP` của PostgreSQL. Tác vụ chạy khi backend khởi động và mỗi 60 giây; đúng mốc `endTime` chưa bị coi là quá hạn. Tác vụ chỉ đổi trạng thái, không thêm phí hay sửa tổng tiền.

Backend dừng thì tác vụ dừng; khi khởi động lại sẽ quét bù. Trước lượt quét kế tiếp, thao tác duyệt/từ chối, lấy báo giá hủy hoặc hủy đơn đã quá giờ trả vẫn trả 409. Giao diện cập nhật trạng thái khi làm mới hoặc tải lại danh sách.

### Lọc và thống kê booking

- STAFF xem booking của khách sạn phụ trách; MANAGER xem thống kê khách sạn mình; ADMIN chọn khách sạn cần xem.
- Lọc theo trạng thái và **ngày tạo đơn `createdAt`**, không phải ngày nhận/trả phòng. Khoảng lọc gồm mốc `start`, không gồm `end`; khi lọc ngày phải gửi cả hai mốc ISO 8601 có múi giờ.
- Nút **Hôm nay** áp dụng ngay từ 00:00 hôm nay đến trước 00:00 ngày mai theo giờ thiết bị, giữ trạng thái đang chọn và đưa danh sách về trang 1. Có ở trang booking STAFF và trang thống kê ADMIN/MANAGER.
- Thống kê gồm tổng booking, PENDING, ACCEPT, CANCEL và EXPIRED trong toàn khoảng ngày của khách sạn. Các số tổng hợp không thay đổi theo trang hoặc trạng thái lọc của danh sách chi tiết.
- Danh sách chi tiết áp dụng thêm bộ lọc trạng thái, 10 booking/trang. CANCEL gộp đơn khách hủy và đơn STAFF từ chối. Đây là thống kê số lượng booking, chưa phải báo cáo doanh thu.

### Tài khoản và đánh giá

JWT có hạn 30 phút; frontend lưu phiên trong `sessionStorage` của tab. Sai tên đăng nhập/mật khẩu trả 401; tài khoản bị khóa trả 403 và không dùng được token cũ để gọi API bảo vệ. Cập nhật hồ sơ cá nhân chỉ cho sửa họ tên, email và số điện thoại.

Danh sách tài khoản của ADMIN lọc `role`, `status`, `hotelId` theo **AND**; MANAGER chỉ quản lý STAFF trong khách sạn của mình. API hồ sơ/danh sách không trả mật khẩu hoặc password hash.

Đọc đánh giá là công khai; viết đánh giá cần đăng nhập và chỉ tác giả được sửa đánh giá của mình. Điểm đánh giá từ 1 đến 5 sao. Hiện chưa bắt buộc có booking hoặc bằng chứng đã lưu trú trước khi đánh giá.

## Các trang giao diện

Các link dưới đây dùng URL local khi chạy `npm.cmd run dev`. Với Docker, thay `http://127.0.0.1:5173` bằng `http://localhost:8080` (hoặc cổng `APP_PORT`). Các trang cá nhân/quản lý yêu cầu đăng nhập đúng vai trò; thay `:hotelId` bằng UUID khách sạn thực tế khi mở trang chi tiết.

| Trang | URL giao diện local | Nội dung |
| --- | --- | --- |
| Trang chủ | [http://127.0.0.1:5173/](http://127.0.0.1:5173/) | Khám phá khách sạn |
| Đăng ký | [http://127.0.0.1:5173/dang-ky](http://127.0.0.1:5173/dang-ky) | Đăng ký CUSTOMER |
| Đăng nhập | [http://127.0.0.1:5173/dang-nhap](http://127.0.0.1:5173/dang-nhap) | Đăng nhập |
| Chi tiết khách sạn | `http://127.0.0.1:5173/khach-san/:hotelId` | Loại phòng và đánh giá của khách sạn |
| Đặt phòng | [http://127.0.0.1:5173/dat-phong](http://127.0.0.1:5173/dat-phong) | Tìm khách sạn, tra phòng trống và đặt phòng |
| Lịch sử đặt phòng | [http://127.0.0.1:5173/lich-su-dat-phong](http://127.0.0.1:5173/lich-su-dat-phong) | Booking cá nhân và hủy đơn |
| Đánh giá của tôi | [http://127.0.0.1:5173/danh-gia-cua-toi](http://127.0.0.1:5173/danh-gia-cua-toi) | Đánh giá cá nhân |
| Tài khoản | [http://127.0.0.1:5173/tai-khoan](http://127.0.0.1:5173/tai-khoan) | Xem/sửa hồ sơ cá nhân |
| Booking nhân viên | [http://127.0.0.1:5173/nhan-vien/booking](http://127.0.0.1:5173/nhan-vien/booking) | STAFF xử lý booking |
| Phòng nhân viên | [http://127.0.0.1:5173/nhan-vien/phong](http://127.0.0.1:5173/nhan-vien/phong) | STAFF cập nhật phòng |
| Khách sạn quản lý | [http://127.0.0.1:5173/quan-ly/khach-san](http://127.0.0.1:5173/quan-ly/khach-san) | MANAGER quản lý khách sạn |
| Phòng quản lý | [http://127.0.0.1:5173/quan-ly/phong](http://127.0.0.1:5173/quan-ly/phong) | MANAGER quản lý loại phòng/phòng |
| Nhân viên khách sạn | [http://127.0.0.1:5173/quan-ly/nhan-vien](http://127.0.0.1:5173/quan-ly/nhan-vien) | MANAGER quản lý STAFF |
| Thống kê quản lý | [http://127.0.0.1:5173/quan-ly/thong-ke](http://127.0.0.1:5173/quan-ly/thong-ke) | MANAGER xem thống kê booking |
| Quản trị khách sạn | [http://127.0.0.1:5173/quan-tri/khach-san](http://127.0.0.1:5173/quan-tri/khach-san) | ADMIN tìm và tạo khách sạn |
| Chi tiết quản trị khách sạn | `http://127.0.0.1:5173/quan-tri/khach-san/:hotelId` | ADMIN sửa khách sạn, tạo MANAGER |
| Thống kê quản trị khách sạn | `http://127.0.0.1:5173/quan-tri/khach-san/:hotelId/thong-ke` | ADMIN xem thống kê khách sạn được chọn |
| Quản trị người dùng | [http://127.0.0.1:5173/quan-tri/nguoi-dung](http://127.0.0.1:5173/quan-tri/nguoi-dung) | ADMIN lọc và bật/tắt tài khoản |

## API chính

Các endpoint dưới đây dùng trực tiếp với backend. Với API yêu cầu đăng nhập, gửi header `Authorization: Bearer <accessToken>`. ID tài nguyên là UUID.

| Method | Endpoint | Nội dung / quyền |
| --- | --- | --- |
| POST | `/users/register`, `/auth/login` | Đăng ký CUSTOMER, đăng nhập |
| GET / PATCH | `/users/me` | Xem/sửa hồ sơ cá nhân |
| GET | `/users` | ADMIN lọc và phân trang tài khoản |
| PATCH | `/users/:userId/status` | ADMIN bật/tắt tài khoản |
| GET / POST | `/users/staff` | MANAGER xem/tạo STAFF |
| PATCH | `/users/staff/:userId/status` | MANAGER bật/tắt STAFF của khách sạn |
| GET | `/hotels`, `/hotels/filter` | Public; danh sách/tìm khách sạn |
| POST | `/hotels` | ADMIN tạo khách sạn |
| GET | `/hotels/:hotelId`, `/hotels/:hotelId/room-types` | Public; chi tiết khách sạn và loại phòng |
| PATCH | `/hotels/:hotelId/status` | ADMIN/MANAGER đúng phạm vi; sửa thông tin, trạng thái, chính sách hủy |
| POST | `/hotels/:hotelId/managers` | ADMIN tạo MANAGER |
| GET | `/room-types`, `/room-types/:roomTypeId`, `/rooms` | Public; xem loại phòng và phòng |
| POST / PATCH | `/room-types` / `/room-types/:roomTypeId` | MANAGER tạo/sửa loại phòng |
| POST | `/room-types/:roomTypeId/rooms` | MANAGER thêm một/nhiều phòng bằng mảng `{ name }` |
| PATCH | `/rooms/:roomId/status` | STAFF/MANAGER đúng phạm vi; sửa tên/trạng thái phòng |
| GET | `/bookings/room-types/:roomTypeId/availability` | Public; tra phòng trống theo `startTime`, `endTime` |
| POST | `/bookings` | Tài khoản đang hoạt động; đặt phòng cá nhân |
| GET | `/bookings/me` | Booking cá nhân |
| GET | `/bookings/hotel` | STAFF; lọc booking khách sạn theo `page`, `status`, `start`, `end` |
| PATCH | `/bookings/:id/status` | STAFF; duyệt ACCEPT hoặc từ chối CANCEL đơn PENDING |
| GET | `/bookings/:id/cancellation-quote` | Chủ đơn; xem phí hủy dự kiến |
| PATCH | `/bookings/:id/cancel` | Chủ đơn; hủy với `expectedCancellationFee` |
| GET | `/reports/bookings` | ADMIN/MANAGER; thống kê chỉ xem, ADMIN cần `hotelId` |
| GET / POST | `/reviews/hotel/:hotelId` | Public đọc / người đăng nhập viết đánh giá |
| GET | `/reviews/me` | Đánh giá cá nhân |
| PATCH | `/reviews/:reviewId` | Tác giả sửa đánh giá |

## Các lệnh thường dùng và kiểm thử

Các lệnh chạy từ thư mục gốc; xem `package.json` tại gốc, backend và frontend để biết script đầy đủ.

| Lệnh | Công dụng |
| --- | --- |
| `npm.cmd run dev` | Chạy cả backend và frontend |
| `npm.cmd run dev:backend` | Chạy riêng backend có theo dõi thay đổi |
| `npm.cmd run dev:frontend` | Chạy riêng Vite |
| `npm.cmd --prefix backend run build` | Biên dịch backend vào `backend/dist` |
| `npm.cmd --prefix backend run start:prod` | Chạy backend đã build, cần database và biến môi trường |
| `npm.cmd --prefix frontend run build` | Kiểm tra TypeScript và build vào `frontend/dist` |
| `npm.cmd --prefix frontend run preview` | Xem thử frontend đã build, cần backend cho các chức năng dữ liệu |
| `npm.cmd --prefix frontend run lint` | Kiểm tra ESLint frontend |
| `npm.cmd --prefix frontend run typecheck` | Kiểm tra TypeScript frontend |
| `npm.cmd --prefix frontend test` | Chạy Playwright |
| `npm.cmd --prefix frontend test -- tests/staff.spec.ts tests/reports.spec.ts` | Kiểm tra booking STAFF và thống kê, gồm nút Hôm nay |
| `npm.cmd --prefix backend test -- --runInBand` | Chạy Jest tuần tự |
| `npm.cmd --prefix backend run test:auth` | Kiểm thử HTTP, xác thực, phân quyền và API nghiệp vụ |
| `npm.cmd --prefix backend run test:cov -- --runInBand` | Chạy Jest và xuất coverage |
| `npm.cmd --prefix backend run lint` | ESLint backend; script có tự sửa mã |
| `npm.cmd --prefix backend run format` | Định dạng backend bằng Prettier |

Playwright dùng Edge trên Windows. Trên hệ điều hành khác, cài Chromium nếu chưa có:

```powershell
npm.cmd --prefix frontend exec -- playwright install chromium
```

Playwright dùng API mô phỏng; `test:auth` dùng JWT thật và repository mô phỏng, không kết nối PostgreSQL. Các test này kiểm tra hành vi và phân quyền nhưng không thay thế nghiệm thu các thao tác ghi trên database thật. Đăng ký, đăng nhập và xem/sửa hồ sơ đã được người dùng xác nhận bằng Postman; các luồng ghi nghiệp vụ khác còn cần nghiệm thu thực tế.

## Chạy bằng Docker

### Build và khởi động

Cần Docker Desktop ở chế độ **Linux containers** hoặc Docker Engine, cùng Docker Compose **2.24.4+**. Chạy từ thư mục gốc, không cần cài Node.js/PostgreSQL trên máy cho chế độ này.

```powershell
if (-not (Test-Path .env.docker)) {
    Copy-Item .env.docker.example .env.docker
}
```

Điền `DB_PASSWORD` và `JWT_SECRET` trong `.env.docker`; JWT ít nhất 32 ký tự. `APP_PORT` mặc định là `8080`. Sau đó:

```powershell
docker compose --env-file .env.docker up --detach --build --wait --wait-timeout 180
```

Mở **http://localhost:8080** hoặc cổng đã đặt trong `APP_PORT`. PostgreSQL dùng volume `postgres_data`, độc lập với database local trong `backend/.env`.

Thứ tự khởi động: PostgreSQL đạt healthcheck → service `migrate` hoàn tất → backend đạt healthcheck → frontend. Migration lỗi sẽ ngăn backend chạy. Nginx phục vụ React và chuyển `/api/*` sang backend; backend/PostgreSQL không công bố cổng ra máy host.

### Seed dữ liệu trong Docker

Database mới chỉ có schema sau bước migration. Muốn có dữ liệu và tài khoản demo, chạy riêng:

```powershell
docker compose --env-file .env.docker --profile demo run --rm seed
```

`SEED_USER_PASSWORD` lấy từ `.env.docker` và chỉ áp dụng cho tài khoản mới. Service seed dùng profile `demo`, không tự chạy khi khởi động ứng dụng thông thường. Dữ liệu demo chỉ dành cho môi trường phát triển.

### Xem trạng thái, log và dừng

```powershell
docker compose --env-file .env.docker ps --all
docker compose --env-file .env.docker logs --tail 100 backend migrate
docker compose --env-file .env.docker down
```

`down` giữ volume database. Đổi `DB_PASSWORD` trong `.env.docker` không tự đổi mật khẩu PostgreSQL đã được khởi tạo trong volume.

## Docker delivery qua GitHub Actions

Workflow [Docker delivery](.github/workflows/docker-delivery.yml) chạy khi mở/cập nhật PR, push vào `main`/`master`, push tag `v*` hoặc chạy thủ công từ Actions.

- Job `verify` build/chạy stack trên database CI mới, kiểm tra healthcheck, schema đã migrate, frontend, route SPA và API proxy.
- PR chỉ chạy xác minh. Với các sự kiện khác, khi xác minh đạt, job `publish` xuất hai image Linux amd64 lên GHCR bằng `GITHUB_TOKEN` có quyền `packages: write`.
- Image có tag `sha-<full-commit-sha>`, tên nhánh hoặc tag Git; `latest` chỉ cập nhật từ nhánh mặc định. Workflow không tự SSH hay triển khai lên server.

Để chạy image đã xuất bản trên server, chép `compose.yaml`, `compose.delivery.yaml` và `.env.docker.example` lên server; tạo `.env.docker`, điền thông tin database/JWT và bật các biến:

```dotenv
BACKEND_IMAGE=ghcr.io/youngboiseetinh-2602/app_booking-backend
FRONTEND_IMAGE=ghcr.io/youngboiseetinh-2602/app_booking-frontend
IMAGE_TAG=sha-REPLACE_WITH_FULL_COMMIT_SHA
```

Chọn cùng một tag đã được xuất bản cho cả hai image. Nếu package private, đăng nhập GHCR bằng tài khoản/token có quyền đọc package. Chạy:

```powershell
docker compose --env-file .env.docker -f compose.yaml -f compose.delivery.yaml pull
docker compose --env-file .env.docker -f compose.yaml -f compose.delivery.yaml up --detach --wait --wait-timeout 180
```

Server không cần mã nguồn hoặc npm. Khi nâng phiên bản, đổi `IMAGE_TAG` rồi chạy lại hai lệnh; service migration áp dụng schema trước khi backend khởi động. Cấu hình cung cấp HTTP; dùng reverse proxy TLS phía trước `APP_PORT` nếu cần domain/HTTPS.

## Xử lý lỗi thường gặp

| Hiện tượng | Cách kiểm tra |
| --- | --- |
| PowerShell chặn `npm.ps1` | Dùng `npm.cmd` như các ví dụ. |
| Không tìm thấy `package.json` | Mở terminal tại gốc dự án hoặc đúng thư mục khi chạy riêng. |
| Không mở được URL giao diện | Kiểm tra terminal vẫn chạy và dùng đúng chế độ: dev `5173`, preview `4173`, Docker `APP_PORT`. |
| Vite báo cổng 5173 đang được dùng | Kiểm tra server đang chạy; cấu hình `strictPort` không tự chuyển cổng. |
| Frontend mở được nhưng API lỗi | Kiểm tra backend, PostgreSQL và `BACKEND_URL`; khởi động lại Vite sau khi đổi `.env.local`. |
| Backend không kết nối database | Kiểm tra PostgreSQL, tên database, host/port và tài khoản trong `backend/.env`. |
| Báo thiếu bảng hoặc cột | Chạy `migration:show` và `migration:run` trên đúng database. |
| Đổi mật khẩu seed nhưng đăng nhập vẫn dùng mật khẩu cũ | Seed giữ tài khoản đã có; biến seed chỉ áp dụng khi tạo mới. |
| STAFF không thấy booking mới tạo | Chọn đúng khách sạn; tài khoản demo STAFF chỉ phụ trách The Aurora Hotel. Hôm nay lọc theo ngày tạo đơn. |
| Docker chưa lên giao diện | Xem `ps --all` và log `backend migrate`; kiểm tra migration, healthcheck, `DB_PASSWORD`, `JWT_SECRET`. |

## Phạm vi phiên bản v1

Đã có giao diện và API cho tài khoản, khách sạn, loại phòng/phòng, đặt phòng theo giờ, duyệt/từ chối/hủy, tự hết hạn, đánh giá và thống kê số lượng booking theo khách sạn. Giao diện hỗ trợ desktop, tablet, điện thoại và thao tác bàn phím.

Chưa triển khai: thanh toán/hoàn tiền, báo cáo doanh thu, tải ảnh khách sạn, refresh token, Swagger, API xóa tài khoản/đổi vai trò/chuyển khách sạn cho tài khoản hiện có và lọc giá khách sạn min/max.

Frontend tĩnh cần fallback về `index.html` cho route SPA và reverse proxy `/api`. Vite proxy chỉ phục vụ dev/preview; nếu frontend gọi backend khác origin, cần cấu hình CORS tương ứng ở backend.

Tài liệu chi tiết: [Frontend](frontend/README.md), [Backend](backend/README.md), [Thiết kế giao diện](frontend/docs/DESIGN.md), [Kế hoạch frontend](frontend/ROADMAP.md).
