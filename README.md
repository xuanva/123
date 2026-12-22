# WHVN Smap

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

### Đồng bộ real time với database

- **Đọc (thấy người khác):** trang giữ sẵn một bản danh sách nhân vật và chỉ hỏi server *"có gì đổi từ lúc X?"*. Câu hỏi đi
  kèm luôn request ai-đang-online (~1,2 s), nên **không tốn thêm request** nào. Ngoại hình, cấp bậc của đồng nghiệp cập nhật
  sau ~1–3 giây (trước là 20 giây). Không có phòng online thì trang tự hỏi mỗi 4 giây.
- **Ghi (lưu tiến độ):** game lưu mỗi 3 giây (trước 15 giây) và khi rời trang. Shim bỏ qua lần lưu không có gì mới; thứ chỉ
  "chạy đều" (vị trí, đồng hồ game, thời gian chơi) gửi tối đa 30 giây một lần. Đứng yên = 0 lần ghi; nhận xu = ghi sau < 3 giây.
- **Xoá** một tài liệu để lại "bia mộ" (`data = 'null'`) để các máy khác biết nó đã bị xoá.
- Vì sao không dùng WebSocket: server trên Vercel chạy nhiều bản cùng lúc và Turso không báo thay đổi, nên "hỏi phần thay
  đổi" là cách chắc chắn và rẻ nhất (mỗi lần hỏi chỉ đọc vài dòng nhờ chỉ mục `updated_at`).

Không có server (mở file trực tiếp) thì game vẫn chơi được một mình, như trên claude.ai khi chưa đăng nhập.

Thay đổi so với file thiết kế gốc (chỉ những dòng này):

- (Trang tìm chỗ) Nhân vật vẽ chi tiết hơn: polo tay ngắn thấy cẳng tay, ngón tay, đồng hồ, tai, sợi tóc, nếp áo, ly quần, đế và dây giày. Admin: nhãn dự án trên ghế, tô màu / lọc theo dự án; Excel và bản in có thêm bảng theo dự án.

- Vẽ chi tiết hơn (chủ repo, 12/2026: "chi tiết hóa và đẹp các building và đồ đạc cây cối"): cây nhiều lớp lá, chậu cho cây nhỏ; cây phố có ô lưới gốc cây và tán dày; dải phân cách Láng Hạ có cỏ, bụi, hoa, cây; mái nhà có gờ sáng / tối và tấm mái; đồ nội thất có bóng đổ; ghế văn phòng có chân sao, tay vịn. Ghế nhân sự / Tổng Giám đốc ghi đủ họ tên có dấu.

- Ngoại hình 3 sếp (`bossLook`, chủ repo 12/2026): sếp Quyết tóc đen rẽ ngôi, đeo kính, áo khoác xanh lá ("sếp Quyết áo khoác xanh lá cây"); sếp Quý (Ma Ngọc Quý) tóc dựng đen (các chỏm tóc ngắn dựng quanh vòm đầu, không thành hình tam giác; "tóc dựng sửa như này", "nó giống như hình tam giác ấy"), đeo kính, áo đồng phục; sếp Lâm (Trương Bảo Lâm) áo hoodie, không kính, tóc ngắn đen. Nếu sếp tự chỉnh nhân vật của mình thì app dùng nhân vật sếp tự chỉnh.

- Tầng 8, mỗi bàn làm việc (`deskItems`): 2 màn hình, bàn phím + chuột, kệ sách nhỏ một bên, 2–3 đồ văn phòng phẩm ngẫu nhiên nhưng cố định theo ghế (cốc, ống bút, giấy note, điện thoại, cây nhỏ, file, máy tính bỏ túi, đèn) (chủ repo 12/2026).

