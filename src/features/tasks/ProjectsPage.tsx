import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  BookOpen,
  Check,
  Columns3,
  Download,
  ExternalLink,
  FileText,
  FolderKanban,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Table2,
  Trash2,
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import { downloadOriginalDoc, fetchDocuments, signedUrl } from '../documents/api'
import { canPreview, fmtSize } from '../documents/files'
import { useMyDepartmentId } from '../documents/hooks'
import type { Dept } from '../documents/types'
import { We26Spreadsheet, type SheetId } from '../documents/We26Spreadsheet'
import { createProject, fetchProjects } from './api'

type DeptKey = 'rnd' | 'production' | 'qc' | 'hr' | 'ehs' | 'finance' | 'pmo'

type WorkflowStep = {
  phase: string
  task: string
  output: string
}

type DeptBrief = {
  key: DeptKey
  sheetId: SheetId
  tabLabel: string
  title: string
  matchKeywords: string[]
  role: string
  workflowSteps: WorkflowStep[]
  guardrails: string[]
  defaultTargetGrid: string[][]
}

function cx(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(' ')
}

const INITIAL_DEPT_BRIEFS: Record<DeptKey, DeptBrief> = {
  rnd: {
    key: 'rnd',
    sheetId: 'KT_ThietBi',
    tabLabel: 'Kỹ thuật (KT)',
    title: 'Phòng Kỹ Thuật / R&D — Vai trò, Nhiệm vụ & Đầu ra',
    matchKeywords: ['nghiên cứu', 'kỹ thuật', 'r&d', 'rd', 'engineering'],
    role: 'Truy tìm nguyên nhân gốc rễ sự cố thiết bị (ST-01..04), lượng hóa phút dừng máy giảm được và đề xuất giải pháp kỹ thuật / SMED khả thi trong tiến độ 90 ngày.',
    workflowSteps: [
      {
        phase: 'Phiên 01 · 20p — Define & Measure',
        task: '10p nội bộ + 10p trao đổi: Bóc tách 2.650p dừng kỹ thuật (T1, T2, T3, C1, O1); đối chiếu mốc quá hạn hiệu chuẩn cảm biến ST-03 (07/08/2026) và vật tư LOT-B.',
        output: 'Bảng Liên Đới xác nhận số liệu dừng thiết bị với SX và QC.',
      },
      {
        phase: 'Phiên 02 · 40p — Analyze',
        task: '15p nội bộ + 25p họp liên phòng: Vẽ Fishbone & 5 Why cho cảm biến ST-03, đồ gá 16 bu-lông ST-02 (0,25 mm) và kẹt phôi ST-01; dùng quyền RAISE cảnh báo rủi ro kỹ thuật.',
        output: 'Sơ đồ nguyên nhân gốc rễ đã tách bạch, không tính trùng tổn thất.',
      },
      {
        phase: 'Phiên 03 · 60p — Improve',
        task: '25p giải pháp + 35p họp liên phòng: Chạy 7-Way Idea Generation & Ma trận Tác động – Nỗ lực; tính rõ phút dừng giảm được, thời gian lắp đặt (1 nhóm KTV) và dự toán CAPEX.',
        output: 'Bảng đề xuất cải tiến kỹ thuật & dự toán gửi TC thẩm định trước phút 120.',
      },
      {
        phase: 'Phiên 04 · 30p — Pitching & Control',
        task: 'Xác nhận tính khả thi tiến độ lắp đặt trước mốc Ngày 75 / Ngày 90 và cùng đại diện các phòng bảo vệ giải pháp trước BOD.',
        output: 'Cam kết thông số kỹ thuật & thời gian hoàn thành trong Master Plan 90 ngày.',
      },
    ],
    guardrails: [
      'Không tự giới hạn trong gói giải pháp cố định; tự đề xuất phương án tối ưu nhưng phải chứng minh bằng số phút dừng tiết kiệm được.',
      'Đường găng triển khai chỉ có 01 nhóm kỹ thuật viên lắp đặt — bắt buộc sắp xếp thứ tự ưu tiên theo trạm điểm nghẽn và có xác nhận an toàn của EHS.',
    ],
    defaultTargetGrid: [
      ['Mốc Phiên / Chỉ số (KT)', 'Chỉ số nền (26 ca)', 'Mục tiêu Ngày 75', 'Mục tiêu Ngày 90', 'Điều kiện khóa & Đầu ra bắt buộc'],
      ['Phiên 01 (20p) · Bảng Liên Đới', '2.650p dừng KT (72 lần)', 'Khớp 100% số liệu', 'Không tính trùng', 'Xác nhận dừng T1..O1 với SX & QC qua Okway-OS'],
      ['Phiên 02 (40p) · Root Cause & RAISE', 'ST-03 trôi chuẩn / ST-02 lệch', 'Chốt 5 Why từng trạm', 'Cảnh báo RAISE', 'Tách bạch lỗi cảm biến ST-03 vs vật tư LOT-B'],
      ['Tính sẵn sàng thiết bị (A%)', '67,5%', '≥ 82,0%', '≥ 88,0%', 'Cắt giảm dừng kỹ thuật tại ST-03 & ST-02'],
      ['Thời gian đổi mã ST-02 (C1)', '59,0 phút/lần', '≤ 25 phút/lần', '≤ 15 phút/lần', 'Cải tiến đồ gá 16 bu-lông & căn bàn trượt 0,25mm'],
      ['Dừng cảm biến ST-03 (T1)', '1.010 phút (18 lần)', '≤ 150 phút', '0 phút trôi chuẩn', 'Hiệu chuẩn định kỳ & khóa liên động cửa truyền động'],
    ],
  },
  production: {
    key: 'production',
    sheetId: 'SX_HieuSuat',
    tabLabel: 'Sản xuất (SX)',
    title: 'Phòng Sản Xuất Dự Án — Vai trò, Nhiệm vụ & Đầu ra',
    matchKeywords: ['sản xuất', 'production'],
    role: 'Làm chủ bài toán nâng công suất Line 3 từ 10.040 lên ≥ 40.000 SP/tháng, triệt tiêu 6.456 phút tổn thất và thiết kế phương án ca kíp đạt OEE ≥ 67% (N75) & ≥ 77,1% (N90).',
    workflowSteps: [
      {
        phase: 'Phiên 01 · 20p — Define & Measure',
        task: '10p nội bộ + 10p trao đổi: Đối soát khép kín 4.060p dừng ≥5p (KT 2.650p, QC 610p, SX 470p, HR 280p, EHS 50p) và 2.396p chạy chậm trên 4 trạm ST-01..04.',
        output: 'Bảng Liên Đới phân bổ tổn thất thời gian & xác nhận điểm nghẽn ST-03, ST-02.',
      },
      {
        phase: 'Phiên 02 · 40p — Analyze',
        task: '15p nội bộ + 25p họp liên phòng: Phân tích nguyên nhân giảm nhịp thực tế (36–46 SP/30p so với chuẩn 50 SP/30p) bằng Fishbone & 5 Why; thực hiện quyền RAISE trong họp liên phòng.',
        output: 'Bản đồ nút thắt cổ chai tốc độ [P] & tính sẵn sàng [A] toàn chuyền.',
      },
      {
        phase: 'Phiên 03 · 60p — Improve',
        task: '25p giải pháp + 35p họp liên phòng: Tính lại OEE sau khi nhận cam kết giảm dừng máy từ KT/QC/EHS; tính số ca chuẩn (52 ca) + số ca tăng cường trên OEE_Sandbox để đạt ≥ 40.000 SP/tháng.',
        output: 'Kế hoạch tổ chức ca & phương án nâng OEE chốt trước phút 120.',
      },
      {
        phase: 'Phiên 04 · 30p — Pitching & Control',
        task: 'Họp chốt kịch bản trình bày với PMO; bảo vệ lộ trình tăng sản lượng qua 2 cổng Ngày 75 và Ngày 90 trước BOD.',
        output: 'Bảng chỉ số OEE & sản lượng mục tiêu được 6 phòng đồng thuận.',
      },
    ],
    guardrails: [
      'Không mua thêm dây chuyền mới và không rút người/máy từ Line 1 & Line 2.',
      'Định mức chuẩn 800 SP/ca 8h (100% OEE). Mọi phương án tăng ca phải được HR xác nhận đủ quân số và TC duyệt ngân sách.',
    ],
    defaultTargetGrid: [
      ['Mốc Phiên / Chỉ số (SX)', 'Chỉ số nền (26 ca)', 'Mục tiêu Ngày 75', 'Mục tiêu Ngày 90', 'Điều kiện khóa & Đầu ra bắt buộc'],
      ['Phiên 01 (20p) · Bảng Liên Đới', '6.456p mất (4.060p + 2.396p)', 'Khớp 5 nguồn dừng', 'Chốt nút thắt ST-03', 'Đối soát dừng KT, QC, HR, EHS qua Okway-OS'],
      ['Phiên 02 (40p) · Fishbone & RAISE', 'Nhịp 36–46 vs 50 SP/30p', 'Chốt 5 Why tốc độ [P]', 'Cảnh báo RAISE', 'Xác định nguyên nhân bấm nút tay ST-03 & thao tác ST-02'],
      ['Hiệu suất tốc độ (P%)', '71,5%', '≥ 82,5%', '≥ 88,0%', 'Chuẩn hóa thao tác & xóa khựng nhịp 4 trạm'],
      ['OEE Tổng hợp Line 3', '48,0%', '≥ 67,0%', '≥ 77,1%', 'Tổng tổn thất 6.456p giảm xuống ≤ 2.850p (N90)'],
      ['Sản lượng xuất xưởng tháng', '10.040 SP (1 ca)', 'Đạt nhịp cổng N75', '≥ 40.000 SP/tháng', '52 ca chuẩn + ca bổ sung đủ quân số HR & ngân sách TC'],
    ],
  },
  qc: {
    key: 'qc',
    sheetId: 'QC_ChatLuong',
    tabLabel: 'Chất lượng (QC)',
    title: 'Phòng Quản Lý Chất Lượng — Vai trò, Nhiệm vụ & Đầu ra',
    matchKeywords: ['chất lượng', 'qc', 'qa'],
    role: 'Khoanh vùng 470 SP Rework, 56 SP Scrap và 610p dừng kiểm tra; kéo lỗi lọt khách hàng từ 1.100 PPM xuống ≤ 500 PPM và giữ quyền VETO bảo vệ chuẩn chất lượng.',
    workflowSteps: [
      {
        phase: 'Phiên 01 · 20p — Define & Measure',
        task: '10p nội bộ + 10p trao đổi: Phân tầng Rework/Scrap theo 4 trạm (ST-03 chiếm 48,9% RW) và truy vết mốc bùng phát lỗi từ Tuần W3 trùng cảm biến quá hạn & lô vỏ nhựa LOT-B.',
        output: 'Bảng Liên Đới đối chiếu lỗi & 610p dừng QC (Q1: 360p, C2: 250p) với KT & SX.',
      },
      {
        phase: 'Phiên 02 · 40p — Analyze',
        task: '15p nội bộ + 25p họp liên phòng: Tách bạch lỗi do thiết bị/cảm biến với lỗi đầu vào LOT-B (nhập 18/09, chạy 21/09 có 3 via nhẹ) qua 5 Why; sử dụng quyền RAISE cảnh báo rủi ro PPM.',
        output: 'Chẩn đoán gốc rễ 1.100 PPM & nguyên nhân kéo dài thời gian đo mẫu đầu.',
      },
      {
        phase: 'Phiên 03 · 60p — Improve',
        task: '25p giải pháp + 35p họp liên phòng: Đề xuất hướng xử lý dứt điểm LOT-B (trả NCC, gọt via hoặc chỉnh cữ ST-01) và rút ngắn thời gian kiểm mẫu đầu; thẩm định quyền VETO trước phút 120.',
        output: 'Tiêu chuẩn kiểm soát chất lượng Ca 2 & phiếu xác nhận/VETO.',
      },
      {
        phase: 'Phiên 04 · 30p — Pitching & Control',
        task: 'Chốt cam kết duy trì Q ≥ 99,5% và lỗi lọt khách hàng ≤ 500 PPM tại cổng nghiệm thu Ngày 75 & Ngày 90.',
        output: 'Hồ sơ kiểm soát chất lượng & điều kiện nghiệm thu xuất xưởng.',
      },
    ],
    guardrails: [
      'Quyền VETO (Phủ quyết): Từ chối phê duyệt phương án nếu lỗi lọt khách hàng > 500 PPM, Q < 99,5%, thiếu nhân sự QC hoặc chưa xử lý dứt điểm lô LOT-B.',
      'Không nới lỏng tiêu chuẩn nghiệm thu để chạy theo sản lượng.',
    ],
    defaultTargetGrid: [
      ['Mốc Phiên / Chỉ số (QC)', 'Chỉ số nền (26 ca)', 'Mục tiêu Ngày 75', 'Mục tiêu Ngày 90', 'Điều kiện khóa & Đầu ra bắt buộc'],
      ['Phiên 01–02 · Truy vết & RAISE', '470 RW / 56 SC / LOT-B', 'Tách lỗi W3 & LOT-B', 'Cảnh báo RAISE', 'Đối soát 610p dừng Q1/C2 với KT & SX qua Okway-OS'],
      ['Lỗi lọt tới khách hàng (PPM)', '1.100 ppm', '≤ 500 ppm', '≤ 500 ppm', 'Điều kiện VETO bắt buộc trước khi mở Ca 2'],
      ['Tỷ lệ chất lượng (Q%)', '99,44%', '≥ 99,0%', '≥ 99,5%', 'Duy trì ổn định khi tăng nhịp 40.000 SP/tháng'],
      ['Dừng chờ mẫu đầu (Q1 + C2)', '610 phút', '≤ 300 phút', '≤ 180 phút', 'Chuẩn hóa dưỡng kiểm nhanh tại ST-03 & ST-02'],
      ['Quyền VETO Chất lượng', 'Đang giám sát', 'Phiếu VETO Phiên 03', 'Xác nhận đạt chuẩn', 'Khóa nếu PPM > 500, Q < 99,5%, thiếu QC hoặc treo LOT-B'],
    ],
  },
  hr: {
    key: 'hr',
    sheetId: 'HR_NhanSu',
    tabLabel: 'Nhân sự (HR)',
    title: 'Phòng Nhân Sự & Đào Tạo — Vai trò, Nhiệm vụ & Đầu ra',
    matchKeywords: ['nhân sự', 'hr'],
    role: 'Bù đủ định biên 32 CN + 5 QC cho 2 ca, xử lý 4 hồ sơ thiếu hụt trọng điểm (NS-01..05) trước Ngày 56, đảm bảo công bằng cơ hội và giữ quyền VETO về điều kiện lao động.',
    workflowSteps: [
      {
        phase: 'Phiên 01 · 20p — Define & Measure',
        task: '10p nội bộ + 10p trao đổi: Đánh giá khoảng thiếu 11–14 CN độc lập Ca 1 (280p dừng H1) và thiếu 3 CN + 1 QC tại Ngày 56 (NS-01, NS-02, NS-03, NS-05).',
        output: 'Bảng Liên Đới nhu cầu đứng máy & QC theo trạm với SX và QC.',
      },
      {
        phase: 'Phiên 02 · 40p — Analyze',
        task: '15p nội bộ + 25p họp liên phòng: Phân tích nguyên nhân thực hành tụt từ 4h còn 1h/tuần, lịch học 17h–21h trùng ca và ghi chú định kiến; cùng EHS thực hiện Monthly Talk 2 phút.',
        output: 'Báo cáo rào cản đào tạo & phiên Monthly Talk nâng nhận thức toàn nhà máy.',
      },
      {
        phase: 'Phiên 03 · 60p — Improve',
        task: '25p giải pháp + 35p họp liên phòng: Thiết kế lại lịch đào tạo ban ngày, khảo sát nguyện vọng công bằng, phân bổ gói hỗ trợ ca tối (60tr) & xếp 3 kíp OT; thực thi quyền VETO trước phút 120.',
        output: 'Lộ trình đào tạo 8 tuần đạt chuẩn 32 CN + 5 QC & phiếu xác nhận/VETO.',
      },
      {
        phase: 'Phiên 04 · 30p — Pitching & Control',
        task: 'Phối hợp EHS trình diễn trực tiếp Demo buổi Training thực tế (khảo sát công bằng & huấn luyện thao tác chuẩn) trong buổi Pitching.',
        output: 'Kịch bản Demo Training & cam kết đủ quân số trước Ngày 56.',
      },
    ],
    guardrails: [
      'Quyền VETO (Phủ quyết): Phủ quyết nếu thiếu định biên 32 CN + 5 QC, xếp tăng ca vượt trần 40 giờ/người/tháng, hoặc duy trì lịch đào tạo/đánh giá thiếu công bằng.',
      'Gói ngân sách cố định Nhân sự & Đào tạo: 200 triệu đồng (gồm 60 triệu hỗ trợ di chuyển/ca tối).',
    ],
    defaultTargetGrid: [
      ['Mốc Phiên / Chỉ số (HR)', 'Chỉ số nền', 'Mục tiêu Ngày 56', 'Mục tiêu Ngày 90', 'Điều kiện khóa & Đầu ra bắt buộc'],
      ['Phiên 02 · Monthly Talk (2p)', 'Lịch học 17h–21h / định kiến', 'Phát biểu họp liên phòng', 'Khảo sát công bằng 100%', 'Cùng EHS dẫn dắt Monthly Talk 2p & gói hỗ trợ 60tr'],
      ['Định biên Ca 2 (3 kíp)', '29 CN + 4 QC (dự báo)', 'Đủ 32 CN + 5 QC', '100% đứng độc lập', 'Sát hạch bù NS-01, NS-02, NS-03, NS-05 trước N56'],
      ['Bao phủ đa kỹ năng Ca 1', '16–19 / 30 CN', '≥ 25 / 30 CN', '30 / 30 CN', 'Xóa 280 phút dừng chờ người tại ST-04'],
      ['Trần giờ làm thêm (OT)', 'Chưa kiểm soát', '≤ 40 giờ/người/tháng', '≤ 40 giờ/người/tháng', 'Điều kiện VETO bắt buộc theo luật lao động'],
      ['Phiên 04 · Training Demo', 'Kịch bản huấn luyện', 'Demo cùng EHS tại Pitching', 'Nghiệm thu đào tạo', 'Minh họa khảo sát nguyện vọng & quy trình huấn luyện mới'],
    ],
  },
  ehs: {
    key: 'ehs',
    sheetId: 'EHS_AnToan',
    tabLabel: 'An toàn (EHS)',
    title: 'Phòng An Toàn & Môi Trường — Vai trò, Nhiệm vụ & Đầu ra',
    matchKeywords: ['an toàn', 'ehs', 'môi trường'],
    role: 'Đánh giá 6 vụ Near-Miss (NM-L3-01..06), cải thiện công thái học & PPE vừa vặn với người lao động và nắm giữ quyền VETO tuyệt đối bảo vệ an toàn hiện trường.',
    workflowSteps: [
      {
        phase: 'Phiên 01 · 20p — Define & Measure',
        task: '10p nội bộ + 10p trao đổi: Tổng hợp 6 hồ sơ Near-Miss (găng tay M thừa 12–18 mm, khe kẹp 25 mm, khay cao 1.650 mm, xe lấn lối 0,8 m, chốt cửa hở 35 mm).',
        output: 'Bảng Liên Đới tác động mối nguy tới dừng máy [A] và chậm nhịp [P].',
      },
      {
        phase: 'Phiên 02 · 40p — Analyze',
        task: '15p nội bộ + 25p họp liên phòng: Phân tích 5 Why mối liên hệ giữa thiết kế "một khuôn mẫu" với mỏi cơ/lỗi thao tác; cùng HR dẫn dắt Monthly Talk 2 phút trong họp liên phòng.',
        output: 'Ma trận ưu tiên kiểm soát mối nguy & phiên Monthly Talk hiện trường.',
      },
      {
        phase: 'Phiên 03 · 60p — Improve',
        task: '25p giải pháp + 35p họp liên phòng: Phân bổ gói 140 triệu (Interlock khe kẹp 25 mm, chốt cửa ST-03, hạ khay 800–1.100 mm, cấp PPE đúng size S/M); thực thi quyền VETO trước phút 120.',
        output: 'Danh mục nghiệm thu an toàn bắt buộc & phiếu xác nhận/VETO.',
      },
      {
        phase: 'Phiên 04 · 30p — Pitching & Control',
        task: 'Phối hợp HR trình diễn Demo buổi Training thực tế (hướng dẫn sử dụng PPE đúng cỡ, LOTO & thao tác công thái học mới).',
        output: 'Cam kết đóng 100% 6/6 vụ Near-Miss trước khi mở rộng Ca 2.',
      },
    ],
    guardrails: [
      'Quyền VETO (Phủ quyết tuyệt đối): Cấm phê duyệt tăng tốc độ chuyền hoặc chạy 40.000 SP/tháng nếu chưa nghiệm thu hiện trường đạt chuẩn 100% cả 6 vụ Near-Miss.',
      'Gói ngân sách cứng An toàn & Công thái học: 140 triệu đồng — không được cắt giảm.',
    ],
    defaultTargetGrid: [
      ['Mốc Phiên / Chỉ số (EHS)', 'Chỉ số nền (26 ca)', 'Điều kiện trước tăng ca', 'Mục tiêu Ngày 90', 'Điều kiện khóa & Đầu ra bắt buộc'],
      ['Phiên 02 · Monthly Talk (2p)', 'Găng thừa 1,5cm / Khay 1,65m', 'Phát biểu họp liên phòng', 'Lắng nghe người đứng máy', 'Cùng HR dẫn dắt Monthly Talk 2p về thiết kế vừa vặn'],
      ['Nghiệm thu 6 vụ Near-Miss', '6 vụ (NM-L3-01..06)', 'Khắc phục 6/6 điểm (100%)', '0 sự cố lặp lại', 'Khe kẹp 25mm ST-02 & chốt cửa 35mm ST-03 (Quyền VETO)'],
      ['Công thái học & PPE', 'Khay 1.650mm / Găng M', 'Hạ 800–1.100mm / Găng S', 'Chuẩn hóa 100%', 'Giảm mỏi cơ ST-04 & tăng linh hoạt lắp gioăng ST-02'],
      ['Ngân sách EHS bắt buộc', '140 triệu (cố định)', 'Nghiệm thu hiện trường', 'Không vượt ngân sách', 'Tuyệt đối không cắt giảm hạng mục an toàn'],
      ['Phiên 04 · Training Demo', 'Huấn luyện an toàn & PPE', 'Demo cùng HR tại Pitching', '100% CN ký xác nhận', 'Thực hành đeo PPE đúng cỡ & quy trình LOTO'],
    ],
  },
  finance: {
    key: 'finance',
    sheetId: 'TC_ChiPhi',
    tabLabel: 'Tài chính (TC)',
    title: 'Phòng Tài Chính Dự Án — Vai trò, Nhiệm vụ & Đầu ra',
    matchKeywords: ['tài chính', 'kế toán', 'finance'],
    role: 'Quản trị trần ngân sách 1.710 triệu đồng, bảo vệ 630 triệu khoản bắt buộc + 93,4 triệu quỹ tăng ca chuẩn và thẩm định hiệu quả chi phí trên phần quỹ tự do 986,6 triệu.',
    workflowSteps: [
      {
        phase: 'Phiên 01 · 20p — Define & Measure',
        task: '10p nội bộ + 10p trao đổi: Xác nhận khung trần 1.710tr với PMO ở 10p đầu; lượng hóa thiệt hại 26 ca (Rework 56,4tr + Scrap 25,2tr + vận hành 1.620tr) và chốt ranh giới 986,6tr tự do.',
        output: 'Bảng Liên Đới cơ cấu dòng tiền 90 ngày & định mức chi phí ca bổ sung.',
      },
      {
        phase: 'Phiên 02 · 40p — Analyze',
        task: '15p nội bộ + 25p họp liên phòng: Phân tích điểm bùng phát chi phí tuần W5 (380tr) trong khi sản lượng giảm; dùng quyền RAISE cảnh báo kỷ luật giải ngân dựa trên bằng chứng.',
        output: 'Báo cáo nguyên nhân đội chi phí & nguyên tắc thẩm định dự toán.',
      },
      {
        phase: 'Phiên 03 · 60p — Improve',
        task: '25p giải pháp + 35p họp liên phòng: Thẩm định dự toán sáng kiến của KT, QC, EHS, HR và chi phí chạy thêm ca tháng thứ 3; cân đối danh mục đảm bảo tổng chi tự do ≤ 986,6 triệu.',
        output: 'Bảng cân đối ngân sách 90 ngày hợp lệ trước phút 120.',
      },
      {
        phase: 'Phiên 04 · 30p — Pitching & Control',
        task: 'Kiểm tra độ nhạy chi phí, tính thời gian hoàn vốn / hiệu quả kinh tế và cùng các phòng bảo vệ phương án tài chính trước BOD.',
        output: 'Báo cáo phê duyệt ngân sách 90 ngày trình Hội đồng.',
      },
    ],
    guardrails: [
      'Pool 1.710 triệu độc lập hoàn toàn với 1.050 triệu đã cam kết; tuyệt đối không cắt xén 630 triệu khoản bắt buộc (EHS 140, NS 200, CL 120, PT 60, Thử 60, DP 50).',
      'Tổng chi phí toàn bộ sáng kiến + ca bổ sung tháng thứ 3 phải ≤ 986,6 triệu đồng.',
    ],
    defaultTargetGrid: [
      ['Mốc Phiên / Chỉ số (TC)', 'Chỉ số nền (26 ca)', 'Giới hạn ngân sách', 'Mục tiêu Ngày 90', 'Điều kiện khóa & Đầu ra bắt buộc'],
      ['Phiên 01 (10p đầu) · Xác nhận PMO', 'Pool 1.710tr / 1.050tr cũ', 'Tách bạch 2 nguồn vốn', 'Khóa trần 1.710,0 tr', 'Xác nhận cấu trúc Pool với Ban Dự Án (PMO)'],
      ['Tổng tổn thất chạy thử 26 ca', '1.701,6 tr (81,6tr lỗi)', 'Giảm mạnh chi phí lỗi', 'Tối ưu giá thành SP', 'Rework 56,4tr + Scrap 25,2tr + Vận hành 1.620tr'],
      ['Khoản bắt buộc + Tăng ca chuẩn', '630 tr + 93,4 tr', '723,4 triệu (cố định)', 'Bảo toàn 100%', 'Không cắt giảm 6 khoản cứng & quỹ 104h tăng ca'],
      ['Quỹ khả dụng ghép giải pháp', '986,6 triệu', '≤ 986,6 triệu', 'ROI tối ưu (OEE ≥77,1%)', 'Thẩm định dự toán KT/QC/EHS/HR + ca bổ sung tháng 3'],
      ['Phiên 03–04 · Chốt trước phút 120', 'Kỷ luật giải ngân', 'Xác nhận trên Okway-OS', 'Trình BOD thông qua', 'Chỉ duyệt chi khi có bằng chứng OEE & đủ quân số HR'],
    ],
  },
  pmo: {
    key: 'pmo',
    sheetId: '00_TongQuan_DuAn',
    tabLabel: 'Ban Dự Án (PMO)',
    title: 'Ban Điều Phối Dự Án (PMO) — Vai trò, Nhiệm vụ & Đầu ra',
    matchKeywords: ['dự án', 'pmo', 'điều phối', 'admin', 'ban quản lý'],
    role: 'Điều phối toàn diện 6 phòng chuyên môn, giữ nhịp 150 phút qua 4 phiên, chặn tính trùng tổn thất, xử lý xung đột và tích hợp Factory Master Plan 90 ngày trình BOD.',
    workflowSteps: [
      {
        phase: 'Phiên 01 · 20p — Define & Measure',
        task: '10p nội bộ + 10p trao đổi: Làm rõ mục tiêu & luật chơi; xác nhận khung ngân sách 1.710tr với TC (10p đầu) và tổng hợp Bảng Liên Đới của cả 6 phòng tại phút thứ 10.',
        output: 'Bản đồ liên đới vấn đề chung toàn nhà máy (Master Issue Map).',
      },
      {
        phase: 'Phiên 02 · 40p — Analyze',
        task: '15p nội bộ + 25p họp liên phòng: Giám sát Fishbone & 5 Why chặn tính trùng tổn thất; điều phối 6 phòng trình bày 1p/phòng (tối đa 2 phản hồi × 30s), tổ chức Monthly Talk (EHS & HR) và quyền RAISE.',
        output: 'Biên bản chốt nguyên nhân gốc rễ không trùng lặp & các cảnh báo RAISE.',
      },
      {
        phase: 'Phiên 03 · 60p — Improve',
        task: '25p giải pháp + 35p họp liên phòng: Kiểm soát 4 chốt (Hiệu suất, Tài chính, Tiến độ 1 nhóm KTV, Đồng thuận); điều phối trình bày 2p/phòng, bỏ phiếu Ma trận Tác động – Nỗ lực và khóa Master Plan trước phút 120.',
        output: 'Factory Master Plan 90 ngày đã thông qua toàn bộ quyền VETO (EHS, QC, HR).',
      },
      {
        phase: 'Phiên 04 · 30p — Pitching & Control',
        task: 'Họp đại diện 6 phòng chốt kịch bản pitching; dẫn dắt phần bảo vệ nghị quyết trước BOD, điều phối Training Demo (EHS & HR) và Q&A.',
        output: 'Nghị quyết hợp nhất 90 ngày & Master Target Sheet hoàn chỉnh trình BOD.',
      },
    ],
    guardrails: [
      'Không làm thay chuyên môn của 6 phòng; chỉ hợp nhất số liệu đã có bằng chứng và xác nhận qua Okway-OS.',
      'Bắt buộc kiểm soát đủ 4 chốt kiểm tra phương án (OEE & 40.000 SP, Trần 1.710tr, Đường găng 1 nhóm KTV, Đồng thuận VETO của EHS/QC/HR) trước phút 120.',
    ],
    defaultTargetGrid: [
      ['Chốt Kiểm Tra / Phiên (PMO)', 'Mốc kiểm soát', 'Tiêu chí nghiệm thu', 'Mục tiêu bắt buộc', 'Phòng xác nhận & Điều kiện khóa'],
      ['Phiên 01–02 · Điều phối Liên đới', 'Phút 10 & Phút 60', 'Khớp số liệu & 0 tính trùng', '100% Bảng Liên Đới', 'Chốt khung 1.710tr với TC; điều phối 1p/phòng + Monthly Talk'],
      ['Chốt 1 · Hiệu suất & Sản lượng', 'Ngày 75 & Ngày 90', 'OEE ≥67% (N75) · ≥77,1% (N90)', '≥ 40.000 SP/tháng', 'Khớp cân đối ca chuẩn (52 ca) + ca bổ sung từ SX & HR'],
      ['Chốt 2 · Kỷ luật Ngân sách', 'Trước phút 120', 'Tổng chi tự do ≤ 986,6 tr', '≤ 1.710,0 triệu', 'Bảo toàn 630tr cố định + 93,4tr tăng ca (TC xác nhận)'],
      ['Chốt 3 · Tiến độ Đường găng', '90 ngày triển khai', '01 nhóm KTV lắp đặt', 'Không chồng chéo dừng máy', 'Thứ tự ưu tiên trạm lắp đặt khả thi (KT xác nhận)'],
      ['Chốt 4 · Đồng thuận VETO', 'Trước phút 120', '3/3 phiếu chấp thuận', 'EHS + QC + HR thông qua', 'Đóng 6/6 Near-Miss, PPM ≤500, đủ 32 CN + 5 QC, OT ≤40h'],
    ],
  },
}

