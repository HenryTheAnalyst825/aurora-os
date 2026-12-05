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

type DeptKey = 'rnd' | 'production' | 'qc' | 'hr' | 'ehs' | 'finance'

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

const INITIAL_DEPT_BRIEFS: Record<DeptKey, DeptBrief> = {
  rnd: {
    key: 'rnd',
    sheetId: 'KT_ThietBi',
    tabLabel: 'Kỹ thuật (KT)',
    title: 'Phòng Kỹ Thuật Thiết Bị — Vai trò, Nhiệm vụ & Đầu ra',
    matchKeywords: ['nghiên cứu', 'kỹ thuật', 'r&d', 'rd', 'engineering'],
    role: 'Chủ sở hữu dữ liệu thiết bị, bảo trì, hiệu chuẩn cảm biến và thời gian chuyển đổi mã hàng (Changeover) trên Line 3.',
    workflowSteps: [
      {
        phase: '0–55p · Measure & Analyze (Chốt tại M01)',
        task: 'Đối chiếu tần suất dừng và MTTR trên sheet KT_ThietBi; truy vết nguyên nhân cảm biến ST-03 trôi chuẩn và đồ gá ST-02 đổi mã chậm.',
        output: 'Bằng chứng trạm hỏng/dừng nặng nhất và xác nhận nguyên nhân kỹ thuật gốc.',
      },
      {
        phase: '65–122p · Improve (Bảo vệ tại M02)',
        task: 'Tự đề xuất giải pháp cải tiến thiết bị/đồ gá/hiệu chuẩn (không giới hạn gói cố định), ước tính số phút dừng cắt giảm và báo giá thực tế.',
        output: 'Phiếu đề xuất kỹ thuật A3 kèm dự toán chi phí & phút dừng tiết kiệm gửi Tài chính – Sản xuất.',
      },
      {
        phase: '122–150p · Control (Chốt tại M03)',
        task: 'Hoàn thiện lịch hiệu chuẩn định kỳ, checklist bàn giao kỹ thuật trước tăng ca và nghiệm thu khóa liên động với EHS.',
        output: 'Cam kết duy trì Availability ≥ 82% (Ngày 75) và ≥ 88% (Ngày 90).',
      },
    ],
    guardrails: [
      'Không đóng khung gói giải pháp sẵn: Kỹ thuật tự do đề xuất phương án cải tiến và tự định giá hợp lý.',
      'Mọi can thiệp thiết bị tại ST-02 và ST-03 bắt buộc có xác nhận an toàn của EHS trước khi tăng tốc độ.',
    ],
    defaultTargetGrid: [
      ['Hạng mục mục tiêu (KT)', 'Chỉ số nền (26 ca)', 'Mục tiêu Ngày 75', 'Mục tiêu Ngày 90', 'Ghi chú / Yêu cầu đầu ra'],
      ['Tính sẵn sàng thiết bị (A%)', '67,5%', '≥ 82,0%', '≥ 88,0%', 'Cắt giảm dừng kỹ thuật tại ST-03 & ST-02'],
      ['Thời gian đổi mã ST-02 (C1)', '59,0 phút/lần', '≤ 25 phút/lần', '≤ 15 phút/lần', 'Cải tiến đồ gá 16 bu-lông & căn bàn trượt 0,25mm'],
      ['Dừng cảm biến ST-03 (T1)', '1.010 phút (18 lần)', '≤ 150 phút', '0 phút trôi chuẩn', 'Hiệu chuẩn định kỳ & khóa liên động cửa truyền động'],
    ],
  },
  production: {
    key: 'production',
    sheetId: 'SX_HieuSuat',
    tabLabel: 'Sản xuất (SX)',
    title: 'Phòng Sản Xuất & Điều Độ — Vai trò, Nhiệm vụ & Đầu ra',
    matchKeywords: ['sản xuất', 'production'],
    role: 'Điều phối nhịp dây chuyền Line 3, cân bằng thao tác 4 trạm và lập kế hoạch ca kíp để nâng OEE từ 48,0% lên 67%–77% (≥ 40.000 SP/tháng).',
    workflowSteps: [
      {
        phase: '0–55p · Measure & Analyze (Chốt tại M01)',
        task: 'Phân rã 6.456 phút tổn thất trên sheet SX_HieuSuat (dừng ≥5p vs chạy chậm <5p), khoanh vùng nút thắt nhịp tại ST-03 và ST-02.',
        output: 'Sơ đồ Pareto điểm nghẽn hiện trường & xác nhận các khoảng dừng liên phòng (KT, QC, HR, EHS).',
      },
      {
        phase: '65–122p · Improve (Bảo vệ tại M02)',
        task: 'Thiết kế phương án giải phóng thao tác thừa (bấm nút tay ST-03, vướng thao tác ST-02) và tính số ca bổ sung tháng thứ 3 trên OEE_Sandbox.',
        output: 'Kế hoạch tổ chức ca & phương án nâng OEE đạt cổng Ngày 75 (≥ 67%) và Ngày 90 (≥ 77%).',
      },
      {
        phase: '122–150p · Control (Chốt tại M03)',
        task: 'Tổng hợp phương án liên phòng trong trần ngân sách 986,6 triệu, đối soát sản lượng ≥ 40.000 SP/tháng và lịch chạy thử.',
        output: 'Kế hoạch vận hành 90 ngày hoàn chỉnh trình Hội đồng thông qua.',
      },
    ],
    guardrails: [
      'Định mức chuẩn 800 SP/ca 8h (100% OEE). Chạy 2 ca/ngày (52 ca) ở OEE 77% chỉ đạt 32.032 SP → Phải tính đủ số ca bổ sung để đạt ≥ 40.000 SP.',
      'Không được đánh đổi an toàn, chất lượng hoặc điều kiện lao động để ép sản lượng.',
    ],
    defaultTargetGrid: [
      ['Hạng mục mục tiêu (SX)', 'Chỉ số nền (26 ca)', 'Mục tiêu Ngày 75', 'Mục tiêu Ngày 90', 'Ghi chú / Yêu cầu đầu ra'],
      ['Hiệu suất tốc độ (P%)', '71,5%', '≥ 82,5%', '≥ 88,0%', 'Xóa bấm nút tay ST-03 & chuẩn hóa nhịp 4 trạm'],
      ['OEE Tổng hợp Line 3', '48,0%', '≥ 67,0%', '≥ 77,0%', 'Tổng tổn thất 6.456p giảm xuống ≤ 2.850p (N90)'],
      ['Sản lượng xuất xưởng tháng', '~10.000 SP (1 ca)', 'Đạt nhịp cổng N75', '≥ 40.000 SP/tháng', 'Phối hợp HR & TC tính đủ số ca bổ sung tháng 3'],
    ],
  },
  qc: {
    key: 'qc',
    sheetId: 'QC_ChatLuong',
    tabLabel: 'Chất lượng (QC)',
    title: 'Phòng Quản Lý Chất Lượng — Vai trò, Nhiệm vụ & Đầu ra',
    matchKeywords: ['chất lượng', 'qc', 'qa'],
    role: 'Kiểm soát hàng làm lại (Rework), phế phẩm (Scrap), chất lượng vật tư đầu vào (LOT-B) và giữ quyền phủ quyết nếu lỗi khách hàng vượt 500 ppm.',
    workflowSteps: [
      {
        phase: '0–55p · Measure & Analyze (Chốt tại M01)',
        task: 'Phân tích tỷ trọng lỗi theo trạm trên sheet QC_ChatLuong; đối chiếu mốc lỗi tăng vọt ở ST-03 và tác động của lô vỏ nhựa LOT-B từ 21/09.',
        output: 'Bản đồ truy vết nguồn phát sinh Rework (470 SP), Scrap (56 SP) và nguyên nhân 1.100 ppm.',
      },
      {
        phase: '65–122p · Improve (Bảo vệ tại M02)',
        task: 'Đề xuất cơ chế kiểm soát chất lượng tại nguồn (Poka-yoke/dưỡng kiểm) và phối hợp Kỹ thuật chọn hướng xử lý lô vỏ nhựa LOT-B.',
        output: 'Tiêu chuẩn nghiệm thu mẫu đầu (First-Article) rút ngắn thời gian chờ và lộ trình kéo lỗi xuống ≤ 500 ppm.',
      },
      {
        phase: '122–150p · Control (Chốt tại M03)',
        task: 'Thẩm định các phương án cải tiến của toàn nhà máy dưới góc độ chất lượng và xác nhận điều kiện mở cổng Ngày 75.',
        output: 'Biên bản xác nhận đạt ngưỡng ≤ 500 ppm & quy trình kiểm soát lô vật tư.',
      },
    ],
    guardrails: [
      'Quyền phủ quyết chất lượng: Không xác nhận phương án tăng nhịp chuyền nếu chưa có biện pháp kéo lỗi khách hàng từ 1.100 ppm xuống ≤ 500 ppm.',
    ],
    defaultTargetGrid: [
      ['Hạng mục mục tiêu (QC)', 'Chỉ số nền (26 ca)', 'Mục tiêu Ngày 75', 'Mục tiêu Ngày 90', 'Ghi chú / Yêu cầu đầu ra'],
      ['Lỗi lọt tới khách hàng (PPM)', '1.100 ppm', '≤ 650 ppm', '≤ 500 ppm', 'Điều kiện bắt buộc để thông qua cổng chất lượng'],
      ['Hàng làm lại (Rework)', '470 SP (4,68%)', '≤ 250 SP', '≤ 150 SP', 'Tập trung xử lý lỗi ST-03 (48,9%) & ST-02 (24,5%)'],
      ['Dừng chờ mẫu đầu (Q1 + C2)', '610 phút', '≤ 300 phút', '≤ 180 phút', 'Chuẩn hóa dưỡng kiểm nhanh tại ST-03 & ST-02'],
    ],
  },
  hr: {
    key: 'hr',
    sheetId: 'HR_NhanSu',
    tabLabel: 'Nhân sự (HR)',
    title: 'Phòng Quản Trị Nhân Sự — Vai trò, Nhiệm vụ & Đầu ra',
    matchKeywords: ['nhân sự', 'hr'],
    role: 'Đảm bảo đủ định biên 32 CN + 5 QC cho Ca 2 mở rộng (3 kíp luân phiên), đào tạo đa kỹ năng và xóa bỏ tình trạng dừng máy chờ người.',
    workflowSteps: [
      {
        phase: '0–55p · Measure & Analyze (Chốt tại M01)',
        task: 'Rà soát năng lực đứng máy độc lập Ca 1 và khoảng thiếu hụt dự báo Ngày 56 (NS-01..NS-05) trên sheet HR_NhanSu.',
        output: 'Danh sách vị trí thiếu hụt thực tế (3 CN + 1 QC) và nguyên nhân xung đột lịch đào tạo ca tối.',
      },
      {
        phase: '65–122p · Improve (Bảo vệ tại M02)',
        task: 'Thiết kế lịch đào tạo thực hành bù trên máy, bố trí xe đưa đón ca tối sau 22:00 và phân bổ ngân sách đào tạo 200 triệu.',
        output: 'Lộ trình sát hạch độc lập cho NS-01, NS-02, NS-03, NS-05 hoàn thành trước mốc Ngày 56.',
      },
      {
        phase: '122–150p · Control (Chốt tại M03)',
        task: 'Xác nhận khả năng đáp ứng nhân lực cho kế hoạch tăng ca và số ca bổ sung tháng thứ 3 của Sản xuất.',
        output: 'Bảng phân bổ kíp trực 10 người/kíp × 3 kíp luân phiên đạt chuẩn đứng trạm.',
      },
    ],
    guardrails: [
      'Quyền phủ quyết nhân lực: Không xác nhận lịch mở rộng Ca 2 hoặc tăng ca nếu chưa giải quyết xong điều kiện đào tạo & đưa đón ca tối.',
    ],
    defaultTargetGrid: [
      ['Hạng mục mục tiêu (HR)', 'Chỉ số nền', 'Mục tiêu Ngày 56', 'Mục tiêu Ngày 90', 'Ghi chú / Yêu cầu đầu ra'],
      ['Định biên Ca 2 (3 kíp)', '29 CN + 4 QC (dự báo)', 'Đủ 32 CN + 5 QC', '100% đứng độc lập', 'Sát hạch bù NS-01, NS-02, NS-03, NS-05'],
      ['Bao phủ đa kỹ năng Ca 1', '16–19 / 30 CN', '≥ 25 / 30 CN', '30 / 30 CN', 'Xóa 280 phút dừng chờ người tại ST-04'],
      ['Ngân sách đào tạo & đưa đón', '200 triệu (cố định)', 'Giải ngân đúng tiến độ', 'Không vượt ngân sách', 'Xử lý xung đột lịch 17h–21h & xe sau 22h'],
    ],
  },
  ehs: {
    key: 'ehs',
    sheetId: 'EHS_AnToan',
    tabLabel: 'An toàn (EHS)',
    title: 'Phòng An Toàn & Môi Trường — Vai trò, Nhiệm vụ & Đầu ra',
    matchKeywords: ['an toàn', 'ehs', 'môi trường'],
    role: 'Quản lý rủi ro hiện trường (6 vụ Near-Miss), cải thiện công thái học & PPE, giữ quyền phủ quyết tuyệt đối đối với mọi thay đổi chưa đạt chuẩn an toàn.',
    workflowSteps: [
      {
        phase: '0–55p · Measure & Analyze (Chốt tại M01)',
        task: 'Đánh giá tác động của 6 vụ Near-Miss (NM-L3-01..06) trên sheet EHS_AnToan tới tốc độ thao tác (P%) và dừng khẩn cấp (A%).',
        output: 'Bản đồ rủi ro 4 trạm & danh mục điều kiện an toàn bắt buộc phải khóa trước khi vận hành.',
      },
      {
        phase: '65–122p · Improve (Bảo vệ tại M02)',
        task: 'Lập phương án khắc phục dứt điểm khe kẹp ST-02, khóa cửa ST-03, cấp PPE đúng cỡ, hạ khay ST-04 và kẻ vạch 5S ST-01 trong gói 140 triệu.',
        output: 'Tiêu chuẩn nghiệm thu hiện trường EHS áp đặt lên các đề xuất của Kỹ thuật & Sản xuất.',
      },
      {
        phase: '122–150p · Control (Chốt tại M03)',
        task: 'Rà soát toàn bộ kế hoạch 90 ngày; ký xác nhận hoặc phủ quyết các hạng mục chưa đáp ứng điều kiện an toàn.',
        output: 'Phiếu chấp thuận điều kiện an toàn trước khi mở rộng công suất.',
      },
    ],
    guardrails: [
      'Quyền phủ quyết EHS: Tuyệt đối không thông qua phương án tăng nhịp chuyền hoặc chạy ca bổ sung nếu chưa nghiệm thu đủ 6 điểm Near-Miss.',
    ],
    defaultTargetGrid: [
      ['Hạng mục mục tiêu (EHS)', 'Chỉ số nền (26 ca)', 'Điều kiện trước tăng ca', 'Mục tiêu Ngày 90', 'Ghi chú / Yêu cầu đầu ra'],
      ['Nghiệm thu 6 vụ Near-Miss', '6 vụ (NM-L3-01..06)', 'Khắc phục 6/6 điểm', '0 sự cố lặp lại', 'Khe kẹp 25mm ST-02 & chốt cửa 35mm ST-03'],
      ['Công thái học & PPE', 'Khay 1.650mm / Găng M', 'Hạ <1.200mm / Găng S', 'Chuẩn hóa 100%', 'Giảm mỏi cơ ST-04 & tăng linh hoạt lắp gioăng ST-02'],
      ['Ngân sách EHS bắt buộc', '140 triệu (cố định)', 'Nghiệm thu hiện trường', 'Không vượt ngân sách', 'Quyền phủ quyết nếu chưa đạt chuẩn an toàn'],
    ],
  },
  finance: {
    key: 'finance',
    sheetId: 'TC_ChiPhi',
    tabLabel: 'Tài chính (TC)',
    title: 'Phòng Tài Chính Dự Án — Vai trò, Nhiệm vụ & Đầu ra',
    matchKeywords: ['tài chính', 'kế toán', 'finance'],
    role: 'Kiểm soát trần ngân sách 1.710 triệu đồng, bảo vệ 630 triệu khoản bắt buộc + 93,4 triệu tăng ca và thẩm định hiệu quả chi phí trên phần quỹ khả dụng 986,6 triệu.',
    workflowSteps: [
      {
        phase: '0–55p · Measure & Analyze (Chốt tại M01)',
        task: 'Lượng hóa thiệt hại chất lượng & vận hành 26 ca trên sheet TC_ChiPhi; chốt ranh giới ngân sách khả dụng 986,6 triệu cho toàn nhà máy.',
        output: 'Báo cáo cấu trúc dòng tiền 90 ngày & định mức chi phí ca bổ sung.',
      },
      {
        phase: '65–122p · Improve (Bảo vệ tại M02)',
        task: 'Thẩm định dự toán sáng kiến của Kỹ thuật, QC, Sản xuất; kiểm tra tính hợp lý của đơn giá và chi phí chạy thêm ca tháng thứ 3.',
        output: 'Bảng cân đối ngân sách các phương án đề xuất (đảm bảo tổng chi ≤ 986,6 triệu).',
      },
      {
        phase: '122–150p · Control (Chốt tại M03)',
        task: 'Chốt phương án phân bổ ngân sách tối ưu đạt OEE ≥ 77% và ≥ 40.000 SP/tháng mà không vượt trần.',
        output: 'Báo cáo phê duyệt ngân sách 90 ngày trình Hội đồng.',
      },
    ],
    guardrails: [
      'Pool 1.710 triệu độc lập hoàn toàn với 1.050 triệu đã cam kết; tuyệt đối không cắt xén 630 triệu bắt buộc.',
      'Tổng chi phí toàn bộ sáng kiến + ca bổ sung tháng thứ 3 phải ≤ 986,6 triệu đồng.',
    ],
    defaultTargetGrid: [
      ['Hạng mục mục tiêu (TC)', 'Chỉ số nền (26 ca)', 'Giới hạn ngân sách', 'Mục tiêu Ngày 90', 'Ghi chú / Yêu cầu đầu ra'],
      ['Tổng Pool phê duyệt 90 ngày', 'Chi phí thử 1.701,6 tr', 'Trần 1.710,0 triệu', '≤ 1.710,0 triệu', 'Độc lập với 1.050 triệu đã cam kết trước'],
      ['Khoản bắt buộc + Tăng ca', '630 tr + 93,4 tr', '723,4 triệu (cố định)', 'Bảo toàn 100%', 'Không cắt giảm 6 khoản bắt buộc'],
      ['Quỹ khả dụng ghép giải pháp', '986,6 triệu', '≤ 986,6 triệu', 'ROI tối ưu (OEE ≥77%)', 'Bao gồm chi phí sáng kiến KT/QC + ca bổ sung'],
    ],
  },
}

