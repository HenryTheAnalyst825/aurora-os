import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BookOpen, Download, ExternalLink, FileText, FolderKanban } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import { downloadOriginalDoc, fetchDocuments, signedUrl } from '../documents/api'
import { canPreview, fmtSize } from '../documents/files'
import { useMyDepartmentId } from '../documents/hooks'
import type { Dept } from '../documents/types'
import { createProject, fetchProjects } from './api'

type DeptKey = 'rnd' | 'production' | 'qc' | 'hr' | 'ehs' | 'finance'

type DataTableBlock = {
  title: string
  subtitle?: string
  headers: string[]
  rows: string[][]
}

type DeptBrief = {
  key: DeptKey
  tabLabel: string
  title: string
  matchKeywords: string[]
  mission: string
  metrics: { label: string; value: string }[]
  guardrails: string[]
  tables: DataTableBlock[]
}

const DEPT_BRIEFS: Record<DeptKey, DeptBrief> = {
  rnd: {
    key: 'rnd',
    tabLabel: 'Kỹ thuật (KT)',
    title: '1. Kỹ Thuật Thiết Bị (KT_ThietBi) — Truy vết trạm hỏng & dừng nhiều nhất',
    matchKeywords: ['nghiên cứu', 'kỹ thuật', 'r&d', 'rd', 'engineering'],
    mission:
      'Chứng minh cụm thiết bị và trạm công đoạn gây dừng máy kỹ thuật lớn nhất (2.650 phút / 72 lần), đề xuất giải pháp cải tiến kỹ thuật và dự toán chi phí để kéo Availability từ 67,5% lên 82%–88%.',
    metrics: [
      { label: 'Tổng dừng kỹ thuật', value: '2.650 phút (72 lần)' },
      { label: 'Điểm nghẽn số 1 (ST-03)', value: '1.220 phút (46,0%)' },
      { label: 'Điểm nghẽn số 2 (ST-02)', value: '590 phút (10 lần đổi mã)' },
      { label: 'MTTR trung bình', value: '36,8 phút / lần' },
    ],
    guardrails: [
      'Không đóng khung gói giải pháp sẵn: Kỹ thuật tự do đề xuất phương án cải tiến cảm biến, đồ gá đổi mã hoặc cơ cấu cấp phôi, tự ước tính số phút dừng cắt giảm và báo giá thực tế cho Tài chính thẩm định.',
      'Mọi thay đổi thiết bị tại ST-02 và ST-03 phải được EHS nghiệm thu khóa an toàn trước khi nâng tốc độ chạy.',
    ],
    tables: [
      {
        title: 'Bảng KT_ThietBi: Thống kê sự cố & dừng thiết bị qua 26 ca',
        headers: ['Trạm', 'Cụm thiết bị chính', 'Sự cố / Hoạt động', 'Số lần', 'Phút dừng', 'MTTR', 'Mốc bất thường & Dữ kiện Root Cause'],
        rows: [
          ['ST-03', 'Cảm biến vị trí & siết lực', 'Cảm biến báo sai (T1)', '18', '1.010p', '56,1p', 'Quá hạn hiệu chuẩn từ 07/08/2026 (>45 ngày); lỗi tăng vọt từ W3'],
          ['ST-03', 'Cụm truyền động', 'Chờ bảo trì / phụ tùng (T3)', '6', '210p', '35,0p', 'Chốt khóa cửa che cụm truyền động gãy, hở 35 mm (ghi nhận D22)'],
          ['ST-02', 'Đồ gá 16 bu-lông vặn tay', 'Chuyển đổi mã hàng (C1)', '10', '590p', '59,0p', 'Tăng từ 50p (W1) lên 63–68p (W3) do mòn ren 2 bu-lông & lệch bàn trượt 0,25 mm'],
          ['ST-01', 'Bộ cấp chi tiết & băng dẫn', 'Kẹt cơ khí / kẹt phôi (T2)', '12', '430p', '35,8p', 'Tăng vọt từ 21/09/2026 khi nạp LOT-B vỏ nhựa mới có 3 via nhẹ'],
          ['ST-04', 'Cụm đóng gói & dán tem', 'Vệ sinh / khởi động ngắn (O1)', '26', '410p', '15,8p', 'Không hỏng nặng; dừng rải rác vệ sinh đầu in & chỉnh cuộn tem'],
        ],
      },
    ],
  },
  production: {
    key: 'production',
    tabLabel: 'Sản xuất (SX)',
    title: '2. Sản Xuất & Hiệu Suất (SX_HieuSuat) — Phân bổ 6.456 phút tổn thất OEE',
    matchKeywords: ['sản xuất', 'production'],
    mission:
      'Chứng minh trạm gây chậm nhịp vận hành (P = 71,5%) và lập phương án tổ chức ca để nâng OEE từ 48,0% lên cổng 67,0% (Ngày 75) & 77,0% (Ngày 90), đạt ≥ 40.000 SP/tháng.',
    metrics: [
      { label: 'OEE hiện tại (26 ca)', value: '48,0% (A:67,5 × P:71,5 × Q:99,4)' },
      { label: 'Mục tiêu Ngày 75 / 90', value: '≥ 67,0% / ≥ 77,0%' },
      { label: 'Tổng tổn thất thời gian', value: '6.456 phút (51,7% quỹ giờ)' },
      { label: 'Định mức sản lượng', value: '800 SP/ca 8h (Cycle 36s)' },
    ],
    guardrails: [
      'Ràng buộc toán học: Với định mức 800 SP/ca (100% OEE), chạy 2 ca/ngày (52 ca) ở OEE 77% chỉ đạt 32.032 SP/tháng → Bắt buộc bố trí thêm ~13 ca bổ sung (hoặc ~23 ca nếu OEE 67%) để đạt ≥ 40.000 SP.',
      'Tổng tổn thất 6.456 phút phải giảm xuống ≤ 4.100 phút (Ngày 75) và ≤ 2.850 phút (Ngày 90).',
    ],
    tables: [
      {
        title: 'Bảng SX_HieuSuat: Phân bổ tổn thất theo 4 trạm (12.480 phút kế hoạch)',
        headers: ['Trạm', 'Nhịp chuẩn', 'Nhịp thực tế', 'Dừng ≥5p [A]', 'Chạy chậm <5p [P]', 'Tổng mất', 'Tỷ trọng', 'Nguyên nhân hiện trường giảm tốc độ'],
        rows: [
          ['ST-03', '50 SP/30p', '36–46 SP/30p', '1.580p', '765p', '2.345p', '36,3%', 'Bấm nút xác nhận vị trí thủ công giữa chu kỳ do cảm biến trôi chuẩn'],
          ['ST-02', '50 SP/30p', '37–43 SP/30p', '940p', '626p', '1.566p', '24,3%', 'Lệch bàn trượt 0,25 mm sau đổi mã & găng tay cỡ M rộng vướng lắp gioăng'],
          ['ST-01', '50 SP/30p', '39 SP/30p', '850p', '500p', '1.350p', '20,9%', 'Bộ cấp khựng ngắn <2p do vỏ nhựa LOT-B có via nhẹ & ùn ứ xe vật tư'],
          ['ST-04', '50 SP/30p', '41 SP/30p', '690p', '505p', '1.195p', '18,5%', 'Với tay lên khay cao 1.650 mm (45 lần/h) gây mỏi & chờ phôi từ ST-03'],
        ],
      },
      {
        title: 'Bảng đối soát khép kín 4.060 phút Dừng ≥5p theo nguồn gốc phòng ban',
        headers: ['Nguồn gốc dừng ≥5p', 'Phòng phụ trách', 'Số lần', 'Tổng phút dừng', 'Tỷ trọng'],
        rows: [
          ['Dừng kỹ thuật, bảo trì & đổi mã (T1, T2, T3, C1, O1)', 'Kỹ thuật (KT)', '72', '2.650 phút', '65,3%'],
          ['Dừng kiểm tra chất lượng & chờ mẫu đầu (Q1, C2)', 'Chất lượng (QC)', '22', '610 phút', '15,0%'],
          ['Dừng chờ vật tư / giao ca / mất điện ngắn (M1)', 'Sản xuất (SX)', '19', '470 phút', '11,6%'],
          ['Dừng chờ nhân sự đứng trạm / hướng dẫn (H1)', 'Nhân sự (HR)', '9', '280 phút', '6,9%'],
          ['Dừng khẩn cấp xử lý mối nguy điểm kẹp ST-02 (NM-L3-02)', 'An toàn (EHS)', '1', '50 phút', '1,2%'],
        ],
      },
    ],
  },
  qc: {
    key: 'qc',
    tabLabel: 'Chất lượng (QC)',
    title: '3. Quản Lý Chất Lượng (QC_ChatLuong) — Truy vết lỗi & ngưỡng ≤ 500 ppm',
    matchKeywords: ['chất lượng', 'qc', 'qa'],
    mission:
      'Chứng minh trạm phát sinh Rework/Scrap lớn nhất, xử lý lỗ hổng lô vỏ nhựa LOT-B và kéo tỷ lệ lỗi lọt tới khách hàng từ 1.100 ppm xuống ≤ 500 ppm.',
    metrics: [
      { label: 'Sản lượng 26 ca', value: '10.040 SP (9.984 đạt)' },
      { label: 'Làm lại (Rework)', value: '470 SP (4,68%)' },
      { label: 'Phế phẩm (Scrap)', value: '56 SP (0,56%)' },
      { label: 'Lỗi lọt khách hàng', value: '1.100 ppm (Mục tiêu ≤ 500)' },
    ],
    guardrails: [
      'Quyền phủ quyết chất lượng: Không thông qua phương án tăng tốc độ chạy máy nếu chưa kéo tỷ lệ lỗi khách hàng xuống ≤ 500 ppm.',
      'Dữ kiện mở vật tư LOT-B: QC và Kỹ thuật tự do lựa chọn phương án xử lý lô vỏ nhựa LOT-B (khiếu nại trả nhà cung cấp, phân loại đầu vào hay chỉnh cữ cấp phôi ST-01).',
    ],
    tables: [
      {
        title: 'Bảng QC_ChatLuong: Phân bổ hàng làm lại & phế phẩm theo trạm',
        headers: ['Trạm', 'Công đoạn', 'Rework (SP)', 'Tỷ trọng', 'Scrap (SP)', 'Tỷ trọng', 'Dừng QC (p)', 'Dạng lỗi chính & Dữ kiện mở'],
        rows: [
          ['ST-03', 'Kiểm tra & Siết lực', '230 SP', '48,9%', '25 SP', '44,6%', '360p', 'Lỗi tăng vọt từ W3 trùng cảm biến quá hạn hiệu chuẩn & LOT-B (Q1: 12 lần)'],
          ['ST-02', 'Lắp gioăng & Đổi mã', '115 SP', '24,5%', '15 SP', '26,8%', '250p', 'Lệch gioăng & sai kích thước khớp nối sau đổi mã; chờ mẫu đầu C2 (10 lần)'],
          ['ST-01', 'Cấp phôi & In nhãn', '95 SP', '20,2%', '10 SP', '17,9%', '0p', 'Vỏ nhựa LOT-B (nhập 18/09, dùng 21/09) có via nhẹ & nhầm tem nhãn lô (M1)'],
          ['ST-04', 'Hoàn thiện & Đóng gói', '30 SP', '6,4%', '6 SP', '10,7%', '0p', 'Lỗi ngoại quan & dán tem lệch cuối chuyền'],
        ],
      },
    ],
  },
  hr: {
    key: 'hr',
    tabLabel: 'Nhân sự (HR)',
    title: '4. Quản Trị Nhân Sự (HR_NhanSu) — Định biên Ca 2 & sát hạch trước Ngày 56',
    matchKeywords: ['nhân sự', 'hr'],
    mission:
      'Đảm bảo đủ định biên 32 CN + 5 QC cho Ca 2 mở rộng, giải quyết khoảng thiếu 3 CN + 1 QC tại dự báo Ngày 56 và tháo gỡ nút thắt lịch đào tạo ca tối.',
    metrics: [
      { label: 'Ca 1 hiện hữu', value: '30 CN (16–19 độc lập)' },
      { label: 'Định biên Ca 2', value: '32 CN + 5 QC (3 kíp)' },
      { label: 'Dự báo Ngày 56', value: 'Thiếu 3 CN + 1 QC' },
      { label: 'Thực hành máy W3–W5', value: 'Giảm còn 1 giờ / tuần' },
    ],
    guardrails: [
      'Khớp định biên vận hành: 32 CN Ca 2 = 10 người/kíp đứng chuyền × 3 kíp luân phiên + 2 người dự phòng/điều phối (khớp đơn giá 10 người/kíp bên Tài chính).',
      'Không được tự coi dự báo Ngày 56 là kết quả đã xảy ra; mọi hồ sơ NS-01..NS-05 phải có kế hoạch đào tạo bù và sát hạch thực hành độc lập.',
    ],
    tables: [
      {
        title: 'Bảng HR_NhanSu: Phân bổ nhân sự & 5 hồ sơ trọng điểm (NS-01 – NS-05)',
        headers: ['Phạm vi / Mã', 'Vị trí & Trạm', 'Định biên', 'Dự báo N56', 'Thiếu hụt', 'Trạng thái & Điểm nghẽn cần xử lý'],
        rows: [
          ['Ca 1 hiện hữu', 'Công nhân (ST-01..04)', '30 CN', '16–19 độc lập', '11–14 CN', 'Thiếu bao phủ đa kỹ năng; dừng H1 chờ người tại ST-04 mất 280p (9 lần)'],
          ['Ca 2 mở rộng', '3 kíp luân phiên + QC', '32 CN + 5 QC', '29 CN + 4 QC', '3 CN + 1 QC', 'Lịch học 17:00–21:00 trùng tăng ca; Ca 2 hết lúc 22:00 thiếu xe đưa đón'],
          ['NS-01', 'CN · ST-01', '1', '0', '1', 'Đã học lý thuyết cơ bản; chưa hoàn thành bài đánh giá thao tác độc lập'],
          ['NS-02', 'CN · ST-02', '1', '0', '1', 'Vắng buổi thực hành 17:00–21:00; cần xác minh trực tiếp điều kiện tham gia'],
          ['NS-03', 'CN · ST-03', '1', '0', '1', 'Đã dự đánh giá nhưng trượt phần xử lý bất thường / cảm biến tại ST-03'],
          ['NS-04', 'CN · ST-04', '1', '1', '0', 'Ứng viên cũ nghỉ, người thay thế đã đạt chuẩn trước Ngày 56'],
          ['NS-05', 'QC · ST-03', '1', '0', '1', 'Đã xong lý thuyết QC; chưa có bài đánh giá thực hành độc lập tại trạm'],
        ],
      },
    ],
  },
  ehs: {
    key: 'ehs',
    tabLabel: 'An toàn (EHS)',
    title: '5. An Toàn & Môi Trường (EHS_AnToan) — 6 vụ Near-Miss & quyền phủ quyết',
    matchKeywords: ['an toàn', 'ehs', 'môi trường'],
    mission:
      'Kiểm soát triệt để 6 sự cố Near-Miss (NM-L3-01 đến NM-L3-06) tác động trực tiếp đến A%, P%, Q% và nghiệm thu điều kiện an toàn trước khi nâng công suất.',
    metrics: [
      { label: 'Sự kiện chạy thử', value: '6 vụ Near-Miss (D04–D25)' },
      { label: 'Trọng tâm rủi ro', value: 'Trạm ST-02 (3/6 vụ)' },
      { label: 'Ngân sách EHS bắt buộc', value: '140 triệu đồng' },
      { label: 'Cơ chế kiểm soát', value: 'Phủ quyết trước vận hành' },
    ],
    guardrails: [
      'Quyền phủ quyết EHS: Tuyệt đối không cho phép tăng nhịp chuyền hoặc chạy ca bổ sung nếu 6 điểm Near-Miss (đặc biệt khe kẹp ST-02 và khóa cửa ST-03) chưa được nghiệm thu hiện trường.',
      'Khoản 140 triệu đồng của EHS nằm trong nhóm 630 triệu bắt buộc, không được cắt giảm để bù sang hạng mục khác.',
    ],
    tables: [
      {
        title: 'Bảng EHS_AnToan: Danh mục 6 sự cố Near-Miss & tác động trực tiếp tới OEE',
        headers: ['Mã sự cố', 'Ca', 'Trạm', 'Phân loại mối nguy', 'Hiện tượng & Thông số đo đạc', 'Tác động OEE & Điều kiện bắt buộc'],
        rows: [
          ['NM-L3-01', 'D04', 'ST-02', 'Trang bị bảo hộ (PPE)', 'Găng tay cỡ M rộng thừa 12–18 mm ở đầu ngón', 'Giảm linh hoạt lắp gioăng → chậm nhịp ST-02 (P%) & lệch gioăng (Q%)'],
          ['NM-L3-02', 'D10', 'ST-02', 'Điểm kẹp & Xử lý kẹt', 'Đưa tay vào khe kẹp 25 mm chưa ngắt khí nén', 'Dừng khẩn cấp 50 phút xử lý mối nguy → giảm trực tiếp A%'],
          ['NM-L3-03', 'D13', 'ST-04', 'Công thái học', 'Mặt bàn 900 mm, mép khay cao 1.650 mm; với tay 45 lần/h', 'Mỏi cơ vai/tay cuối ca → giảm tốc độ đóng gói ST-04 (chạy chậm 505p)'],
          ['NM-L3-04', 'D17', 'ST-01', 'Bố trí & Lối đi', '3 xe cấp vật tư đỗ ngoài vạch kẻ, lấn lối đi 0,8 m', 'Ùn tắc cấp phôi (P%) & nhầm lẫn tem nhãn giữa các lô tại ST-01 (Q%)'],
          ['NM-L3-05', 'D22', 'ST-03', 'Che chắn cơ khí', 'Chốt khóa cửa che cụm truyền động gãy, hở 35 mm', 'Khóa máy chờ sửa bảo vệ cơ khí (T3) trước khi cho phép vận hành (A%)'],
          ['NM-L3-06', 'D25', 'ST-02', 'Bảo hộ & Thao tác', 'Găng tay vướng khi lắp gioăng cao su', 'Bắt buộc cấp PPE đúng cỡ & nghiệm thu trước tăng ca'],
        ],
      },
    ],
  },
  finance: {
    key: 'finance',
    tabLabel: 'Tài chính (TC)',
    title: '6. Tài Chính Dự Án (TC_ChiPhi) — Thiệt hại 26 ca & Cơ cấu Pool 1.710 triệu',
    matchKeywords: ['tài chính', 'kế toán', 'finance'],
    mission:
      'Thẩm định chi phí tổn thất thực tế 26 ca, khóa chặt 630 triệu bắt buộc + 93,4 triệu tăng ca và điều phối ngân sách khả dụng 986,6 triệu đồng cho các sáng kiến tăng OEE.',
    metrics: [
      { label: 'Trần Pool 90 ngày', value: '1.710 triệu đồng' },
      { label: '6 khoản bắt buộc', value: '630 triệu (36,8%)' },
      { label: 'Quỹ tăng ca 1 tháng', value: '93,4 triệu (104h máy)' },
      { label: 'Pool khả dụng tự do', value: '986,6 triệu (57,7%)' },
    ],
    guardrails: [
      'Ràng buộc trần ngân sách: Tổng chi phí toàn bộ sáng kiến cải tiến + chi phí chạy các ca bổ sung tháng thứ 3 tuyệt đối không vượt quá 986,6 triệu đồng.',
      'Pool 1.710 triệu độc lập hoàn toàn với khoản 1.050 triệu đồng đã cam kết từ trước; không được cắt xén 630 triệu bắt buộc.',
    ],
    tables: [
      {
        title: 'Bảng TC_ChiPhi (Phần A): Tổn thất thực tế ghi nhận trong 26 ca chạy thử',
        headers: ['Nhóm khoản mục', 'Hạng mục chi tiết', 'Đơn giá / Công thức', 'Giá trị (Triệu)', 'Ghi chú thẩm định & Xu hướng'],
        rows: [
          ['Tổn thất chất lượng', 'Chi phí làm lại (470 SP Rework)', '0,12 triệu đồng / SP', '56,4 triệu', 'Tăng từ 6,0 triệu (W1) lên 16,08 triệu (W5) do lỗi ST-03 tăng mạnh'],
          ['Tổn thất chất lượng', 'Chi phí phế phẩm (56 SP Scrap)', '0,45 triệu đồng / SP', '25,2 triệu', 'Tăng từ 1,8 triệu (W1) lên 8,1 triệu (W5)'],
          ['Chi phí vận hành', 'Chi phí cố định & nhân công 5 tuần', '310 tr/tuần (W1–W4); 380 tr (W5)', '1.620,0 triệu', 'Chi phí tăng vọt ở W5 trong khi sản lượng chuẩn sụt giảm vì dừng máy'],
        ],
      },
      {
        title: 'Bảng TC_ChiPhi (Phần B): Cơ cấu phân bổ Pool Ngân sách 90 ngày (1.710 triệu)',
        headers: ['Nhóm ngân sách', 'Hạng mục chi tiết', 'Cơ sở tính toán / Quy tắc ràng buộc', 'Ngân sách', 'Tỷ trọng'],
        rows: [
          ['Trần Pool phê duyệt', 'Tổng Pool ngân sách dự án Line 3', 'Trần tối đa; không chạm khoản 1.050tr đã cam kết', '1.710,0 triệu', '100,0%'],
          ['Khoản bắt buộc', 'EHS 140 + NS 200 + CL 120 + PT 60 + Thử 60 + DP 50', 'Cố định không được cắt bỏ', '630,0 triệu', '36,8%'],
          ['Quỹ tăng ca 1 tháng', 'Dự toán tăng ca chuẩn (104h = 4h/ngày × 26 ngày)', '104h × 10 người/kíp × 46.500đ + 45tr phụ cấp (đêm 195%)', '93,4 triệu', '5,5%'],
          ['Ngân sách khả dụng', 'Pool khả dụng tự do cho sáng kiến & ca bổ sung', '1.710 - 630 - 93,4 = 986,6 triệu đồng', '986,6 triệu', '57,7%'],
        ],
      },
    ],
  },
}

