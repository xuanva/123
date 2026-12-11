# 🔎 Tìm chỗ ngồi: hướng dẫn cho quản trị

Trang **`<link-app>`** (mở thẳng `/finder`; tiếng Việt: `/tim-cho`; game gốc ở `/game`) là bản sao của game, chỉ giữ phần giúp người mới tìm chỗ ngồi của mọi người:
bản đồ các tầng, nút **🔎 Tìm chỗ ngồi**, "Dẫn tôi tới" (nhân vật dẫn đường, kể cả đi thang máy), ai đang online, trò chuyện,
🧑 Ngoại hình (miễn phí), đăng nhập. Đã bỏ: nhiệm vụ, xu / đá (cả xu rơi trên sàn), cửa hàng, cửa hàng trang phục, túi đồ, thăng chức
(cả biểu tượng cấp bậc trên tên), câu hỏi / thử thách, việc được giao, hoạt động tại chỗ, đồng nghiệp ghé hỏi, sự kiện, hỏi sếp (AI),
dự báo thời tiết, nút "xoá dữ liệu cũ".

**Thanh trên cùng:** bên trái là thẻ tên app + nút tầng, giữa là ô **🔎 Tìm chỗ ngồi**, bên phải các nút xếp 2 hàng đều nhau:
📍 Bàn của tôi · 🧑 Ngoại hình · 💬 Trò chuyện / 🟢 online · 🌐 EN · 🚪 Đăng xuất (admin có thêm ⚙️ Sơ đồ). Không còn nút "Bản vẽ gốc".
Trên điện thoại: thẻ tên → ô tìm → hàng nút, xếp chồng ở trên cùng.

**Người không online ngồi làm việc tại bàn**, thỉnh thoảng mới đứng dậy (pha cà phê, lấy giấy in, WC, sang bàn đồng nghiệp gần
đó) vài giây rồi **quay về chỗ**; mỗi tầng chỉ 1–3 người đi lại cùng lúc nên văn phòng sinh động mà vẫn thấy mọi người ở bàn. Không
ăn trưa, không tan làm, không có "sếp" đi tuần, không có màn hình "hết ngày làm việc". Người đang được tìm 🔎 về ngay chỗ ngồi.
Người **đang online** thì hiện theo máy của chính họ (vòng xanh 🟢 dưới chân): họ đi đâu, nhân vật đi đó. Nhờ vậy người mới luôn thấy mọi người ở đúng chỗ ngồi.

**Giờ trong app = giờ thật ở Việt Nam** (đồng hồ ☀️ / 🌙 trên thanh trên cùng); trời tối dần sau 17:00 như ngoài đời, nhưng **đèn văn phòng bật**: trong nhà vẫn sáng rõ, chỉ ngoài nhà tối.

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

## Ai ngồi đâu: admin sửa ngay trên bản đồ (không cần file nào)

**Bản chất:** vị trí từng ghế đã vẽ sẵn trên bản đồ, mỗi ghế có **tầng + số ghế**. Admin chỉ nói *ghế nào, ai ngồi*, ngay trong app.
Mỗi thay đổi được **lưu lên server ngay**; trang của mọi người tự cập nhật sau tối đa 30 giây, không phải tải lại.
Không có file Excel / OneDrive nào để giữ (chủ repo, 12/2026: "tôi ko muốn dựa vào file nào cả").

### Đăng nhập admin

1. Đặt biến `ADMIN_KEY` trên Vercel (một lần, xem `docs/DEPLOY.md`). Đây là **mật khẩu admin**.
2. Mở app → ở màn hình đăng nhập bấm **🔐 Đăng nhập admin** (dưới nút "Tham quan") → gõ mật khẩu admin.
3. Vào bản đồ: hàng nút trên cùng có thêm **⚙️ Sơ đồ (admin)**. Bấm vào là mở **trình sắp xếp chỗ**: mặt bằng từng tầng với mọi ghế đánh số (xanh = có người, xám = trống). Bấm một ghế để điền người, sửa tên / dự án / ghi chú / nhãn, 🗑 xoá người, 🔀 chuyển chỗ; hoặc kéo một người thả sang ghế khác (ghế có người thì hai người đổi chỗ). Ô tìm ở trên tìm theo tên, dự án, số ghế.
   - **Mỗi team một màu** (Archi, C&S, M&E, Prefab, BIM Developer, Web Developer, Support), chú thích ở dưới có số người mỗi team. Team lấy từ danh sách YEP 2026; sửa được trong form (ô Team).
   - Nút **📥 Tên có dấu + team cho N người**: bấm một lần để chép đầy đủ họ tên có dấu và team từ danh sách vào sơ đồ. Nút **⚠️ tên chưa có dấu** liệt kê những tên còn lại cần gõ lại.
   - **🖨 In sơ đồ**: khổ A3 ngang, mỗi tầng một trang mặt bằng (số ghế to, họ tên đầy đủ, màu team, chú thích) rồi trang danh sách (ghế, họ tên, team, dự án). Máy đó nhớ quyền admin; muốn bỏ: **⚙️ Sơ đồ → 🚪 Thoát admin**.
   - **📊 Xuất Excel**: tải file `.xlsx` gồm 2 sheet: "Sơ đồ chỗ ngồi" (tầng, ghế, họ tên, team, dự án, ghi chú, nhãn, trống / có người; có lọc) và "Theo team" (số người mỗi team theo tầng), rồi mỗi tầng một sheet "Bản đồ Tầng …" có ảnh mặt bằng (số ghế, họ tên, màu team) và chú thích màu.

