# Đưa WHVN Smap lên mạng (Vercel + Turso)

Làm một lần, khoảng 15 phút. Xong sẽ có một link (ví dụ `https://4alangha.vercel.app`) gửi cho đồng nghiệp.

**Bản chất:** cần hai thứ.

- **Vercel** chạy trang web và server. Vercel không giữ file lâu dài: mỗi lần chạy là một máy mới.
- **Turso** là database trên mạng. Tiến độ chơi, nhân vật và danh sách người online được lưu ở đây, để mọi máy thấy cùng
  một dữ liệu. Không có Turso thì dữ liệu mất sau vài phút.

## Bước 1. Tạo database Turso

1. Vào https://turso.tech → **Sign up** (đăng nhập bằng GitHub là nhanh nhất). Gói Free là đủ.
2. Trong trang quản lý: **Databases → Create Database**.
   - Name: `alangha` (tuỳ ý, chữ thường).
   - Location: chọn **Singapore** (gần Việt Nam nhất, game phản hồi nhanh hơn).
3. Mở database vừa tạo, copy dòng **URL**, dạng `libsql://alangha-tenban.aws-ap-southeast-1.turso.io`.
   → đây là `TURSO_DATABASE_URL`.
4. Bấm **Create Token** (hoặc *Generate Token*):
   - Expiration: **Never** (để không bao giờ hết hạn, game không tự dưng mất kết nối).
   - Access: **Read & Write**.
   - Copy chuỗi token dài (bắt đầu bằng `eyJ…`). Nó chỉ hiện **một lần**: dán ngay vào ghi chú tạm.
   → đây là `TURSO_AUTH_TOKEN`.

> Token giống chìa khoá database: không gửi lên chat, không commit vào repo. Lỡ lộ thì vào Turso huỷ (revoke) và tạo token mới.

Không cần tạo bảng. Server tự tạo bảng (`docs`, `presence`, `ai_usage`) ở lần chạy đầu.

## Bước 2. Import repo vào Vercel

1. Vào https://vercel.com → đăng nhập bằng GitHub.
2. **Add New… → Project** → chọn repo **`xuanva/123`** → **Import**.
   (Không thấy repo: bấm *Adjust GitHub App Permissions* và cho Vercel thấy repo này.)
3. Màn hình cấu hình:
   - Framework Preset: **Other**.
   - Build Command, Output Directory: **để trống** (`vercel.json` đã khai báo: trang ở `public/`, API ở `api/index.js`).
   - Production Branch: `main`.
4. Mở mục **Environment Variables** và thêm các biến ở Bước 3, **trước** khi bấm Deploy.

## Bước 3. Biến môi trường

| Tên | Giá trị | Bắt buộc? | Để làm gì |
|---|---|---|---|
| `TURSO_DATABASE_URL` | URL `libsql://…` ở Bước 1 | **Có** | địa chỉ database |
| `TURSO_AUTH_TOKEN` | token `eyJ…` ở Bước 1 | **Có** | chìa khoá database |
| `ADMIN_KEY` | một mật khẩu bạn tự đặt, ví dụ `harec-2026-xyz` | Nên có | quyền quản trị (xem Bước 5) |
| `ANTHROPIC_API_KEY` | key `sk-ant-…` từ https://console.anthropic.com → API Keys | Tuỳ chọn | bật 🎓 Ask (hỏi sếp bằng AI). Không có thì sếp "đang họp", game vẫn chạy |
| `AI_MODEL` | để trống (mặc định `claude-opus-5-5`) | Không | đổi model AI |
| `AI_DAILY_LIMIT` | để trống (mặc định `30`) | Không | số câu hỏi AI mỗi người mỗi ngày, giới hạn chi phí |

Chọn môi trường **Production** (và Preview nếu muốn) cho mỗi biến.

> Chi phí AI tính theo số câu hỏi, trả cho Anthropic. `AI_DAILY_LIMIT` giữ chi phí trong tầm kiểm soát. Muốn tiết kiệm hơn thì
> đặt `AI_DAILY_LIMIT=10`.

## Bước 4. Deploy và kiểm tra

1. Bấm **Deploy**, chờ khoảng 1 phút.
2. Mở link Vercel cấp. Kiểm tra nhanh:
   - Mở `https://<link>/api/config`: thấy `{"ai":true}` nếu đã có `ANTHROPIC_API_KEY` (`false` nếu chưa).
   - Mở `https://<link>/api/docs/players`: thấy một danh sách (lúc đầu rỗng) nghĩa là database đã kết nối.
   - Vào game bằng **Tham quan (khách)**. Mở link đó trên một máy khác (hoặc tab ẩn danh): góc phải phải ghi **🟢 2 online**.
   - Bấm **🌐 VI / 🌐 EN** để đổi ngôn ngữ.
3. Gửi link cho đồng nghiệp. Nút "🔗 Copy invite link" trong game copy đúng link này.

**Lỗi thường gặp**

| Thấy gì | Nguyên nhân | Sửa |
|---|---|---|
| `/api/docs/players` báo lỗi 500, log (Vercel → Logs) có `SERVER_ERROR … 401` | token Turso sai hoặc hết hạn | tạo token mới (Never, Read & Write), dán vào Vercel → **Redeploy** |
| Tiến độ mất sau vài phút | quên `TURSO_DATABASE_URL` nên server dùng file tạm | thêm đủ 2 biến Turso → Redeploy |
| Sếp luôn "đang họp" | chưa có `ANTHROPIC_API_KEY`, hoặc hết lượt trong ngày | thêm key → Redeploy |

**Kiểm tra database:** mở `<link-app>/api/health`. `"ok": true` = kết nối được; nếu không, dòng `status` nói nguyên nhân và cách sửa
(404 = database không tồn tại, 401 = token sai). Trang này không hiện token.

Đổi biến môi trường xong **phải Redeploy** (Deployments → ⋯ → Redeploy) thì mới có hiệu lực.

## Bước 5. Quyền quản trị

`ADMIN_KEY` là **mật khẩu admin**. Mở app → màn hình đăng nhập → **🔐 Đăng nhập admin** → gõ mật khẩu đó. Máy đó được nhớ là admin:
có nút **⚙️ Sơ đồ (admin)** để xếp / đổi chỗ ngồi trên bản đồ và in sơ đồ (xem `docs/TIM-CHO.md`), và các nút quản trị của game
(ví dụ reset tài khoản nhân vật khi đồng nghiệp quên mật khẩu). Cách cũ vẫn dùng được: mở một lần với đuôi `?admin=` + `ADMIN_KEY`.

Không gửi mật khẩu admin cho người khác. Đổi `ADMIN_KEY` trên Vercel (rồi Redeploy) thì mọi máy cũ mất quyền.

## Cập nhật về sau

Mỗi lần push lên nhánh `main`, Vercel tự deploy lại. Dữ liệu trong Turso giữ nguyên.
