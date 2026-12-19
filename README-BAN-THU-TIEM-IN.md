# Ryo House POS — bản thử riêng cho tiệm in (quét QR bằng camera)

Bản này dựa trên Ryo House POS 2.0.2 (GPL-3.0, duytruongt/ryohouse-pos), thêm:

1. **Nút "Quét QR" ở màn bán hàng**: mở camera điện thoại/máy tính, quét QR trên tem là tự thêm vào đơn, quét liên tục không cần đóng. Có tiếng bíp/rung, nút đèn pin nếu máy hỗ trợ.
2. **In tem QR**: màn In tem có chọn Loại mã = Mã QR (mặc định) hoặc Mã vạch. Tem QR in kèm mã chữ bên dưới.
3. **Danh mục mẫu tiệm in**: `scripts/seed-printshop.mjs` tạo 10 dịch vụ/vật tư mẫu (decal PP, bạt Hiflex, tờ rơi A5, danh thiếp, tem decal, cán màng, bế tem, thiết kế, giấy A4) với mã QR dạng `ITT-...`. **Giá là giá thử, sửa lại theo giá thật.**

## Điều kiện để camera chạy (quan trọng)

Trình duyệt chỉ cho mở camera khi trang chạy **HTTPS** hoặc **localhost**:

- Cài lên **VPS có tên miền + HTTPS** (cách khuyên dùng): điện thoại vào bằng 4G/Wi-Fi đều quét được.
- Chạy trên **máy Windows tại quầy** (localhost): camera của chính máy đó quét được.
- Mở qua **IP mạng LAN dạng http://192.168...**: camera sẽ bị trình duyệt chặn. Đây là quy định của trình duyệt, không sửa bằng code được.

## Cài lên VPS (Docker, từ mã nguồn này)

```bash
docker build -t holo-pos-tiem-in .
# rồi chạy theo docs/user-guide/cai-dat-may-chu-vps.md, thay image ghcr.io/duytruongt/ryohouse-pos bằng holo-pos-tiem-in
```

## Chạy thử trên máy tính (cần Node >= 26, pnpm 10)

```bash
pnpm install
pnpm build
POS_DATA_DIR=./data POS_WEB_DIR=apps/web/dist POS_PORT=47820 node apps/server/dist/main.cjs
# mở http://127.0.0.1:47820, tạo cửa hàng + tài khoản chủ
```

## Tạo danh mục mẫu tiệm in

```bash
POS_URL=http://127.0.0.1:47820 POS_USER=admin POS_PASS=<mật khẩu chủ> node scripts/seed-printshop.mjs
```

Chạy lại nhiều lần không bị trùng (mã đã có sẽ bỏ qua).

## Quy trình thử

1. In tem → chọn sản phẩm → Loại mã: Mã QR → khổ tem → In.
2. Bán hàng → mở ca → bấm **Quét QR** → cho phép camera → đưa tem vào khung.
3. Quét được sẽ bíp và thêm 1 vào đơn; dịch vụ tính theo m² thì sửa số lượng (vd 1,5) sau khi quét.
4. Thanh toán tiền mặt/chuyển khoản VietQR, in phiếu 58/80mm như bản gốc.

## Đối soát ngân hàng tự động (SePay/Casso)

Khách quét VietQR (số tiền + mã đơn "TT ..." tự điền), tiền vào tài khoản thì SePay/Casso gọi webhook về phần mềm, màn thanh toán tự báo "Đã nhận đủ" và tự hoàn tất đơn.

- Webhook SePay: `POST /api/v1/bank/webhook/sepay`, xác thực API Key (`Authorization: Apikey <khóa>`).
- Webhook Casso: `POST /api/v1/bank/webhook/casso`, xác thực `secure-token: <khóa>`.
- Khóa đặt ở biến môi trường `POS_BANK_WEBHOOK_KEY` (tối thiểu 8 ký tự), khai cùng một khóa trên SePay/Casso.
- Cần địa chỉ HTTPS công khai (bản VPS) thì SePay/Casso mới gọi vào được; chạy trên máy tại quầy thì chưa nhận webhook thật, vẫn kiểm tra tiền tay như cũ.
- Giao dịch trùng bị bỏ qua, chuyển thừa tiền bị đánh dấu sai số tiền, nội dung không có mã đơn vẫn lưu để đối soát tay (xem trong Cài đặt → Đối soát ngân hàng).
- Thử không cần SePay: đăng nhập chủ, gọi `POST /api/v1/bank/simulate` với `{"draftId": "..."}` để giả lập tiền vào.

## Giới hạn đã biết

- Chưa có: tính giá tự động theo khổ × chất liệu, tiền cọc, duyệt mẫu, trạng thái sản xuất, hẹn giao, hóa đơn điện tử.
- Camera trên iPhone dùng bộ giải mã QR dự phòng (jsQR): quét QR tốt, mã vạch 1D nên dùng máy quét USB.
- Phần mềm gốc còn rất mới, không bảo hành. Chạy song song với phần mềm hiện tại và bật sao lưu ngoài trước khi dùng dữ liệu thật.
