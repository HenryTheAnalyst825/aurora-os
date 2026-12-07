import { useEffect, useMemo, useState } from 'react'
import { Calculator, Download, Lock, RotateCcw, Table2 } from 'lucide-react'

export type SheetId =
  | '00_TongQuan_DuAn'
  | 'KT_ThietBi'
  | 'SX_HieuSuat'
  | 'QC_ChatLuong'
  | 'HR_NhanSu'
  | 'EHS_AnToan'
  | 'TC_ChiPhi'
  | 'OEE_Sandbox'

type SheetConfig = {
  label: string
  deptKeywords: string[]
  isSharedAll?: boolean
  percentCols?: number[]
  grid: string[][]
}

const INITIAL_SHEETS: Record<SheetId, SheetConfig> = {
  '00_TongQuan_DuAn': {
    label: '00_TongQuan_DuAn (Chung)',
    deptKeywords: [],
    isSharedAll: true,
    grid: [
      ['Hạng mục / Tham số gốc', 'Giá trị chuẩn', 'Đơn vị', 'Phạm vi / Mốc kiểm soát', 'Phòng chủ trì', 'Ràng buộc & Ghi chú hệ thống'],
      ['Mục tiêu mở rộng Line 3', '40.000', 'SP / tháng', 'Tăng từ 10.000 SP/tháng (+300%)', 'Toàn bộ 6 phòng', 'Định mức 800 SP/ca 8h (100% OEE). Kiểm soát qua cổng M01, M02, M03'],
      ['Thời gian kế hoạch 26 ca', '12.480', 'Phút', '480p/ca × 26 ca (Tuần W1–W5)', 'Sản xuất (SX)', 'Chu kỳ chuẩn 36s = 50 SP/30p. Quỹ thời gian gốc tính Availability [A]'],
      ['Tổng tổn thất thời gian', '6.456', 'Phút', 'Dừng ≥5p: 4.060p | Chạy chậm: 2.396p', 'SX & KT', 'Cần giảm xuống <=4.100p (Cổng N75: OEE 67%) & <=2.850p (N90: OEE 77,1%)'],
      ['Tổn thất chất lượng (26 ca)', '470 RW / 56 SC', 'Sản phẩm', 'Rework: 56,4tr | Scrap: 25,2tr', 'Chất lượng (QC)', 'Lỗi lọt KH hiện tại 1.100 PPM -> Bắt buộc kéo giảm <= 500 PPM'],
      ['Định biên nhân sự chuẩn', '32 CN + 5 QC', 'Người / ca', '32 CN = 10 người/kíp × 3 kíp + 2 DP', 'Nhân sự (HR)', 'Ca 1 chỉ có 16–19 CN độc lập; Ca 2 thiếu 4 nhân sự trọng điểm trước N56'],
      ['Quyền phủ quyết An toàn', '6 vụ Near-Miss', 'NM-L3-01..06', 'Nghiệm thu hiện trường đạt 100%', 'An toàn (EHS)', 'Cấm tăng tốc độ chuyền hoặc chạy 40.000 SP nếu chưa xử lý xong 6 Near-Miss'],
      ['Trần Pool ngân sách 90 ngày', '1.710', 'Triệu đồng', '630tr cố định + 93,4tr tăng ca + 986,6tr tự do', 'Tài chính (TC)', 'Độc lập khoản 1.050tr đã cam kết; sáng kiến + ca bổ sung <= 986,6 triệu'],
    ],
  },
  KT_ThietBi: {
    label: 'KT_ThietBi',
    deptKeywords: ['kỹ thuật', 'nghiên cứu', 'r&d', 'rd', 'engineering'],
    grid: [
      ['Trạm', 'Công đoạn', 'Cụm thiết bị chính', 'Sự cố / Hoạt động', 'Số lần (26 ca)', 'Tổng phút dừng', 'MTTR TB (p/lần)', 'Mốc bất thường & Dữ kiện truy vết Root Cause'],
      ['ST-03', 'Kiểm tra & Siết lực', 'Cảm biến vị trí & cụm siết lực', 'Cảm biến báo sai / trôi chuẩn (T1)', '18', '1010', '=F2/E2', 'Quá hạn hiệu chuẩn từ 07/08/2026 (>45 ngày không hiệu chuẩn lại); lỗi tăng vọt từ W3'],
      ['ST-03', 'Kiểm tra & Siết lực', 'Cụm truyền động & siết lực', 'Chờ bảo trì / phụ tùng (T3)', '6', '210', '=F3/E3', 'Chốt khóa cửa che cụm truyền động gãy, hở 35 mm (ghi nhận D22)'],
      ['ST-02', 'Lắp gioăng & Đổi mã', 'Đồ gá 16 bu-lông vặn tay', 'Chuyển đổi mã hàng (C1)', '10', '590', '=F4/E4', 'Thời gian đổi mã tăng từ 50p (W1) lên 63–68p (từ W3) do mòn ren 2 bu-lông & lệch bàn trượt 0,25 mm'],
      ['ST-01', 'Cấp phôi & In nhãn', 'Bộ cấp chi tiết & băng dẫn', 'Kẹt cơ khí / kẹt phôi (T2)', '12', '430', '=F5/E5', 'Tăng vọt từ 21/09/2026 khi đưa LOT-B vỏ nhựa mới (có 3 via nhẹ) vào chạy'],
      ['ST-04', 'Hoàn thiện & Đóng gói', 'Cụm đóng gói & dán tem', 'Vệ sinh / khởi động lại ngắn (O1)', '26', '410', '=F6/E6', 'Không hỏng phần cứng nặng; dừng rải rác vệ sinh đầu in & chỉnh cuộn tem'],
      ['TỔNG CỘNG SỰ CỐ KT', '', '', '', '=SUM(E2:E6)', '=SUM(F2:F6)', '=F7/E7', 'Tổng 72 lần dừng kỹ thuật = 2.650 phút (65,3% tổng dừng >=5p). ST-03 chiếm 46,0%'],
      ['GUARDRAIL 1 (KT)', 'Tự chủ giải pháp & SMED', 'Không giới hạn gói cố định', 'Tự tính phút dừng giảm & dự toán chi phí', 'Gửi TC thẩm định', '', '', 'Chủ động đề xuất cải tiến thiết bị, đồ gá hoặc chuẩn hóa đổi mã (SMED)'],
    ],
  },
  SX_HieuSuat: {
    label: 'SX_HieuSuat',
    deptKeywords: ['sản xuất', 'production'],
    percentCols: [7],
    grid: [
      ['Trạm', 'Công đoạn', 'Nhịp chuẩn (SP/30p)', 'Nhịp thực tế (SP/30p)', 'Dừng ≥5p [A] (p)', 'Chạy chậm <5p [P] (p)', 'Tổng tổn thất (p)', 'Tỷ trọng (%)', 'Nguyên nhân hiện trường làm giảm tốc độ (BẢNG 2A)'],
      ['ST-03', 'Kiểm tra & Siết lực', '50', '36–46', '1580', '765', '=E2+F2', '=G2/$G$6', 'Công nhân bấm nút xác nhận vị trí thủ công giữa chu kỳ do cảm biến trôi chuẩn (Nút thắt số 1)'],
      ['ST-02', 'Lắp gioăng & Đổi mã', '50', '37–43', '940', '626', '=E3+F3', '=G3/$G$6', 'Thao tác chậm sau đổi mã do lệch bàn trượt 0,25 mm & găng tay cỡ M rộng vướng lắp gioăng (Nút thắt số 2)'],
      ['ST-01', 'Cấp phôi & In nhãn', '50', '39', '850', '500', '=E4+F4', '=G4/$G$6', 'Bộ cấp khựng ngắn <2p do vỏ nhựa LOT-B có via nhẹ & xe vật tư lấn lối đi 0,8 m'],
      ['ST-04', 'Hoàn thiện & Đóng gói', '50', '41', '690', '505', '=E5+F5', '=G5/$G$6', 'Với tay lên khay cao 1.650 mm (45 lần/giờ) gây mỏi cuối ca & chờ bán thành phẩm từ ST-03'],
      ['TỔNG CỘNG 4 TRẠM', '', '50', '-', '=SUM(E2:E5)', '=SUM(F2:F5)', '=SUM(G2:G5)', '=SUM(H2:H5)', 'Tổng tổn thất 6.456p (Dừng >=5p: 4.060p; Chạy chậm <5p: 2.396p) trên tổng 12.480p KH'],
      ['--- BẢNG 2B ---', 'ĐỐI SOÁT 4.060P DỪNG ≥5P', 'Mã sự cố', 'Phòng phụ trách', 'Số lần', 'Tổng phút dừng', 'Tỷ trọng', 'Ghi chú đối soát logic khép kín 100%'],
      ['Dừng kỹ thuật & đổi mã', 'T1, T2, T3, C1, O1', 'Kỹ thuật (KT)', '72', '2650', '65.3%', 'Khớp 100% với Tổng phút dừng bảng KT_ThietBi (2.650p)'],
      ['Dừng QC & chờ mẫu đầu', 'Q1, C2', 'Chất lượng (QC)', '22', '610', '15.0%', 'Khớp 100% với Dừng kiểm tra (360p) + Chờ mẫu đầu (250p) bảng QC_ChatLuong'],
      ['Dừng vật tư / giao ca', 'M1', 'Sản xuất (SX)', '19', '470', '11.6%', 'Chờ vật tư, bàn giao ca sản xuất và sự cố hạ tầng'],
      ['Dừng chờ nhân sự', 'H1', 'Nhân sự (HR)', '9', '280', '6.9%', 'Khớp 100% với thời gian dừng do thiếu nhân sự/hướng dẫn bảng HR_NhanSu'],
      ['Dừng khẩn cấp an toàn', 'NM-L3-02', 'An toàn (EHS)', '1', '50', '1.2%', 'Khớp 100% với thời gian dừng sự cố NM-L3-02 bảng EHS_AnToan'],
      ['TỔNG DỪNG ≥5P', '', 'Tất cả 6 phòng', '=SUM(D8:D12)', '=SUM(E8:E12)', '100.0%', 'Đối soát hoàn hảo: 2.650 (KT) + 610 (QC) + 470 (SX) + 280 (HR) + 50 (EHS) = 4.060p'],
      ['--- BẢNG 2C ---', 'CHỈ SỐ OEE & SẢN LƯỢNG', 'Hiện tại (26 ca)', 'Cổng Ngày 75', 'Mục tiêu Ngày 90', 'Công thức toán học & Điều kiện chứng minh'],
      ['Tính sẵn sàng (A)', '67.5%', '82.0%', '88.0%', 'A = (12.480 - 4.060) / 12.480 = 67,5%'],
      ['Hiệu suất tốc độ (P)', '71.5%', '82.5%', '88.0%', 'P = (8.420 - 2.396) / 8.420 = 71,5%'],
      ['Tỷ lệ chất lượng (Q)', '99.4%', '99.0%', '99.5%', 'Q = 9.984 / 10.040 = 99,4%'],
      ['OEE Tổng hợp (A×P×Q)', '48.0%', '67.0%', '77.1%', 'Tổn thất 6.456p giảm xuống <=4.100p (N75) & <=2.850p (N90)'],
      ['Sản lượng tháng (SP)', '10.040', 'Đạt nhịp N75', '40.000', '52 ca @ OEE 77% = 32.032 SP -> Cần thêm ~13 ca tăng cường (hoặc ~23 ca @ OEE 67%)'],
    ],
  },
  QC_ChatLuong: {
    label: 'QC_ChatLuong',
    deptKeywords: ['chất lượng', 'qc', 'qa'],
    percentCols: [3, 5],
    grid: [
      ['Trạm', 'Công đoạn', 'Rework (SP)', 'Tỷ trọng RW (%)', 'Scrap (SP)', 'Tỷ trọng SC (%)', 'Dừng kiểm tra / chờ mẫu (p)', 'Dạng lỗi chính & Dữ kiện mở'],
      ['ST-03', 'Kiểm tra & Siết lực', '230', '=C2/$C$6', '25', '=E2/$E$6', '360', 'Lỗi tăng vọt từ W3 trùng cảm biến quá hạn hiệu chuẩn & LOT-B; dừng Q1 (12 lần = 360p)'],
      ['ST-02', 'Lắp gioăng & Đổi mã', '115', '=C3/$C$6', '15', '=E3/$E$6', '250', 'Lệch gioăng & sai kích thước khớp nối sau đổi mã; dừng chờ mẫu đầu C2 (10 lần = 250p)'],
      ['ST-01', 'Cấp phôi & In nhãn', '95', '=C4/$C$6', '10', '=E4/$E$6', '0', 'Vỏ nhựa LOT-B (nhập 18/09, dùng 21/09) có via nhẹ & nhầm tem nhãn lô (M1) — Guardrail 2'],
      ['ST-04', 'Hoàn thiện & Đóng gói', '30', '=C5/$C$6', '6', '=E5/$E$6', '0', 'Lỗi ngoại quan & dán tem lệch cuối chuyền'],
      ['TỔNG CỘNG CL', '', '=SUM(C2:C5)', '=SUM(D2:D5)', '=SUM(E2:E5)', '=SUM(F2:F5)', '=SUM(G2:G5)', '470 SP Rework (4,68%) + 56 SP Scrap (0,56%) | Tổng dừng kiểm tra: 610 phút'],
      ['--- CHỈ SỐ PPM ---', 'Giá trị thực tế (26 ca)', 'Mục tiêu bắt buộc', 'Đơn vị', 'Đánh giá & Ràng buộc cổng chất lượng'],
      ['Tổng SP sản xuất', '10.040', '-', 'Sản phẩm', 'Tổng lượng linh kiện đưa vào dây chuyền qua 26 ca'],
      ['SP đạt chuẩn xuất xưởng', '9.984', '-', 'Sản phẩm', '10.040 - 56 Scrap (sau khi đã sửa hàng Rework)'],
      ['Tỷ lệ chất lượng (Q)', '99.44%', '>= 99.5%', 'Tỷ lệ %', 'Cần duy trì >= 99,5% tại Ngày 90'],
      ['Lỗi lọt khách hàng (PPM)', '1.100', '<= 500', 'PPM', 'Thực tế 1.100 PPM (11 SP lỗi/10.000 SP). BẮT BUỘC kéo giảm <= 500 PPM mới nghiệm thu'],
      ['GUARDRAIL 2 (LOT-B)', 'Tự chọn phương án xử lý', '(A) Trả hàng NCC', '(B) Gọt via tại kho', '(C) Chỉnh cữ đón ST-01 — QC phối hợp KT & Mua hàng tự chọn phương án tối ưu'],
    ],
  },
  HR_NhanSu: {
    label: 'HR_NhanSu',
    deptKeywords: ['nhân sự', 'hr'],
    grid: [
      ['Phạm vi / Mã', 'Vị trí & Trạm phụ trách', 'Định biên / Nhu cầu', 'Thực tế / Dự báo N56', 'Chênh lệch thiếu', 'Trạng thái, Điểm nghẽn đào tạo & Hành động tháo gỡ'],
      ['Ca 1 hiện hữu', 'Công nhân vận hành (ST-01..04)', '30 CN', '16–19 CN độc lập', '11–14 CN chưa độc lập', 'Thiếu đa kỹ năng; dừng H1 chờ người/hướng dẫn tại ST-04 mất 280p (9 lần)'],
      ['Ca 2 mở rộng (T3)', 'Tổng định biên Ca 2 (3 kíp)', '32 CN + 5 QC', '29 CN + 4 QC (N56)', 'Thiếu 3 CN + 1 QC', '32 CN = 10 người/kíp × 3 kíp + 2 dự phòng; thực hành tụt 4h còn 1h/tuần; học 17h–21h trùng ca'],
      ['--- BẢNG 4B ---', 'NHÂN SỰ NGUY CƠ CAO N56', 'Nhu cầu', 'Trạng thái N56', 'Thiếu hụt', 'Chi tiết từng vị trí NS-01 đến NS-05'],
      ['NS-01', 'CN vận hành · ST-01', '1', 'Chưa đạt độc lập', '1', 'Đã xong lý thuyết cơ bản; chưa hoàn thành đánh giá thao tác độc lập tại ST-01'],
      ['NS-02', 'CN vận hành · ST-02', '1', 'Chưa đạt độc lập', '1', 'Vắng buổi thực hành máy (17:00–21:00 trùng tăng ca); cần lịch đào tạo linh hoạt'],
      ['NS-03', 'CN vận hành · ST-03', '1', 'Chưa đạt độc lập', '1', 'Trượt phần xử lý bất thường & cảnh báo trôi cảm biến tại ST-03'],
      ['NS-04', 'CN vận hành · ST-04', '1', 'Đã có người thay thế', '0', 'Người thay thế đã đạt chuẩn thao tác trước Ngày 56 (không ghi nhận thiếu trùng)'],
      ['NS-05', 'Kiểm soát viên QC · ST-03', '1', 'Chưa xác nhận độc lập', '1', 'Đã xong lý thuyết QC; chưa có đánh giá thực hành kiểm soát độc lập tại ST-03'],
      ['TỔNG NS-01..05', '', '=SUM(C5:C9)', '', '=SUM(E5:E9)', 'Thiếu đúng 4 nhân sự (3 CN: NS-01, NS-02, NS-03 + 1 QC: NS-05) cần đào tạo trước N56'],
    ],
  },
  EHS_AnToan: {
    label: 'EHS_AnToan',
    deptKeywords: ['an toàn', 'ehs', 'môi trường'],
    grid: [
      ['Mã sự cố', 'Ngày / Ca', 'Trạm', 'Phân loại mối nguy', 'Hiện tượng & Thông số đo đạc thực tế', 'Tác động trực tiếp đến OEE', 'Điều kiện nghiệm thu bắt buộc (Quyền phủ quyết)'],
      ['NM-L3-01', 'D04', 'ST-02', 'Trang bị bảo hộ (PPE)', 'Găng tay cỡ M rộng thừa 12–18 mm ở đầu ngón', 'Giảm linh hoạt lắp gioăng → chậm nhịp ST-02 (P%) & lệch gioăng (Q%)', 'Cung cấp găng tay đúng size (S/M ôm sát) hoặc găng phủ PU chống trượt'],
      ['NM-L3-02', 'D10', 'ST-02', 'Điểm kẹp & Xử lý kẹt', 'Đưa tay vào khe kẹp 25 mm khi chưa ngắt khí nén', 'Dừng khẩn cấp 50 phút xử lý mối nguy → giảm trực tiếp A%', 'Lắp rào chắn liên động cơ - khí (Interlock) ngắt khí tự động khi mở nắp'],
      ['NM-L3-03', 'D13', 'ST-04', 'Công thái học (Ergonomics)', 'Mặt bàn 900 mm, mép khay cao 1.650 mm; với tay 45 lần/giờ', 'Mỏi cơ vai/lưng cuối ca → giảm tốc độ đóng gói ST-04 (chạy chậm 505p)', 'Hạ độ cao khay linh kiện xuống 800–1.100 mm hoặc làm giá cấp phôi nghiêng'],
      ['NM-L3-04', 'D17', 'ST-01', 'Mặt bằng & Lối đi', '3 xe cấp vật tư đỗ ngoài vạch kẻ, lấn lối đi 0,8 m', 'Ùn tắc cấp phôi (P%) & nguy cơ nhầm tem nhãn giữa các lô ST-01 (Q%)', 'Kẻ lại vạch sơn vàng định vị xe vật tư, áp dụng 5S luồng di chuyển 1 chiều'],
      ['NM-L3-05', 'D22', 'ST-03', 'Che chắn cơ khí', 'Chốt khóa cửa che cụm truyền động gãy, tạo khe hở 35 mm', 'Dừng máy khóa thẻ (LOTO) chờ sửa bảo vệ cơ khí (T3) mất 210p (A%)', 'Thay chốt khóa an toàn chịu lực mới & tích hợp công tắc ngắt khẩn cấp'],
      ['NM-L3-06', 'D25', 'ST-02', 'Bảo hộ & Thao tác', 'Găng tay rộng tiếp tục bị vướng vào mép đồ gá khi lắp gioăng', 'Tái diễn nguy cơ tai nạn thao tác và kẹt phôi tại ST-02', 'Kiểm tra nghiệm thu 100% công nhân ST-02 sử dụng bảo hộ đúng quy cách'],
      ['GUARDRAIL 3', 'VETO POWER', 'Toàn Line 3', 'Quyền phủ quyết EHS', 'Cấm phê duyệt tăng tốc độ chuyền hoặc chạy 40.000 SP/tháng', 'Nếu chưa nghiệm thu hiện trường đạt chuẩn 100% cả 6 vụ Near-Miss', 'An toàn là điều kiện tiên quyết không đánh đổi'],
    ],
  },
  TC_ChiPhi: {
    label: 'TC_ChiPhi',
    deptKeywords: ['tài chính', 'kế toán', 'finance'],
    grid: [
      ['Nhóm khoản mục', 'Hạng mục chi tiết', 'Đơn giá / Cơ sở', 'Số lượng / Thời gian', 'Giá trị (Triệu đ)', 'Ghi chú thẩm định & Xu hướng tổn thất (BẢNG 6A)'],
      ['Tổn thất chất lượng', 'Chi phí hàng làm lại (Rework)', '0.12', '470', '=C2*D2', 'Đơn giá 0,12 tr/SP. Tăng từ 6,0 tr (W1) lên 16,08 tr (W5) do lỗi ST-03 tăng vọt'],
      ['Tổn thất chất lượng', 'Chi phí phế phẩm loại (Scrap)', '0.45', '56', '=C3*D3', 'Đơn giá 0,45 tr/SP. Tăng từ 1,8 tr (W1) lên 8,1 tr (W5)'],
      ['Chi phí vận hành', 'Chi phí cố định & nhân công (5 tuần)', '310tr×4 + 380tr', '5', '1620', '310 tr/tuần (W1–W4); tăng vọt lên 380 tr ở W5 trong khi sản lượng giảm'],
      ['TỔNG TỔN THẤT 26 CA', '', '', '', '=SUM(E2:E4)', 'Tổng tổn thất ghi nhận trong 26 ca chạy thử lên tới 1.701,6 triệu đồng'],
      ['--- BẢNG 6B ---', 'CƠ CẤU POOL NGÂN SÁCH 90 NGÀY', 'Cơ sở ràng buộc', 'Tỷ trọng', 'Ngân sách (Triệu)', 'Quy chế giải ngân & Quyền hạn các phòng'],
      ['Trần Pool phê duyệt', 'Tổng Pool ngân sách Line 3 (90 ngày)', 'Độc lập 1.050tr cam kết', '100.0%', '1710', 'Trần tối đa toàn dự án; bất khả xâm phạm'],
      ['Khoản bắt buộc', 'EHS(140)+NS(200)+CL(120)+PT(60)+Thử(60)+DP(50)', 'Không được cắt giảm', '36.8%', '630', 'Khoản chi cứng bắt buộc giải ngân theo tiến độ nghiệm thu'],
      ['Quỹ tăng ca 1 tháng', 'Tăng ca chuẩn (104h = 4h/ngày × 26 ngày)', '104h×10ng×46.5k + 45tr', '5.5%', '93.4', '3 kíp luân phiên, đơn giá ca đêm 195%'],
      ['NGÂN SÁCH TỰ DO', 'Pool khả dụng đề xuất sáng kiến & ca bổ sung', '=E7-E8-E9', '57.7%', '=E7-E8-E9', 'GUARDRAIL TC: Tổng sáng kiến cải tiến + ca bổ sung <= 986,6 triệu đồng'],
    ],
  },
  OEE_Sandbox: {
    label: 'OEE_Sandbox (Tính nháp)',
    deptKeywords: [],
    isSharedAll: true,
    grid: [
      ['CHỈ TIÊU MÔ PHỎNG LINE 3', 'HIỆN TẠI (26 CA)', 'PHƯƠNG ÁN CỦA BẠN', 'NGƯỠNG NGÀY 75', 'MỤC TIÊU NGÀY 90', 'TRẠNG THÁI ĐẠT CHUẨN'],
      ['Thời gian kế hoạch 26 ca (phút)', '12480', '12480', '12480', '12480', 'Cố định'],
      ['Tổn thất dừng máy ≥5p [A] (phút)', '4060', '2100', '2246', '1498', '=IF(C3<=D3,"Đạt A%","Chưa đạt A%")'],
      ['Tổn thất chạy chậm <5p [P] (phút)', '2396', '1200', '1791', '1318', '=IF(C4<=D4,"Đạt P%","Chưa đạt P%")'],
      ['Tổng tổn thất thời gian (phút)', '=B3+B4', '=C3+C4', '=D3+D4', '=E3+E4', '=IF(C5<=2850,"Đạt N90 (<=2.850p)",IF(C5<=4100,"Đạt N75 (<=4.100p)","Cần giảm thêm"))'],
      ['Tính sẵn sàng A (%)', '=(B2-B3)/B2', '=(C2-C3)/C2', '=(D2-D3)/D2', '=(E2-E3)/E2', ''],
      ['Hiệu suất tốc độ P (%)', '=(B2-B3-B4)/(B2-B3)', '=(C2-C3-C4)/(C2-C3)', '=(D2-D3-D4)/(D2-D3)', '=(E2-E3-E4)/(E2-E3)', ''],
      ['Tỷ lệ chất lượng Q (%)', '0.9944', '0.995', '0.99', '0.995', ''],
      ['OEE TỔNG HỢP (A × P × Q)', '=B6*B7*B8', '=C6*C7*C8', '=D6*D7*D8', '=E6*E7*E8', '=IF(C9>=0.771,"ĐẠT MỤC TIÊU N90 (≥77,1%)",IF(C9>=0.67,"ĐẠT CỔNG N75 (≥67%)","CHƯA ĐẠT CỔNG N75"))'],
      ['Số ca chuẩn 2 ca/ngày (26 ngày)', '26', '52', '52', '52', '800 SP/ca 8h (100% OEE)'],
      ['Số ca bổ sung tháng thứ 3 (ca)', '0', '13', '23', '13', 'Nhập số ca bổ sung'],
      ['SẢN LƯỢNG DỰ KIẾN (SP/THÁNG)', '=B10*800*B9', '=(C10+C11)*800*C9', '=(D10+D11)*800*D9', '=(E10+E11)*800*E9', '=IF(C12>=40000,"ĐẠT ≥ 40.000 SP","THIẾU SẢN LƯỢNG")'],
      ['Ngân sách khả dụng tối đa (Triệu)', '986.6', '986.6', '986.6', '986.6', 'Sau trừ 630tr cố định & 93,4tr tăng ca'],
      ['Chi phí sáng kiến & ca bổ sung (Triệu)', '0', '650', '986.6', '986.6', '=IF(C14<=C13,"HỢP LỆ NGÂN SÁCH","VƯỢT TRẦN 986.6 TR")'],
    ],
  },
}