**Admin theo tên:** **Pham Xuan Va** là admin sẵn: chỉ cần đăng nhập nhân vật của mình bằng mật khẩu của mình là có
**⚙️ Sơ đồ (admin)**, không cần mật khẩu admin. Thêm người: biến `ADMIN_NAMES` trên Vercel (ví dụ `Nguyen Van A, Tran Thi B`), Redeploy.

Nếu trang đã nhớ sẵn nhân vật (không phải gõ mật khẩu lúc vào), thanh nút trên cùng có **🔐 Admin**: bấm, gõ mật khẩu nhân vật của bạn (hoặc mật khẩu admin) một lần là có ⚙️ Sơ đồ (admin).

Không cần mật khẩu admin: máy đã nhận bạn một lần thì lần sau cứ vào đúng nhân vật của bạn là có ⚙️ Sơ đồ (admin), kể cả sau khi đăng xuất. Người khác đăng nhập nhân vật khác trên máy đó thì không có quyền. Muốn bỏ hẳn: ⚙️ Sơ đồ → 🚪 Thoát admin.

### Sửa chỗ ngồi

| Muốn | Làm |
|---|---|
| Sửa tên / dự án / nhãn (Mới, Thực tập, MEP…) | bấm vào người đó trên bản đồ (hoặc tìm 🔎) → **✏️ Sửa** → **💾 Lưu** |
| Chuyển một người sang ghế khác | bấm người đó → **🔀 Đổi chỗ** → bấm ghế mới (đổi tầng bằng nút tầng nếu cần) → xác nhận |
| Đổi chỗ hai người cho nhau | như trên, bấm vào ghế của người kia: hai người đổi ghế cho nhau |
| Xếp người mới | bấm vào **ghế trống** → gõ tên → **💾 Lưu** |
| Người nghỉ | bấm người đó → **✏️ Sửa** → **🪑 Để trống ghế** |

Mọi người thấy "📋 Thay đổi chỗ ngồi" (🆕 người mới, 🔄 chuyển chỗ, 👋 đã nghỉ). Nhân vật của người được chuyển giữ nguyên ngoại hình.
Hai admin sửa cùng lúc: người lưu sau được báo "người khác vừa lưu", trang tải bản mới rồi sửa lại, không ai ghi đè mất của ai.

### 🖨 In sơ đồ

**⚙️ Sơ đồ (admin) → 🖨 In sơ đồ chỗ ngồi**: mở trang in (khổ A4 ngang), mỗi tầng 2 trang:
1. **Mặt bằng tầng**: mỗi ghế một chấm có **số ghế**, dưới là **tên** (🔵 có người, ⚪ ghế trống);
2. **Danh sách** theo số ghế: số ghế · họ tên · dự án.

Bấm **🖨 In / Lưu PDF** (hoặc Ctrl + P) để in giấy hoặc lưu PDF gửi mọi người.

### Giới hạn hiện tại

Ghế mới hoàn toàn (bàn chưa có trên bản đồ) chưa thêm được trong app: cần vẽ thêm vào file thiết kế `public/index.html`.

## Thông tin cá nhân

Mỗi người đăng nhập bằng **tên + mật khẩu** (lần đầu tự tạo). Nhân vật (ngoại hình, trang phục) và vị trí lần cuối được lưu trên server,
lần đăng nhập sau (kể cả trên máy khác) vào thẳng văn phòng. Tài khoản gắn với **tên**, nên chuyển chỗ không mất tài khoản. Khách
("Tham quan") được lưu trên máy đó.

### 🧧 Đếm ngược Tết

Trong sảnh tầng 1 có bảng LED đỏ đếm số ngày còn lại tới mùng 1 Tết (theo giờ Việt Nam); đứng trong sảnh hoặc sân trước thì hiện thêm dòng "Còn N ngày nữa là Tết …" ở dưới màn hình.

### 🧭 Tour lần đầu với Linh

Lần đầu vào app (mỗi máy một lần), Linh (Nhân sự) đi trước dẫn bạn: lễ tân → pantry → máy in (tầng 8) → phòng IT (tầng 3A) → chỗ
của trưởng nhóm → chỗ của bạn và đồng đội cùng team ngồi quanh. Tới mỗi chỗ Linh nói vài câu; tour chỉ chạy lần đầu khi mới vào (không có nút đi lại), bấm "Bỏ qua" để dừng.
Trưởng nhóm = người có nhãn **Trưởng nhóm** trong ⚙️ Sơ đồ (admin) → bấm ghế → Nhãn.
