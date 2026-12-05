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
      ['Mục tiêu mở rộng Line 3', '40.000', 'SP / tháng', 'Tăng từ 10.000 SP/tháng (+300%)', 'Toàn bộ 6 phòng', 'Kiểm soát nghiệm thu qua 3 cổng M01 (55p), M02 (110p), M03 (137p)'],
      ['Thời gian kế hoạch 26 ca', '12.480', 'Phút', '480p/ca × 26 ca (Tuần W1–W5)', 'Sản xuất (SX)', 'Tổng quỹ thời gian chuẩn để tính Availability [A] & OEE'],
      ['Nhịp sản xuất chuẩn (Takt)', '50', 'SP / 30 phút', 'Áp dụng đồng bộ 4 trạm ST-01..04', 'Sản xuất (SX)', 'Điểm nghẽn hiện tại nằm tại ST-03 (36–46 SP/30p)'],
      ['Tổng tổn thất thời gian', '6.456', 'Phút', 'Dừng ≥5p: 4.060p | Chạy chậm: 2.396p', 'SX & KT', 'ST-03 chiếm 2.345p (36,3%), ST-02 chiếm 1.566p (24,3%)'],
      ['Tổng hàng làm lại (Rework)', '470', 'Sản phẩm', 'Đơn giá 0,12 tr/SP = 56,40 triệu', 'Chất lượng (QC)', 'ST-03 chiếm 230 SP (48,9%); tăng vọt từ Tuần W3 trùng LOT-B'],
      ['Tổng phế phẩm (Scrap)', '56', 'Sản phẩm', 'ST-03: 25 SP (44,6%) | ST-02: 15 SP', 'Chất lượng (QC)', 'Đơn giá 0,45 tr/SP = 25,20 triệu; không thể tái chế'],
      ['Định biên nhân sự chuẩn', '32', 'CN / ca', '30 CN trực tiếp + 2 dự phòng', 'Nhân sự (HR)', 'Ca 1 chỉ có 16–19 CN độc lập; cảnh báo thiếu hụt lớn tại Ngày 56'],
      ['Trần Pool ngân sách dự án', '1.710', 'Triệu đồng', '630tr cố định + 93,4tr tăng ca + 986,6tr tự do', 'Tài chính (TC)', 'Độc lập với 1.050tr đã cam kết; tuyệt đối không vượt trần 1.710tr'],
    ],
  },
  KT_ThietBi: {
    label: 'KT_ThietBi',
    deptKeywords: ['kỹ thuật', 'nghiên cứu', 'r&d', 'rd', 'engineering'],
    grid: [
      ['Trạm', 'Công đoạn', 'Cụm thiết bị', 'Sự cố / Hoạt động', 'Số lần', 'Phút dừng', 'MTTR (p/lần)', 'Mốc bất thường & Dữ kiện Root Cause'],
      ['ST-03', 'Kiểm tra & Siết lực', 'Cảm biến vị trí & siết lực', 'Cảm biến báo sai (T1)', '18', '1010', '=F2/E2', 'Quá hạn hiệu chuẩn từ 07/08/2026 (>45 ngày); lỗi tăng vọt từ W3'],
      ['ST-03', 'Kiểm tra & Siết lực', 'Cụm truyền động', 'Chờ bảo trì / phụ tùng (T3)', '6', '210', '=F3/E3', 'Chốt khóa cửa che cụm truyền động gãy, hở 35 mm (D22)'],
      ['ST-02', 'Lắp gioăng & Đổi mã', 'Đồ gá 16 bu-lông tay', 'Chuyển đổi mã hàng (C1)', '10', '590', '=F4/E4', 'Tăng từ 50p (W1) lên 63–68p (W3) do mòn ren 2 bu-lông & lệch bàn trượt 0,25 mm'],
      ['ST-01', 'Cấp phôi & In nhãn', 'Bộ cấp chi tiết', 'Kẹt cơ khí / kẹt phôi (T2)', '12', '430', '=F5/E5', 'Tăng vọt từ 21/09/2026 khi nạp LOT-B vỏ nhựa mới có 3 via nhẹ'],
      ['ST-04', 'Hoàn thiện & Đóng gói', 'Cụm đóng gói & dán tem', 'Vệ sinh / khởi động ngắn (O1)', '26', '410', '=F6/E6', 'Không hỏng nặng; dừng rải rác vệ sinh đầu in & chỉnh cuộn tem'],
      ['TỔNG', '', '', '', '=SUM(E2:E6)', '=SUM(F2:F6)', '=F7/E7', 'ST-03 chiếm 1.220/2.650 phút dừng (46,0%) - Điểm nghẽn kỹ thuật số 1'],
    ],
  },
  SX_HieuSuat: {
    label: 'SX_HieuSuat',
    deptKeywords: ['sản xuất', 'production'],
    percentCols: [8],
    grid: [
      ['Trạm', 'Công đoạn', 'KH (phút)', 'Nhịp chuẩn', 'Nhịp thực tế', 'Dừng ≥5p [A]', 'Chạy chậm <5p [P]', 'Tổng mất (p)', 'Tỷ trọng', 'Nguyên nhân giảm tốc độ'],
      ['ST-03', 'Kiểm tra & Siết lực', '12480', '50 SP/30p', '36–46 SP/30p', '1580', '765', '=F2+G2', '=H2/$H$6', 'Bấm nút xác nhận vị trí thủ công giữa chu kỳ do cảm biến trôi chuẩn'],
      ['ST-02', 'Lắp gioăng & Đổi mã', '12480', '50 SP/30p', '37–43 SP/30p', '940', '626', '=F3+G3', '=H3/$H$6', 'Lệch bàn trượt 0,25 mm sau đổi mã & găng tay cỡ M rộng vướng lắp gioăng'],
      ['ST-01', 'Cấp phôi & In nhãn', '12480', '50 SP/30p', '39 SP/30p', '850', '500', '=F4+G4', '=H4/$H$6', 'Bộ cấp khựng ngắn <2p do vỏ nhựa LOT-B có via nhẹ & ùn ứ xe vật tư'],
      ['ST-04', 'Hoàn thiện & Đóng gói', '12480', '50 SP/30p', '41 SP/30p', '690', '505', '=F5+G5', '=H5/$H$6', 'Với tay lên khay cao 1.650 mm (45 lần/h) gây mỏi & chờ phôi từ ST-03'],
      ['TỔNG', '', '12480', '50 SP/30p', '-', '=SUM(F2:F5)', '=SUM(G2:G5)', '=SUM(H2:H5)', '=SUM(I2:I5)', '4.060p dừng = KT(2650)+QC(610)+SX_M1(470)+HR(280)+EHS(50)'],
    ],
  },
  QC_ChatLuong: {
    label: 'QC_ChatLuong',
    deptKeywords: ['chất lượng', 'qc', 'qa'],
    percentCols: [3, 5],
    grid: [
      ['Trạm', 'Công đoạn', 'Rework (SP)', 'Tỷ trọng Rework', 'Scrap (SP)', 'Tỷ trọng Scrap', 'Dừng QC (p)', 'Dạng lỗi & Dữ kiện mở'],
      ['ST-03', 'Kiểm tra & Siết lực', '230', '=C2/$C$6', '25', '=E2/$E$6', '360', 'Lỗi tăng vọt từ W3 trùng cảm biến quá hạn hiệu chuẩn & LOT-B (Q1: 12 lần)'],
      ['ST-02', 'Lắp gioăng & Đổi mã', '115', '=C3/$C$6', '15', '=E3/$E$6', '250', 'Lệch gioăng & sai kích thước khớp nối sau đổi mã; chờ mẫu đầu C2 (10 lần)'],
      ['ST-01', 'Cấp phôi & In nhãn', '95', '=C4/$C$6', '10', '=E4/$E$6', '0', 'Vỏ nhựa LOT-B (nhập 18/09, dùng 21/09) có via nhẹ & nhầm tem nhãn lô (M1)'],
      ['ST-04', 'Hoàn thiện & Đóng gói', '30', '=C5/$C$6', '6', '=E5/$E$6', '0', 'Lỗi ngoại quan & dán tem lệch cuối chuyền'],
      ['TỔNG', '10.040 SP (9.984 đạt)', '=SUM(C2:C5)', '=SUM(D2:D5)', '=SUM(E2:E5)', '=SUM(F2:F5)', '=SUM(G2:G5)', 'Lỗi lọt KH = 1.100 ppm (Mục tiêu ≤ 500 ppm)'],
    ],
  },
  HR_NhanSu: {
    label: 'HR_NhanSu',
    deptKeywords: ['nhân sự', 'hr'],
    grid: [
      ['Phạm vi / Mã', 'Vị trí & Trạm', 'Định biên', 'Dự báo N56', 'Thiếu hụt', 'Trạng thái & Điểm nghẽn'],
      ['Ca 1 hiện hữu', 'Công nhân (ST-01..04)', '30 CN', '16–19 độc lập', '11–14 CN', 'Thiếu đa kỹ năng; dừng H1 chờ người tại ST-04 mất 280p (9 lần)'],
      ['Ca 2 mở rộng', '3 kíp luân phiên + QC', '32 CN + 5 QC', '29 CN + 4 QC', '3 CN + 1 QC', '32 CN = 10 người/kíp × 3 kíp + 2 dự phòng. Thực hành tụt còn 1h/tuần'],
      ['NS-01', 'CN · ST-01', '1', '0', '=C4-D4', 'Đã học lý thuyết; chưa đạt bài đánh giá thao tác độc lập'],
      ['NS-02', 'CN · ST-02', '1', '0', '=C5-D5', 'Vắng buổi thực hành 17:00–21:00; cần xác minh điều kiện tham gia'],
      ['NS-03', 'CN · ST-03', '1', '0', '=C6-D6', 'Trượt phần xử lý bất thường / cảm biến tại ST-03'],
      ['NS-04', 'CN · ST-04', '1', '1', '=C7-D7', 'Người thay thế đã đạt chuẩn trước Ngày 56 (không tính thiếu trùng)'],
      ['NS-05', 'QC · ST-03', '1', '0', '=C8-D8', 'Xong lý thuyết QC; chưa có đánh giá thực hành độc lập tại trạm'],
      ['TỔNG NS-01..05', '', '=SUM(C4:C8)', '=SUM(D4:D8)', '=SUM(E4:E8)', 'Thiếu 4 nhân sự trọng điểm bắt buộc sát hạch trước Ngày 56'],
    ],
  },
  EHS_AnToan: {
    label: 'EHS_AnToan',
    deptKeywords: ['an toàn', 'ehs', 'môi trường'],
    grid: [
      ['Mã sự cố', 'Ca', 'Trạm', 'Phân loại mối nguy', 'Hiện tượng & Thông số đo đạc', 'Tác động OEE & Điều kiện bắt buộc'],
      ['NM-L3-01', 'D04', 'ST-02', 'Trang bị bảo hộ (PPE)', 'Găng tay cỡ M rộng thừa 12–18 mm ở đầu ngón', 'Giảm linh hoạt lắp gioăng → chậm nhịp ST-02 (P%) & lệch gioăng (Q%)'],
      ['NM-L3-02', 'D10', 'ST-02', 'Điểm kẹp & Xử lý kẹt', 'Đưa tay vào khe kẹp 25 mm chưa ngắt khí nén', 'Dừng khẩn cấp 50 phút xử lý mối nguy → giảm trực tiếp A%'],
      ['NM-L3-03', 'D13', 'ST-04', 'Công thái học', 'Mặt bàn 900 mm, mép khay cao 1.650 mm; với tay 45 lần/h', 'Mỏi cơ vai/tay cuối ca → giảm tốc độ đóng gói ST-04 (chạy chậm 505p)'],
      ['NM-L3-04', 'D17', 'ST-01', 'Bố trí & Lối đi', '3 xe cấp vật tư đỗ ngoài vạch kẻ, lấn lối đi 0,8 m', 'Ùn tắc cấp phôi (P%) & nhầm lẫn tem nhãn giữa các lô tại ST-01 (Q%)'],
      ['NM-L3-05', 'D22', 'ST-03', 'Che chắn cơ khí', 'Chốt khóa cửa che cụm truyền động gãy, hở 35 mm', 'Khóa máy chờ sửa bảo vệ cơ khí (T3) trước khi cho phép vận hành (A%)'],
      ['NM-L3-06', 'D25', 'ST-02', 'Bảo hộ & Thao tác', 'Găng tay vướng khi lắp gioăng cao su', 'Bắt buộc cấp PPE đúng cỡ & nghiệm thu trước tăng ca'],
    ],
  },
  TC_ChiPhi: {
    label: 'TC_ChiPhi',
    deptKeywords: ['tài chính', 'kế toán', 'finance'],
    grid: [
      ['Nhóm khoản mục', 'Hạng mục chi tiết', 'Đơn giá / Công thức', 'Giá trị (Triệu)', 'Ghi chú thẩm định & Giới hạn'],
      ['Tổn thất 26 ca', 'Chi phí làm lại (470 SP Rework)', '0,12 triệu / SP', '=470*0.12', 'Tăng từ 6,0tr (W1) lên 16,08tr (W5) do lỗi ST-03'],
      ['Tổn thất 26 ca', 'Chi phí phế phẩm (56 SP Scrap)', '0,45 triệu / SP', '=56*0.45', 'Tăng từ 1,8tr (W1) lên 8,1tr (W5)'],
      ['Vận hành 26 ca', 'Chi phí cố định & nhân công 5 tuần', '310tr×4 + 380tr', '=310*4+380', 'Tăng vọt ở W5 trong khi sản lượng chuẩn sụt giảm'],
      ['Pool 90 ngày', 'Trần Pool ngân sách Line 3', 'Trần tối đa', '1710', 'Độc lập, không chạm khoản 1.050tr đã cam kết'],
      ['Pool 90 ngày', '6 khoản bắt buộc (EHS/NS/CL/PT/Thử/DP)', '140+200+120+60+60+50', '630', 'Cố định không được cắt giảm'],
      ['Pool 90 ngày', 'Quỹ tăng ca chuẩn 1 tháng (104h)', '104h×10ng×46.5k + 45tr', '93.4', '4h/ngày × 26 ngày, 3 kíp luân phiên (ca đêm 195%)'],
      ['Pool 90 ngày', 'NGÂN SÁCH KHẢ DỤNG TỰ DO', '=D5-D6-D7', '=D5-D6-D7', 'Tự do đề xuất sáng kiến & ca bổ sung trong trần 986,6tr'],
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
      ['Tổng tổn thất thời gian (phút)', '=B3+B4', '=C3+C4', '=D3+D4', '=E3+E4', '=IF(C5<=2850,"Đạt N90","Cần giảm thêm")'],
      ['Tính sẵn sàng A (%)', '=(B2-B3)/B2', '=(C2-C3)/C2', '=(D2-D3)/D2', '=(E2-E3)/E2', ''],
      ['Hiệu suất tốc độ P (%)', '=(B2-B3-B4)/(B2-B3)', '=(C2-C3-C4)/(C2-C3)', '=(D2-D3-D4)/(D2-D3)', '=(E2-E3-E4)/(E2-E3)', ''],
      ['Tỷ lệ chất lượng Q (%)', '0.9944', '0.995', '0.99', '0.995', ''],
      ['OEE TỔNG HỢP (A × P × Q)', '=B6*B7*B8', '=C6*C7*C8', '=D6*D7*D8', '=E6*E7*E8', '=IF(C9>=0.77,"ĐẠT MỤC TIÊU N90 (≥77%)",IF(C9>=0.67,"ĐẠT CỔNG N75 (≥67%)","CHƯA ĐẠT CỔNG N75"))'],
      ['Số ca chuẩn 2 ca/ngày (26 ngày)', '26', '52', '52', '52', '800 SP/ca (100% OEE)'],
      ['Số ca bổ sung tháng thứ 3 (ca)', '0', '14', '23', '13', 'Nhập số ca bổ sung'],
      ['SẢN LƯỢNG DỰ KIẾN (SP/THÁNG)', '=B10*800*B9', '=(C10+C11)*800*C9', '=(D10+D11)*800*D9', '=(E10+E11)*800*E9', '=IF(C12>=40000,"ĐẠT ≥ 40.000 SP","THIẾU SẢN LƯỢNG")'],
      ['Ngân sách khả dụng tối đa (Triệu)', '986.6', '986.6', '986.6', '986.6', 'Sau trừ 630tr & 93.4tr'],
      ['Chi phí sáng kiến & ca bổ sung (Triệu)', '0', '650', '986.6', '986.6', '=IF(C14<=C13,"HỢP LỆ NGÂN SÁCH","VƯỢT TRẦN 986.6 TR")'],
    ],
  },
}

const STORAGE_KEY = 'we26_live_sheets_v4'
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
  userDeptName = '',
  preferredSheet,
}: {
  isAdmin?: boolean
  userDeptName?: string
  preferredSheet?: SheetId
}) {
  function canAccessSheet(id: SheetId): boolean {
    if (isAdmin || INITIAL_SHEETS[id].isSharedAll) return true
    const lowerDept = userDeptName.toLowerCase()
    if (!lowerDept) return false
    return INITIAL_SHEETS[id].deptKeywords.some((kw) => lowerDept.includes(kw))
  }

  const defaultTab = useMemo<SheetId>(() => {
    if (preferredSheet && canAccessSheet(preferredSheet)) return preferredSheet
    const deptTab = (Object.keys(INITIAL_SHEETS) as SheetId[]).find(
      (id) => !INITIAL_SHEETS[id].isSharedAll && canAccessSheet(id)
    )
    return deptTab ?? '00_TongQuan_DuAn'
  }, [preferredSheet, isAdmin, userDeptName])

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