const STORAGE_KEY = 'we26_live_sheets_v5'
const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']

function colToIdx(col: string) {
  return col.toUpperCase().charCodeAt(0) - 65
}

function evalFormula(raw: string, grid: string[][], visited = new Set<string>()): string | number {
  const s = String(raw ?? '').trim()
  if (!s.startsWith('=')) {
    const n = Number(s)
    return s !== '' && !Number.isNaN(n) ? n : s
  }
  let expr = s.slice(1).trim()

  const getCellVal = (ref: string): number => {
    const clean = ref.replace(/\$/g, '').toUpperCase()
    if (visited.has(clean)) return 0
    const m = clean.match(/^([A-Z]+)(\d+)$/)
    if (!m) return 0
    const c = colToIdx(m[1])
    const r = parseInt(m[2], 10) - 1
    if (r < 0 || r >= grid.length || c < 0 || c >= (grid[r]?.length ?? 0)) return 0
    const nextVisited = new Set(visited)
    nextVisited.add(clean)
    const v = evalFormula(grid[r][c], grid, nextVisited)
    return typeof v === 'number' ? v : parseFloat(String(v)) || 0
  }

  const expandRange = (range: string): number[] => {
    const parts = range.split(':')
    if (parts.length !== 2) return []
    const m1 = parts[0].replace(/\$/g, '').toUpperCase().match(/^([A-Z]+)(\d+)$/)
    const m2 = parts[1].replace(/\$/g, '').toUpperCase().match(/^([A-Z]+)(\d+)$/)
    if (!m1 || !m2) return []
    const c1 = colToIdx(m1[1]), r1 = parseInt(m1[2], 10) - 1
    const c2 = colToIdx(m2[1]), r2 = parseInt(m2[2], 10) - 1
    const vals: number[] = []
    for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
      for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
        vals.push(getCellVal(`${COLS[c]}${r + 1}`))
      }
    }
    return vals
  }

  if (/^IF\(/i.test(expr)) {
    const inner = expr.slice(3, -1)
    const args: string[] = []
    let depth = 0, inStr = false, cur = ''
    for (const ch of inner) {
      if (ch === '"') inStr = !inStr
      if (!inStr) {
        if (ch === '(') depth++
        if (ch === ')') depth--
        if (ch === ',' && depth === 0) {
          args.push(cur.trim())
          cur = ''
          continue
        }
      }
      cur += ch
    }
    args.push(cur.trim())
    if (args.length >= 2) {
      const condExpr = args[0]
        .replace(/\$?[A-Z]+\$?\d+/gi, (m) => String(getCellVal(m)))
        .replace(/([^<>!])=([^=])/g, '$1===$2')
      let cond = false
      try {
        cond = Boolean(Function(`"use strict"; return (${condExpr})`)())
      } catch {
        cond = false
      }
      const chosen = cond ? args[1] : (args[2] ?? '')
      if (chosen.startsWith('"') && chosen.endsWith('"')) return chosen.slice(1, -1)
      return evalFormula('=' + chosen, grid, visited)
    }
  }

  expr = expr.replace(/SUM\(([A-Z0-9:$]+)\)/gi, (_, rng) => {
    const arr = expandRange(rng)
    return String(arr.reduce((a, b) => a + b, 0))
  })
  expr = expr.replace(/AVERAGE\(([A-Z0-9:$]+)\)/gi, (_, rng) => {
    const arr = expandRange(rng)
    return String(arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0)
  })
  expr = expr.replace(/\$?[A-Z]+\$?\d+/gi, (m) => String(getCellVal(m)))

  try {
    const res = Function(`"use strict"; return (${expr})`)()
    if (typeof res === 'number' && !Number.isNaN(res)) return Math.round(res * 10000) / 10000
    return String(res)
  } catch {
    return '#ERR'
  }
}

