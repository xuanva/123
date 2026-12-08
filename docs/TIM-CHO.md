# 🔎 Tìm chỗ ngồi: hướng dẫn cho quản trị

Trang **`<link-app>`** (mở thẳng `/finder`; tiếng Việt: `/tim-cho`; game gốc ở `/game`) là bản sao của game, chỉ giữ phần giúp người mới tìm chỗ ngồi của mọi người:
bản đồ các tầng, nút **🔎 Tìm chỗ ngồi**, "Dẫn tôi tới" (nhân vật dẫn đường, kể cả đi thang máy), ai đang online, trò chuyện,
🧑 Ngoại hình (miễn phí), đăng nhập. Đã bỏ: nhiệm vụ, xu / đá (cả xu rơi trên sàn), cửa hàng, cửa hàng trang phục, túi đồ, thăng chức
(cả biểu tượng cấp bậc trên tên), câu hỏi / thử thách, việc được giao, hoạt động tại chỗ, đồng nghiệp ghé hỏi, sự kiện, hỏi sếp (AI),
dự báo thời tiết, nút "xoá dữ liệu cũ".

**Người không online ngồi làm việc tại bàn**, thỉnh thoảng mới đứng dậy (pha cà phê, lấy giấy in, WC, sang bàn đồng nghiệp gần
đó) vài giây rồi **quay về chỗ**; mỗi tầng chỉ 1–3 người đi lại cùng lúc nên văn phòng sinh động mà vẫn thấy mọi người ở bàn. Không
ăn trưa, không tan làm, không có "sếp" đi tuần, không có màn hình "hết ngày làm việc". Người đang được tìm 🔎 về ngay chỗ ngồi.
Người **đang online** thì hiện theo máy của chính họ (vòng xanh 🟢 dưới chân): họ đi đâu, nhân vật đi đó. Nhờ vậy người mới luôn thấy mọi người ở đúng chỗ ngồi.

**Giờ trong app = giờ thật ở Việt Nam** (đồng hồ ☀️ / 🌙 trên thanh trên cùng); trời tối dần sau 18:00 như ngoài đời.

## 🧑 Nhân vật của bạn

Lần đầu đăng nhập (hoặc bấm **🧑 Ngoại hình**) bạn tự tạo nhân vật, miễn phí, 5 tab: Cơ thể · Khuôn mặt (mắt, màu mắt, lông mày,
miệng, râu, má hồng, mi mắt, son môi, tàn nhang / nốt ruồi) · Tóc (20 kiểu, 12 màu, tóc bóng) · Quần áo (kiểu áo, màu áo, cà vạt,
quần / váy, giày) · Phụ kiện (kính, tai nghe, mũ…, khuyên tai, dây thẻ nhân viên). Lưu theo tài khoản, đăng nhập máy khác vẫn giữ.

## 🔎 Tìm đồng nghiệp (cho mọi người)

