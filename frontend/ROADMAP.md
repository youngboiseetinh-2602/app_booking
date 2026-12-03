# Kế hoạch hoàn thành frontend trong 3 ngày

Cập nhật ngày 30/11/2026 theo yêu cầu hoàn thành trong 3 ngày. Kế hoạch này thay thế ước lượng 16 ngày trước đó. Ưu tiên các luồng nghiệp vụ cốt lõi chạy với backend hiện có.

Phạm vi xuyên suốt: **nền tảng nhiều khách sạn, web responsive**. CUSTOMER dùng một tài khoản chung, tìm/chọn khách sạn rồi chọn phòng thuộc khách sạn đó. STAFF/MANAGER gắn với khách sạn được phân công; ADMIN quản lý hệ thống nhiều khách sạn. Mỗi luồng phải dùng được trên điện thoại, tablet và desktop.

## Ngày 1 — 30/11: Đăng ký, đăng nhập và màn hình chính

Đã triển khai trong mã nguồn:

- React + TypeScript strict + Vite, ESLint, Playwright và proxy `/api` về backend.
- `/dang-ky`: họ tên, tên đăng nhập, email, điện thoại tùy chọn, mật khẩu và nhập lại mật khẩu; kiểm tra trường, xử lý lỗi trùng tài khoản, ngăn gửi lặp; thành công chuyển sang đăng nhập.
- `/dang-nhap`: đăng nhập, lấy hồ sơ qua `/users/me`, hiện/ẩn mật khẩu, giữ dữ liệu khi API lỗi.
- Token trong `sessionStorage` của tab; khôi phục hồ sơ khi tải lại trang; xử lý hết hạn/401 và đăng xuất. Không lưu mật khẩu; chưa có refresh token.
- `/`: tìm khách sạn theo tên/thành phố/địa chỉ, gợi ý thành phố, phân trang và liên kết tới trang chi tiết. Dữ liệu lấy từ API, không chèn khách sạn, giá hoặc đánh giá giả.
- Loading, empty, error, retry; điều hướng bàn phím và responsive ở 375/768/1440 px.
- Bổ sung theo phản hồi: sidebar sau đăng nhập, cố định bên trái trên desktop, menu trượt trên điện thoại/tablet; các mục Khám phá, Tìm khách sạn, Thông tin tài khoản, Đăng xuất. Đã có trang xem/sửa hồ sơ `/tai-khoan` nối `PATCH /users/me`, cập nhật họ tên/email/điện thoại, đồng bộ tên trên header sau khi lưu. Kiểm tra trước/sau đăng nhập ở 320/375/768/1440 px.
- Theo yêu cầu mới, mục Tìm khách sạn đã đổi thành **Đặt phòng** với trang riêng `/dat-phong`. Header có tìm kiếm sticky trên mọi trang. Đã triển khai chọn khách sạn/loại phòng/thời gian/số khách, tra phòng trống và gửi `POST /bookings`; quay lại đúng khách sạn sau đăng nhập, tạm tính theo giờ và phản hồi chờ duyệt.
- Đã bổ sung tìm kiếm động khi gõ với debounce 300 ms, gợi ý khách sạn, điều hướng bàn phím, lọc trực tiếp catalog và giữ focus. Trang hồ sơ/đăng nhập chỉ gợi ý cho tới khi người dùng chọn hoặc gửi tìm kiếm. Đã kiểm tra API tìm kiếm thật với từ khóa Đà Nẵng.
- Đã tách đúng hai phần theo yêu cầu: thanh tìm kiếm nhanh trên header và form tìm kiếm riêng trong catalog Đặt phòng, với các field `name`, `city`, `address` từ `HotelFilterDto`; dùng API lọc hiện có, có tìm tự động/Tìm kiếm/Xóa bộ lọc và giữ tiêu chí khi phân trang.
- Đã thêm trang `/khach-san/:hotelId`, nối `getHotelDetail` của backend; bấm thẻ khách sạn hoặc gợi ý để xem mô tả/liên hệ/trạng thái và các loại phòng có phân trang, rồi chuyển đúng khách sạn sang form đặt phòng. Header tìm kiếm và sidebar dùng chung vẫn hoạt động.

Mốc nghiệm thu: lint, typecheck, test và build đạt; chạy thử đăng ký → đăng nhập → trang chính → tìm khách sạn → đăng xuất với backend/database thật. Hiện vẫn cần nghiệm thu API thật khi backend hoạt động; kết quả kiểm tra ghi trong [README.md](README.md).

## Ngày 2 — 01/12: Luồng khách đặt phòng

| Thời điểm | Phần việc | Tiêu chí nghiệm thu |
| --- | --- | --- |
| Buổi sáng | Chi tiết khách sạn/loại phòng; giờ đến, giờ đi, số khách; kiểm tra phòng trống; tạo booking | Chọn `roomId` thật; kiểm tra thời gian/sức chứa; xử lý hết phòng và xung đột lịch; không gửi lặp |
| Buổi chiều | Lịch sử và hủy booking; xem/sửa hồ sơ; xem/tạo/sửa đánh giá theo backend | Làm mới dữ liệu sau thao tác; trạng thái/phí hủy theo API; xử lý lỗi, quyền sở hữu và điều kiện đánh giá |