export function ProjectsPage() {
  const { profile } = useAuth()
  const qc = useQueryClient()
  const isAdmin = profile?.role === 'admin'
  const myDeptId = useMyDepartmentId().data ?? null

  const [searchParams, setSearchParams] = useSearchParams()
  const paramDept = searchParams.get('dept') as DeptKey | null

  const [activeTab, setActiveTab] = useState<'briefs' | 'projects'>('briefs')
  const [activeDept, setActiveDept] = useState<DeptKey>(
    paramDept && DEPT_BRIEFS[paramDept] ? paramDept : 'rnd'
  )
  const [fileError, setFileError] = useState('')

  useEffect(() => {
    if (paramDept && DEPT_BRIEFS[paramDept]) {
      setActiveTab('briefs')
      setActiveDept(paramDept)
    }
  }, [paramDept])

  const docsQuery = useQuery({ queryKey: ['documents'], queryFn: fetchDocuments })
  const { data: depts = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: async () =>
      ((await supabase.from('departments').select('id, name').order('name')).data ?? []) as Dept[],
  })

  const brief = DEPT_BRIEFS[activeDept]

  const deptFiles = useMemo(() => {
    return (docsQuery.data ?? []).filter((d) => {
      const canSee =
        isAdmin ||
        d.uploaded_by === profile?.id ||
        !d.department_id ||
        (myDeptId !== null && d.department_id === myDeptId)
      if (!canSee) return false

      const deptName = (
        depts.find((x) => x.id === d.department_id)?.name ?? ''
      ).toLowerCase()
      const fileLabel = `${d.title ?? ''} ${d.file_name ?? ''}`.toLowerCase()

      return brief.matchKeywords.some(
        (kw) => deptName.includes(kw) || fileLabel.includes(kw)
      )
    })
  }, [docsQuery.data, depts, brief.matchKeywords, isAdmin, profile?.id, myDeptId])

  function selectDept(k: DeptKey) {
    setActiveDept(k)
    const next = new URLSearchParams(searchParams)
    next.set('dept', k)
    setSearchParams(next)
  }

  async function openOriginalFile(storagePath: string, fileName: string | null, inline: boolean) {
    setFileError('')
    try {
      if (inline) {
        const url = await signedUrl(storagePath)
        window.open(url, '_blank', 'noopener')
      } else {
        await downloadOriginalDoc(storagePath, fileName)
      }
    } catch (e: unknown) {
      setFileError((e as { message?: string })?.message ?? 'Không tải được tệp gốc.')
    }
  }

  const { data: projects = [], isLoading } = useQuery({ queryKey: ['projects'], queryFn: fetchProjects })
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  const create = useMutation({
    mutationFn: () => createProject(name.trim(), desc.trim() || null, profile!.id),
    onSuccess: () => {
      setName('')
      setDesc('')
      qc.invalidateQueries({ queryKey: ['projects'] })
    },
  })

  const input =
    'mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-base font-normal focus:outline-2 focus:outline-accent'

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Trung tâm Dự án & Hồ Sơ 6 Phòng Ban</h1>
          <p className="mt-1 text-sm text-slate-600">
            Dữ liệu gốc tinh gọn truy vết Root Cause OEE (48,0% → 77,0%) & Bảng Dự Án Kanban.
          </p>
        </div>
        <div className="inline-flex rounded-xl bg-slate-100 p-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'briefs'}
            onClick={() => setActiveTab('briefs')}
            className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition ${
              activeTab === 'briefs' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-700 hover:bg-slate-200'
            }`}
          >
            <BookOpen aria-hidden="true" size={16} />
            Dữ Liệu 6 Phòng Ban
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'projects'}
            onClick={() => setActiveTab('projects')}
            className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition ${
              activeTab === 'projects' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-700 hover:bg-slate-200'
            }`}
          >
            <FolderKanban aria-hidden="true" size={16} />
            Bảng Dự Án ({projects.length})
          </button>
        </div>
      </div>

      {activeTab === 'briefs' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap gap-2">
              {(Object.keys(DEPT_BRIEFS) as DeptKey[]).map((key) => {
                const active = activeDept === key
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => selectDept(key)}
                    className={`min-h-10 rounded-xl px-4 text-xs font-bold transition ${
                      active
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-400 hover:bg-white'
                    }`}
                  >
                    {DEPT_BRIEFS[key].tabLabel}
                  </button>
                )
              })}
            </div>
            <Link to="/documents" className="text-xs font-bold text-teal-700 hover:underline">
              Mở Bảng tính công thức & Kho tài liệu →
            </Link>
          </div>

          <article className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs sm:p-8">
            <div className="space-y-2 border-b border-slate-100 pb-5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-teal-700">
                WE26 · OKWAY PRECISION VIETNAM · LINE 3 OEE ROOT CAUSE
              </div>
              <h2 className="text-xl font-bold text-slate-900">{brief.title}</h2>
              <p className="text-sm leading-relaxed text-slate-600">{brief.mission}</p>
            </div>

            {/* Khung Tệp dữ liệu gốc đính kèm */}
            <div className="space-y-2.5 rounded-xl border border-teal-200 bg-teal-50/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-extrabold uppercase tracking-wide text-teal-900">
                  Tệp dữ liệu gốc đính kèm ({brief.tabLabel})
                </div>
                <Link to="/documents" className="text-[11px] font-bold text-teal-700 hover:underline">
                  Tính toán trên Bảng tính công thức →
                </Link>
              </div>
              {fileError && <p className="text-xs font-semibold text-red-700">{fileError}</p>}
              {deptFiles.length > 0 ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {deptFiles.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-teal-200 bg-white px-3 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText size={15} className="shrink-0 text-teal-600" />
                        <div className="min-w-0">
                          <div className="truncate font-bold text-slate-900">{doc.title}</div>
                          <div className="text-[11px] text-slate-500">{fmtSize(doc.size_bytes)}</div>
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        {canPreview(doc.file_name) && (
                          <button
                            type="button"
                            onClick={() => void openOriginalFile(doc.storage_path, doc.file_name, true)}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                          >
                            <ExternalLink size={11} /> Mở
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void openOriginalFile(doc.storage_path, doc.file_name, false)}
                          className="inline-flex items-center gap-1 rounded bg-slate-900 px-2 py-1 text-[11px] font-bold text-white hover:bg-slate-800"
                        >
                          <Download size={11} /> Tải về
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-600">
                  Dữ liệu đã được nạp sẵn vào bảng bên dưới và trong tab <strong>Tài liệu</strong> (hỗ trợ nhập công thức Excel trực tiếp).
                </p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {brief.metrics.map((m) => (
                <div key={m.label} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    {m.label}
                  </div>
                  <div className="mt-1.5 text-base font-extrabold text-slate-900">{m.value}</div>
                </div>
              ))}
            </div>

            {brief.tables.map((tbl) => (
              <div key={tbl.title} className="space-y-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{tbl.title}</h3>
                  {tbl.subtitle && <p className="mt-0.5 text-xs text-slate-500">{tbl.subtitle}</p>}
                </div>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 font-bold text-slate-700">
                      <tr>
                        {tbl.headers.map((h) => (
                          <th key={h} className="px-4 py-3">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {tbl.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50/60">
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className={`px-4 py-3 ${cIdx === 0 ? 'font-bold text-slate-900' : ''}`}>
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}

            <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs leading-relaxed text-slate-800">
              <div className="font-extrabold uppercase tracking-wide text-amber-900">
                Quy Tắc Ràng Buộc (Guardrails) & Điều Kiện Nghiệm Thu
              </div>
              <ul className="list-disc space-y-1 pl-5">
                {brief.guardrails.map((g, idx) => (
                  <li key={idx}>{g}</li>
                ))}
              </ul>
            </div>
          </article>
        </div>
      )}

      {activeTab === 'projects' && (
        <div className="max-w-3xl">
          <h2 className="text-lg font-semibold">Danh sách Dự án</h2>
          {isLoading && <p className="mt-3 text-sm text-slate-600">Đang tải…</p>}
          {!isLoading && projects.length === 0 && <p className="mt-3 text-sm text-slate-600">Chưa có dự án nào.</p>}
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {projects.map((p) => (
              <li key={p.id}>
                <Link
                  className="block rounded-lg border border-slate-200 bg-white p-4 hover:border-accent focus-visible:outline-2 focus-visible:outline-accent"
                  to={`/projects/${p.id}`}
                >
                  <div className="font-semibold">{p.name}</div>
                  {p.description && <div className="mt-1 text-sm text-slate-600">{p.description}</div>}
                </Link>
              </li>
            ))}
          </ul>
          {profile?.role === 'admin' && (
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault()
                create.mutate()
              }}
              className="mt-8 rounded-lg border border-slate-200 bg-white p-4"
            >
              <h2 className="font-semibold">Tạo dự án mới</h2>
              <label className="mt-3 block text-sm font-medium text-slate-700">
                Tên dự án
                <input required value={name} onChange={(e) => setName(e.target.value)} className={input} />
              </label>
              <label className="mt-3 block text-sm font-medium text-slate-700">
                Mô tả
                <input value={desc} onChange={(e) => setDesc(e.target.value)} className={input} />
              </label>
              {create.isError && <p role="alert" className="mt-3 text-sm text-red-700">Không tạo được dự án. Thử lại sau.</p>}
              <button
                disabled={create.isPending}
                className="mt-4 min-h-11 rounded-md bg-accent px-4 font-semibold text-white disabled:opacity-60"
              >
                Tạo dự án
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  )
}