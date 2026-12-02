# Quy ước viết code TypeScript theo phong cách Java

## Phạm vi và mục tiêu

Áp dụng cho code TypeScript trong repository, đặc biệt là backend NestJS. Người phát triển chính quen Java nên code cần dễ đọc theo từng bước, dễ debug và dễ tự sửa.

Ưu tiên cú pháp TypeScript cơ bản và API có sẵn của JavaScript/TypeScript. Chấp nhận code dài hơn để luồng xử lý rõ ràng. Không cần rút gọn code bằng cú pháp nâng cao.

Đây là hướng dẫn cho người và công cụ viết code. Các thiết lập compiler, formatter và lint vẫn nằm trong `tsconfig.json`, cấu hình Prettier và ESLint hiện có.

## 1. Nguyên tắc chung

- Mỗi method có trách nhiệm cụ thể và tên thể hiện hành động.
- Viết các bước xử lý theo thứ tự thực tế, tương tự service trong Java.
- Dùng biến trung gian có tên rõ nghĩa cho kết quả truy vấn, dữ liệu cập nhật và response.
- Dùng đầy đủ dấu `{}` cho `if`, `else`, `for`, `while` và `catch`.
- Ưu tiên `if/else`, `for`, `for...of`, `try/catch`, class, method và object đơn giản.
- Gán từng field khi tạo dữ liệu cập nhật hoặc response.
- Không thêm một tầng abstraction, factory hoặc helper dùng chung nếu chưa có nhu cầu cụ thể.
- Không viết getter/setter cho mọi field chỉ để mô phỏng Java. DTO có thể dùng thuộc tính công khai.
- Không viết lại code ngoài phạm vi công việc chỉ để đổi phong cách.

## 2. Thư viện và TypeScript core

- Giữ và sử dụng NestJS, TypeORM, authentication, authorization, validation cùng các thư viện project đang dùng.
- Dùng thư viện hiện có cho chức năng framework và bảo mật: `PasswordHasher`, `TokenService`, `AuthenticationContext`, Repository, validation decorator.
- Phần logic nghiệp vụ ưu tiên TypeScript cơ bản; không thêm Lodash, thư viện mapping hoặc thư viện tiện ích mới cho các thao tác đơn giản.
- Không tự viết lại thuật toán băm mật khẩu hoặc xác thực JWT đã có trong thư viện.
- Không nâng phiên bản hoặc thêm dependency chỉ để viết code ngắn hơn.
- Với API thư viện bắt buộc dùng callback, decorator hoặc generic, dùng ở mức cần thiết và giữ biểu thức dễ hiểu.

## 3. Kiểu dữ liệu

- Khai báo kiểu rõ ràng cho tham số và kiểu trả về của method.
- Khai báo kiểu biến nghiệp vụ khi giúp người đọc hiểu dữ liệu: `User`, `UserResponeDto`, `UpdateResult`, `boolean`, `string`, `number`.
- Dùng `User[]` cho mảng người dùng; `Promise<User>` cho thao tác bất đồng bộ; `User | null` cho truy vấn có thể không tìm thấy.
- Không dùng `any`. Dùng `unknown` ở ranh giới chưa xác định dữ liệu, ví dụ lỗi trong `catch`, rồi kiểm tra kiểu trước khi truy cập.
- Hạn chế các kiểu tổ hợp như `Partial<Pick<...>>`, `Record<...>`, conditional type, mapped type hoặc generic tự xây dựng nhiều tầng. Ưu tiên class DTO hoặc kiểu dữ liệu có tên rõ nghĩa.
- Generic cơ bản của framework như `Repository<User>`, `AuthenticationContext<AuthenticatedUser>` và `Promise<UserResponeDto>` được sử dụng bình thường.
- Không dùng ép kiểu `as` hoặc dấu `!` để che lỗi có thể xảy ra khi chạy. Field `!` trong Entity/DTO được framework khởi tạo có thể giữ theo cấu trúc project.
- Dùng `const` khi không gán lại biến, dùng `let` khi cần gán lại. Không dùng `var`.