- Tầng 8, KHO (chủ repo 12/2026: "khu này sửa như này"): KHO bên trái, lối đi giữa từ cửa dưới lên tới tường trên, bên phải 2 phòng nhỏ (trên / dưới) có cửa ra lối đi, phòng dưới theo phác thảo xanh lá: bàn bậc thang (một cạnh trái ngắn, mặt bàn dưới ghế, cạnh dưới chạy tới vách trái), ghế Tuyết HR quay xuống bàn, vách hai bên lối đi liền mạch, KHO và phòng dưới mở cửa ở vách dưới, đầu lối đi để hở không cửa ("vách liền mạch, xóa cửa này"); cửa vẽ có cánh + cung mở như bản vẽ (KHO, 2 phòng nhỏ, phòng Nhân sự, phòng Tổng Giám đốc), phòng Tổng Giám đốc bỏ cửa trên, góc trên trái bo cong ("đây là vị trí cửa, lưu ý những đường cong"); phòng Nhân sự kéo xuống sát vách phòng Tổng Giám đốc (sàn gỗ liền), cửa ở chân vách trái, mở vào phòng ("sửa sàn theo và lưu ý vị trí này"); cửa phòng nhỏ dưới ở chân vách lối đi; vách dưới KHO dời xuống thẳng hàng vách thang bộ, cửa KHO ở đầu trên vách lối đi ("di chuyển vách và thay đổi vị trí cửa"); bàn phòng nhỏ dưới là bàn thẳng, ghế phía trên quay xuống, giống phòng Nhân sự ("bàn phòng nhỏ giống phòng to"); 2 phòng nhỏ lát sàn gỗ, sàn gạch xám của hành lang chạy thẳng lên tới tường trên ("phòng 1 2 dùng sàn gỗ, sàn A sẽ chạy thẳng vào trong"); phòng 2: bàn thẳng sát vách trái, thêm bàn dọc vách phải có một ghế trống (thay tủ cao), cây dời sang giữa ("sửa các bàn này một chút, bàn bên phải có ghế"); Tuyết HR ngồi bàn bên phải (ghế đẩy xuống một chút), bàn bên trái là chỗ của Trần Thị Mai Hương (Finance, Senior Finance Advisor, nhân viên mới); phòng nhỏ trên cũng là KHO (nhãn KHO, kệ, thùng hàng; "cuối cùng này cũng là kho"); phòng Tổng Giám đốc: bỏ cửa vách trái, vách trái thẳng liền (tường đặc), sàn gỗ bo theo góc cong, ("bỏ cửa vách đi thẳng sàn bo theo tường"); cửa ở chân vách trái, mở vào trong phòng ("cửa sang bên này", "mở vào trong"); sàn gạch xám lễ tân / máy in / hành lang vẽ chung một lưới (`tileU`), mạch gạch thẳng hàng, không còn đường nối lệch ("sàn làm đẹp chút"); sảnh phụ đóng kín vách phải và vách dưới, chỉ vào từ sảnh thang máy ("đóng khu vực này lại"); vách dưới sảnh phụ và vách trên phòng họp là một bức tường ("2 tường này là 1"); thang máy ở sảnh phụ sát tường trái và tường dưới, cửa quay vào sảnh phụ ("thang máy dịch về tường và mở hướng A"), tủ cao dọc bên phải, chậu cây ở góc dưới ("ảnh bao gồm vị trí cửa đồ nội thất như sau"); tường trên không có cửa sổ.