const WORKFLOW_STORAGE_KEY = 'we26_dept_workflows_v1'
const TARGET_SHEETS_STORAGE_KEY = 'we26_dept_target_sheets_v1'
const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']

export function ProjectsPage() {
  const { profile } = useAuth()
  const qc = useQueryClient()
  const isAdmin = profile?.role === 'admin'
  const myDeptId = useMyDepartmentId().data ?? null
  const myDeptName = profile?.departments?.name ?? ''

  const [searchParams, setSearchParams] = useSearchParams()
  const paramDept = searchParams.get('dept') as DeptKey | null

  function canAccessDept(key: DeptKey): boolean {
    if (isAdmin) return true
    const lower = myDeptName.toLowerCase()
    if (!lower) return false
    return INITIAL_DEPT_BRIEFS[key].matchKeywords.some((kw) => lower.includes(kw))
  }

  const defaultDept = useMemo<DeptKey>(() => {
    if (paramDept && INITIAL_DEPT_BRIEFS[paramDept] && canAccessDept(paramDept)) return paramDept
    const found = (Object.keys(INITIAL_DEPT_BRIEFS) as DeptKey[]).find((k) => canAccessDept(k))
    return found ?? 'production'
  }, [paramDept, isAdmin, myDeptName])

  const [activeTab, setActiveTab] = useState<'briefs' | 'projects'>('briefs')
  const [activeDept, setActiveDept] = useState<DeptKey>(defaultDept)
  const [deptLockMsg, setDeptLockMsg] = useState('')
  const [fileError, setFileError] = useState('')

  // 1. State lưu nội dung Workflow từng phòng (Admin có quyền sửa)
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

  // 2. State lưu Target Sheet riêng của từng phòng ban (Chỉ Admin có quyền sửa)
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

  // Hàm cập nhật Workflow (chỉ Admin)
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

  // Hàm cập nhật Target Sheet riêng của từng phòng (chỉ Admin)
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
    a.download = `WE26_TargetSheet_${brief.sheetId}.csv`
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
            Workflow 150 phút, Data Sheet tính toán công thức &amp; Target Sheet riêng từng phòng ban.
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
            Nhiệm Vụ &amp; Sheet Phòng Ban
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
        <div className="space-y-6">
          {/* Thanh chọn 6 phòng ban (Khóa các phòng không thuộc quyền) */}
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
                      className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-bold transition ${
                        !allowed
                          ? 'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400 opacity-75'
                          : active
                            ? 'bg-slate-900 text-white shadow-2xs'
                            : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-400 hover:bg-white'
                      }`}
                    >
                      {!allowed && <Lock size={12} />}
                      <span>{INITIAL_DEPT_BRIEFS[key].tabLabel}</span>
                    </button>
                  )
                })}
              </div>
              <span className="text-[11px] font-semibold text-slate-500">
                {isAdmin
                  ? 'Chế độ Admin: Toàn quyền chỉnh sửa Workflow & Target Sheet'
                  : `Phòng của bạn: ${myDeptName || 'Chưa gán phòng'} (Chỉ xem Workflow & Target Sheet)`}
              </span>
            </div>

            {deptLockMsg && (
              <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
                <Lock size={14} className="shrink-0 text-amber-600" />
                <span>{deptLockMsg}</span>
              </div>
            )}
          </div>

          {/* =================================================================
              KHỐI 1: TÀI LIỆU HƯỚNG DẪN WORKFLOW 150 PHÚT (ADMIN ĐƯỢC CHỈNH SỬA)
          ================================================================= */}
          <article className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="space-y-1.5">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-teal-700">
                  KHỐI 1 · NHIỆM VỤ &amp; ĐẦU RA PHÒNG BAN
                </div>
                <h2 className="text-xl font-bold text-slate-900">{brief.title}</h2>
              </div>

              {/* Nút chỉnh sửa chỉ hiển thị cho Admin */}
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
                    className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition ${
                      editingWorkflow
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    }`}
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

            {/* Vai trò cốt lõi */}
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

            {/* Lộ trình nhiệm vụ & đầu ra theo 3 giai đoạn Workflow */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
                Nhiệm vụ &amp; Đầu ra bắt buộc theo Workflow 150 phút
              </h3>
              <div className="grid gap-3 md:grid-cols-3">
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

            {/* Quy tắc ràng buộc */}
            <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs leading-relaxed text-slate-800">
              <div className="font-extrabold uppercase tracking-wide text-amber-900">
                Quy Tắc Ràng Buộc &amp; Quyền Hạn Phòng Ban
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

            {/* Tệp đính kèm riêng của phòng nếu Admin có upload */}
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

          {/* =================================================================
              KHỐI 2: DATA SHEET & CÔNG THỨC EXCEL TRỰC TIẾP
          ================================================================= */}
          <We26Spreadsheet
            isAdmin={isAdmin}
            userDeptName={myDeptName}
            preferredSheet={brief.sheetId}
          />

          {/* =================================================================
              KHỐI 3: TARGET SHEET RIÊNG CỦA PHÒNG BAN (CHỈ ADMIN ĐƯỢC SỬA)
          ================================================================= */}
          <section className="space-y-3 rounded-2xl border border-indigo-200 bg-white p-5 shadow-2xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
                  <Table2 size={18} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">
                      Target Sheet Riêng — {brief.tabLabel}
                    </h2>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                        isAdmin ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-100 text-slate-600'
                      }`}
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
                    Bảng giao chỉ tiêu &amp; đầu ra riêng của {brief.tabLabel}.{' '}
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

            {/* Thanh công thức fx giống Google Sheet (Admin dùng để sửa nhanh từng ô) */}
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
                    : 'Chế độ chỉ xem (Chỉ Admin được chỉnh sửa Target Sheet)'
                }
                className="w-full bg-transparent text-xs text-slate-900 focus:outline-none disabled:cursor-not-allowed disabled:text-slate-500"
              />
            </div>

            {/* Lưới bảng tính Target Sheet riêng của phòng ban */}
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
                              className={`min-w-36 max-w-xs border-b border-r border-slate-200 px-3 py-2.5 align-top transition ${
                                isAdmin ? 'cursor-text' : 'cursor-default'
                              } ${isSel ? 'ring-2 ring-inset ring-indigo-600' : ''} ${
                                !isHeaderRow && cIdx === 0 ? 'font-bold text-slate-900' : ''
                              }`}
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