```ts
const user: User | null = await this.findById(userId);

if (user === null) {
  throw new NotFoundException("Không tìm thấy tài khoản");
}
```

## 4. Cú pháp nên hạn chế

Trong logic nghiệp vụ, ưu tiên các cách viết sau:

| Nhu cầu              | Cách viết ưu tiên                     |
| -------------------- | ------------------------------------- |
| Rẽ nhánh             | `if/else` với đầy đủ dấu `{}`         |
| Duyệt danh sách      | `for` hoặc `for...of`                 |
| Gán dữ liệu cập nhật | Kiểm tra và gán từng thuộc tính       |
| Tạo response         | Tạo DTO và gán từng thuộc tính        |
| Kiểm tra null        | Điều kiện rõ ràng trước khi truy cập  |
| Xử lý bất đồng bộ    | `async/await`                         |
| Biến đổi nhiều bước  | Các câu lệnh và biến trung gian riêng |

Hạn chế:

- Toán tử ba ngôi, nhất là ba ngôi lồng nhau.
- Dùng `&&` hoặc `||` để thực hiện hành động thay cho `if`.
- Optional chaining `?.` và nullish coalescing `??` khi có thể diễn đạt rõ hơn bằng kiểm tra thông thường. Với biểu thức đơn giản đã rõ nghĩa, có thể dùng nếu không làm khó đọc.
- Destructuring phức tạp, spread/rest nhiều lớp hoặc gom nhiều thao tác vào một dòng.
- Chuỗi `.map().filter().reduce()` cho logic nghiệp vụ nhiều bước.
- Callback lồng nhau, function trả về function hoặc cú pháp xử lý dữ liệu mang tính thủ thuật.

Array method, arrow function và destructuring không bị cấm tuyệt đối. Có thể dùng trong cấu hình hoặc callback ngắn mà API thư viện yêu cầu; tránh dùng để nén một luồng xử lý dài.

## 5. Tổ chức Controller, Service và Repository

- Controller nhận input, áp dụng validation/xác thực, gọi Service và trả kết quả.
- Service xử lý quy tắc nghiệp vụ, kiểm tra dữ liệu, gọi Repository và tạo response DTO.
- Entity mô tả cấu trúc lưu trữ và quan hệ.
- Input DTO mô tả dữ liệu client được phép gửi.
- Response DTO mô tả dữ liệu được phép trả về.
- Giữ cách đặt tên và tên file đã được người dùng yêu cầu, ví dụ `userRespone.dto.ts`. Không tự đổi tên file chỉ vì muốn chuẩn hóa.
- Chỉ tách helper khi có công việc riêng rõ ràng hoặc dùng lại thực tế. Không biến mỗi phép kiểm tra nhỏ thành một file/class riêng.

## 6. Cấu trúc method nghiệp vụ

Ưu tiên thứ tự:

1. Lấy người đăng nhập hoặc dữ liệu đầu vào cần thiết.
2. Kiểm tra điều kiện và ném lỗi phù hợp.
3. Truy vấn dữ liệu cần dùng.
4. Kiểm tra quy tắc nghiệp vụ.
5. Gán các field cần tạo/cập nhật.
6. Ghi database.
7. Tạo response DTO và trả về.

Có thể đổi thứ tự khi nghiệp vụ cần. Viết chú thích ngắn bằng tiếng Việt cho ý nghĩa của một bước quan trọng; không cần chú thích mọi dòng.

```ts
const updateData: UpdateProfileDto = {};

if (dto.fullName !== undefined) {
  updateData.fullName = dto.fullName;
}

if (dto.email !== undefined) {
  updateData.email = dto.email;
}

if (dto.phone !== undefined) {
  updateData.phone = dto.phone;
}
```

Trong PATCH, `undefined` nghĩa là không gửi field, còn `null` chỉ được chấp nhận khi field cho phép xóa giá trị. Không dùng kiểm tra truthy như `if (dto.phone)` nếu cần xử lý `null` hoặc các giá trị hợp lệ khác.

