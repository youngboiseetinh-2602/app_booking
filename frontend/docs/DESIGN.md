# Thiết kế giao diện Lá Stay

Giao diện đặt phòng tiếng Việt với xanh rừng, nền trắng ngà, chữ tiêu đề serif và khoảng trắng rõ. “Lá Stay” là nhãn giao diện của dự án. Ưu tiên tìm nơi nghỉ, tạo tài khoản và đăng nhập.

## Mô hình nhiều khách sạn

Lá Stay là nền tảng chung cho nhiều khách sạn. Trang chính là danh sách và tìm kiếm toàn hệ thống. Tên, thành phố, địa chỉ, thông tin liên hệ và trạng thái của từng khách sạn lấy từ bản ghi API tương ứng; không dùng tên khách sạn làm định danh vì có thể trùng tên. Tài khoản CUSTOMER dùng chung, không chọn khách sạn khi đăng ký.

Các phần phát triển tiếp theo phải giữ ngữ cảnh khách sạn: chi tiết theo `hotelId`, chọn loại phòng/phòng thuộc đúng khách sạn; đổi khách sạn phải xóa lựa chọn phòng và kết quả phòng trống cũ. STAFF/MANAGER chỉ thao tác trong khách sạn được phân công theo backend. ADMIN quản lý danh sách khách sạn của hệ thống và chọn khách sạn cụ thể trước thao tác liên quan. Backend chịu trách nhiệm kiểm tra quyền; giới hạn trên giao diện không thay thế policy.

## Hệ thống dùng chung

Token tại `src/styles.css`: canvas `#faf9f5`, surface `#ffffff`, text `#263b33`, muted `#69756d`, border `#dfe3dc`, accent `#214e42`, on-accent `#ffffff`, focus `#a35532`, danger `#a52a2a`, success `#235a42`, warning `#7a5624`.

- Nội dung: Be Vietnam Pro; tiêu đề: Playfair Display. Google Fonts có font dự phòng hệ thống nếu không tải được.
- Khoảng cách theo bước 4/8 px. Bo góc 4–6 px; nội dung tối đa 1200 px, hero/header 1344 px.
- Một nút chính theo tác vụ; form có label, autocomplete, thông báo gắn với trường và focus vào lỗi. Password có nút hiện/ẩn với accessible name.
- Trạng thái có nhãn chữ. Loading, empty, failure và retry khác nhau; chỉ báo thành công khi API xác nhận.
- Ảnh hero/auth là minh họa, không gán là ảnh khách sạn cụ thể. API chưa có ảnh nên card dùng hình kiến trúc bằng CSS, ẩn khỏi trình đọc màn hình.
- Desktop: hero và trang tài khoản hai cột; danh sách ba cột. Tablet: danh sách hai cột. Điện thoại: một cột, ẩn ảnh phụ trang tài khoản, input 16 px để tránh zoom tự động.
- Người đăng nhập có sidebar bên trái rộng 248 px từ viewport 1100 px. Nội dung nằm bên phải; số cột danh sách điều chỉnh theo không gian thực tế của vùng nội dung. Ở viewport dưới 1100 px, sidebar chuyển thành `dialog` native mở từ nút menu trên header, giữ focus trong menu, trả focus khi đóng, hỗ trợ Escape và đóng khi chuyển trang/resize sang desktop. Sidebar dùng chung các mục hiện đã triển khai, hiện vai trò thật; quản trị theo vai trò tiếp tục theo kế hoạch.
- Mục Thông tin tài khoản dẫn tới `/tai-khoan`, hiển thị hồ sơ từ API và nút Chỉnh sửa thông tin. Form sửa họ tên/email/điện thoại, có Lưu/Hủy, validation và lỗi phục hồi được. Chỉ gửi trường đã đổi qua `PATCH /users/me`; điện thoại trống gửi `null`. Sau khi server xác nhận, cập nhật hồ sơ và tên trên header, thông báo thành công qua `role=status`, trả focus về nút chỉnh sửa. Không gửi khi chưa thay đổi hoặc request đang chạy. Trang yêu cầu đăng nhập.
- URL thật với History API; hỗ trợ Back/Forward và truy cập trực tiếp. Thẻ khách sạn và gợi ý tìm kiếm dẫn tới trang riêng `/khach-san/:hotelId`, dùng `GET /hotels/:hotelId?page=...`. Trang chi tiết có mô tả, liên hệ, trạng thái và danh sách loại phòng với sức chứa, giá/giờ; phân trang theo API, không suy ra tổng số loại phòng. Bố cục giới thiệu/liên hệ hai cột trên màn hình rộng, một cột trên màn hình nhỏ; tên và địa chỉ dài được xuống dòng. Nút đặt phòng chuyển đúng `hotelId` sang form đặt phòng, không hiện cho khách sạn tạm ngưng. Menu Đặt phòng tiếp tục được đánh dấu khi xem chi tiết.
- Sidebar có mục Đặt phòng tới `/dat-phong`, tách khỏi trang Khám phá. Thanh tìm kiếm chung nằm trong header sticky ở mọi trang; trên màn hình nhỏ chuyển xuống hàng thứ hai. Tìm kiếm luôn dẫn tới danh sách trên trang đặt phòng, giữ từ khóa trên URL; chỉ có một ô tìm kiếm chung trên mỗi trang.
- Trong catalog Đặt phòng có thêm khung **Tìm kiếm khách sạn** hiển thị thường trực, gồm Tên khách sạn/Thành phố/Địa chỉ theo `HotelFilterDto`. Desktop ba cột, màn hình nhỏ một cột; nhãn luôn hiển thị, nút Tìm kiếm và Xóa bộ lọc tách biệt. Tự cập nhật sau 300 ms, giữ focus, reset trang về 1; không biến form thành dropdown của header. Form dùng đúng semantics OR của backend và không gửi tham số UI `search=form` vào API.
- Ô tìm kiếm dùng combobox/listbox, gợi ý sau 300 ms ngừng gõ. Tối đa 5 lựa chọn, phân biệt bằng tên/thành phố/địa chỉ; giữ focus ở input và chỉ dùng `aria-activedescendant` cho lựa chọn bằng phím mũi tên. Enter mở lựa chọn đang chọn, Enter không chọn hoặc nút Tìm mở cả danh sách. Escape/click ngoài đóng gợi ý. Gõ trên catalog đặt phòng tự lọc và thay URL hiện tại, không cuộn/đổi focus hoặc tạo lịch sử cho từng ký tự. Trên trang hồ sơ/đăng nhập chỉ gợi ý, không tự bỏ trang đang làm việc. Bộ gõ IME chờ kết thúc composition rồi mới tra cứu. Đổi từ khóa hủy request cũ; loading, empty và lỗi có thông báo rõ.
- Trang đặt phòng có danh sách khách sạn và URL lựa chọn `/dat-phong?hotelId=...`. Màn hình chọn phòng dùng tóm tắt khách sạn và form; desktop hai cột, màn hình nhỏ một cột. Loại phòng, giá/giờ, sức chứa và phòng trống lấy từ API. Đổi ngữ cảnh xóa kết quả cũ; các phản hồi request đã hủy bị bỏ qua. Giờ nhập theo thiết bị, gửi ISO UTC; tiền hiển thị tạm tính, server tính lại. Thành công chỉ xác nhận đã gửi yêu cầu chờ duyệt, không xác nhận thanh toán hoặc bịa booking ID.
- Không hiển thị giá, sao, lượt đánh giá hoặc phòng trống khi chưa có dữ liệu backend tương ứng. Kiểm tra availability công bố phòng trống tại thời điểm tra cứu; backend kiểm tra lại khi tạo booking.
- Respect `prefers-reduced-motion`; skip link, landmarks, focus ring và nhãn form dùng chung.

