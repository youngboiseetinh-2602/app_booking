# Frontend — Lá Stay

Giao diện React + TypeScript + Vite của ứng dụng đặt phòng theo giờ Lá Stay. Dự án sử dụng router, CSS và các thành phần dùng chung có sẵn trong mã nguồn; hỗ trợ desktop, tablet, điện thoại và bàn phím.

Hướng dẫn cài toàn bộ ứng dụng, database, seed, tài khoản demo và nghiệp vụ nằm trong [README chính](../README.md).

## Chạy frontend

Từ **thư mục gốc**, chạy cả backend/frontend:

```powershell
npm.cmd run dev
```

Hoặc từ **thư mục `frontend`**, cài và chạy riêng:

```powershell
npm.cmd ci
npm.cmd run dev
```

Mở **http://127.0.0.1:5173**. Các chức năng dữ liệu cần backend đang chạy và database đã migrate; giao diện báo lỗi/thử lại nếu API không khả dụng.

## Cấu hình API

Frontend gọi `/api/*`; Vite chuyển tiếp đến `http://127.0.0.1:3000` và bỏ tiền tố `/api`. Backend trực tiếp không có tiền tố này.

Nếu cần đổi địa chỉ backend, tạo `frontend/.env.local` từ [.env.example](.env.example), đặt `BACKEND_URL` rồi khởi động lại Vite. `BACKEND_URL` chỉ phục vụ proxy dev/preview. `VITE_API_BASE_URL` là địa chỉ API công khai khi build cho backend riêng; backend phải cho phép origin frontend qua CORS. Không đặt secret trong biến `VITE_*`.

## Các chức năng

| Khu vực | Chức năng |
| --- | --- |
| Công khai | Khám phá/tìm khách sạn, xem chi tiết loại phòng và giá theo giờ, đọc đánh giá, tra phòng trống. |
| Tài khoản | Đăng ký CUSTOMER, đăng nhập/đăng xuất, xem/sửa hồ sơ. Phiên lưu trong `sessionStorage`, xử lý hết hạn/401. |
| Booking cá nhân | Chọn khách sạn, loại phòng, thời gian và số khách; chọn phòng trống, gửi yêu cầu, xem lịch sử, lấy báo giá hủy và xác nhận hủy. Cả bốn vai trò đều sử dụng được. |
| Đánh giá | Viết đánh giá khách sạn, xem/sửa đánh giá cá nhân. |
| STAFF | Xem/lọc booking khách sạn, duyệt/từ chối có xác nhận; cập nhật tên/trạng thái phòng. |
| MANAGER | Sửa thông tin/chính sách khách sạn, tạo/sửa loại phòng, thêm một/nhiều phòng, tạo/bật/tắt STAFF, xem thống kê. |
| ADMIN | Tạo/sửa khách sạn, tạo MANAGER, lọc/bật/tắt tài khoản và xem thống kê của khách sạn được chọn. |

Các route và quyền cụ thể xem [bảng trang giao diện](../README.md#các-trang-giao-diện) và [phân quyền](../README.md#chức-năng-và-phân-quyền).

### Tìm kiếm khách sạn

Header có tìm kiếm và gợi ý khách sạn; trang `/dat-phong` có form riêng gồm `name`, `city`, `address`, tương ứng `HotelFilterDto`. Tự cập nhật sau 300 ms; backend kết hợp các trường theo OR. Đổi tiêu chí về trang 1; phân trang giữ bộ lọc. Hiện chưa hỗ trợ `minPrice`/`maxPrice`.

### Booking STAFF và thống kê

`BookingFilterForm` dùng chung cho `/nhan-vien/booking`, `/quan-ly/thong-ke` và `/quan-tri/khach-san/:hotelId/thong-ke`.

- Lọc theo trạng thái và ngày tạo đơn `createdAt`; gồm mốc bắt đầu, không gồm mốc kết thúc. Chọn ngày bằng lịch và nhập giờ riêng theo định dạng 24 giờ `HH:mm` (00:00–23:59), gửi API dưới dạng ISO UTC theo múi giờ thiết bị. Chọn ngày mới mặc định giờ 00:00.
- **Hôm nay** tự điền 00:00 hôm nay → 00:00 ngày mai và áp dụng ngay, giữ trạng thái đang chọn, xóa lỗi ngày cũ và về trang 1. Khoảng ngày tính theo lịch của thiết bị, kể cả khi đổi tháng/năm hoặc chuyển giờ mùa hè.
- Áp dụng/xóa và phân trang cập nhật URL; tải lại/Back khôi phục bộ lọc.
- MANAGER/ADMIN chỉ xem thống kê; STAFF duyệt/từ chối trong trang công việc riêng. Số tổng hợp áp dụng toàn khoảng ngày và không phụ thuộc trạng thái/trang của danh sách chi tiết.

Các thao tác ghi có tải, lỗi, xác nhận phù hợp và chống gửi lặp. Khi mất phản hồi, giao diện không tự gửi lại yêu cầu ghi; dữ liệu được tải lại khi cần đối chiếu với backend.

## Lệnh phát triển và kiểm tra

Các lệnh sau chạy trong **thư mục `frontend`**:

| Lệnh | Công dụng |
| --- | --- |
| `npm.cmd run dev` | Vite tại cổng 5173 |
| `npm.cmd run lint` | Kiểm tra ESLint |
| `npm.cmd run typecheck` | Kiểm tra TypeScript |
| `npm.cmd test` | Chạy toàn bộ Playwright |
| `npm.cmd test -- tests/staff.spec.ts tests/reports.spec.ts` | Kiểm thử STAFF và thống kê, gồm nút Hôm nay |
| `npm.cmd run build` | Kiểm tra TypeScript và build vào `dist/` |
| `npm.cmd run preview` | Xem build tại cổng 4173 |

Playwright dùng Edge đã cài trên Windows; các hệ điều hành khác dùng Chromium, có thể cài bằng `npx playwright install chromium` trong thư mục này. Test tái sử dụng dev server ở cổng 5173 hoặc tự khởi động server khi chưa có.

Test giao diện sử dụng API mô phỏng để kiểm tra luồng, phân quyền, dữ liệu lỗi, phân trang và các kích thước màn hình. Chúng không xác nhận thao tác ghi trên PostgreSQL thật. Các test nút Hôm nay kiểm tra cả giờ địa phương khác UTC, chuyển năm, chuyển giờ mùa hè, giữ trạng thái và đặt lại phân trang.

## Build và triển khai

`npm.cmd run build` tạo `dist/`. Muốn mở **http://127.0.0.1:4173**, cần chạy `npm.cmd run preview` sau khi build; chỉ chạy dev sẽ không mở cổng này.

Hosting tĩnh cần fallback về `index.html` cho route SPA và reverse proxy `/api`, hoặc build với `VITE_API_BASE_URL` và cấu hình CORS tương ứng. Bản build không chứa Vite proxy. Docker dùng Nginx để phục vụ frontend và proxy API; xem [hướng dẫn Docker](../README.md#chạy-bằng-docker).

## Tài liệu và tài nguyên

- [Quy ước frontend](AGENTS.md).
- [Thiết kế giao diện](docs/DESIGN.md).
- [Kế hoạch frontend](ROADMAP.md).
- Ảnh phòng minh họa lưu ở `public/images/stay.jpg`, nguồn [Unsplash](https://images.unsplash.com/photo-1611892440504-42a792e24d32); không đại diện ảnh thật của từng khách sạn trong database.