- Áo đồng phục mặc định (polo xanh navy) vẽ theo ảnh chủ repo gửi: cổ navy viền trắng, nẹp 2 cúc trắng, viền tay áo trắng, logo WH vàng (vẽ theo file icon) + chữ trắng "WOH HUP / VIET NAM" ở ngực trái.
- Tầng 8: treo dây cờ Việt Nam nhỏ theo phác thảo của chủ repo (các dây võng từ vách kính tới vách gỗ lễ tân; trước 2 phòng họp không treo cờ; vách trưng bày gỗ cong cạnh lễ tân thay bằng một sofa (quay về lễ tân) và một bàn thấp có chậu cây) và đặt cây thông Giáng sinh cạnh chữ Lễ tân (thay chậu cây).
- Tầng 1: bỏ chữ diện tích "S = … m²"; thêm tường theo đánh dấu của chủ repo (hành lang thang máy có cửa vào dải sau, dưới WC, cạnh cây thông); thang hàng dời xuống sát dãy 3 thang khách, cửa quay sang lối đi; dãy 3 thang khách cửa quay sang phải ra hành lang thang máy; tường trên hành lang thang máy đóng kín; 2 bãi xe máy dọc hai bên toà nhà; Agribank và VIB đóng cửa (mặt kính liền); thang hàng xoay 90° sang phải, cửa quay lên; vách cạnh dốc B1 chỉ đúng đoạn đánh dấu, thẳng hàng vách dốc, cây thông ra sảnh cạnh cửa vào.
- thêm `<script src="claude-shim.js">` và `<script src="lang.js">` (nút 🌐 VI / EN) trước `</head>`;
- link mời bạn (`GAME_URL`) = địa chỉ của app thay cho link claude.ai; 4 câu chữ nhắc "claude.ai" đổi cho đúng;
- tầng 8, phòng họp: vách gỗ (tường loại `'w'`), chia đôi thành Phòng họp 1 / Phòng họp 2 bằng vách gỗ, mỗi phòng một cửa ra lối đi ngay cạnh góc bo cong, vẽ kiểu bản vẽ: cánh cửa mở vào trong + đường cung (`MEET_DOORS`, theo phác thảo của chủ repo), bàn 9 chỗ + màn hình, hai góc phía lối đi bo cong (`MEET_CURVE`) (chủ repo 12/2026: "phòng họp được tạo bởi vách gỗ, có cửa ra vào chia đôi thành 2 phòng, bo cong các góc hướng ra trục đi");
- tầng 8, khu lễ tân · phòng họp · máy in: sàn gạch xám khổ lớn, cả hành lang cạnh phòng Nhân sự và dải dưới sảnh phụ; phần còn lại sàn gỗ (chủ repo 12/2026: "phần này gạch xám lớn, còn lại sàn gỗ", "gạch xám");
- tầng 1, mặt tiền HAREC theo ảnh phố của chủ repo (12/2026: "xây dựng lại giống đời thật… mũi tên chỉ vào lối vào"): từ trái qua phải lối vào sảnh toà nhà (cửa ở góc trái, lễ tân bảo vệ sát tường trái), Agribank (ATM cạnh cửa), VIB; cột đá đỏ nâu, mái bạt trắng trên hai ngân hàng, bậc thềm đá suốt mặt tiền, xe máy đỗ trước bậc + dây đỏ + biển CẤM ĐỖ, ô tô đen bên trái; sảnh là dải bên trái từ cửa lên tới cuối nhà: 3 thang máy xếp dọc sát tường trái, cửa thang quay vào sảnh, quầy lễ tân chữ L ngay dưới thang, hai ngân hàng chạy suốt chiều sâu nhà (chủ repo 12/2026: "thang và lễ tân như này", ảnh khoanh); dải bên trái: dốc xuống B1 chỉ còn đoạn đầu sát mặt tiền, phía trên là lối đi từ sảnh (dưới thang máy) qua WC tới thang bộ ở cuối nhà (chủ repo 12/2026: "lối xuống b1 tí này thôi, trên lối đi là trục đi ra thang bộ đi qua wc tới thang bộ"); nhân vật xuất hiện trước cửa sảnh; khối nhà bên phải không còn ghi "VIB Lang Ha";
- tầng 1, thêm theo ảnh phố / toàn cảnh / sảnh của chủ repo: biển Agribank + P trên lối xuống hầm, biển "OFFICES" số 4 trên cửa sảnh, bồn cây hai bên bậc thềm, nhà bên trái là Chic-Land (trắng, cửa vòm, vườn mái, ô dù, xe máy, biển CẤM VÀO) thay cho "The Pearl Hotel", nhà mái xanh và biển AGRIBANK bên phải, sảnh sàn đá sáng khổ lớn, vách vàng chanh có bảng danh sách công ty, cây thông Noel cạnh lễ tân;
- tầng 1 vẽ lại theo mặt bằng tầng 1 chủ repo gửi (12/2026: "mặt bằng t 1 nó như này, hãy tuân theo"): nhà sâu hơn (27,2 × 31,7 m), lõi thang bộ / thang hàng / WC / 3 thang khách bên trái, phòng 50 m², 166 m², 215 m² (Agribank, VIB), sảnh 95 m² có dốc xuống B1; khu văn phòng mở rộng hết nửa trái tới vách của khu 215 m², phòng 166 m² lùi sang phải; ghi diện tích trên sàn; thay cho bố trí theo phác thảo trước;
- tầng 8, lối đi trước phòng họp: bỏ dải khung giải thưởng và chữ "PROJECTS · AWARDS" (chủ repo 12/2026: "xóa mấy cái từ bản vẽ hoàn công đi");
- tầng 8, khu sofa · máy in: bỏ 4 bàn tròn + ghế (`LOUNGE_TABLES=[]`, chủ repo 12/2026: "xóa mấy cái ghế này đi"); bỏ chữ "SOFA AREA · PRINTER", thay bằng nhãn nhỏ "PRINTER" ngay trên máy in, khu tên "Printer area" ("bỏ chữ khu sofa máy in để đúng chỗ");
- lưu tiến độ mỗi 3 giây thay cho 15 giây (2 dòng `setInterval`, xem "Đồng bộ real time");
- nút "Original plan": không vẽ khi chưa có ảnh bản vẽ (tránh đứng màn hình). Ảnh cần chép vào `public/img/` (xem `public/img/README.md`).
- Tầng 8 (chủ repo, 12/2026): vách gỗ sau dãy tủ / máy in và dọc lối đi giữa hai cụm bàn; quầy máy in chỉ còn **1 máy in**, phần còn lại là tủ (điểm lấy giấy in dời ra hành lang phía dưới).
- Tên app (chủ repo, 12/2026): "4aLangHa Simulator" → **WHVN Smap**, chữ **S** màu đỏ (`#e53935`) ở logo đăng nhập, thanh trên cùng và chữ vẽ trên sàn sảnh tầng 3A.

