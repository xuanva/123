# WHVN Smap (trước là 4aLangHa Simulator): notes for Claude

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
  (`scripts/build-finder.mjs`), không sửa tay; logic ở `public/finder.js`. Khoá ghế = tầng + số ghế (`server/roster.js`).
  **Sơ đồ không dựa vào file nào** (chủ repo, 12/2026: "tôi ko muốn dựa vào file nào cả, tôi trực tiếp tạo ra bản đồ và admin thay đổi
  dễ dàng và lưu có thể in ra một sơ đồ dễ hiểu"): admin đăng nhập trong app (🔐 Đăng nhập admin, `POST /api/admin/login`, mật khẩu =
  `ADMIN_KEY`), sửa / đổi chỗ / xếp người vào ghế trống ngay trên bản đồ, mỗi lần lưu gửi cả sơ đồ (`PUT /api/admin/roster/rows`, có
  `base`: lưu xen giữa → 409, không ghi đè); 🖨 In sơ đồ (mỗi tầng: mặt bằng có số ghế + tên, danh sách). Đã bỏ nhập Excel / OneDrive
  (`server/xlsx.js`, link, tải file): không thêm lại. **⚙️ Sơ đồ (admin) mở ngay trình sắp xếp** (chủ repo, 12/2026: "tạo ra một bản đồ đơn giản ngay sau khi mở tab này để admin sắp xếp… xóa người ngồi, điền người ngồi, dữ liệu thông tin và dự án"): `finder.js openAdmin` toàn màn hình: tab tầng, mặt bằng có mọi ghế đánh số (màu theo team, xám nhạt trống), tìm tên / dự án / số ghế, bấm ghế → form bên phải (tên có gợi ý, dự án, ghi chú, nhãn · 💾 Lưu · 🗑 Xoá người · 🔀 Chuyển chỗ), kéo một người thả vào ghế khác = chuyển / đổi chỗ; điền tên người đang có chỗ khác → hỏi chuyển sang (ghế cũ để trống); 🖨 In, 🚪 Thoát admin. **Đọc rõ, in A3** (chủ repo, 12/2026: "khó đọc quá, to rõ ràng hơn, in a3 đọc đc"): `seatMark` chung cho trình sắp xếp và bản in: chấm số to, tên in đậm viền trắng, xuống dòng theo khoảng trống tới ghế bên cạnh, ghế dưới sát quá thì tên nằm trên chấm; bản in A3 ngang, mặt bằng một trang, danh sách trang sau. **Đầy đủ họ tên có dấu** (chủ repo, 12/2026: "thống nhất là tên có dấu đầy đủ họ tên"): nhãn ghế ghi cả họ tên; nút ⚠️ "tên chưa có dấu" liệt kê tên cần sửa. **Mỗi team một màu, có chú thích** (chủ repo, 12/2026, file "Đăng ký tham gia YEP 2026"): `public/finder-teams.js` chỉ giữ họ tên có dấu + team (Bộ môn; khối Support gộp một), không giữ mã NV hay thông tin khác; ghế có trường `team` (server `roster/rows`), không có thì lấy theo tên trong danh sách; màu ở `finder.js TEAM_LIST`, chú thích có số người mỗi team (trình sắp xếp, mỗi tầng trong bản in, cột Team trong danh sách); nút 📥 "Tên có dấu + team" chép tên có dấu và team vào sơ đồ một lần. **Màu team** (chủ repo, 12/2026: "đổi archi cam, str xám đậm, mep xanh dương còn lại màu phù hợp"): Archi cam, C&S xám đậm, M&E xanh dương, Prefab tím, BIM xanh ngọc, Web nâu, Support hồng, chưa có team xanh lá nhạt. **📊 Xuất Excel** (chủ repo, 12/2026: "thêm cho tôi lựa chọn xuất excel"): `finder.js exportXlsx` tạo .xlsx ngay trong trình duyệt (không thư viện, `zipStore`), sheet "Sơ đồ chỗ ngồi" (mọi ghế, lọc được) + "Theo team" (team × tầng) + **mỗi tầng một sheet "Bản đồ Tầng …" có ảnh bản đồ** (chủ repo, 12/2026: "excel nhưng phải có ảnh bản đồ"; `floorSvg` chung với bản in → `floorPng` 2400 px, chú thích màu team ở trên, trang in A3 ngang). Chỉ xuất ra; vẫn không nhập Excel. Trang hỏi thay đổi mỗi 30 s. Test: `test/roster.test.js`.
  **Thanh trên cùng gọn, cân đối** (chủ repo, 12/2026: "bỏ bản vẽ gốc, các item sắp xếp gọn gàng cân đối"): không có nút / phím P
  "Bản vẽ gốc"; `finder.js tidyTop`: các nút bên phải cùng chiều rộng, 2 hàng đều (3 + 3, admin 4 + 3), thứ tự cố định; ô 🔎 ở giữa
  khoảng trống giữa thẻ bên trái và các nút, thiếu chỗ thì nằm ngay dưới thẻ; điện thoại / máy tính bảng: thẻ → ô tìm → hàng nút (không
  đè bảng thang máy ở dưới). Nút mới thêm vào `#tools` thì cho nó một `order` trong `tidyTop`.
  **Người không online ngồi làm việc tại bàn, thỉnh thoảng mới đứng dậy rồi quay lại chỗ** (chủ repo, 12/2026: "di chuyển như npc
  nhưng rất ít rồi quay lại chỗ ngồi, tôi ko muốn nó quá tĩnh"; trước đó: "ngồi làm việc và ko đi đâu cả"): `finder.js` thay `agentsUpdate`
  (mỗi người ngồi 2–7 phút giữa hai lần đi; mỗi tầng tối đa 1–3 người đi cùng lúc; đi pha cà phê / máy in / WC / bàn đồng nghiệp gần,
  đứng 5–13 s rồi về; người đang được tìm 🔎 về ngay chỗ ngồi), tắt `bossUpdate`, không có ngày game (`dayUpdate`: không ăn trưa / tan làm / màn hình hết ngày). Người online đi theo máy họ (`netHide`).
  **Không hiện tiền / thứ không cần** (chủ repo, 12/2026: "nhiệm vụ của app này là tìm kiếm chỗ ngồi"): không xu trên sàn, cấp bậc,
  cửa hàng trang phục (thay bằng 🧑 Ngoại hình miễn phí), hoạt động tại chỗ, nút xoá dữ liệu; không có ô ví 💰 💎 🍀 🛡 ở đầu các bảng (`.wallet`, chủ repo 12/2026: "bỏ tất cả những cái này đi").
  **Tìm có hoạt cảnh sinh động** (cùng lời): `public/finder-search.js` (nút 🔎 / phím `/`, tìm không dấu, lọc tầng / online / mới,
  thang máy → radar → bay tới → ghim + thẻ "Dẫn tôi tới"; mọi thao tác bỏ qua hoạt cảnh), vẽ trên `render` gốc.
  **Thang máy thật hơn** (chủ repo, 12/2026: "hoạt cảnh thang máy chưa đẹp, làm thật hơn"): `finder-search.js lift()` nhìn từ trong cabin
  (trần đèn, bảng số tầng, bảng nút có nút tầng sáng, tay vịn, cửa inox; khe cửa mở là bản đồ thật), số tầng chạy qua từng tầng của toà
  (`BUILDING`, không có tầng 4: 3A), nhanh dần rồi chậm dần, rung nhẹ, ding; chạm / phím bất kỳ = đi nhanh. Dùng cho cả 🔎 và thang máy
  của game (`window.ride`, trừ xe xuống hầm có `text`). Người online: vòng xanh.
  **Giờ = giờ thật Việt Nam** (chủ repo, 12/2026: "thời gian trong game giống thời gian đời thật real time"): `gameHour` theo UTC+7,
  không ghi `SAVE.clock`. Test: `test/roster.test.js` (trang có `finder-search.js`, file parse được).
- **Nhân vật đẹp hơn, tuỳ biến nhiều hơn** (chủ repo, 12/2026: "nhân vật chi tiết và đẹp hơn, lúc đăng nhập thêm nhiều tùy biến"):
  `public/finder-look.js` (chỉ trang tìm chỗ) bọc `drawHair` / `drawTop` / `drawFace` của game (đổ bóng đầu, tóc bóng, mắt có tròng màu,
  mũi, áo có khối, thẻ nhân viên), mở lại tab Quần áo / Phụ kiện (miễn phí) và thêm: màu mắt, mi, son, tàn nhang / nốt ruồi, tóc bóng,
  khuyên tai, dây thẻ, 4 kiểu tóc. **Đồng phục mặc định** (chủ repo, 12/2026: "phần khởi động nhân vật hãy mặc định áo đồng phục nhé, chỉ thay đổi mặt tóc, màu sắc quần giày"): tab chỉ còn Cơ thể · Khuôn mặt · Tóc · Quần · giày; `uniform()` ép áo polo WHVN (`LOOK_DEFAULT` top / shirt / tie), không phụ kiện, khuyên tai, dây thẻ, cả khi mở lại 🧑 Ngoại hình và khi 🎲 Ngẫu nhiên. Khoá mới phải đăng ký vào `LOOK_KEYS` / `LOOK_OPTS`, nếu không `cleanLook` xoá khi lưu.
  Lỗi vẽ thì quay về hàm gốc (không làm đứng bản đồ). Test: `test/roster.test.js`.
- **Trang chính = Tìm chỗ ngồi** (chủ repo, 12/2026: "bỏ task và mọi thứ", ảnh gạch nhiệm vụ, xu, Shop, Bag, Outfits): `/` chuyển
  (302) sang `/finder`; game gốc vẫn ở `/game` (và `/vi.html`). Vercel: `redirects` + rewrite `/game`; Express: cùng hai route.
  Test: `test/roster.test.js` ("home page is the seat finder").
- **Sau mỗi lần sửa, gửi link để chủ repo test** (chủ repo, 12/2026): app chạy ở https://whvnsmap.vercel.app (Vercel tự deploy từ `main`):
  trang chính `/` (tìm chỗ, EN), `/tim-cho` (VI), game gốc `/game`. Ghi kèm link thẳng tới chỗ vừa sửa và nhắc Ctrl + F5.
- **Admin theo tên** (chủ repo, 12/2026: "add Pham Xuan Va là Admin luôn"): `server/app.js ADMIN_NAMES` (mặc định Pham Xuan Va, thêm
  người bằng biến `ADMIN_NAMES`, cách nhau dấu phẩy). Đăng nhập bằng mật khẩu nhân vật của chính họ là có quyền admin: trang gửi mật khẩu
  vừa gõ tới `POST /api/admin/login {name, password}`, server so với `claims/<key>` (PBKDF2 như trang) rồi trả token `u.<tên>.<chữ ký
  HMAC bằng ADMIN_KEY>` (không lộ ADMIN_KEY); **Không hỏi mật khẩu admin** (chủ repo, 12/2026: "tôi ko muốn admin cần mật khẩu cứ là nhân vật của tôi là sửa đc"): token lấy lúc đăng nhập nhân vật giữ trên máy kể cả sau khi đăng xuất, bật mỗi khi đúng nhân vật đó vào (`finder.js tokName`); nhân vật khác vào thì tắt (giữ token). Server vẫn phải kiểm tra mật khẩu nhân vật một lần: không cấp quyền chỉ theo tên. Máy chưa có token mà trang nhớ sẵn nhân vật thì thanh nút trên có **🔐 Admin** (chủ repo, 12/2026: "tôi muốn phần chỉnh chỗ của ADMIN trong này luôn"): gõ mật khẩu nhân vật (hoặc `ADMIN_KEY`) một lần → ⚙️ Sơ đồ (admin). Nút vẫn hiện khi `/api/config` lỗi (Pham Xuan Va có sẵn trong trang); máy chủ lỗi 5xx thì báo mở `/api/health`. Test: `test/roster.test.js` ("admin by name").
- **💡 Buổi tối có đèn** (chủ repo, 12/2026: "buổi tối thì có đèn nhé tối quá"): `finder.js` thay `drawNight` ở tầng 8 / 3A: đèn trần
  lưới 38 đơn vị trong phần nhà (theo bản vẽ tầng), sáng đều, bàn có người hơi sáng màn hình; chỉ ngoài nhà tối. **Đèn vàng dọc cả dãy bàn** ("đèn vàng theo cả dãy luôn"): mỗi dãy (`FL.desks` dài ≥ 40) một đèn thả dài màu vàng ấm. Tầng 1 (ngoài trời), B1: như game.
- **🩺 `/api/health`** (chủ repo, 12/2026: "check database"): xem database có kết nối được không, chạy cả khi app không khởi động
  được (`api/index.js` gọi trước `getApp`; `server/health.js`). Ghi địa chỉ database, token chỉ "đã đặt (n ký tự)", không bao giờ in token.
  Turso 404 = database không tồn tại; 401 = token sai. Test: `test/health.test.js`.
- **🔑 Mật khẩu admin đặt trong app** (chủ repo, 12/2026: "ko ở trong game ấy, hiện tại ai cũng có thể mở"):
  ⚙️ Sơ đồ → 🔑 Mật khẩu admin; server chỉ giữ hash (`settings.admin_pw`, PBKDF2, có số phiên bản `v`). Đã đặt thì `ADMIN_KEY` không
  mở admin nữa (chỉ dùng để ký token); đăng nhập trả token `p.<v>.<chữ ký>`, đổi mật khẩu thì mọi token cũ hết hiệu lực. Sai 5 lần → chờ
  1 phút. Link "🔐 Đăng nhập admin" ở màn hình đăng nhập chỉ hiện khi có `?admin` trên địa chỉ. **Không ghi mật khẩu thật vào repo**
  (kể cả test). Test: `test/roster.test.js` ("admin password set in the app").
- **💾 Ghi nhớ đăng nhập** (chủ repo, 12/2026: "xóa coin, thêm lưu đăng nhập cho lần sau"): ô "Ghi nhớ đăng nhập trên máy này" (bật sẵn)
  dưới mật khẩu; `finder.js` giữ `localStorage.xv_remember` = { key, name, look } (không có mật khẩu, 60 ngày) từ lần đăng nhập
  (`sessionStorage.whvn_go`) và lần sau đặt lại `whvn_go` trước khi game chạy = vào thẳng. 🚪 Đăng xuất thì quên. Nút "Tiếp tục tham
  quan (khách)" không ghi ngày / cấp bậc / coin.
- **Mỗi người một nhân vật online** (chủ repo, 12/2026: "ở đâu ra mấy ông này vậy", 3 nhân vật Xuan Va): một người mở nhiều tab / máy
  thì `POST /api/room` chỉ trả máy gửi tin gần nhất (theo tên chỗ ngồi `presence.s`, không dấu); trang hỏi không thấy các máy khác
  của chính mình. Khách (không có chỗ) không gộp. Test: `test/api.test.js` ("one character per person").
- **🧭 Tour lần đầu với Linh** (trước là chị Giang; chủ repo, 12/2026: "Giang sửa thành ms. Linh", rồi "Linh thôi, xưng hô bạn mình": tên chỉ ghi **Linh**, xưng **mình**, gọi người dùng là **bạn**, không dùng chị / em) (chủ repo, 12/2026: "lúc mới vào hãy để chị Giang dẫn đi Tour lần đầu: nhân vật dẫn đi lễ tân, pantry,
  máy in, phòng IT, chỗ của trưởng nhóm và đồng đội"): `finder.js tourStart` thay `startTutorial`; chạy một lần mỗi máy (`localStorage.xv_tour`),
  nút **🧭 Tour** chạy lại, "Bỏ qua" dừng. Linh · Nhân sự (`GUIDE` = Ngô Ngọc Khánh Linh: nhân vật ở chỗ ngồi của chị, không có thì dáng nữ mặc định; ẩn ở bàn khi đang dẫn; hộp thoại `showDialog('linh')`, `speaker('linh')`) đi trước trên đường của
  bạn, dừng nói vài câu : lễ tân, pantry, máy in (tầng 8, theo `FL.zones`), phòng IT (3A), trưởng nhóm (ghế có nhãn
  **Trưởng nhóm** `l` cùng team; admin gắn nhãn trong trình sắp xếp), chỗ của bạn + tối đa 4 đồng đội cùng team gần nhất. Xếp chặng để ít đi
  thang máy. Không có chỗ ngồi → kết thúc ở khu làm việc chung. Test: `test/roster.test.js`.
- **📐 Tầng 1 theo mặt bằng thật** (chủ repo, 12/2026: "mặt bằng t 1 nó như này, hãy tuân theo", bản vẽ có S = 50 / 166 / 215 / 95 m²): nhà 27,2 × 31,7 m (rot 383–480 × 239–352, mặt Láng Hạ ở dưới; `F1.poly` có phần lồi lên phía bắc, `y0` 590). Lõi bên trái: thang bộ + thang hàng ở sau, WC nam (cửa từ lối nhỏ giữa thang hàng và thang khách) / WC nữ (cửa ra sảnh), 3 thang khách xếp dọc quay ra hành lang thang máy (rot 416–425); phòng 50 m² sau-trái, 166 m² sau-phải (gạch chéo như bản vẽ), 215 m² trước-phải = Agribank + VIB, 95 m² trước-trái = sảnh (lễ tân ở cuối sảnh, cây thông bên trái, vách vàng chanh bên phải) + dốc xuống B1 ở góc trái. Ghi diện tích "S = … m²" trên sàn như bản vẽ. **Lối đi** (chủ repo, 12/2026: "đây là lối đi", vẽ vòng quanh 3 thang khách): từ hành lang thang máy vòng qua chân dãy thang, đi lên giữa WC và dãy thang (rot 395,5–401) tới thang bộ; cửa WC nam / nữ mở ra lối này. **Khu văn phòng mở rộng** (chủ repo, 12/2026: "mở rộng tầng 1 khu văn phòng như này", khoanh cả nửa trái): khu văn phòng = toàn bộ phần bên trái tới vách x 436,6 (phòng 50 m², lõi, hành lang, sảnh 95 m²), phòng 166 m² lùi sang phải (rot 438–480). Mặt bằng này thay cho các phác thảo trước.
- **🏢 Tầng 1 giống đời thật** (chủ repo, 12/2026: "tôi muốn xây dựng lại giống đời thật, đây là toàn nhà, mũi tên chỉ vào lối vào", 2 ảnh phố): mặt tiền HAREC từ trái qua: **lối vào sảnh ở góc trái** · Agribank · VIB, bậc thềm, xe máy đỗ trước, CẤM ĐỖ. Sảnh = dải bên trái từ cửa lên tới cuối nhà; **3 thang máy xếp dọc sát tường trái, lễ tân chữ L ngay dưới thang** (chủ repo, 12/2026: "thang và lễ tân như này"); dải trái: **dốc xuống B1 chỉ đoạn đầu sát mặt tiền, phía trên là lối đi từ sảnh qua WC tới thang bộ** (chủ repo, 12/2026); hai ngân hàng chạy suốt chiều sâu nhà (khối nhà phố `B1L` tách ra để chừa HAREC). Đổi bố trí thì thử `findPath` từ `start` tới thang máy và xuống B1.
- **🧧 Đếm ngược Tết ở sảnh tầng 1** (chủ repo, 12/2026: "tại sảnh hãy để thêm dòng đếm ngược số ngày còn lại cho đến nghỉ tết âm lịch"): `finder.js tetSetup` vẽ bảng LED đỏ trong sảnh HAREC ("TẾT ĐINH MÙI · CÒN N NGÀY") và hiện dòng `#tetChip` khi đứng trong sảnh / sân trước; đếm theo ngày giờ Việt Nam tới mùng 1 Tết (`TET`, 2027–2031), 7 ngày đầu năm ghi "Chúc mừng năm mới". Có lịch nghỉ chính thức thì đổi ngày trong `TET`. Ảnh thật của chủ repo (mặt tiền, toàn cảnh, sảnh) là chuẩn cho tầng 1: lối xuống hầm có biển Agribank + P, cửa sảnh "OFFICES" số 4, bồn cây hai bên bậc, Chic-Land (nhà trắng có vòm, vườn mái) bên trái, nhà mái xanh + toà Agribank bên phải, sảnh sàn đá sáng, vách vàng chanh có bảng danh sách công ty, cây thông Noel cạnh lễ tân.
- Trả lời chủ repo bằng tiếng Việt, ngắn gọn. `npm test` phải pass trước khi push.
