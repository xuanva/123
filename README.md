# 4aLangHa Simulator

Game văn phòng 4A Láng Hạ (HAREC Building): đi lại giữa các tầng, nhiệm vụ, cửa hàng, trang phục, chat, xem ai đang online,
hỏi đáp với sếp (AI). **Giao diện giữ đúng file thiết kế** (`public/index.html`), chỉ thêm phần server để chạy độc lập,
không cần mở trên claude.ai. Cấu trúc server theo repo `whvn_together` (Express + Turso/SQLite + Claude).

## Chạy trên máy

```bash
npm install
```

```bash
npm start
```

Mở http://localhost:3000. Dữ liệu lưu ở `data/local.db`.

## Cách hoạt động (đọc để hiểu bản chất)

File thiết kế vốn là một *artifact* của claude.ai: nó gọi `window.claude.use('db' | 'user' | 'room' | 'sample')` để lưu
tiến độ, biết ai đang online và hỏi AI. Ra ngoài claude.ai thì không có `window.claude`, game chỉ chơi một mình.

`public/claude-shim.js` tạo lại đúng `window.claude` đó và chuyển mọi việc về server của app:

| Trong game | Gọi | Server (`server/app.js`) | Lưu ở |
|---|---|---|---|
| Lưu tiến độ, tài khoản nhân vật (mật khẩu), nhân vật của đồng nghiệp | `db` | `GET/PUT/DELETE /api/doc/:coll/:id`, `GET /api/docs/players` | bảng `docs` |
| 🟢 Online, chat, emoji, "Go to" | `room` | `POST /api/room` (mỗi máy ~1,2 s) | bảng `presence` (20 s) |
| 🎓 Ask (hỏi sếp) | `sample` | `POST /api/sample` (trả chữ dần dần) | `ai_usage` (30 câu/người/ngày) |
| Quyền quản trị | `user.canEdit()` | `GET /api/me` | biến `ADMIN_KEY` |

Không có server (mở file trực tiếp) thì game vẫn chơi được một mình, như trên claude.ai khi chưa đăng nhập.

Thay đổi so với file thiết kế gốc (chỉ những dòng này):
- thêm `<script src="claude-shim.js">` trước `</head>`;
- link mời bạn (`GAME_URL`) = địa chỉ của app thay cho link claude.ai; 4 câu chữ nhắc "claude.ai" đổi cho đúng;
- nút "Original plan": không vẽ khi chưa có ảnh bản vẽ (tránh đứng màn hình). Ảnh cần chép vào `public/img/` (xem `public/img/README.md`).

## Biến môi trường

| Biến | Dùng cho |
|---|---|
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | database trên mạng (bắt buộc khi đưa lên Vercel). Không đặt thì dùng file SQLite |
| `ANTHROPIC_API_KEY` | bật 🎓 Ask. Không có thì sếp "đang họp" |
| `AI_MODEL` (mặc định `claude-opus-5-5`), `AI_DAILY_LIMIT` (mặc định 30) | model và số câu hỏi mỗi người mỗi ngày |
| `ADMIN_KEY` | mở game một lần với `?admin=KEY` → máy đó có quyền quản trị (reset tài khoản nhân vật…) |
| `PORT` | cổng khi chạy `npm start` (mặc định 3000) |

## Đưa lên Vercel

1. Import repo vào Vercel (không cần build command, `vercel.json` đã cấu hình: trang ở `public/`, API ở `api/index.js`).
2. Tạo database Turso, đặt `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN`; tuỳ chọn `ANTHROPIC_API_KEY`, `ADMIN_KEY`.
3. Deploy, gửi link cho đồng nghiệp: nút "🔗 Copy invite link" trong game copy đúng link này.

## Kiểm tra

```bash
npm test
```