Trang `/lich-su-dat-phong` dùng danh sách đơn với tên khách sạn và nhãn trạng thái từ API, có phần chi tiết mở bằng `details/summary`. Desktop hiển thị thông tin thời gian/khách/tiền theo cột; điện thoại chuyển một cột và nút hủy toàn chiều rộng. Cả bốn vai trò có mục lịch sử cá nhân trong sidebar. Dialog hủy native đặt focus ban đầu ở **Giữ đặt phòng**, hỗ trợ Escape trước khi gửi và trả focus khi đóng; khóa thao tác khi đang gửi để tránh yêu cầu lặp. Luôn công bố cả hai mức phí theo backend hiện tại, cảnh báo thay đổi trạng thái, hiển thị phí thực tế sau khi API xác nhận và làm mới danh sách. Trạng thái CANCEL có nhãn **Đã hủy / từ chối** vì API chưa phân biệt người hủy.

Phần đánh giá nằm cuối trang chi tiết khách sạn, tách tải/lỗi khỏi thông tin khách sạn. Mỗi bài hiển thị người viết, sao và nội dung nguyên văn dưới dạng text an toàn, giữ xuống dòng và ngắt chuỗi dài. Không suy ra tổng số, điểm trung bình hoặc nhãn xác minh lưu trú. `reviewPage` giữ riêng trên URL và không làm mất `page` của loại phòng.

Form viết/sửa đánh giá dùng nhóm radio 1–5 sao với nhãn chữ và focus rõ; textarea có label, kiểm tra nội dung bắt buộc và lỗi gắn với trường. Mobile các lựa chọn sao xuống dòng, nút theo chiều dọc. Trang `/danh-gia-cua-toi` có trong sidebar cho cả bốn vai trò, liên kết khách sạn bằng ID và chỉ mở sửa bài từ danh sách cá nhân. Chỉnh sửa điền sẵn, hủy trả focus, lỗi giữ bản nháp; thành công mới tải lại danh sách. Quyền tác giả do backend kiểm tra, không so sánh tên người viết để hiện nút sửa.

## Kiểm tra

Playwright kiểm tra các màn hình ở 320/375/768/1440 px, với danh sách nhiều khách sạn, tên/địa chỉ dài và khách sạn trùng tên khác thành phố. Kiểm tra số cột 1/2/3 theo viewport, không tràn ngang, trang chi tiết đúng khách sạn và loại phòng, URL/reload/Back, phân trang, điều hướng và lỗi form. Kiểm tra tự động không thay thế nghiệm thu accessibility và nghiệp vụ với dữ liệu thật.