Mốc nghiệm thu: CUSTOMER hoàn tất luồng tìm khách sạn → chọn phòng → đặt → xem lịch sử → hủy với API thật. Giá và phí theo kết quả backend.

Nghiệm thu nhiều khách sạn: chuyển khách sạn phải xóa lựa chọn phòng và kết quả availability cũ; lịch sử hiển thị rõ khách sạn của từng booking. Không lẫn phòng, chính sách hoặc đánh giá giữa hai khách sạn.

## Ngày 3 — 02/12: Quản trị cốt lõi và bàn giao

| Thời điểm | Phần việc | Tiêu chí nghiệm thu |
| --- | --- | --- |
| Buổi sáng | STAFF: xem/duyệt/từ chối booking; MANAGER: loại phòng/phòng, cập nhật khách sạn, tạo STAFF; ADMIN: tạo khách sạn, tạo MANAGER, cập nhật khách sạn theo API có sẵn | Điều hướng theo vai trò; đúng phạm vi `hotelId`; xử lý 401/403; thông báo và tải lại dữ liệu |
| Buổi chiều | Kiểm tra đủ bốn vai trò; sửa lỗi chính; rà soát responsive, bàn phím và form; chạy kiểm tra và hoàn thiện hướng dẫn | Lint, typecheck, test, build đạt; các luồng chính chạy với backend thật; ghi rõ phần còn thiếu |

Mốc bàn giao: frontend chạy local cùng backend, có hướng dẫn và bằng chứng kiểm tra. Nếu phát sinh thời gian sửa backend, ưu tiên CUSTOMER và STAFF trước, sau đó MANAGER/ADMIN; cập nhật phần chưa đạt thay vì đánh dấu hoàn thành toàn bộ.

Nghiệm thu quản trị: ADMIN chọn đúng khách sạn trước thao tác; STAFF/MANAGER thấy rõ khách sạn phụ trách và không thao tác khách sạn khác. Kiểm chứng cả phản hồi từ backend khi thử đổi ID, không chỉ dựa vào ẩn nút trên frontend. Form, bảng/danh sách và điều hướng quản trị phải dùng được trên màn hình nhỏ.

## Điều kiện giữ tiến độ

- Backend và PostgreSQL hoạt động; có tài khoản kiểm thử cho `CUSTOMER`, `STAFF`, `MANAGER`, `ADMIN` với `hotelId` phù hợp. Không tự chạy migration/seed trên dữ liệu đang dùng để kiểm tra frontend.
- Mã nguồn backend trong working tree là cơ sở đối chiếu contract; nhiều API hiện có chưa phản ánh trong README gốc. Xác minh DTO, thông báo lỗi, nghiệp vụ và quyền qua service/policy.
- Vite local dùng proxy; bản build khi triển khai cần reverse proxy `/api` hoặc API origin có CORS tương ứng.
- Báo cáo doanh thu, thanh toán, tải ảnh và hosting nằm ngoài kế hoạch 3 ngày này. Quản lý tài khoản đã bổ sung danh sách ADMIN và đổi trạng thái ADMIN/MANAGER theo yêu cầu; các nghiệp vụ hồ sơ, quyền và xóa tài khoản chưa có giao diện. Đã bổ sung `GET /reports/bookings` và màn hình thống kê booking chỉ xem cho MANAGER theo khách sạn phụ trách, ADMIN theo khách sạn được chọn; tổng hợp trạng thái, lọc ngày tạo và phân trang chi tiết. STAFF tiếp tục thực hiện duyệt/từ chối booking.

## Theo dõi trạng thái

| Mốc | Trạng thái hiện tại |
| --- | --- |
| Bộ 8 tài liệu từ ZIP, gồm 5 skill | Đã nhập; README được bổ sung hướng dẫn ứng dụng |
| Ngày 1 — Đăng ký, đăng nhập, trang chính | Đã triển khai; chờ nghiệm thu API/database thật |
| Ngày 2 — Booking, hồ sơ, đánh giá | Đã có chi tiết khách sạn/loại phòng, xem/sửa hồ sơ, tạo booking, lịch sử/chi tiết và hủy booking cá nhân; đã có xem/viết đánh giá khách sạn, xem/sửa đánh giá cá nhân; chờ nghiệm thu các luồng ghi với database thật |
| Ngày 3 — Quản trị và bàn giao | Đã có STAFF, MANAGER và ADMIN: ADMIN tìm/tạo/sửa khách sạn, tạo MANAGER theo khách sạn, lọc tài khoản theo role/status/hotelId và bật/tắt tài khoản; MANAGER quản lý khách sạn/loại phòng/phòng và STAFF; chờ nghiệm thu thao tác với database thật |

Test dùng API mô phỏng và build thành công không thay thế nghiệm thu backend thật. Sau mỗi ngày cập nhật trạng thái, kiểm tra thực sự đã chạy và các phụ thuộc còn chờ.
