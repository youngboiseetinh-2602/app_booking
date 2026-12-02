# Frontend Hotel Booking — Lá Stay

React + TypeScript + Vite. Hiện có trang chính `/`, chi tiết khách sạn và đánh giá `/khach-san/:hotelId`, đặt phòng `/dat-phong`, lịch sử đặt phòng `/lich-su-dat-phong`, đánh giá cá nhân `/danh-gia-cua-toi`, đăng nhập `/dang-nhap`, đăng ký `/dang-ky` và xem/chỉnh sửa thông tin tài khoản `/tai-khoan`.

Đây là nền tảng **nhiều khách sạn**, dùng chung tài khoản CUSTOMER. Trang chính khám phá các khách sạn; trang đặt phòng tìm và chọn khách sạn theo `id` riêng. Web responsive: điện thoại một cột, tablet hai cột, desktop ba cột. Đã có khu vực STAFF tại `/nhan-vien/booking` và `/nhan-vien/phong`, giới hạn theo khách sạn được phân công. Giao diện MANAGER/ADMIN tiếp tục theo kế hoạch ngày 3.

## Chạy local

Để chạy cả backend và frontend từ thư mục gốc dự án, dùng `npm.cmd run dev`. Lần cài mới, chạy `npm.cmd ci` rồi `npm.cmd run install:all` ở thư mục gốc trước. Nhấn `Ctrl+C` dừng cả hai.

Yêu cầu Node.js 22.12+ hoặc 24.x và npm. Chạy backend theo README ở gốc; địa chỉ mặc định `http://127.0.0.1:3000`.

Từ thư mục `frontend`:

```powershell
npm.cmd ci
npm.cmd run dev
```

Mở `http://127.0.0.1:5173`. Vite chuyển `/api/*` đến backend và bỏ tiền tố `/api`. Backend chưa chạy thì giao diện báo lỗi và cho thử lại, không thay bằng dữ liệu giả.