## 🔎 Tìm chỗ ngồi (`/tim-cho`): bản dành cho người mới

**Trang chính (`/`) mở thẳng bản Tìm chỗ ngồi** (`/finder`, tiếng Việt `/tim-cho`). Game đầy đủ (nhiệm vụ, xu, cửa hàng) vẫn ở `/game`.

Bản sao của game chỉ giữ phần tìm chỗ: bản đồ, **🔎 tìm đồng nghiệp có hoạt cảnh** (thang máy nhìn từ trong cabin: bấm nút tầng, cửa inox đóng, số tầng chạy, ding, cửa mở ra tầng mới → radar → camera bay tới → ghim, đèn rọi),
dẫn đường, online (vòng xanh), chat, ngoại hình, đăng nhập; **giờ = giờ thật Việt Nam**. Bỏ nhiệm vụ, xu (cả xu trên sàn), cửa hàng,
cửa hàng trang phục, cấp bậc, câu hỏi, việc được giao, hỏi sếp. **Ai ngồi đâu do admin sửa ngay trên bản đồ** (🔐 Đăng nhập admin → bấm người → ✏️ Sửa / 🔀 Đổi chỗ,
bấm ghế trống để xếp người), lưu lên server, trang của mọi người tự cập nhật sau tối đa 30 giây; không dùng file Excel / OneDrive.
**🖨 In sơ đồ**: mỗi tầng một mặt bằng có số ghế + tên và một danh sách.
Thanh trên cùng gọn: không còn "Bản vẽ gốc", các nút cùng cỡ xếp 2 hàng đều, ô 🔎 ở giữa (điện thoại: thẻ → ô tìm → hàng nút). Hướng dẫn cho quản trị: [docs/TIM-CHO.md](docs/TIM-CHO.md).