function formatDisplay(val: string | number, sheetId: SheetId, rIdx: number, cIdx: number): string {
  if (typeof val === 'string') return val
  const cfg = INITIAL_SHEETS[sheetId]
  const isPercent =
    (cfg.percentCols?.includes(cIdx) && rIdx > 0) ||
    (sheetId === 'OEE_Sandbox' && [5, 6, 7, 8].includes(rIdx) && cIdx >= 1 && cIdx <= 4)

  if (isPercent) return `${(val * 100).toFixed(1)}%`
  return Number.isInteger(val) ? val.toLocaleString('vi-VN') : val.toLocaleString('vi-VN', { maximumFractionDigits: 2 })
}

export function We26Spreadsheet({
  isAdmin = false,
  canViewAll = false,
  userDeptName = '',
  preferredSheet,
}: {
  isAdmin?: boolean
  canViewAll?: boolean
  userDeptName?: string
  preferredSheet?: SheetId
}) {
  // Kiểm tra quyền truy cập từng tab theo phòng ban
  function canAccessSheet(id: SheetId): boolean {
    if (isAdmin || canViewAll || id === 'OEE_Sandbox') return true
    const lowerDept = userDeptName.toLowerCase()
    if (!lowerDept) return false
    return INITIAL_SHEETS[id].deptKeywords.some((kw) => lowerDept.includes(kw))
  }

  const defaultTab = useMemo<SheetId>(() => {
    if (preferredSheet && canAccessSheet(preferredSheet)) return preferredSheet
    const found = (Object.keys(INITIAL_SHEETS) as SheetId[]).find(
      (id) => id !== 'OEE_Sandbox' && canAccessSheet(id)
    )
    return found ?? 'OEE_Sandbox'
  }, [preferredSheet, isAdmin, canViewAll, userDeptName])
  const [sheets, setSheets] = useState<Record<SheetId, string[][]>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) return JSON.parse(saved)
    } catch {}
    const init = {} as Record<SheetId, string[][]>
    ;(Object.keys(INITIAL_SHEETS) as SheetId[]).forEach((k) => {
      init[k] = INITIAL_SHEETS[k].grid.map((r) => [...r])
    })
    return init
  })

  const [activeSheet, setActiveSheet] = useState<SheetId>(defaultTab)
  const [selected, setSelected] = useState<{ r: number; c: number }>({ r: 1, c: 0 })
  const [editing, setEditing] = useState(false)
  const [formulaInput, setFormulaInput] = useState('')
  const [lockNotice, setLockNotice] = useState('')

  useEffect(() => {
    if (preferredSheet && canAccessSheet(preferredSheet)) {
      setActiveSheet(preferredSheet)
      setLockNotice('')
    } else if (!canAccessSheet(activeSheet)) {
      setActiveSheet(defaultTab)
    }
  }, [preferredSheet, defaultTab])

  const grid = sheets[activeSheet]
  const colCount = useMemo(() => Math.max(...grid.map((r) => r.length), 8), [grid])

  useEffect(() => {
    setFormulaInput(grid[selected.r]?.[selected.c] ?? '')
  }, [activeSheet, selected, grid])

  function commitCell(r: number, c: number, val: string) {
    setSheets((prev) => {
      const next = { ...prev, [activeSheet]: prev[activeSheet].map((row) => [...row]) }
      while (next[activeSheet][r].length <= c) next[activeSheet][r].push('')
      next[activeSheet][r][c] = val
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      } catch {}
      return next
    })
    setEditing(false)
  }

  function addExtraRow() {
    setSheets((prev) => {
      const next = { ...prev, [activeSheet]: prev[activeSheet].map((row) => [...row]) }
      next[activeSheet].push(Array(colCount).fill(''))
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      } catch {}
      return next
    })
  }

  function resetAll() {
    const init = {} as Record<SheetId, string[][]>
    ;(Object.keys(INITIAL_SHEETS) as SheetId[]).forEach((k) => {
      init[k] = INITIAL_SHEETS[k].grid.map((r) => [...r])
    })
    setSheets(init)
    localStorage.removeItem(STORAGE_KEY)
    setEditing(false)
  }

  function exportCsv() {
    const lines = grid.map((row) =>
      row
        .map((raw) => {
          const val = evalFormula(raw, grid)
          return `"${String(val).replace(/"/g, '""')}"`
        })
        .join(',')
    )
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `WE26_${activeSheet}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const cellRef = `${COLS[selected.c] ?? 'A'}${selected.r + 1}`

  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white">
            <Calculator size={18} />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Bảng Tính Số Liệu & Công Thức Trực Tiếp ({isAdmin ? 'Admin: Toàn quyền 8 sheet' : `Phòng ${userDeptName || 'Khách'}`})
            </h2>
            <p className="text-xs text-slate-500">
              Bấm chọn ô bất kỳ rồi gõ trực tiếp hoặc nhập trên thanh <code className="font-mono font-bold text-teal-700">fx</code> (<code className="font-mono text-teal-700">=SUM(E2:E6)</code>, <code className="font-mono text-teal-700">=IF(...)</code>).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={addExtraRow}
            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-teal-300 bg-teal-50 px-3 text-xs font-bold text-teal-800 hover:bg-teal-100"
          >
            + Thêm dòng tính
          </button>
          <button
            type="button"
            onClick={resetAll}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw size={13} /> Khôi phục gốc
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Download size={13} /> Xuất CSV
          </button>
        </div>
      </div>

      {/* Sheet Tabs với Khóa Phân Quyền */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2.5">
        {(Object.keys(INITIAL_SHEETS) as SheetId[]).map((id) => {
          const allowed = canAccessSheet(id)
          const active = activeSheet === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (!allowed) {
                  setLockNotice(`Sheet "${INITIAL_SHEETS[id].label}" bị khóa theo phân quyền. Bạn cần trao đổi với phòng ban phụ trách qua Chat để lấy thông tin!`)
                  return
                }
                setLockNotice('')
                setActiveSheet(id)
                setSelected({ r: 1, c: 0 })
                setEditing(false)
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                !allowed
                  ? 'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400 opacity-75'
                  : active
                    ? 'bg-teal-700 text-white shadow-2xs'
                    : id === '00_TongQuan_DuAn'
                      ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {allowed ? <Table2 size={13} /> : <Lock size={12} className="text-slate-400" />}
              <span>{INITIAL_SHEETS[id].label}</span>
            </button>
          )
        })}
      </div>

      {lockNotice && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
          <Lock size={14} className="shrink-0 text-amber-600" />
          <span>{lockNotice}</span>
        </div>
      )}

      {/* Formula Bar */}
      <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5">
        <span className="min-w-11 rounded bg-white px-2 py-0.5 text-center font-mono text-xs font-bold text-slate-700 shadow-2xs">
          {cellRef}
        </span>
        <span className="font-serif text-sm font-bold italic text-teal-700">fx</span>
        <input
          value={formulaInput}
          onChange={(e) => {
            setFormulaInput(e.target.value)
            setEditing(true)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commitCell(selected.r, selected.c, formulaInput)
            }
            if (e.key === 'Escape') {
              setFormulaInput(grid[selected.r]?.[selected.c] ?? '')
              setEditing(false)
            }
          }}
          onBlur={() => {
            if (editing) commitCell(selected.r, selected.c, formulaInput)
          }}
          placeholder="Nhập giá trị hoặc công thức (=SUM(E2:E6), =F2/E2, =IF(...)) rồi nhấn Enter"
          className="w-full bg-transparent font-mono text-xs text-slate-900 focus:outline-none"
        />
      </div>

      {/* Spreadsheet Grid */}
      <div className="overflow-x-auto rounded-xl border border-slate-300">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-slate-100 text-slate-600">
              <th className="w-9 border-b border-r border-slate-300 px-2 py-1.5 text-center font-mono text-[11px]">#</th>
              {Array.from({ length: colCount }).map((_, cIdx) => (
                <th
                  key={cIdx}
                  className="border-b border-r border-slate-300 px-2 py-1.5 text-center font-mono text-[11px] font-bold"
                >
                  {COLS[cIdx]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.map((row, rIdx) => {
              const isHeader = rIdx === 0
              const isTotal =
                row[0]?.toUpperCase().includes('TỔNG') ||
                row[0]?.includes('OEE TỔNG') ||
                row[0]?.includes('SẢN LƯỢNG')
              return (
                <tr
                  key={rIdx}
                  className={
                    isHeader
                      ? 'bg-slate-800 font-bold text-white'
                      : isTotal
                        ? 'bg-teal-50/70 font-bold text-slate-900'
                        : 'bg-white text-slate-800 hover:bg-slate-50/60'
                  }
                >
                  <td className="border-b border-r border-slate-300 bg-slate-100 px-2 py-1.5 text-center font-mono text-[11px] font-semibold text-slate-500">
                    {rIdx + 1}
                  </td>
                  {Array.from({ length: colCount }).map((_, cIdx) => {
                    const raw = row[cIdx] ?? ''
                    const isSel = selected.r === rIdx && selected.c === cIdx
                    const computed = isHeader ? raw : evalFormula(raw, grid)
                    const display = isHeader ? raw : formatDisplay(computed, activeSheet, rIdx, cIdx)
                    const isNum = typeof computed === 'number'
                    const isFormula = raw.startsWith('=')

                    return (
                      <td
                        key={cIdx}
                        onClick={() => {
                          if (editing && (selected.r !== rIdx || selected.c !== cIdx)) {
                            commitCell(selected.r, selected.c, formulaInput)
                          }
                          setSelected({ r: rIdx, c: cIdx })
                          setEditing(true)
                        }}
                        className={`min-w-28 max-w-xs cursor-cell border-b border-r border-slate-200 px-2.5 py-2 transition ${
                          isSel ? 'bg-teal-50/40 ring-2 ring-inset ring-teal-600' : ''
                        } ${isNum ? 'text-right font-mono' : 'text-left'} ${
                          isFormula && !isHeader ? 'font-semibold text-teal-800' : ''
                        }`}
                      >
                        {isSel && editing && !isHeader ? (
                          <input
                            autoFocus
                            value={formulaInput}
                            onChange={(e) => setFormulaInput(e.target.value)}
                            onBlur={() => commitCell(rIdx, cIdx, formulaInput)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault()
                                commitCell(rIdx, cIdx, formulaInput)
                                if (rIdx + 1 < grid.length) setSelected({ r: rIdx + 1, c: cIdx })
                              }
                              if (e.key === 'Escape') {
                                setFormulaInput(raw)
                                setEditing(false)
                              }
                            }}
                            className="w-full bg-white font-mono text-xs text-slate-900 focus:outline-none"
                          />
                        ) : (
                          <span>{display || '\u00A0'}</span>
                        )}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}