## 7. Mapping dữ liệu

Ưu tiên map thủ công sang DTO để nhìn rõ field nào được trả về:

```ts
const response: UserResponeDto = new UserResponeDto();
response.id = user.id;
response.username = user.username;
response.fullName = user.fullName;
response.email = user.email;
response.phone = user.phone;
response.role = user.role;
response.status = user.status;
response.hotelId = user.hotelId;

return response;
```

- Không sao chép toàn bộ Entity hoặc request vào response/dữ liệu cập nhật.
- Không trả `password` hoặc `passwordHash` trong API hồ sơ cá nhân.
- Không dùng `Object.assign(dto, entity)`, spread Entity hoặc mapping tự động chỉ để giảm số dòng.
- Nếu người dùng yêu cầu mapper, sử dụng cơ chế của thư viện hiện có và chỉ rõ các field cho phép; không thêm dependency nếu chưa cần.

## 8. Xác thực, phân quyền và cập nhật dữ liệu

- Lấy người đăng nhập từ `AuthenticationContext`, tương tự vai trò của `SecurityContextHolder` trong Java.
- API thao tác với chính người đăng nhập dùng ID từ context; không tin ID do client gửi để xác định chủ tài khoản.
- Chỉ cập nhật các field được phép. API hồ sơ cá nhân không cho sửa role, status, hotelId hoặc mật khẩu.
- Giữ guard và policy đã cấu hình. Trạng thái public/protected của từng endpoint phải theo yêu cầu hiện tại của người dùng.
- Không bỏ ràng buộc database, kiểm tra quyền, kiểm tra trạng thái hay xử lý race condition chỉ để làm code ngắn hơn.
- Không tự đổi Entity, Enum, Relation hoặc migration để phục vụ một refactor cú pháp.

## 9. Validation và xử lý lỗi

- Giữ thứ tự validation đã thống nhất: không rỗng → kiểu dữ liệu → độ dài → định dạng.
- Validation trả một thông báo lỗi cho mỗi request.
- Tiếp tục sử dụng pipe và validator dùng chung hiện có; không thêm cơ chế validation song song cho từng endpoint.
- Ném exception của NestJS theo đúng nguyên nhân: 400, 401, 403, 404, 409 hoặc lỗi nội bộ.
- Global Exception Filter định dạng response lỗi; Service không tự tạo JSON lỗi.
- Chỉ dùng `try/catch` khi cần chuyển đổi lỗi hoặc xử lý tài nguyên. Lỗi không xử lý được phải được ném tiếp.
- Kiểm tra lỗi kiểu `unknown` bằng `instanceof` và các khối `if` rõ ràng. Thêm chú thích cho mã lỗi đặc thù như PostgreSQL `23505`.
- Không ghi log mật khẩu, token hoặc toàn bộ request body có dữ liệu nhạy cảm.

## 10. Kiểm tra và phạm vi thay đổi

- Chạy kiểm tra TypeScript và ESLint phù hợp sau khi sửa code.
- Chạy các test liên quan khi thay đổi hành vi, nhất là xác thực, dữ liệu cập nhật, validation và dữ liệu nhạy cảm.
- Không thêm test chỉ để lặp lại từng dòng triển khai. Tập trung vào kết quả, trường hợp lỗi và dữ liệu được bảo vệ.
- Không chạy migration, seed hoặc ghi dữ liệu thật chỉ để kiểm tra refactor cú pháp nếu chưa được yêu cầu.
- Khi người dùng muốn test API trước, giữ nguyên trạng thái trong README cho đến khi họ xác nhận kết quả rồi mới cập nhật tài liệu.
- Không tự commit/push các thay đổi mới nếu chưa được yêu cầu.

Khi phân vân giữa hai cách viết, chọn cách người quen Java có thể đọc từ trên xuống và hiểu được ngay mục đích của từng bước.