- `public/tim-cho.html` (VI) và `public/finder.html` (EN) được **tạo tự động** từ trang game (`npm run build`); phần riêng nằm ở
  `public/finder.js` (tắt phần chơi, áp sơ đồ, bảng quản trị), `public/finder-search.js` (tìm kiếm + hoạt cảnh, vòng online, giờ thật), `public/finder-look.js` (nhân vật chi tiết hơn, tạo nhân vật nhiều tuỳ chọn) và `server/roster.js` (lưu sơ đồ, tìm thay đổi).
- API: `GET /api/roster.js` (trang nạp trước game), `GET /api/roster?v=` (kiểm tra mỗi 30 s), `POST /api/admin/login`,
  `GET /api/admin/roster`, `PUT /api/admin/roster/rows` (cả sơ đồ + `base` = bản đang sửa; người khác lưu xen giữa → 409; cần `ADMIN_KEY`).

## Tiếng Việt / English (🌐 VI · EN)

- `public/index.html` = bản tiếng Anh (file thiết kế), `public/vi.html` = bản tiếng Việt, **tạo tự động** từ file thiết kế +
  từ điển `i18n/vi.json` (khoảng 2.150 câu). Không sửa tay `vi.html`.
- Nút 🌐 VI / 🌐 EN ở hàng nút trên cùng và ở màn hình đăng nhập (`public/lang.js`). Lựa chọn nhớ trong máy; tiến độ chơi
  dùng chung cho hai bản.
- Sửa một câu dịch: sửa trong `i18n/vi.json` (bên trái là câu tiếng Anh gốc, bên phải là tiếng Việt), rồi chạy:

```bash
npm run build
```

- Sửa file thiết kế `index.html` xong cũng phải chạy lệnh trên (test báo lỗi nếu `vi.html` cũ). `node scripts/build-vi.mjs --list`
  ghi các câu chưa có bản dịch vào `i18n/untranslated.txt`.
- Vì sao vài chữ vẫn tiếng Anh: tên khu (Reception, Lift lobby…), tên loại đồ (Clothes, Accessory) là "khoá" mà code dùng để
  so sánh khi tính nhiệm vụ; dịch chúng sẽ làm hỏng luật chơi, nên script tự giữ nguyên. Tên người, lệnh Revit và các bài
  luyện tiếng Anh (English for BIM) cũng giữ tiếng Anh có chủ ý.

## Biến môi trường

| Biến | Dùng cho |
|---|---|
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | database trên mạng (bắt buộc khi đưa lên Vercel). Không đặt thì dùng file SQLite |
| `ANTHROPIC_API_KEY` | bật 🎓 Ask. Không có thì sếp "đang họp" |
| `AI_MODEL` (mặc định `claude-opus-5-5`), `AI_DAILY_LIMIT` (mặc định 30) | model và số câu hỏi mỗi người mỗi ngày |
| `ADMIN_KEY` | mật khẩu admin: 🔐 Đăng nhập admin ở màn hình đăng nhập (hoặc mở một lần với `?admin=KEY`) → sửa / đổi chỗ ngồi, in sơ đồ, reset tài khoản nhân vật |
| `ADMIN_NAMES` | (tuỳ chọn) thêm người là admin theo tên, cách nhau dấu phẩy; **Pham Xuan Va** luôn là admin. Họ đăng nhập bằng mật khẩu nhân vật của mình |
| `PORT` | cổng khi chạy `npm start` (mặc định 3000) |

## Đưa lên Vercel

Hướng dẫn từng bước (Turso, token, biến môi trường): [docs/DEPLOY.md](docs/DEPLOY.md). Tóm tắt:

1. Import repo vào Vercel (không cần build command, `vercel.json` đã cấu hình: trang ở `public/`, API ở `api/index.js`).
2. Tạo database Turso, đặt `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN`; tuỳ chọn `ANTHROPIC_API_KEY`, `ADMIN_KEY`.
3. Deploy, gửi link cho đồng nghiệp: nút "🔗 Copy invite link" trong game copy đúng link này.

## Kiểm tra

```bash
npm test
```
