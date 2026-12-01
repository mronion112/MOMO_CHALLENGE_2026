# Vận hành ba phiên Codex CLI cho TechIn Bank

Mở một terminal cho mỗi vai. **A** làm chủ hợp đồng, backend, tích hợp và bản phát hành. **B** xây mô hình, dữ liệu và phép đo. **C** làm giao diện người gửi, bàn xử lý ca và bằng chứng trải nghiệm. Cả ba đọc [kế hoạch sản phẩm](KE-HOACH.md). Trưởng nhóm quyết định phạm vi, giữ tập kiểm tra mù, làm việc với người thử, duyệt quyền triển khai và nộp bài.

| Vai và lane đã cấu hình | Thư mục làm việc | Nhánh | Prompt mở đầu |
|---|---|---|---|
| A · business-01 | `D:\Momo contest` | `main` | [A · Nền tảng và phát hành](vai/A.md) |
| B · business-02 | `D:\Momo contest-ai` | `role/ai` | [B · AI và dữ liệu](vai/B.md) |
| C · business-03 | `D:\Momo contest-web` | `role/web` | [C · Trải nghiệm và kiểm thử](vai/C.md) |

## Khởi động trên máy Windows đã cấu hình

Ba script `business-01.cmd`, `business-02.cmd` và `business-03.cmd` sẵn có của người dùng được thiết kế để đăng nhập. Chúng dùng các hồ sơ `%USERPROFILE%\.codex-accounts\business-01` đến `business-03`. Trình khởi động dự án dùng trực tiếp đúng ba hồ sơ đó. Tại lần kiểm tra ngày 28/11/2026, CLI báo cả ba đã đăng nhập qua ChatGPT, API tài khoản trả ba danh tính khác nhau thuộc loại `team` và máy chủ trả được hạn mức của từng lane. Các giá trị hạn mức thay đổi theo thời điểm.