1. Bấm **🔎 Tìm chỗ ngồi của đồng nghiệp…** (giữa màn hình, trên điện thoại ở dưới cùng) hoặc phím **/**.
2. Gõ tên (không cần dấu: "hung" ra "Hùng"), số ghế hoặc dự án. Lọc nhanh: theo tầng, 🟢 Đang online, 🆕 Người mới. Chưa gõ gì thì
   danh sách hiện người đang online và đồng nghiệp mới. ↑↓ để chọn, Enter để tìm.
3. App diễn hoạt cảnh tìm: **đi thang máy** (cửa đóng, số tầng nhảy, "ding") nếu người đó ở tầng khác → **radar quét** cả tầng →
   camera **bay tới chỗ ngồi** và vẽ đường đi từ chỗ bạn đứng → **ghim đỏ rơi xuống**, đèn rọi, pháo giấy, người đó vẫy "👋 Mình ở đây!".
   Bấm / kéo / phím bất kỳ để bỏ qua hoạt cảnh.
4. Thẻ kết quả: tên, tầng, ghế, khu, dự án, online hay đang ngồi tại bàn, mất khoảng bao nhiêu giây đi bộ.
   **🚶 Dẫn tôi tới**: nhân vật tự đi tới (kể cả thang máy). 🔁 Xem lại, 🔎 Tìm người khác.
5. Bấm vào một người trên bản đồ cũng ra ngay ghim và thẻ này.

## Ai ngồi đâu: sửa trong Excel

**Bản chất:** vị trí từng ghế đã vẽ sẵn trên bản đồ, mỗi ghế có **tầng + số ghế**. File Excel chỉ nói *ghế nào, ai ngồi*.
Server đọc lại file **mỗi phút một lần** (khi có người đang mở trang), và trang đang mở tự cập nhật, không phải tải lại.

### File Excel cần có

Một dòng tiêu đề với ít nhất 3 cột (đặt ở sheet nào, dòng nào cũng được; thứ tự cột tuỳ ý):

| Tầng | Số ghế | Họ tên | Dự án | Nhãn | Ghi chú |
|---|---|---|---|---|---|
| 8 | 31 | Nguyễn Văn A | MVR | Mới, MEP | |
| 3A | 5 | TTS. Trần Thị B | WCP | | Ngồi từ 15/12 |

- **Tầng:** `8`, `3A`, `1`, `B1` (viết "Tầng 8" cũng được).
- **Số ghế:** phải trùng số ghế trên bản đồ (`05` = `5`). Ghế không có trong file = **ghế trống**.
- **Nhãn** (tuỳ chọn, cách nhau dấu phẩy): `Mới`, `MEP`, `TTS`, `Chỗ mới`, `Trống`, `ARCHI`, `Prefab`. Tên bắt đầu bằng `TTS.` = thực tập sinh.
- Một người chuyển chỗ: sửa số ghế ở dòng của họ. Người nghỉ: xoá tên. Người mới: điền tên vào ghế trống.
  Trang tự hiện "📋 Thay đổi chỗ ngồi" (🆕 người mới, 🔄 chuyển chỗ, 👋 đã nghỉ) cho mọi người.

**Cách nhanh nhất để có file đúng mẫu:** mở trang với quyền quản trị → **⚙️ Sơ đồ (admin)** → **📥 Tải file Excel mẫu**.
File chứa toàn bộ ghế trên bản đồ và người đang ngồi. Lưu nó lên OneDrive rồi sửa từ đó.

## Cài một lần (khoảng 5 phút)

1. Đặt biến `ADMIN_KEY` trên Vercel (xem `docs/DEPLOY.md`). Mở `<link-app>/tim-cho?admin=<ADMIN_KEY>` một lần trên máy của bạn.
   Hàng nút trên cùng có thêm **⚙️ Sơ đồ (admin)**.
2. Bấm **📥 Tải file Excel mẫu**, đưa file lên **OneDrive / SharePoint**.
3. Trên OneDrive: chuột phải file → **Chia sẻ** → bấm vào dòng quyền → chọn **"Bất kỳ ai có liên kết"** (Anyone with the link),
   quyền **Có thể xem** → **Sao chép liên kết**.
4. Quay lại **⚙️ Sơ đồ (admin)** → dán link → **Lưu & đọc ngay**. Ô trạng thái hiện số người đọc được, hoặc lỗi.

Từ giờ chỉ cần sửa file trên OneDrive (Excel online hoặc Excel trên máy có đồng bộ OneDrive). Muốn thấy ngay: **🔄 Đọc lại ngay**.

**Nếu công ty không cho chia sẻ "Bất kỳ ai có liên kết"** (link chỉ mở được khi đăng nhập Microsoft), server không tải được file.
Dùng **📤 Tải file lên thay link**: sửa Excel xong thì tải file lên, mọi người thấy ngay.

## Lỗi thường gặp

| Thông báo | Nguyên nhân | Sửa |
|---|---|---|
| "link mở ra trang web, không phải file" | link chưa để "Bất kỳ ai có liên kết" | chia sẻ lại như bước 3, hoặc tải file lên |
| "Không tìm thấy dòng tiêu đề…" | thiếu cột Tầng / Số ghế / Họ tên | thêm dòng tiêu đề, hoặc dùng file mẫu |
| "Không có ghế N ở tầng X trên bản đồ" | số ghế trong file không có trên bản đồ | sửa số ghế; ghế mới hoàn toàn cần vẽ thêm vào bản đồ |
| "ghế N tầng X trùng với dòng …" | hai người cùng một ghế | giữ một người |

Lỗi đọc file không làm mất dữ liệu: trang giữ sơ đồ đọc được lần gần nhất.

## Thông tin cá nhân

Mỗi người đăng nhập bằng **tên + mật khẩu** (lần đầu tự tạo). Nhân vật (ngoại hình, trang phục) và vị trí lần cuối được lưu trên server,
lần đăng nhập sau (kể cả trên máy khác) vào thẳng văn phòng. Tài khoản gắn với **tên**, nên chuyển chỗ không mất tài khoản. Khách
("Tham quan") được lưu trên máy đó.