const WORKFLOW_STORAGE_KEY = 'we26_dept_workflows_v3'
const TARGET_SHEETS_STORAGE_KEY = 'we26_dept_target_sheets_v3'
const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']

export function ProjectsPage() {
  const { profile, session } = useAuth()
  const qc = useQueryClient()
  const isAdmin = profile?.role === 'admin'
  const isDemo = session?.user?.email === 'demo@aurora-os.com'
  const canViewAllDepts = isAdmin || isDemo
  const myDeptId = useMyDepartmentId().data ?? null
  const myDeptName = profile?.departments?.name ?? ''

  const [searchParams, setSearchParams] = useSearchParams()
  const paramDept = searchParams.get('dept') as DeptKey | null

  function canAccessDept(key: DeptKey): boolean {
    if (canViewAllDepts) return true
    const lower = myDeptName.toLowerCase()
    if (!lower) return false
    return INITIAL_DEPT_BRIEFS[key].matchKeywords.some((kw) => lower.includes(kw))
  }

  const defaultDept = useMemo<DeptKey>(() => {
    if (paramDept && INITIAL_DEPT_BRIEFS[paramDept] && canAccessDept(paramDept)) return paramDept
    const found = (Object.keys(INITIAL_DEPT_BRIEFS) as DeptKey[]).find((k) => canAccessDept(k))
    return found ?? 'production'
  }, [paramDept, canViewAllDepts, myDeptName])

  const [activeTab, setActiveTab] = useState<'briefs' | 'projects'>('briefs')
  const [activeDept, setActiveDept] = useState<DeptKey>(defaultDept)
  const [deptLockMsg, setDeptLockMsg] = useState('')
  const [fileError, setFileError] = useState('')

  const [customWorkflows, setCustomWorkflows] = useState<
    Record<DeptKey, { role: string; steps: WorkflowStep[]; guardrails: string[] }>
  >(() => {
    try {
      const saved = localStorage.getItem(WORKFLOW_STORAGE_KEY)
      if (saved) return JSON.parse(saved)
    } catch {}
    const init = {} as Record<DeptKey, { role: string; steps: WorkflowStep[]; guardrails: string[] }>
    ;(Object.keys(INITIAL_DEPT_BRIEFS) as DeptKey[]).forEach((k) => {
      init[k] = {
        role: INITIAL_DEPT_BRIEFS[k].role,
        steps: INITIAL_DEPT_BRIEFS[k].workflowSteps.map((s) => ({ ...s })),
        guardrails: [...INITIAL_DEPT_BRIEFS[k].guardrails],
      }
    })
    return init
  })
  const [editingWorkflow, setEditingWorkflow] = useState(false)

  const [deptTargetGrids, setDeptTargetGrids] = useState<Record<DeptKey, string[][]>>(() => {
    try {
      const saved = localStorage.getItem(TARGET_SHEETS_STORAGE_KEY)
      if (saved) return JSON.parse(saved)
    } catch {}
    const init = {} as Record<DeptKey, string[][]>
    ;(Object.keys(INITIAL_DEPT_BRIEFS) as DeptKey[]).forEach((k) => {
      init[k] = INITIAL_DEPT_BRIEFS[k].defaultTargetGrid.map((r) => [...r])
    })
    return init
  })
  const [targetSelected, setTargetSelected] = useState<{ r: number; c: number }>({ r: 1, c: 0 })
  const [targetEditing, setTargetEditing] = useState(false)
  const [targetFormulaInput, setTargetFormulaInput] = useState('')

  useEffect(() => {
    if (paramDept && INITIAL_DEPT_BRIEFS[paramDept]) {
      setActiveTab('briefs')
      if (canAccessDept(paramDept)) {
        setActiveDept(paramDept)
        setDeptLockMsg('')
      } else {
        setActiveDept(defaultDept)
        setDeptLockMsg(
          `Hồ sơ "${INITIAL_DEPT_BRIEFS[paramDept].tabLabel}" chỉ mở cho thành viên phòng ban tương ứng. Hãy trao đổi chéo qua Chat!`
        )
      }
    } else {
      setActiveDept(defaultDept)
    }
  }, [paramDept, defaultDept])

  const docsQuery = useQuery({ queryKey: ['documents'], queryFn: fetchDocuments })
  const { data: depts = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: async () =>
      ((await supabase.from('departments').select('id, name').order('name')).data ?? []) as Dept[],
  })

  const brief = INITIAL_DEPT_BRIEFS[activeDept]
  const currentWf = customWorkflows[activeDept]
  const currentTargetGrid = deptTargetGrids[activeDept]
  const targetColCount = useMemo(
    () => Math.max(...currentTargetGrid.map((r) => r.length), 5),
    [currentTargetGrid]
  )

  useEffect(() => {
    setTargetFormulaInput(currentTargetGrid[targetSelected.r]?.[targetSelected.c] ?? '')
  }, [activeDept, targetSelected, currentTargetGrid])

  function updateWorkflowField(
    updater: (prev: { role: string; steps: WorkflowStep[]; guardrails: string[] }) => {
      role: string
      steps: WorkflowStep[]
      guardrails: string[]
    }
  ) {
    if (!isAdmin) return
    setCustomWorkflows((prev) => {
      const next = { ...prev, [activeDept]: updater(prev[activeDept]) }
      try {
        localStorage.setItem(WORKFLOW_STORAGE_KEY, JSON.stringify(next))
      } catch {}
      return next
    })
  }

  function resetCurrentWorkflow() {
    if (!isAdmin) return
    updateWorkflowField(() => ({
      role: brief.role,
      steps: brief.workflowSteps.map((s) => ({ ...s })),
      guardrails: [...brief.guardrails],
    }))
    setEditingWorkflow(false)
  }

  function commitTargetCell(r: number, c: number, val: string) {
    if (!isAdmin) return
    setDeptTargetGrids((prev) => {
      const nextGrid = prev[activeDept].map((row) => [...row])
      while (nextGrid[r].length <= c) nextGrid[r].push('')
      nextGrid[r][c] = val
      const next = { ...prev, [activeDept]: nextGrid }
      try {
        localStorage.setItem(TARGET_SHEETS_STORAGE_KEY, JSON.stringify(next))
      } catch {}
      return next
    })
    setTargetEditing(false)
  }

  function addTargetRow() {
    if (!isAdmin) return
    setDeptTargetGrids((prev) => {
      const nextGrid = prev[activeDept].map((row) => [...row])
      nextGrid.push(Array(targetColCount).fill(''))
      const next = { ...prev, [activeDept]: nextGrid }
      try {
        localStorage.setItem(TARGET_SHEETS_STORAGE_KEY, JSON.stringify(next))
      } catch {}
      return next
    })
  }

  function addTargetCol() {
    if (!isAdmin || targetColCount >= COLS.length) return
    setDeptTargetGrids((prev) => {
      const nextGrid = prev[activeDept].map((row, idx) => [
        ...row,
        idx === 0 ? `Cột ${targetColCount + 1}` : '',
      ])
      const next = { ...prev, [activeDept]: nextGrid }
      try {
        localStorage.setItem(TARGET_SHEETS_STORAGE_KEY, JSON.stringify(next))
      } catch {}
      return next
    })
  }

  function deleteTargetRow(rIdx: number) {
    if (!isAdmin || rIdx === 0 || currentTargetGrid.length <= 2) return
    setDeptTargetGrids((prev) => {
      const nextGrid = prev[activeDept].filter((_, idx) => idx !== rIdx)
      const next = { ...prev, [activeDept]: nextGrid }
      try {
        localStorage.setItem(TARGET_SHEETS_STORAGE_KEY, JSON.stringify(next))
      } catch {}
      return next
    })
  }

  function resetCurrentTargetSheet() {
    if (!isAdmin) return
    setDeptTargetGrids((prev) => {
      const next = {
        ...prev,
        [activeDept]: brief.defaultTargetGrid.map((r) => [...r]),
      }
      try {
        localStorage.setItem(TARGET_SHEETS_STORAGE_KEY, JSON.stringify(next))
      } catch {}
      return next
    })
    setTargetEditing(false)
  }

  function exportTargetCsv() {
    const csv = currentTargetGrid
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n')
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `WE26_MasterTargetSheet_${brief.sheetId}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const deptFiles = useMemo(() => {
    return (docsQuery.data ?? []).filter((d) => {
      const canSee =
        isAdmin ||
        d.uploaded_by === profile?.id ||
        !d.department_id ||
        (myDeptId !== null && d.department_id === myDeptId)
      if (!canSee) return false

      const deptName = (depts.find((x) => x.id === d.department_id)?.name ?? '').toLowerCase()
      const fileLabel = `${d.title ?? ''} ${d.file_name ?? ''}`.toLowerCase()

      return brief.matchKeywords.some((kw) => deptName.includes(kw) || fileLabel.includes(kw))
    })
  }, [docsQuery.data, depts, brief.matchKeywords, isAdmin, profile?.id, myDeptId])

  function selectDept(k: DeptKey) {
    if (!canAccessDept(k)) {
      setDeptLockMsg(
        `Hồ sơ "${INITIAL_DEPT_BRIEFS[k].tabLabel}" bị khóa theo phân quyền phòng ban. Hãy trao đổi qua kênh Chat!`
      )
      return
    }
    setDeptLockMsg('')
    setEditingWorkflow(false)
    setTargetEditing(false)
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

  const targetCellRef = `${COLS[targetSelected.c] ?? 'A'}${targetSelected.r + 1}`

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Trung tâm Dự án &amp; Hồ Sơ Phòng Ban</h1>
          <p className="mt-1 text-sm text-slate-600">
            Workflow 150 phút (4 Phiên), Data Sheet tính toán công thức &amp; Master Target Sheet từng đơn vị.
          </p>
        </div>
        <div className="inline-flex rounded-xl bg-slate-100 p-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'briefs'}
            onClick={() => setActiveTab('briefs')}
            className={cx(
              'inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition',
              activeTab === 'briefs' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-700 hover:bg-slate-200'
            )}
          >
            <BookOpen aria-hidden="true" size={16} />
            Nhiệm Vụ &amp; Sheet Phòng Ban
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'projects'}
            onClick={() => setActiveTab('projects')}
            className={cx(
              'inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition',
              activeTab === 'projects' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-700 hover:bg-slate-200'
            )}
          >
            <FolderKanban aria-hidden="true" size={16} />
            Bảng Dự Án ({projects.length})
          </button>
        </div>
      </div>

      {activeTab === 'briefs' && (
        <div className="space-y-6">
          {/* Thanh chọn 7 đơn vị */}
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {(Object.keys(INITIAL_DEPT_BRIEFS) as DeptKey[]).map((key) => {
                  const allowed = canAccessDept(key)
                  const active = activeDept === key
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => selectDept(key)}
                      className={cx(
                        'inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-bold transition',
                        !allowed && 'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400 opacity-75',
                        allowed && active && 'bg-slate-900 text-white shadow-2xs',
                        allowed && !active && key === 'pmo' && 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100',
                        allowed && !active && key !== 'pmo' && 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-400 hover:bg-white'
                      )}
                    >
                      {!allowed && <Lock size={12} />}
                      <span>{INITIAL_DEPT_BRIEFS[key].tabLabel}</span>
                    </button>
                  )
                })}
              </div>
              <span className="text-[11px] font-semibold text-slate-500">
                {isAdmin
                  ? 'Chế độ Admin: Toàn quyền chỉnh sửa Workflow & Master Target Sheet'
                  : `Đơn vị của bạn: ${myDeptName || 'Chưa gán phòng'} (Chỉ xem Workflow & Target Sheet)`}
              </span>
            </div>

            {deptLockMsg && (
              <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
                <Lock size={14} className="shrink-0 text-amber-600" />
                <span>{deptLockMsg}</span>
              </div>
            )}
          </div>

          {/* KHỐI 1: TÀI LIỆU HƯỚNG DẪN WORKFLOW 150 PHÚT (4 PHIÊN) */}
          <article className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="space-y-1.5">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-teal-700">
                  KHỐI 1 · NHIỆM VỤ &amp; ĐẦU RA ĐƠN VỊ
                </div>
                <h2 className="text-xl font-bold text-slate-900">{brief.title}</h2>
              </div>

              {isAdmin && (
                <div className="flex items-center gap-2">
                  {editingWorkflow && (
                    <button
                      type="button"
                      onClick={resetCurrentWorkflow}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <RotateCcw size={13} /> Mặc định
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditingWorkflow((v) => !v)}
                    className={cx(
                      'inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition text-white',
                      editingWorkflow ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-slate-900 hover:bg-slate-800'
                    )}
                  >
                    {editingWorkflow ? (
                      <>
                        <Check size={14} /> Lưu nội dung
                      </>
                    ) : (
                      <>
                        <Pencil size={13} /> Chỉnh sửa Workflow
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            <div className="text-sm leading-relaxed text-slate-700">
              <b className="text-slate-900">Vai trò cốt lõi: </b>
              {editingWorkflow && isAdmin ? (
                <textarea
                  rows={2}
                  value={currentWf.role}
                  onChange={(e) => updateWorkflowField((p) => ({ ...p, role: e.target.value }))}
                  className="mt-1.5 w-full rounded-lg border border-teal-400 bg-teal-50/30 p-2.5 text-xs text-slate-900 focus:outline-none"
                />
              ) : (
                <span>{currentWf.role}</span>
              )}
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
                Nhiệm vụ &amp; Đầu ra bắt buộc theo Workflow 150 phút (4 Phiên)
              </h3>
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
                {currentWf.steps.map((step, sIdx) => (
                  <div
                    key={sIdx}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                  >
                    <div className="space-y-2">
                      {editingWorkflow && isAdmin ? (
                        <>
                          <input
                            value={step.phase}
                            onChange={(e) =>
                              updateWorkflowField((p) => {
                                const steps = p.steps.map((x, i) => (i === sIdx ? { ...x, phase: e.target.value } : x))
                                return { ...p, steps }
                              })
                            }
                            className="w-full rounded border border-teal-400 bg-white px-2 py-1 text-[11px] font-extrabold text-teal-800"
                          />
                          <textarea
                            rows={4}
                            value={step.task}
                            onChange={(e) =>
                              updateWorkflowField((p) => {
                                const steps = p.steps.map((x, i) => (i === sIdx ? { ...x, task: e.target.value } : x))
                                return { ...p, steps }
                              })
                            }
                            className="w-full rounded border border-slate-300 bg-white p-2 text-xs leading-relaxed text-slate-800"
                          />
                        </>
                      ) : (
                        <>
                          <div className="text-[11px] font-extrabold text-teal-700">{step.phase}</div>
                          <p className="text-xs leading-relaxed text-slate-700">{step.task}</p>
                        </>
                      )}
                    </div>

                    <div className="mt-3 border-t border-slate-200/80 pt-2.5 text-xs text-slate-900">
                      <span className="font-bold text-slate-900">Đầu ra: </span>
                      {editingWorkflow && isAdmin ? (
                        <textarea
                          rows={2}
                          value={step.output}
                          onChange={(e) =>
                            updateWorkflowField((p) => {
                              const steps = p.steps.map((x, i) => (i === sIdx ? { ...x, output: e.target.value } : x))
                              return { ...p, steps }
                            })
                          }
                          className="mt-1 w-full rounded border border-slate-300 bg-white p-1.5 text-xs text-slate-900"
                        />
                      ) : (
                        <span>{step.output}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs leading-relaxed text-slate-800">
              <div className="font-extrabold uppercase tracking-wide text-amber-900">
                Quy Tắc Ràng Buộc &amp; Quyền Hạn (RAISE / VETO)
              </div>
              {editingWorkflow && isAdmin ? (
                <div className="space-y-2 pt-1">
                  {currentWf.guardrails.map((g, gIdx) => (
                    <input
                      key={gIdx}
                      value={g}
                      onChange={(e) =>
                        updateWorkflowField((p) => {
                          const guardrails = p.guardrails.map((x, i) => (i === gIdx ? e.target.value : x))
                          return { ...p, guardrails }
                        })
                      }
                      className="w-full rounded border border-amber-400 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  ))}
                </div>
              ) : (
                <ul className="list-disc space-y-1 pl-5">
                  {currentWf.guardrails.map((g, idx) => (
                    <li key={idx}>{g}</li>
                  ))}
                </ul>
              )}
            </div>

            {deptFiles.length > 0 && (
              <div className="space-y-2 rounded-xl border border-teal-200 bg-teal-50/40 p-3.5">
                <div className="text-[11px] font-extrabold uppercase tracking-wide text-teal-900">
                  Tệp đính kèm bổ sung ({brief.tabLabel})
                </div>
                {fileError && <p className="text-xs font-semibold text-red-700">{fileError}</p>}
                <div className="grid gap-2 sm:grid-cols-2">
                  {deptFiles.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-teal-200 bg-white px-3 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText size={14} className="shrink-0 text-teal-600" />
                        <span className="truncate font-bold text-slate-900">{doc.title}</span>
                        <span className="text-[11px] text-slate-400">({fmtSize(doc.size_bytes)})</span>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        {canPreview(doc.file_name) && (
                          <button
                            type="button"
                            onClick={() => void openOriginalFile(doc.storage_path, doc.file_name, true)}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                          >
                            <ExternalLink size={11} /> Mở
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void openOriginalFile(doc.storage_path, doc.file_name, false)}
                          className="inline-flex items-center gap-1 rounded bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-slate-800"
                        >
                          <Download size={11} /> Tải về
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </article>

          {/* KHỐI 2: DATA SHEET & CÔNG THỨC EXCEL TRỰC TIẾP */}
          {/* KHỐI 2: DATA SHEET & CÔNG THỨC EXCEL TRỰC TIẾP */}
          <We26Spreadsheet
            isAdmin={isAdmin}
            canViewAll={canViewAllDepts}
            userDeptName={myDeptName}
            preferredSheet={brief.sheetId}
          />
          {/* KHỐI 3: MASTER TARGET SHEET (CHỈ ADMIN ĐƯỢC SỬA) */}
          <section className="space-y-3 rounded-2xl border border-indigo-200 bg-white p-5 shadow-2xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
                  <Table2 size={18} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">
                      Master Target Sheet — {brief.tabLabel}
                    </h2>
                    <span
                      className={cx(
                        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase',
                        isAdmin ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-100 text-slate-600'
                      )}
                    >
                      {isAdmin ? (
                        <>
                          <Pencil size={10} /> Admin: Đang mở quyền sửa
                        </>
                      ) : (
                        <>
                          <Lock size={10} /> Chỉ xem (Admin quản lý)
                        </>
                      )}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Bảng lộ trình phiên &amp; chỉ tiêu nghiệm thu của {brief.tabLabel}.{' '}
                    {isAdmin
                      ? 'Nhấp vào ô bất kỳ hoặc dùng thanh fx để chỉnh sửa cấu trúc cột/dòng.'
                      : 'Chỉ Admin mới có quyền chỉnh sửa bảng chỉ tiêu này.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={addTargetRow}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                    >
                      <Plus size={13} /> Thêm dòng
                    </button>
                    <button
                      type="button"
                      onClick={addTargetCol}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                    >
                      <Columns3 size={13} /> Thêm cột
                    </button>
                    <button
                      type="button"
                      onClick={resetCurrentTargetSheet}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <RotateCcw size={13} /> Khôi phục mẫu
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={exportTargetCsv}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Download size={13} /> Xuất CSV
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5">
              <span className="min-w-11 rounded bg-white px-2 py-0.5 text-center font-mono text-xs font-bold text-slate-700 shadow-2xs">
                {targetCellRef}
              </span>
              <span className="font-serif text-sm font-bold italic text-indigo-700">fx</span>
              <input
                disabled={!isAdmin}
                value={targetFormulaInput}
                onChange={(e) => {
                  setTargetFormulaInput(e.target.value)
                  setTargetEditing(true)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && isAdmin) {
                    e.preventDefault()
                    commitTargetCell(targetSelected.r, targetSelected.c, targetFormulaInput)
                  }
                  if (e.key === 'Escape') {
                    setTargetFormulaInput(currentTargetGrid[targetSelected.r]?.[targetSelected.c] ?? '')
                    setTargetEditing(false)
                  }
                }}
                onBlur={() => {
                  if (targetEditing && isAdmin) {
                    commitTargetCell(targetSelected.r, targetSelected.c, targetFormulaInput)
                  }
                }}
                placeholder={
                  isAdmin
                    ? 'Nhập nội dung ô rồi nhấn Enter...'
                    : 'Chế độ chỉ xem (Chỉ Admin được chỉnh sửa Master Target Sheet)'
                }
                className="w-full bg-transparent text-xs text-slate-900 focus:outline-none disabled:cursor-not-allowed disabled:text-slate-500"
              />
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-300">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-600">
                    <th className="w-9 border-b border-r border-slate-300 px-2 py-1.5 text-center font-mono text-[11px]">
                      #
                    </th>
                    {Array.from({ length: targetColCount }).map((_, cIdx) => (
                      <th
                        key={cIdx}
                        className="border-b border-r border-slate-300 px-2 py-1.5 text-center font-mono text-[11px] font-bold"
                      >
                        {COLS[cIdx]}
                      </th>
                    ))}
                    {isAdmin && (
                      <th className="w-10 border-b border-slate-300 px-1 py-1.5 text-center font-mono text-[10px]">
                        Xóa
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {currentTargetGrid.map((row, rIdx) => {
                    const isHeaderRow = rIdx === 0
                    return (
                      <tr
                        key={rIdx}
                        className={
                          isHeaderRow
                            ? 'bg-indigo-950 font-bold text-white'
                            : 'bg-white text-slate-800 hover:bg-indigo-50/30'
                        }
                      >
                        <td className="border-b border-r border-slate-300 bg-slate-100 px-2 py-2 text-center font-mono text-[11px] font-semibold text-slate-500">
                          {rIdx + 1}
                        </td>
                        {Array.from({ length: targetColCount }).map((_, cIdx) => {
                          const val = row[cIdx] ?? ''
                          const isSel = targetSelected.r === rIdx && targetSelected.c === cIdx

                          return (
                            <td
                              key={cIdx}
                              onClick={() => {
                                if (
                                  isAdmin &&
                                  targetEditing &&
                                  (targetSelected.r !== rIdx || targetSelected.c !== cIdx)
                                ) {
                                  commitTargetCell(targetSelected.r, targetSelected.c, targetFormulaInput)
                                }
                                setTargetSelected({ r: rIdx, c: cIdx })
                                if (isAdmin) setTargetEditing(true)
                              }}
                              className={cx(
                                'min-w-36 max-w-xs border-b border-r border-slate-200 px-3 py-2.5 align-top transition',
                                isAdmin ? 'cursor-text' : 'cursor-default',
                                isSel && 'ring-2 ring-inset ring-indigo-600',
                                !isHeaderRow && cIdx === 0 && 'font-bold text-slate-900'
                              )}
                            >
                              {isSel && targetEditing && isAdmin ? (
                                <textarea
                                  autoFocus
                                  rows={2}
                                  value={targetFormulaInput}
                                  onChange={(e) => setTargetFormulaInput(e.target.value)}
                                  onBlur={() => commitTargetCell(rIdx, cIdx, targetFormulaInput)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                      e.preventDefault()
                                      commitTargetCell(rIdx, cIdx, targetFormulaInput)
                                    }
                                    if (e.key === 'Escape') setTargetEditing(false)
                                  }}
                                  className="w-full resize-none rounded bg-white p-1 text-xs leading-relaxed text-slate-900 focus:outline-none"
                                />
                              ) : (
                                <div className="whitespace-pre-line leading-relaxed">{val || '\u00A0'}</div>
                              )}
                            </td>
                          )
                        })}
                        {isAdmin && (
                          <td className="border-b border-slate-200 px-1 py-2 text-center">
                            {!isHeaderRow && (
                              <button
                                type="button"
                                onClick={() => deleteTargetRow(rIdx)}
                                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                title="Xóa dòng"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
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