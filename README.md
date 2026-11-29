# Nhịp An

[Mở ví thử và bàn chuyên viên](https://nhip-an.minh-nguyen-5105.chatgpt.site)

Mỗi trình duyệt được cấp một ví riêng với 20.000.000 đồng mô phỏng. Chọn người nhận, nhập số tiền rồi xem lại. Chuyển 6.000.000 đồng cho người nhận mới sẽ yêu cầu kiểm tra thêm theo chính sách ngữ cảnh. Chọn dừng để giữ lệnh, sau đó mở bàn chuyên viên để tra cùng mã ca và so sánh hai chính sách. Ví dùng người nhận hư cấu. Tùy chọn ghi bốn số đo thao tác mặc định tắt.

## Chạy trên máy

Dùng Node.js 24 và npm. Lần lượt chạy:

```sh
npm ci
npm run build
node risk/test.mjs
node scripts/smoke.mjs
node scripts/dev.mjs
```

Mở `http://127.0.0.1:8787`. Máy chủ phát triển dùng SQLite trong bộ nhớ. Bản trực tuyến đóng gói giao diện và Worker vào một mô-đun, lưu trạng thái bằng D1. Lược đồ và migration ở `drizzle/`. Hợp đồng API, cookie phiên và khóa chống lặp nằm trong [hợp đồng v1](contracts/v1.md).

## Dữ liệu và công cụ

Mô hình k-NN so bốn đặc trưng với các phiên minh họa do đội xây dựng. Bộ tham chiếu hiện có 12 dòng tổng hợp và 0 người tham gia nghiên cứu. Các kiểm thử kỹ thuật xác nhận luồng ra quyết định và trạng thái ví. Đánh giá khả năng phát hiện lừa đảo thực tế cần bộ dữ liệu và người thử độc lập.

Giao diện dùng HTML, CSS và JavaScript. Backend dùng chuẩn Fetch của Cloudflare Workers, D1 và SQL. Công cụ build dùng esbuild (MIT), runtime phát triển dùng Node.js và SQLite. Phiên bản phụ thuộc nằm trong `package-lock.json`. Đội dùng Codex CLI Business cho đặc tả, mô hình, giao diện, backend và kiểm thử, cùng Codex desktop để điều phối và xuất bản qua Sites. [Nguồn nghiên cứu tham khảo](KHAO-SAT-QUOC-TE.md)
