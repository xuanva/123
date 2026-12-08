# 4aLangHa Simulator: notes for Claude

- **Giao diện = file thiết kế, giữ nguyên.** `public/index.html` là file thiết kế của chủ repo. Không sửa giao diện / luật chơi trong đó
  trừ khi được yêu cầu; mọi thay đổi so với bản gốc ghi trong README ("Thay đổi so với file thiết kế gốc").
- Trang gọi `window.claude.use(...)` như một artifact claude.ai; `public/claude-shim.js` cung cấp lại API đó, server ở `server/app.js`.
  Đổi API của shim thì đổi cả server và `test/api.test.js`.
- `claims/*` chứa hash mật khẩu nhân vật: đọc từng cái, **không bao giờ cho liệt kê** (`LISTABLE`).
- Trả lời chủ repo bằng tiếng Việt, ngắn gọn. `npm test` phải pass trước khi push.