Nếu backend ở địa chỉ khác, sao chép `.env.example` thành `.env.local`, sửa `BACKEND_URL` rồi khởi động lại Vite. Không điền secret vào `VITE_*` vì các biến này công khai trong trình duyệt. Cấu hình theo [tài liệu Vite proxy](https://vite.dev/config/server-options#server-proxy).

## Chức năng hiện có

- Đăng ký CUSTOMER; kiểm tra trường bắt buộc, độ dài, email và mật khẩu nhập lại. Điện thoại trống không gửi lên API. Không gửi `confirmPassword`, `role` hoặc `status`.
- Đăng nhập, gọi `/users/me`, về trang chính; lưu token và hạn dùng trong `sessionStorage` của tab, không lưu mật khẩu. Reload khôi phục hồ sơ; hết hạn/401 trở về khách; đăng xuất xóa phiên trình duyệt. Backend chưa có API refresh/thu hồi token.
- Tìm khách sạn qua `GET /hotels` và `GET /hotels/filter`; có phân trang, loading/empty/error/retry. Backend kết hợp OR theo tên/thành phố/địa chỉ; tối đa 10 dòng/trang, không tự suy ra tổng số khách sạn.
- Header có thanh tìm kiếm cố định ở đầu mọi trang, kể cả trang tài khoản, đăng nhập, đăng ký và trang không tồn tại. Tìm theo tên/thành phố/địa chỉ chuyển tới `/dat-phong?q=...`. Danh sách hỗ trợ gợi ý thành phố và phân trang.
- Trang `/dat-phong` còn có **form tìm kiếm riêng hiển thị thường trực dưới phần giới thiệu**, gồm đúng ba trường trong `HotelFilterDto`: `name` (Tên khách sạn, tối đa 150 ký tự), `city` (Thành phố, 100), `address` (Địa chỉ, 255). Form tự áp dụng sau 300 ms, có nút Tìm kiếm và Xóa bộ lọc; gọi `GET /hotels/filter` với từng field riêng và page, giữ quy tắc OR hiện có của BE. Phân trang giữ tiêu chí; đổi tiêu chí về trang 1. Thanh tìm kiếm nhanh trên header và form là hai phần riêng. `search=form` chỉ dùng trên URL frontend, không gửi vào API.
- Tìm kiếm động: nhập từ khóa, chờ 300 ms để nhận tối đa 5 gợi ý khách sạn từ API. Mỗi gợi ý có tên, thành phố và địa chỉ; chọn để mở chi tiết đúng khách sạn. Trên danh sách `/dat-phong`, kết quả tự lọc khi gõ, xóa ô nhập trả về tất cả khách sạn. Trang khác chỉ hiện gợi ý cho tới khi chọn hoặc bấm Tìm/Enter. Hỗ trợ ↑/↓, Enter, Escape, bộ gõ IME, không có kết quả, lỗi/thử lại; hủy request cũ và giữ focus khi tự cập nhật URL. Lookup danh sách được dùng lại trong 2 giây để tránh gọi trùng giữa gợi ý và catalog; phòng trống/booking không dùng cache này.
- `/dat-phong`: chọn khách sạn → loại phòng → giờ nhận/trả, số khách → kiểm tra phòng trống → chọn phòng → gửi yêu cầu. Tải khách sạn và loại phòng từ `GET /hotels/:hotelId` và `GET /hotels/:hotelId/room-types`; phòng trống từ `GET /bookings/room-types/:roomTypeId/availability` với `startTime`, `endTime` ISO có múi giờ.
- Gửi `POST /bookings` với Bearer token và đúng bốn trường `roomId`, `guestCount`, `startTime`, `endTime`. Chỉ CUSTOMER được gửi; khách chưa đăng nhập được dẫn qua đăng nhập rồi quay lại khách sạn đã chọn. Đổi khách sạn/loại phòng/thời gian/số khách xóa kết quả phòng cũ; xử lý 409 bằng cách yêu cầu kiểm tra lại. Tạm tính theo số giờ làm tròn lên nhân giá/giờ; backend tính lại khi tạo. Chỉ báo gửi thành công khi API xác nhận, trạng thái chờ khách sạn duyệt; có liên kết xem lịch sử đặt phòng.
- `/lich-su-dat-phong`: cả CUSTOMER/STAFF/MANAGER/ADMIN xem booking của chính mình qua `GET /bookings/me?page=...`; sidebar có mục riêng. Hiển thị khách sạn, phòng/loại phòng, giờ nhận/trả theo thiết bị, số khách, tổng tiền và trạng thái từ backend. Mở chi tiết để xem mã đơn, người đặt, ngày tạo, phí hủy đã ghi nhận và thời điểm hủy/từ chối. Phân trang 10 đơn/trang, không bịa tổng số; chỉ thông báo rỗng cho phản hồi 404 có đúng thông báo nghiệp vụ. Khách chưa đăng nhập có liên kết đăng nhập và quay lại trang lịch sử đã chọn.
- Hủy booking cá nhân qua `PATCH /bookings/:id/cancel` với Bearer token, không gửi userId, phí hoặc trạng thái. Chỉ hiện nút cho PENDING/ACCEPT; dialog xác nhận hiển thị phí dự kiến và cảnh báo trạng thái có thể đổi trước khi xử lý. Giữ nguyên nghiệp vụ backend: PENDING miễn phí, ACCEPT cố định 30%, chưa giới hạn theo giờ nhận phòng. Không áp dụng cấu hình phí riêng của khách sạn vào UI khi backend chưa dùng cấu hình đó. Sau thành công hiển thị phí thực tế từ response và tải lại danh sách; 403/404/409 cũng tải lại để đối chiếu. Lỗi kết nối/kết quả không xác định không tự gửi lại PATCH. Backend bổ sung `hotelId`, `hotelName` vào DTO booking để phân biệt khách sạn; không đổi quyền hay schema. Parser frontend từ chối dữ liệu sai cấu trúc hoặc booking thuộc người khác.
- Bấm vào thẻ khách sạn trên trang chính, danh sách đặt phòng hoặc gợi ý tìm kiếm để mở `/khach-san/:hotelId`. Trang chi tiết gọi `GET /hotels/:hotelId?page=1` → `HotelsController.getHotelDetail` → `HotelsService.getHotelDetail`. Hiển thị mô tả, địa chỉ, điện thoại, trạng thái và `roomTypes` (tên, mô tả, sức chứa, giá/giờ, trạng thái), hỗ trợ phân trang loại phòng theo `?page=...`, tải trực tiếp/reload/Back/Forward và xử lý loading/404/lỗi/thử lại. Kiểm tra khách sạn và loại phòng thuộc đúng `hotelId`. Khách sạn hoạt động có nút **Đặt phòng tại đây** dẫn tới `/dat-phong?hotelId=...`; thanh tìm kiếm chung luôn giữ trên đầu trang.
- Mobile/tablet/desktop và bàn phím. Header hiện tên từ hồ sơ sau đăng nhập. Giao diện quản trị theo vai trò thuộc ngày 3.
- Sau đăng nhập có sidebar: Khám phá, Đặt phòng, Lịch sử đặt phòng, Đánh giá của tôi, Thông tin tài khoản, Đăng xuất. Hiện tên đăng nhập và vai trò từ API. Desktop từ 1100 px cố định sidebar bên trái; màn hình nhỏ hơn dùng nút menu mở ngăn trượt. Chọn mục tự đóng menu; hỗ trợ Escape, focus bàn phím và khôi phục cuộn khi đóng hoặc chuyển sang desktop.
- Trang chi tiết khách sạn có phần **Đánh giá khách sạn**: đọc công khai qua `GET /reviews/hotel/:hotelId?page=...`, hiển thị tên người viết, số sao 1–5 và nội dung. Phân trang riêng bằng `reviewPage` trên URL frontend, giữ tham số trang loại phòng `page`; hai tham số không bị lẫn khi điều hướng. Có loading, empty, lỗi/thử lại và làm mới; chỉ 404 có đúng thông báo không có đánh giá mới được coi là rỗng. Không suy ra điểm trung bình, tổng số bài hoặc nhãn đã lưu trú khi API chưa cung cấp.
- Cả bốn vai trò đã đăng nhập được viết đánh giá theo quyền backend hiện có. Form chọn 1–5 sao bằng radio dùng được bằng bàn phím, nội dung bắt buộc và không toàn khoảng trắng. Gửi `POST /reviews/hotel/:hotelId` với Bearer token và đúng `comment`, `starRate`; không gửi userId/role/hotelId trong body. Thành công mới xóa form và tải lại danh sách. Lỗi giữ bản nháp; kết quả POST không xác định có cảnh báo kiểm tra đánh giá cá nhân để tránh tạo trùng, không tự gửi lại. Khách chưa đăng nhập được dẫn đi đăng nhập và trở lại đúng khách sạn, query và `#danh-gia`; URL trở lại chỉ chấp nhận các trang nội bộ được cho phép.
- `/danh-gia-cua-toi`: đọc `GET /reviews/me?page=...`, phân trang 10 bài/trang và liên kết đúng khách sạn bằng `hotelId`, kể cả các khách sạn trùng tên. Chỉ tại danh sách cá nhân mới có nút **Chỉnh sửa đánh giá**; form điền sẵn, không lưu khi chưa thay đổi, gửi `PATCH /reviews/:reviewId` với `comment`, `starRate`, giữ bản nháp khi 400/403/404 và tải lại sau khi API xác nhận. Hủy chỉnh sửa bỏ bản nháp, trả focus về nút sửa và không gọi API. 401 xóa phiên theo cơ chế dùng chung. Backend vẫn kiểm tra tác giả; không dựa vào tên hiển thị để xác định quyền sửa. DTO đánh giá bổ sung `hotelId`; không đổi schema hay nghiệp vụ. Backend hiện chưa yêu cầu booking hoặc đã lưu trú để viết đánh giá, chưa có API xóa đánh giá.
- Tại `/tai-khoan`, chọn **Chỉnh sửa thông tin** để đổi họ tên, email và số điện thoại, rồi **Lưu thay đổi**. Gửi `PATCH /users/me` với Bearer token và chỉ các trường đã thay đổi (`fullName`, `email`, `phone`). Xóa số điện thoại gửi `phone: null`. Không gửi ID, username, role, status, hotelId hoặc mật khẩu. Hồ sơ/header cập nhật từ response API sau khi lưu; lỗi giữ dữ liệu để sửa và thử lại; **Hủy chỉnh sửa** bỏ bản nháp.

## Khu vực nhân viên STAFF

- Sidebar chỉ hiện **Booking khách sạn** và **Quản lý phòng** cho STAFF có khách sạn được phân công. Hai URL có kiểm tra phiên/vai trò/hotelId ngay cả khi nhập trực tiếp; khách có liên kết đăng nhập và quay lại đúng URL. MANAGER/ADMIN không tự kế thừa quyền STAFF trên hai màn hình này. Tên/địa chỉ/trạng thái khách sạn phụ trách lấy từ hồ sơ và API khách sạn; không chọn khách sạn tùy ý từ URL.
- `/nhan-vien/booking`: gọi `GET /bookings/hotel` với Bearer token, chỉ gửi `page`, `status`, `start`, `end`. Phạm vi khách sạn do backend lấy từ người đăng nhập. Bộ lọc thời gian theo **ngày tạo đơn**, gồm mốc start và không gồm end; nhập theo giờ thiết bị, gửi ISO UTC có múi giờ. Phải có cả hai mốc và end sau start. Phân trang giữ bộ lọc; áp dụng/xóa về trang 1. Tổng số đơn theo `total` từ API, không suy ra doanh thu/thống kê khác. Có loading/empty/lỗi/thử lại và làm mới.
- Danh sách booking có tên khách, phòng/loại phòng, nhận/trả, số khách, giá, trạng thái và phần chi tiết mở rộng. Chỉ PENDING có nút **Duyệt yêu cầu** / **Từ chối yêu cầu**; dialog xác nhận đặt focus ở Quay lại, hỗ trợ Escape và khóa gửi lặp khi đang xử lý. Gửi `PATCH /bookings/:id/status` với đúng `{ status: 'ACCEPT' | 'CANCEL' }`; STAFF từ chối đơn chờ duyệt không thu phí hủy. Thành công hoặc 403/404/409 đều tải lại dữ liệu. Lỗi kết nối/kết quả chưa xác định không tự gửi lại PATCH. Backend vẫn kiểm tra trạng thái, vai trò và đúng khách sạn trong transaction.
- `/nhan-vien/phong`: lấy loại phòng từ `GET /hotels/:hotelId/room-types`, rồi phòng từ `GET /room-types/:roomTypeId?page=...`. Chỉ nhận loại phòng thuộc khách sạn phụ trách, phòng phải đúng roomTypeId; đổi loại phòng bỏ dữ liệu/bản nháp cũ và về trang 1. Bao gồm loại phòng tạm ngưng; có cảnh báo việc mở phòng không tự kích hoạt loại phòng. Phân trang 10 phòng/trang, không bịa tổng số; hỗ trợ URL/reload/Back.
- Form cập nhật tên/trạng thái phòng gửi `PATCH /rooms/:roomId/status` với Bearer token và chỉ trường đã thay đổi. Tên bắt buộc, tối đa 50 ký tự; trạng thái chỉ ACTIVE/INACTIVE. Đổi trạng thái cần xác nhận; tạm ngưng không tự hủy booking đã có và trạng thái hoạt động không có nghĩa phòng trống. Không gửi hotelId, roomTypeId hoặc vai trò. Lưu thành công tải lại; lỗi giữ bản nháp; hủy chỉnh sửa bỏ bản nháp, trả focus, không gọi API. Có xử lý lỗi trùng tên/không có quyền/không còn phòng và hết phiên 401.
- Tái sử dụng parser booking cho dữ liệu cá nhân và khách sạn, giữ kiểm tra chủ sở hữu ở lịch sử cá nhân. Parser STAFF từ chối dữ liệu sai cấu trúc, booking/loại phòng/phòng lẫn khách sạn hoặc roomType. Phần này không thay đổi API, policy, entity hoặc migration của backend.

## Kiểm tra

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run preview
```

Playwright dùng Edge đã cài trên Windows. Ở môi trường khác, chạy `npx playwright install chromium` trước. Test tự khởi động và dừng dev server riêng khi chưa có server ở cổng 5173.

Test dùng API mô phỏng theo DTO; dữ liệu test chỉ ở `tests/`. Bao gồm đăng ký, xác nhận mật khẩu, trùng tài khoản, đăng nhập sai/đúng, hồ sơ, giữ phiên, hết hạn, đăng xuất, tìm kiếm, phản hồi cũ, lỗi server/thử lại, phản hồi sai cấu trúc, trang chi tiết/reload/Back, phân trang, bàn phím/menu và responsive. Ảnh ở `test-results/`, báo cáo ở `playwright-report/` sau khi chạy; hai thư mục này không commit.

Đã chạy thử lệnh chung từ thư mục gốc: backend, frontend và `GET /api/hotels?page=1` qua proxy đều trả HTTP 200; đã kiểm tra dừng cả hai tiến trình. Luồng đăng ký/đăng nhập với database thật vẫn cần nghiệm thu: đăng ký → đăng nhập → xem tên trên header → tải lại → tìm khách sạn → đăng xuất; cùng lỗi trùng tài khoản và sai mật khẩu.

Kết quả kiểm tra ngày 30/11/2026: `lint`, `typecheck` và `build` đạt; Playwright **71/71 ca đạt** trên Edge headless. Kiểm tra responsive 320/375/768/1440 px, tìm kiếm trên mọi trang, điều hướng, hồ sơ, đăng nhập, chi tiết khách sạn và đặt phòng. Trang chi tiết được kiểm tra URL trực tiếp/reload/Back, chọn đúng khách sạn dù trùng tên, phân trang loại phòng, 404/lỗi/thử lại, trạng thái tạm ngưng và từ chối dữ liệu phòng thuộc khách sạn khác. Kiểm tra booking đúng token/payload/múi giờ, số khách/thời gian, hết phòng, xung đột, đổi khách sạn và loại bỏ phòng thuộc loại phòng khác. Đã xem ảnh chụp desktop/mobile. Đã gọi GET với backend thật qua Vite proxy: 5 khách sạn; `GET /hotels/3a02e526-0630-4876-82e9-fa202bc89d27?page=1` trả chi tiết Ocean Pearl Hotel cùng 5 loại phòng; lần kiểm tra availability trước trả 4 phòng trống trong khoảng kiểm tra. POST booking và PATCH hồ sơ được kiểm tra bằng API mô phỏng; không tạo/sửa dữ liệu thật trong lần kiểm tra này. Trong môi trường Codex Windows này, build/test cần quyền chạy ngoài sandbox vì esbuild bị chặn đọc thư mục.

Kết quả bổ sung ngày 01/12/2026 cho lịch sử/hủy đặt phòng: frontend `lint`, `typecheck`, `build` đạt; toàn bộ **97/97 ca Playwright đạt** (26 ca mới cho lịch sử/hủy), kiểm tra lại riêng 26 ca sau khi hoàn thiện ngày giờ cũng đạt. Đã xem ảnh desktop/mobile và kiểm tra 320/375/768/1440 px, đăng nhập quay lại trang lịch sử, cả bốn vai trò, phân trang/reload/Back, xác nhận hủy và khôi phục focus, chống gửi lặp, 403/404/409, hết phiên 401, dữ liệu sai/chủ đơn khác và mất phản hồi hủy. Backend `build`, TypeScript và ESLint cho bốn file thay đổi đạt; **98/98 ca booking service** và **105/105 ca tích hợp xác thực/API** đạt, gồm quyền sở hữu cho cả bốn vai trò. Các ca tích hợp dùng repository mô phỏng, Playwright dùng API mô phỏng; chưa tạo/hủy booking trong database thật ở lần này. Cần chạy backend có DTO mới (`hotelId`, `hotelName`) cùng frontend khi nghiệm thu thực tế.

Kiểm tra phần đánh giá ngày 01/12/2026: frontend `lint`, `typecheck`, `build` đạt; toàn bộ **127/127 ca Playwright đạt**, gồm **30 ca mới cho đánh giá**. Backend `build` và ESLint trên bốn file thay đổi đạt; **35/35 ca review service** và **106/106 ca tích hợp API/xác thực** đạt. Đã xem ảnh trang khách sạn và trang chỉnh sửa đánh giá trên desktop/mobile; kiểm tra 320/375/768/1440 px, radio bằng bàn phím, nội dung dài và hiển thị chuỗi HTML dưới dạng text. Bao gồm luồng khách đọc công khai, đăng nhập quay lại đúng trang, cả bốn vai trò gửi bài, payload chỉ gồm comment/starRate, chỉnh sửa/hủy sửa, chống gửi lặp, lỗi giữ bản nháp, hết phiên, phân trang riêng, URL/reload/Back và sai ngữ cảnh khách sạn. Các kiểm tra dùng API/repository mô phỏng; chưa tạo/sửa đánh giá trên database thật. Backend khi chạy cần có trường `hotelId` mới trong DTO đánh giá.

Kiểm tra phần STAFF ngày 02/12/2026: frontend `lint`, `typecheck`, `build` đạt; toàn bộ **165/165 ca Playwright đạt**, gồm **38 ca STAFF mới**. Backend hiện có được kiểm tra lại: **137/137 ca booking/room service** và **106/106 ca tích hợp API/xác thực đạt**, có kiểm tra vai trò, hotelId hiện tại và từ chối thao tác khách sạn khác. Đã xem ảnh desktop/mobile và kiểm tra 320/375/768/1440 px, menu theo vai trò, URL trực tiếp/đăng nhập quay lại, lọc ngày tạo/múi giờ, tổng số/phân trang/Back/reload, xác nhận duyệt/từ chối, kết quả mạng chưa xác định, scope dữ liệu, đổi loại phòng, cập nhật trường thay đổi, xác nhận trạng thái, giữ bản nháp khi 403/404/409 và hết phiên 401. Các test frontend/API dùng mô phỏng; chưa duyệt/từ chối booking hoặc cập nhật phòng trên database thật. Không thay đổi mã backend trong phần này.

## Bản build

Build tạo `dist/`. Preview local ở `http://127.0.0.1:4173`, có proxy backend. Hosting tĩnh cần fallback về `index.html` cho URL SPA và reverse proxy `/api`; hoặc build với `VITE_API_BASE_URL` trỏ tới backend cho phép CORS. Bản build tĩnh không chứa Vite proxy.

## Tài liệu và tài nguyên

- [Kế hoạch 3 ngày](ROADMAP.md).
- [Hệ thống giao diện](docs/DESIGN.md).
- [Quy tắc frontend](AGENTS.md), 5 skill trong `.agents/skills/`.
- Ảnh phòng nghỉ minh họa từ [Unsplash](https://images.unsplash.com/photo-1611892440504-42a792e24d32), lưu tại `public/images/stay.jpg`; không dùng để nhận diện khách sạn trong API.

## Codex + ReactJS Markdown starter pack

1. Extract this ZIP into the React repository root, next to package.json. Ensure the hidden `.agents` folder is copied too.
2. If AGENTS.md already exists, merge the rules rather than replacing existing project guidance.
3. Open the repository in Codex. Ask it to read AGENTS.md and the relevant skills. In supported Codex interfaces you can also explicitly mention skills using `$`.
4. Example: `Read AGENTS.md. Use frontend-design, ui-ux-react and react-best-practices to implement the requested screen. Review with web-design-guidelines and run project checks.`

The five skills are standalone custom versions for React SPA projects. They are not the full upstream packages. See SOURCES.md for original repositories. No npm or Python dependencies are needed merely to read these Markdown files.