Lane 01 có cấu hình riêng chọn `gpt-6.2-sol`. Máy chủ từ chối lượt chạy bằng model đó với mã `model_not_in_accessible_catalog`. Trình khởi động dự án truyền `-m gpt-6-astra -c service_tier=fast` cho cả ba vai. Tùy chọn áp dụng cho tiến trình được mở, giữ nguyên cấu hình cá nhân. Ngày 28/11/2026, mỗi vai đã trả đúng `LANE_OK` qua một lượt suy luận thật bằng trình khởi động này. CLI hiển thị model `gpt-6-astra`. [Hướng dẫn xác thực](https://developers.openai.com/codex/auth) · [Fast trong Codex CLI](https://developers.openai.com/codex/speed)

**1. Kiểm tra ba nhánh.** Tại máy của dự án, chạy `git worktree list` trong `D:\Momo contest`. Nếu đã thấy đủ ba đường dẫn trong bảng, đi thẳng đến bước 2. Khối lệnh dưới đây dùng để dựng lại từ đầu trên một thư mục kế hoạch mới với hai đường dẫn worktree còn trống. Git cần tên và email tác giả hợp lệ. [Git worktree](https://git-scm.com/docs/git-worktree)

```powershell
Set-Location 'D:\Momo contest'
git init -b main
git add -- KE-HOACH.md KHAO-SAT-QUOC-TE.md CHAY-3-CLI.md bat-dau.ps1 vai
git commit -m "Add contest plan and CLI roles"
git worktree add -b role/ai '..\Momo contest-ai' main
git worktree add -b role/web '..\Momo contest-web' main
git worktree list
```

**2. Kiểm tra khi cần.** Lệnh thứ nhất kiểm tra cả ba nhánh, prompt và đăng nhập hiện tại. Lệnh thứ hai gửi một yêu cầu ngắn đến model bằng đúng cấu hình thi, thích hợp để kiểm tra lại sau khi danh mục model hoặc quyền thay đổi. Khi một lane cần xác thực lại, chỉ chạy `-DangNhap` cho riêng vai đó.

```powershell
foreach ($vaiThi in 'A','B','C') { .\bat-dau.ps1 -Vai $vaiThi -KiemTra }
.\bat-dau.ps1 -Vai A -ThuKetNoi
```

**3. Bắt đầu làm sản phẩm.** Mở ba terminal PowerShell tại `D:\Momo contest` và chạy một dòng cho mỗi terminal. Mỗi vai sẽ đọc đặc tả, [khảo sát quốc tế](KHAO-SAT-QUOC-TE.md) và ticket mở đầu trên đúng nhánh. Dùng `/status` để xem phiên hiện tại. [Các lệnh trong CLI](https://developers.openai.com/codex/cli/slash-commands)

```powershell
# Terminal A
.\bat-dau.ps1 -Vai A
# Terminal B
.\bat-dau.ps1 -Vai B
# Terminal C
.\bat-dau.ps1 -Vai C
```

**Máy riêng hoặc ba người dùng Windows độc lập.** Mỗi thành viên dùng bản clone có cùng commit gốc, checkout đúng nhánh phụ trách và ở trong thư mục đó chạy `codex.cmd login status`, sau đó chạy `codex.cmd "Doc KE-HOACH.md va vai/B.md. Thuc hien nhiem vu mo dau cua vai B."` (đổi cả hai chữ B cho đúng vai). Thành viên dùng macOS/Linux gọi `codex` thay cho `codex.cmd`. Chuyển commit qua remote riêng do đội quản lý. Các bước merge ở dưới dùng các nhánh remote tương ứng. Dùng quy trình này nếu chính sách workspace yêu cầu credential do tổ chức quản lý.

## Việc giao trong giờ đầu

| Thời gian tính từ lúc khởi động | A | B | C |
|---|---|---|---|
| 0–15 phút | Tạo `contracts/`, quyền sở hữu tệp, scripts gốc và ví dụ đúng/sai. Cho B/C tên hàm và schema. | Chốt bốn đặc trưng, ví dụ còn thiếu dữ liệu, cách chia theo người. | Vẽ năm màn hình tối thiểu. Soạn nội dung consent, luồng bàn phím và bước hỏi lại. |
| 15–35 phút | Commit hợp đồng đầu, gửi hash cho B/C qua trưởng nhóm. Dựng endpoint và cấu hình hosting. | Bắt đầu `risk/` và bộ đo trên dữ liệu kỹ thuật trong khi chờ mẫu thật. | Bắt đầu `web/`, form tạo phiên và bộ đếm số liệu tại trình duyệt theo hợp đồng. |
| 35–60 phút | Nối đường dẫn công khai đầu, kiểm tra độc lập từ thiết bị khác nếu đã có quyền hosting. | Trả ba ví dụ đầu vào để A/C thử. Hẹn giờ lấy mẫu đầu tiên sáng 29/11. | Trả màn hình tạo phiên và ảnh hoặc log thể hiện bốn đặc trưng phát sinh từ thao tác. |

**Nhịp giao ca.** Dùng các lượt làm việc 60–90 phút, mỗi lượt một kết quả có thể chạy. Tần suất này là lựa chọn quản lý của đội. Khi có thay đổi schema hoặc lỗi chặn tích hợp thì báo ngay. Sau mỗi lượt, chính vai đó commit phần sở hữu và trả bốn dòng sau cho trưởng nhóm.

```text
Đã giao — kết quả người khác có thể dùng ngay.
Bằng chứng — commit, lệnh đã chạy, đầu vào và kết quả hoặc ảnh URL thật.
Cần từ vai khác — ghi rõ tệp, trường hoặc quyền đang thiếu và thời điểm cần.
Lượt tiếp — một đầu ra cụ thể và tiêu chí đạt.
```

## Giao diện giữa các nhánh

- **A sở hữu** `contracts/`, `api/`, `db/`, `infra/`, cấu hình build/CI, lockfile gốc, README và bản phát hành. **B sở hữu** `risk/` và `evaluation/`. **C sở hữu** `web/`, `e2e/`, `submission/`. Cả B và C gửi yêu cầu thay phụ thuộc hoặc đổi schema cho A. Tất cả có thể đọc mã của nhau.
- B/C lấy thay đổi hợp đồng bằng `git merge main` ở worktree của mình sau khi đã commit phần dở dang cần giữ. Trên máy riêng, lấy nhánh tích hợp mới từ remote. A ghép `git merge --no-ff role/ai` rồi chạy test theo contract. Sau đó A ghép `git merge --no-ff role/web`, build sạch và chạy hành trình từ điện thoại đến bàn ca. Với worktree cùng máy, tất cả nhánh thấy ngay các commit. B/C tiếp tục trên nhánh hiện tại sau khi đồng bộ lại.
- Khi bị chặn quá 30 phút, B dùng fixture kỹ thuật để kiểm schema, C dùng response mẫu để hoàn tất UI, A chạy kiểm thử trạng thái bằng scorer giả trong test. Tới mốc URL công khai, toàn bộ đường chính phải dùng scorer thật hoặc trạng thái “chưa đủ dữ liệu” trung thực. Nếu chưa có bộ tham chiếu người thật, ghi rõ nguồn kỹ thuật và chưa công bố kết quả nghiên cứu.
- Trưởng nhóm có thể đưa một ticket mới vào đúng cửa sổ đang chạy. Đừng giao cùng tệp cho hai vai qua đêm. Việc phù hợp cho CLI chạy dài là test, đo lại, sửa lỗi có thể tái hiện và build. Việc thu đồng ý của người thử, giữ nhãn mù, xác nhận tài khoản tổ chức, quyết định chi phí và nộp lên BTC thuộc về người phụ trách.

## Ba lượt phản biện chéo trước khi khóa

1. **29/11, cuối ngày.** C dùng link như giám khảo lần đầu và ghi điểm phải hỏi người đội. B gửi cho A một ca thông thường và một ca thiếu telemetry. A đối chiếu cả hai với quyết định lưu trong máy chủ. Chỉ xem mốc đã đạt khi một phiên mới dùng được ngoài máy đội.
2. **30/11, trước 20:00.** Trưởng nhóm đưa bộ mù. B so hai chính sách, C chọn ca cảnh báo nhầm khó nhất và diễn lại cách người dùng thoát, A xác nhận thao tác thử chính sách không đổi lịch sử giao dịch. Trưởng nhóm quyết định chế độ can thiệp hoặc quan sát theo kế hoạch.
3. **01/12, trước 20:00.** A chạy ZIP từ thư mục sạch. B đóng vai giám khảo hỏi nguồn dữ liệu và “tắt AI thì sao”. C đối chiếu từng màn hình trong video với bản online. Mọi tuyên bố chưa có số liệu phải được chỉnh trước khi xuất PDF cuối.

**Quyền phát hành.** Chỉ dùng tài khoản hosting của đội đã được phép cho nhiệm vụ. Một bản release do A chuẩn bị và trưởng nhóm duyệt. Giám khảo truy cập vào dịch vụ độc lập, kể cả khi cả ba CLI đã đóng. Trưởng nhóm trực tiếp nộp và lưu biên nhận.
