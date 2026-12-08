# 4aLangHa Simulator: notes for Claude

- **Giao diện = file thiết kế, giữ nguyên.** `public/index.html` là file thiết kế của chủ repo. Không sửa giao diện / luật chơi trong đó
  trừ khi được yêu cầu; mọi thay đổi so với bản gốc ghi trong README ("Thay đổi so với file thiết kế gốc").
- Trang gọi `window.claude.use(...)` như một artifact claude.ai; `public/claude-shim.js` cung cấp lại API đó, server ở `server/app.js`.
  Đổi API của shim thì đổi cả server và `test/api.test.js`.
- `claims/*` chứa hash mật khẩu nhân vật: đọc từng cái, **không bao giờ cho liệt kê** (`LISTABLE`).
- **Real time** (chủ repo, 12/2026: "đồng bộ real time với database"): `onSnapshot` hỏi phần thay đổi (`?since=` / `watch` đi kèm
  `POST /api/room`), không tải lại cả danh sách; xoá = bia mộ `data='null'`; shim bỏ qua lần lưu không đổi. Không thêm request
  polling riêng. Test: `test/api.test.js` ("real time").
- **EN / VI**: `public/vi.html` được tạo từ `index.html` + `i18n/vi.json` bằng `npm run build`; không sửa tay. Sửa `index.html`
  thì chạy lại (test `test/i18n.test.js` bắt). Chữ code dùng để so sánh / làm khoá được script giữ tiếng Anh; không ép dịch.
- **🔎 Tìm chỗ ngồi** (chủ repo, 12/2026: "bản sao loại bỏ chức năng câu hỏi, tiền nhiệm vụ… người mới tìm chỗ nhân viên, admin sửa
  excel, web app tự cập nhật, thông tin cá nhân lưu lần đăng nhập sau"): `tim-cho.html` / `finder.html` tạo bằng `npm run build`
  (`scripts/build-finder.mjs`), không sửa tay; logic ở `public/finder.js`. Sơ đồ: Excel trên OneDrive (link "Anyone with the link",
  admin dán trong ⚙️ Sơ đồ), khoá ghế = tầng + số ghế, đọc lại tối đa mỗi phút (`server/roster.js`), có tải file lên dự phòng.
  Không thêm thư viện Excel (lỗ hổng): dùng `server/xlsx.js`. Test: `test/roster.test.js`.
  **Người không online ngồi làm việc tại bàn, không đi đâu cả** (chủ repo, 12/2026): `finder.js` thay `agentsUpdate` (luôn `sit`),
  tắt `bossUpdate`, giữ giờ game 10:00 (`dayUpdate`, không ăn trưa / tan làm / màn hình hết ngày). Người online đi theo máy họ (`netHide`).
- Trả lời chủ repo bằng tiếng Việt, ngắn gọn. `npm test` phải pass trước khi push.
