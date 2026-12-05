import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Flag,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  ShieldAlert,
  Table2,
  Target,
  Trash2,
  Workflow,
  Search,
  ChevronRight,
  Database,
  FileSpreadsheet,
} from 'lucide-react'
import { useAuth } from '../features/auth/AuthProvider'

type StationId = 'ST-03' | 'ST-02' | 'ST-01' | 'ST-04'
type LossMetricMode = 'total' | 'stop' | 'slow'

type KpiCardItem = {
  id: string
  label: string
  value: string
  sub1: string
  sub2: string
  tone: 'amber' | 'rose' | 'slate' | 'indigo'
}

type WorkflowStepItem = {
  id: string
  time: string
  stage: string
  title: string
  isGate: boolean
  focus: string
  deliverable: string
}

const INITIAL_KPI_CARDS: KpiCardItem[] = [
  {
    id: 'oee',
    label: 'HIỆU SUẤT OEE (A × P × Q)',
    value: '48,0%',
    sub1: 'A: 67,5% · P: 71,5% · Q: 99,4%',
    sub2: 'Cổng N75: ≥ 67% · Đích N90: ≥ 77%',
    tone: 'amber',
  },
  {
    id: 'loss',
    label: 'TỔN THẤT THỜI GIAN (26 CA)',
    value: '6.456 phút',
    sub1: 'Dừng ≥5p: 4.060p · Chậm <5p: 2.396p',
    sub2: 'Chiếm 51,7% quỹ 12.480 phút KH',
    tone: 'rose',
  },
  {
    id: 'quality',
    label: 'SẢN LƯỢNG & CHẤT LƯỢNG',
    value: '1.100 ppm',
    sub1: '470 Rework · 56 Scrap · 9.984 SP đạt',
    sub2: 'Mục tiêu: ≤ 500 ppm & ≥ 40.000 SP/tháng',
    tone: 'slate',
  },
  {
    id: 'budget',
    label: 'POOL NGÂN SÁCH 90 NGÀY',
    value: '986,6 tr',
    sub1: 'Pool 1.710tr − 630tr cố định − 93,4tr TC',
    sub2: 'Quỹ khả dụng ghép sáng kiến & ca thêm',
    tone: 'indigo',
  },
]

const STATION_LOSS_DATA: {
  id: StationId
  code: string
  name: string
  stopMin: number
  slowMin: number
  totalMin: number
  rework: number
  scrap: number
  tone: 'danger' | 'warning' | 'neutral'
  rootCauseSummary: string
  keyEvidence: string[]
}[] = [
  {
    id: 'ST-03',
    code: 'ST-03',
    name: 'Kiểm tra & Siết lực',
    stopMin: 1580,
    slowMin: 765,
    totalMin: 2345,
    rework: 230,
    scrap: 25,
    tone: 'danger',
    rootCauseSummary: 'Điểm nghẽn số 1 (36,3% tổn thất thời gian & 48,9% Rework)',
    keyEvidence: [
      'Cảm biến vị trí & siết lực báo sai 18 lần (1.010p) do quá hạn hiệu chuẩn >45 ngày (từ 07/08/2026).',
      'Công nhân phải bấm xác nhận tay giữa chu kỳ làm tụt nhịp từ 50 xuống 36–46 SP/30p (chạy chậm 765p).',
      'Chốt khóa cửa che cụm truyền động gãy, hở 35 mm (NM-L3-05) & lỗi tăng vọt từ tuần W3.',
    ],
  },
  {
    id: 'ST-02',
    code: 'ST-02',
    name: 'Lắp gioăng & Đổi mã',
    stopMin: 940,
    slowMin: 626,
    totalMin: 1566,
    rework: 115,
    scrap: 15,
    tone: 'warning',
    rootCauseSummary: 'Điểm nghẽn số 2 (24,3% tổn thất & 3/6 vụ Near-Miss)',
    keyEvidence: [
      'Đổi mã 10 lần mất 590p (tăng từ 50p ở W1 lên 63–68p từ W3) do mòn ren 2/16 bu-lông & lệch bàn trượt 0,25 mm.',
      'Chờ kiểm tra mẫu đầu (C2) mất 250p; găng tay cỡ M rộng thừa 12–18 mm gây vướng lắp gioăng (NM-L3-01).',
      'Khe kẹp 25 mm chưa ngắt khí nén gây dừng khẩn cấp 50p (NM-L3-02).',
    ],
  },
  {
    id: 'ST-01',
    code: 'ST-01',
    name: 'Cấp phôi & In nhãn',
    stopMin: 850,
    slowMin: 500,
    totalMin: 1350,
    rework: 95,
    scrap: 10,
    tone: 'neutral',
    rootCauseSummary: 'Điểm nghẽn cấp phôi & mặt bằng (20,9% tổn thất)',
    keyEvidence: [
      'Kẹt cơ khí 12 lần (430p), tăng vọt từ 21/09/2026 khi nạp lô vỏ nhựa LOT-B có 3 via nhẹ.',
      '3 xe vật tư đỗ ngoài vạch kẻ lấn lối đi 0,8 m (NM-L3-04) gây ùn tắc cấp phôi & nhầm tem nhãn lô.',
    ],
  },
  {
    id: 'ST-04',
    code: 'ST-04',
    name: 'Hoàn thiện & Đóng gói',
    stopMin: 690,
    slowMin: 505,
    totalMin: 1195,
    rework: 30,
    scrap: 6,
    tone: 'neutral',
    rootCauseSummary: 'Điểm nghẽn công thái học & nhân lực đa trạm (18,5% tổn thất)',
    keyEvidence: [
      'Khay linh kiện đặt cao 1.650 mm (mặt bàn 900 mm), phải với tay 45 lần/giờ gây mỏi cuối ca (NM-L3-03).',
      'Dừng chờ người/hướng dẫn (H1) 9 lần mất 280p do Ca 1 mới có 16–19/30 CN đứng độc lập.',
    ],
  },
]

const INITIAL_DMAIC_WORKFLOW: WorkflowStepItem[] = [
  {
    id: 'D',
    time: '0 – 15p',
    stage: '1. DEFINE',
    title: 'Chốt Bài Toán & Câu Hỏi Phòng',
    isGate: false,
    focus: 'Xác định mục tiêu OEE 48,0% → ≥67% (Ngày 75) & ≥77% (Ngày 90), sản lượng ≥40.000 SP/tháng trong trần 1.710 triệu.',
    deliverable: 'Chốt 2 câu hỏi trọng tâm của phòng mình cần hỏi chéo phòng khác.',
  },
  {
    id: 'MA',
    time: '15 – 55p',
    stage: '2. MEASURE & ANALYZE',
    title: 'Đo Lường & Truy Vết Root Cause',
    isGate: false,
    focus: 'Khai thác bảng tính phòng ban, đối chiếu Pareto 6.456p tổn thất, phân biệt dữ kiện đã ghi nhận vs giả thuyết.',
    deliverable: 'Bằng chứng trạm/cụm gây dừng máy, chạy chậm, lỗi chất lượng & rủi ro EHS.',
  },
  {
    id: 'M01',
    time: '55 – 65p',
    stage: 'CỔNG M01',
    title: 'Họp Tổng 1: Chốt Điểm Nghẽn Chung',
    isGate: true,
    focus: 'Toàn nhà máy đối chiếu chéo 6 phòng, loại bỏ các giả thuyết sai lệch và thống nhất cụm Root Cause ưu tiên.',
    deliverable: 'Chốt 1–2 cụm vấn đề gốc (ST-03 & ST-02) làm trọng tâm giải quyết.',
  },
  {
    id: 'I',
    time: '65 – 110p',
    stage: '3. IMPROVE',
    title: 'Đề Xuất Sáng Kiến & Đàm Phán',
    isGate: false,
    focus: 'Tự do đề xuất giải pháp cải tiến (không đóng khung gói sẵn), ước tính phút dừng cắt giảm & dự toán chi phí.',
    deliverable: 'Phiếu đề xuất A3 rút gọn kèm xác nhận điều kiện an toàn (EHS), chất lượng (QC), nhân lực (HR).',
  },
  {
    id: 'M02',
    time: '110 – 122p',
    stage: 'CỔNG M02',
    title: 'Họp Tổng 2: Bảo Vệ Phương Án A3',
    isGate: true,
    focus: 'Các phòng phản biện chéo; EHS, QC, HR thực thi quyền kiểm soát điều kiện bắt buộc trước khi tăng tốc độ.',
    deliverable: 'Danh mục giải pháp được chấp thuận kèm điều kiện nghiệm thu cụ thể.',
  },
  {
    id: 'C',
    time: '122 – 137p',
    stage: '4. CONTROL (CHUẨN BỊ)',
    title: 'Cân Đối Pool 986,6tr & Số Ca',
    isGate: false,
    focus: 'Ghép toàn bộ giải pháp + số ca bổ sung tháng thứ 3 vào OEE_Sandbox, kiểm tra cổng Ngày 75 & trần ngân sách.',
    deliverable: 'Bảng cân đối OEE ≥ 77%, sản lượng ≥ 40.000 SP và tổng chi ≤ 986,6 triệu.',
  },
  {
    id: 'M03',
    time: '137 – 147p',
    stage: 'CỔNG M03',
    title: 'Họp Tổng 3: Thông Qua Kế Hoạch 90 Ngày',
    isGate: true,
    focus: 'Trình bày phương án tổng thể của toàn nhà máy trước Hội đồng điều hành.',
    deliverable: 'Kế hoạch hành động 90 ngày được phê duyệt.',
  },
  {
    id: 'R',
    time: '147 – 150p',
    stage: '5. REFLECTION',
    title: 'Tổng Kết & Bài Học Quyết Định',
    isGate: false,
    focus: 'Rút ra bài học về dữ kiện nào đã làm thay đổi quyết định của nhóm trong quá trình đàm phán.',
    deliverable: 'Tổng kết điểm tín nhiệm (Credits) & bài học thực chiến.',
  },
]

const KPI_STORAGE_KEY = 'we26_overview_kpis_v1'
const WF_STORAGE_KEY = 'we26_overview_workflow_v1'

export function Home() {
  const { profile } = useAuth()
  const isAdmin = profile?.role === 'admin'

  const [selectedStation, setSelectedStation] = useState<StationId>('ST-03')
  const [metricMode, setMetricMode] = useState<LossMetricMode>('total')

  // State cho 4 thẻ KPI (Admin chỉnh sửa & cắt bớt)
  const [kpis, setKpis] = useState<KpiCardItem[]>(() => {
    try {
      const saved = localStorage.getItem(KPI_STORAGE_KEY)
      if (saved) return JSON.parse(saved)
    } catch {}
    return INITIAL_KPI_CARDS
  })
  const [editingKpis, setEditingKpis] = useState(false)

  // State cho Workflow DMAIC 150 phút (Admin chỉnh sửa & cắt bớt)
  const [workflowSteps, setWorkflowSteps] = useState<WorkflowStepItem[]>(() => {
    try {
      const saved = localStorage.getItem(WF_STORAGE_KEY)
      if (saved) return JSON.parse(saved)
    } catch {}
    return INITIAL_DMAIC_WORKFLOW
  })
  const [activeStageId, setActiveStageId] = useState<string>('MA')
  const [editingWf, setEditingWf] = useState(false)

  useEffect(() => {
    try {
      localStorage.setItem(KPI_STORAGE_KEY, JSON.stringify(kpis))
    } catch {}
  }, [kpis])

  useEffect(() => {
    try {
      localStorage.setItem(WF_STORAGE_KEY, JSON.stringify(workflowSteps))
    } catch {}
  }, [workflowSteps])

  function resetKpis() {
    setKpis(INITIAL_KPI_CARDS)
    localStorage.removeItem(KPI_STORAGE_KEY)
    setEditingKpis(false)
  }

  function resetWorkflow() {
    setWorkflowSteps(INITIAL_DMAIC_WORKFLOW)
    localStorage.removeItem(WF_STORAGE_KEY)
    setActiveStageId('MA')
    setEditingWf(false)
  }

  const paretoItems = useMemo(() => {
    const sorted = [...STATION_LOSS_DATA].sort((a, b) => {
      const va = metricMode === 'total' ? a.totalMin : metricMode === 'stop' ? a.stopMin : a.slowMin
      const vb = metricMode === 'total' ? b.totalMin : metricMode === 'stop' ? b.stopMin : b.slowMin
      return vb - va
    })
    const grandTotal = sorted.reduce(
      (acc, s) => acc + (metricMode === 'total' ? s.totalMin : metricMode === 'stop' ? s.stopMin : s.slowMin),
      0
    )
    let cum = 0
    return sorted.map((st) => {
      const val = metricMode === 'total' ? st.totalMin : metricMode === 'stop' ? st.stopMin : st.slowMin
      const share = grandTotal ? (val / grandTotal) * 100 : 0
      cum += share
      return {
        ...st,
        value: val,
        share,
        cumShare: Math.min(100, cum),
      }
    })
  }, [metricMode])

  const yMax = metricMode === 'total' ? 2500 : metricMode === 'stop' ? 1800 : 900
  const yTicks =
    metricMode === 'total'
      ? [0, 500, 1000, 1500, 2000, 2500]
      : metricMode === 'stop'
        ? [0, 450, 900, 1350, 1800]
        : [0, 300, 600, 900]

  const activeStation = STATION_LOSS_DATA.find((s) => s.id === selectedStation) ?? STATION_LOSS_DATA[0]
  const activeStage = workflowSteps.find((w) => w.id === activeStageId) ?? workflowSteps[0]

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      {/* 1. HERO BANNER & BÀI TOÁN CỐT LÕI WE26 */}
      <section className="flex flex-col justify-between gap-5 rounded-2xl bg-slate-900 p-6 text-white shadow-sm sm:p-7 lg:flex-row lg:items-center">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center rounded-full bg-teal-950 px-3.5 py-1 text-[11px] font-extrabold tracking-wider text-teal-300 ring-1 ring-teal-500/30">
              WE26 · OKWAY PRECISION VIETNAM
            </span>
            {profile?.full_name && (
              <span className="text-xs text-slate-400">
                Xin chào, <b className="text-slate-200">{profile.full_name}</b>
                {profile.departments?.name ? ` · Phòng ${profile.departments.name}` : ''}
              </span>
            )}
          </div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-[26px]">
            Tối Ưu OEE &amp; Nâng Công Suất Dây Chuyền 3 (Line 3)
          </h1>
          <p className="text-sm text-slate-300">
            Hiện trạng 26 ca: <b className="text-amber-300">OEE 48,0%</b> (~10.000 SP/tháng) → Mục tiêu 90 ngày:{' '}
            <b className="text-teal-300">OEE ≥ 67% (N75) &amp; ≥ 77% (N90)</b> ·{' '}
            <b className="text-white">≥ 40.000 SP/tháng</b> · Trần Pool <b className="text-white">1.710 triệu</b>.
          </p>
        </div>

        <Link
          to="/projects"
          className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-teal-500 px-6 text-sm font-extrabold text-slate-950 shadow-xs transition hover:bg-teal-400"
        >
          Mở Nhiệm Vụ &amp; Bảng Tính Phòng Ban <ArrowRight size={16} />
        </Link>
      </section>

      {/* 2. 4 THẺ KPI NỀN TẢNG (ADMIN ĐƯỢC CHỈNH SỬA / CẮT BỚT NỘI DUNG) */}
      <section aria-label="Chỉ số nền tảng Line 3" className="space-y-2.5">
        {isAdmin && (
          <div className="flex items-center justify-end gap-2">
            {editingKpis && (
              <button
                type="button"
                onClick={resetKpis}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw size={12} /> Khôi phục KPI gốc
              </button>
            )}
            <button
              type="button"
              onClick={() => setEditingKpis((v) => !v)}
              className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg px-3 text-[11px] font-bold transition ${
                editingKpis ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              {editingKpis ? (
                <>
                  <Check size={12} /> Xong KPI
                </>
              ) : (
                <>
                  <Pencil size={11} /> Sửa thẻ KPI
                </>
              )}
            </button>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map((item, idx) => {
            const valColor =
              item.tone === 'amber'
                ? 'text-amber-600'
                : item.tone === 'rose'
                  ? 'text-rose-600'
                  : item.tone === 'indigo'
                    ? 'text-indigo-700'
                    : 'text-slate-900'
            const Icon =
              item.tone === 'amber'
                ? Activity
                : item.tone === 'rose'
                  ? Clock
                  : item.tone === 'indigo'
                    ? ShieldAlert
                    : Target

            return (
              <div
                key={item.id}
                className={`rounded-2xl border bg-white p-5 shadow-2xs ${
                  editingKpis ? 'border-teal-400 ring-1 ring-teal-200' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                  {editingKpis && isAdmin ? (
                    <input
                      value={item.label}
                      onChange={(e) =>
                        setKpis((prev) => prev.map((k, i) => (i === idx ? { ...k, label: e.target.value } : k)))
                      }
                      className="w-full rounded border border-slate-300 px-1.5 py-0.5 text-[11px] font-bold text-slate-800"
                    />
                  ) : (
                    <span>{item.label}</span>
                  )}
                  {editingKpis && isAdmin && kpis.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => setKpis((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-rose-500 hover:text-rose-700"
                      title="Xóa thẻ này"
                    >
                      <Trash2 size={14} />
                    </button>
                  ) : (
                    <Icon size={15} className="shrink-0 text-slate-400" />
                  )}
                </div>

                {editingKpis && isAdmin ? (
                  <div className="mt-2 space-y-1.5">
                    <input
                      value={item.value}
                      onChange={(e) =>
                        setKpis((prev) => prev.map((k, i) => (i === idx ? { ...k, value: e.target.value } : k)))
                      }
                      className={`w-full rounded border border-slate-300 px-2 py-1 text-xl font-extrabold ${valColor}`}
                    />
                    <input
                      value={item.sub1}
                      onChange={(e) =>
                        setKpis((prev) => prev.map((k, i) => (i === idx ? { ...k, sub1: e.target.value } : k)))
                      }
                      placeholder="Dòng phụ 1 (để trống nếu muốn cắt)"
                      className="w-full rounded border border-slate-200 px-2 py-1 text-xs text-slate-700"
                    />
                    <input
                      value={item.sub2}
                      onChange={(e) =>
                        setKpis((prev) => prev.map((k, i) => (i === idx ? { ...k, sub2: e.target.value } : k)))
                      }
                      placeholder="Dòng phụ 2 (để trống nếu muốn cắt)"
                      className="w-full rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-600"
                    />
                  </div>
                ) : (
                  <>
                    <div className={`mt-2 text-3xl font-extrabold tracking-tight ${valColor}`}>{item.value}</div>
                    {item.sub1 && <div className="mt-1.5 text-xs font-semibold text-slate-600">{item.sub1}</div>}
                    {item.sub2 && <div className="mt-1 text-[11px] font-bold text-teal-700">{item.sub2}</div>}
                  </>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {/* 3. WORKFLOW DMAIC XUYÊN SUỐT 150 PHÚT (ADMIN ĐƯỢC SỬA / CẮT BỚT NỘI DUNG) */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Workflow size={18} className="text-teal-700" />
            <h2 className="text-base font-bold text-slate-900">
              Workflow Xuyên Suốt Dự Án — Lộ Trình DMAIC &amp; 3 Cổng Kiểm Soát (150 Phút)
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {!editingWf && (
              <span className="text-xs font-medium text-slate-500">
                Bấm vào từng giai đoạn để xem mục tiêu &amp; đầu ra bắt buộc
              </span>
            )}
            {isAdmin && (
              <>
                {editingWf && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setWorkflowSteps((prev) => [
                          ...prev,
                          {
                            id: `S-${Date.now()}`,
                            time: '15p',
                            stage: 'CHẶNG MỚI',
                            title: 'Tiêu đề chặng',
                            isGate: false,
                            focus: 'Nội dung hành động...',
                            deliverable: 'Đầu ra...',
                          },
                        ])
                      }
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-teal-300 bg-teal-50 px-2.5 text-[11px] font-bold text-teal-800"
                    >
                      <Plus size={12} /> Thêm chặng
                    </button>
                    <button
                      type="button"
                      onClick={resetWorkflow}
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-[11px] font-semibold text-slate-700"
                    >
                      <RotateCcw size={12} /> Khôi phục
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setEditingWf((v) => !v)}
                  className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg px-3 text-[11px] font-bold transition ${
                    editingWf ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {editingWf ? (
                    <>
                      <Check size={12} /> Lưu Workflow
                    </>
                  ) : (
                    <>
                      <Pencil size={11} /> Sửa Workflow
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
          {workflowSteps.map((step, sIdx) => {
            const isSelected = activeStage?.id === step.id
            return (
              <div
                key={step.id}
                onClick={() => setActiveStageId(step.id)}
                className={`relative flex cursor-pointer flex-col justify-between rounded-xl border p-3 text-left transition ${
                  step.isGate
                    ? isSelected
                      ? 'border-amber-600 bg-amber-500 text-slate-950 ring-2 ring-amber-600'
                      : 'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100'
                    : isSelected
                      ? 'border-slate-900 bg-slate-900 text-white ring-2 ring-slate-900'
                      : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-400 hover:bg-white'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1 text-[10px] font-extrabold uppercase tracking-wider opacity-80">
                    <span>{step.stage}</span>
                    {editingWf && isAdmin && workflowSteps.length > 1 ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setWorkflowSteps((prev) => prev.filter((_, i) => i !== sIdx))
                        }}
                        className="rounded bg-rose-500 p-0.5 text-white hover:bg-rose-600"
                        title="Xóa chặng này"
                      >
                        <Trash2 size={10} />
                      </button>
                    ) : (
                      step.isGate && <Flag size={11} />
                    )}
                  </div>
                  <div className="mt-1 text-xs font-extrabold">{step.time}</div>
                  <div className="mt-1 line-clamp-2 text-[11px] font-semibold leading-snug">{step.title}</div>
                </div>
              </div>
            )
          })}
        </div>

        {/* Chi tiết giai đoạn đang chọn (Admin sửa trực tiếp tại đây) */}
        {activeStage && (
          <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4 md:grid-cols-12">
            <div className="space-y-2 md:col-span-7">
              {editingWf && isAdmin ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      value={activeStage.stage}
                      onChange={(e) =>
                        setWorkflowSteps((prev) =>
                          prev.map((s) => (s.id === activeStage.id ? { ...s, stage: e.target.value } : s))
                        )
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-900"
                    />
                    <input
                      value={activeStage.time}
                      onChange={(e) =>
                        setWorkflowSteps((prev) =>
                          prev.map((s) => (s.id === activeStage.id ? { ...s, time: e.target.value } : s))
                        )
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-900"
                    />
                    <input
                      value={activeStage.title}
                      onChange={(e) =>
                        setWorkflowSteps((prev) =>
                          prev.map((s) => (s.id === activeStage.id ? { ...s, title: e.target.value } : s))
                        )
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-900"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={activeStage.focus}
                    onChange={(e) =>
                      setWorkflowSteps((prev) =>
                        prev.map((s) => (s.id === activeStage.id ? { ...s, focus: e.target.value } : s))
                      )
                    }
                    className="w-full rounded border border-teal-400 bg-white p-2 text-xs text-slate-900"
                  />
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                        activeStage.isGate ? 'bg-amber-500 text-slate-950' : 'bg-teal-700 text-white'
                      }`}
                    >
                      {activeStage.stage} · {activeStage.time}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900">{activeStage.title}</h3>
                  </div>
                  <p className="pt-1 text-xs leading-relaxed text-slate-700">
                    <b className="text-slate-900">Trọng tâm hành động:</b> {activeStage.focus}
                  </p>
                </>
              )}
            </div>

            <div className="flex flex-col justify-center rounded-lg border border-teal-200 bg-white p-3.5 md:col-span-5">
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase text-teal-700">
                <CheckCircle2 size={13} /> Đầu ra bắt buộc của chặng này
              </div>
              {editingWf && isAdmin ? (
                <textarea
                  rows={2}
                  value={activeStage.deliverable}
                  onChange={(e) =>
                    setWorkflowSteps((prev) =>
                      prev.map((s) => (s.id === activeStage.id ? { ...s, deliverable: e.target.value } : s))
                    )
                  }
                  className="mt-1.5 w-full rounded border border-teal-400 bg-white p-1.5 text-xs font-semibold text-slate-900"
                />
              ) : (
                <p className="mt-1 text-xs font-semibold leading-relaxed text-slate-900">{activeStage.deliverable}</p>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 4. BIỂU ĐỒ PARETO CỘT ĐỨNG + ĐƯỜNG TÍCH LŨY % */}
      <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BarChart3 size={18} className="text-rose-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Biểu Đồ Pareto Tổn Thất Line 3 (26 Ca: 2 Trạm Đầu Chiếm 60,6%)
              </h2>
              <p className="text-xs text-slate-500">
                Bấm trực tiếp vào từng cột trạm trên biểu đồ để xem bằng chứng Root Cause bên phải.
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setMetricMode('total')}
              className={`rounded-lg px-3 py-1.5 transition ${
                metricMode === 'total' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tổng tổn thất (6.456p)
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('stop')}
              className={`rounded-lg px-3 py-1.5 transition ${
                metricMode === 'stop' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Dừng ≥5p [A] (4.060p)
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('slow')}
              className={`rounded-lg px-3 py-1.5 transition ${
                metricMode === 'slow' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Chạy chậm &lt;5p [P] (2.396p)
            </button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/40 p-4 lg:col-span-7">
            <div className="w-full overflow-x-auto">
              <svg viewBox="0 0 560 310" className="w-full min-w-[460px] select-none">
                {yTicks.map((tick) => {
                  const yPos = 245 - (tick / yMax) * 195
                  return (
                    <g key={tick}>
                      <line x1="58" y1={yPos} x2="495" y2={yPos} stroke="#e2e8f0" strokeDasharray="3 3" />
                      <text x="50" y={yPos + 4} textAnchor="end" className="fill-slate-500 font-mono text-[10px]">
                        {tick.toLocaleString('vi-VN')}
                      </text>
                    </g>
                  )
                })}

                {[0, 20, 40, 60, 80, 100].map((pct) => {
                  const yPos = 245 - (pct / 100) * 195
                  return (
                    <text key={pct} x="503" y={yPos + 4} textAnchor="start" className="fill-slate-500 font-mono text-[10px]">
                      {pct}%
                    </text>
                  )
                })}

                <line
                  x1="58"
                  y1={245 - 0.8 * 195}
                  x2="495"
                  y2={245 - 0.8 * 195}
                  stroke="#ef4444"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
                <text x="490" y={245 - 0.8 * 195 - 4} textAnchor="end" className="fill-red-600 font-mono text-[9px] font-bold">
                  Ngưỡng 80%
                </text>

                <text x="16" y="148" transform="rotate(-90 16 148)" textAnchor="middle" className="fill-slate-600 text-[10px] font-bold">
                  Phút tổn thất
                </text>
                <text x="544" y="148" transform="rotate(90 544 148)" textAnchor="middle" className="fill-slate-600 text-[10px] font-bold">
                  Tích lũy (%)
                </text>

                <line x1="58" y1="50" x2="58" y2="245" stroke="#64748b" strokeWidth="1.2" />
                <line x1="495" y1="50" x2="495" y2="245" stroke="#64748b" strokeWidth="1.2" />
                <line x1="58" y1="245" x2="495" y2="245" stroke="#64748b" strokeWidth="1.2" />

                {paretoItems.map((item, idx) => {
                  const slotW = 437 / paretoItems.length
                  const barW = 56
                  const cx = 58 + slotW * idx + slotW / 2
                  const bx = cx - barW / 2
                  const totalH = (item.value / yMax) * 195
                  const by = 245 - totalH
                  const stopH = (item.stopMin / yMax) * 195
                  const slowH = (item.slowMin / yMax) * 195
                  const isSelected = selectedStation === item.id
                  const isTopVital = idx < 2

                  return (
                    <g key={item.id} onClick={() => setSelectedStation(item.id)} className="cursor-pointer">
                      {metricMode === 'total' ? (
                        <>
                          <rect x={bx} y={245 - stopH} width={barW} height={stopH} fill={isTopVital ? '#1e293b' : '#94a3b8'} rx="2" />
                          <rect x={bx} y={245 - stopH - slowH} width={barW} height={slowH} fill={isTopVital ? '#f59e0b' : '#cbd5e1'} rx="2" />
                        </>
                      ) : (
                        <rect x={bx} y={by} width={barW} height={totalH} fill={isTopVital ? '#1e293b' : '#94a3b8'} rx="3" />
                      )}

                      {isSelected && (
                        <rect x={bx - 3} y={by - 3} width={barW + 6} height={totalH + 6} fill="none" stroke="#0d9488" strokeWidth="2.2" rx="5" />
                      )}

                      <text x={cx} y={by - 7} textAnchor="middle" className="fill-slate-900 font-mono text-[11px] font-extrabold">
                        {item.value.toLocaleString('vi-VN')}
                      </text>
                      <text x={cx} y="263" textAnchor="middle" className={`text-[11px] font-bold ${isSelected ? 'fill-teal-700' : 'fill-slate-800'}`}>
                        {item.code}
                      </text>
                      <text x={cx} y="277" textAnchor="middle" className="fill-slate-500 text-[10px]">
                        {item.name}
                      </text>
                    </g>
                  )
                })}

                <polyline
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="2"
                  points={paretoItems
                    .map((item, idx) => {
                      const slotW = 437 / paretoItems.length
                      const cx = 58 + slotW * idx + slotW / 2
                      const cy = 245 - (item.cumShare / 100) * 195
                      return `${cx},${cy}`
                    })
                    .join(' ')}
                />

                {paretoItems.map((item, idx) => {
                  const slotW = 437 / paretoItems.length
                  const cx = 58 + slotW * idx + slotW / 2
                  const cy = 245 - (item.cumShare / 100) * 195
                  return (
                    <g key={`pt-${item.id}`} onClick={() => setSelectedStation(item.id)} className="cursor-pointer">
                      <circle cx={cx} cy={cy} r="4.5" fill="#0f172a" stroke="#ffffff" strokeWidth="1.5" />
                      <text x={cx} y={cy - 9} textAnchor="middle" className="fill-indigo-700 font-mono text-[10px] font-extrabold">
                        {item.cumShare.toFixed(0)}%
                      </text>
                    </g>
                  )
                })}
              </svg>
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 text-[11px] text-slate-600">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-slate-800" /> Dừng ≥5p
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" /> Chạy chậm &lt;5p
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-3 bg-slate-900" /> Tích lũy (%)
                </span>
              </div>
              <span className="font-bold text-teal-700">ST-03 + ST-02 = 60,6% tổng tổn thất</span>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-900 p-5 text-white lg:col-span-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-teal-500/20 px-2.5 py-1 text-[11px] font-extrabold text-teal-300">
                  <Layers size={13} /> TRẠM {activeStation.code} · {activeStation.name.toUpperCase()}
                </span>
                <span className="font-mono text-xs font-bold text-amber-300">
                  Rework: {activeStation.rework} · Scrap: {activeStation.scrap}
                </span>
              </div>

              <div className="text-sm font-bold text-white">{activeStation.rootCauseSummary}</div>

              <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-800/90 p-2.5 text-center">
                <div>
                  <div className="text-[10px] uppercase text-slate-400">Dừng ≥5p</div>
                  <div className="mt-0.5 font-mono text-sm font-extrabold text-rose-400">
                    {activeStation.stopMin.toLocaleString('vi-VN')}p
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400">Chạy chậm</div>
                  <div className="mt-0.5 font-mono text-sm font-extrabold text-amber-300">
                    {activeStation.slowMin.toLocaleString('vi-VN')}p
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400">Tổng mất</div>
                  <div className="mt-0.5 font-mono text-sm font-extrabold text-white">
                    {activeStation.totalMin.toLocaleString('vi-VN')}p
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] font-extrabold uppercase tracking-wide text-slate-400">
                  Dữ kiện hiện trường đã ghi nhận:
                </div>
                <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-200">
                  {activeStation.keyEvidence.map((ev, idx) => (
                    <li key={idx}>{ev}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-4 border-t border-slate-800 pt-3">
              <Link
                to="/projects"
                className="inline-flex items-center gap-1.5 text-xs font-extrabold text-teal-300 hover:text-teal-200"
              >
                Mở bảng tính chi tiết phòng ban để phân tích sâu <ArrowRight size={13} />
              </Link>
            </div>
          </div>
        </div>
      </section>
      {/* ==================================================================== */}
      {/* CÂY TRA CỨU CẤU TRÚC DỮ LIỆU 6 PHÒNG BAN & TỔNG QUAN (DƯỚI CÙNG)     */}
      {/* ==================================================================== */}
      <DataStructureExplorer />
    </div>
  )
}

export function Placeholder({ title }: { title: string }) {
  return (
    <div className="mx-auto max-w-3xl p-6">
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-8 text-center">
        <h1 className="text-xl font-bold text-slate-900">{title}</h1>
        <p className="text-sm text-slate-600">
          Phân hệ này đang được đồng bộ giao diện với cơ sở dữ liệu và sẽ mở khóa trong bản cập nhật kế tiếp.
        </p>
        <Link
          to="/"
          className="mt-2 inline-block rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
        >
          ← Quay về Tổng quan
        </Link>
      </div>
    </div>
  )
}

export function NotFoundPage() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center p-6 text-center">
      <div className="max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="text-5xl font-black text-slate-900">404</div>
        <h1 className="text-lg font-bold text-slate-800">Không tìm thấy trang yêu cầu</h1>
        <p className="text-sm text-slate-500">
          Đường dẫn bạn vừa truy cập không tồn tại hoặc đã được di chuyển trong hệ thống Aurora OS.
        </p>
        <Link
          to="/"
          className="inline-block rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800"
        >
          Quay về Trang Tổng quan
        </Link>
      </div>
    </div>
  )
}
const DATA_TREE_NODES = [
  {
    id: 'overview',
    code: '00 · TÀI LIỆU TỔNG QUAN DỰ ÁN',
    sheetId: '00_TongQuan_DuAn',
    badgeBg: 'bg-amber-400 text-slate-950',
    tables: [
      {
        id: 't1a',
        name: 'Bảng 1A: Bối cảnh mở rộng Line 3 & 3 Mốc cổng',
        columns: ['Mốc cổng', 'Thời điểm', 'Mục tiêu đầu ra bắt buộc', 'Tiêu chí nghiệm thu', 'Phòng chủ trì'],
        sampleRow: ['Cổng M01', 'Phút 55', 'Chốt Root Cause OEE & Khoanh vùng ST-03/ST-02', 'Đối khớp số liệu 6 phòng', 'Toàn bộ 6 phòng'],
        summary: 'Mở rộng công suất Line 3 từ 10.000 lên 40.000 SP/tháng; kiểm soát qua 3 cổng M01 (55p), M02 (110p), M03 (137p).',
      },
      {
        id: 't1b',
        name: 'Bảng 1B: Thông số chuẩn vận hành & Trần ngân sách',
        columns: ['Tham số gốc', 'Giá trị chuẩn', 'Đơn vị', 'Ràng buộc hệ thống', 'Nguồn đối chiếu'],
        sampleRow: ['Thời gian kế hoạch 26 ca', '12.480', 'Phút', '480p/ca × 26 ca (5 tuần W1–W5)', 'SX_HieuSuat'],
        summary: '26 ca = 12.480p kế hoạch; nhịp chuẩn 50 SP/30p; định biên 32 CN/ca; trần Pool ngân sách 1.710 triệu đồng.',
      },
    ],
    crossLinks: 'SX & KT (Cấp mốc chuẩn 12.480p & 50 SP/30p) · TC & HR (Khóa trần Pool 1.710tr & định biên 32 CN/ca)',
  },
  {
    id: 'sx',
    code: '01 · SẢN XUẤT (SX)',
    sheetId: 'SX_HieuSuat',
    badgeBg: 'bg-blue-100 text-blue-900',
    tables: [
      {
        id: 't2a',
        name: 'Bảng 2A: Phân bổ tổn thất thời gian 4 trạm (ST-01..04)',
        columns: ['Trạm', 'Công đoạn', 'Nhịp chuẩn', 'Nhịp thực tế', 'Dừng >=5p [A]', 'Chạy chậm <5p [P]', 'Tổng tổn thất', 'Tỷ trọng %'],
        sampleRow: ['ST-03', 'Kiểm tra & Siết lực', '50 SP/30p', '36–46 SP/30p', '1.580p', '765p', '2.345p', '36,3%'],
        summary: 'ST-03 mất 2.345p (36,3%), ST-02 mất 1.566p (24,3%). Tổng dừng >=5p là 4.060p, chạy chậm là 2.396p.',
      },
      {
        id: 't2b',
        name: 'Bảng 2B: Đối soát dừng máy & mô hình OEE Line 3',
        columns: ['Chỉ số OEE', 'Công thức tính', 'Giá trị hiện tại', 'Mục tiêu +30%', 'Khoảng cách', 'Trạm kéo giảm chính'],
        sampleRow: ['Availability [A]', '(12.480 - 4.060) / 12.480', '67,47%', '85,00%', '-17,53%', 'ST-03 (1.580p) & ST-02 (940p)'],
        summary: 'OEE thực tế Line 3 bị kéo tụt bởi 4.060p dừng lớn [A] và 2.396p suy giảm tốc độ [P].',
      },
    ],
    crossLinks: 'Kỹ thuật (Hỏi nguyên nhân cảm biến ST-03 trôi chuẩn) · QC (Đối soát Rework & đổi mã C2)',
  },
  {
    id: 'kt',
    code: '02 · KỸ THUẬT / R&D (KT)',
    sheetId: 'KT_ThietBi',
    badgeBg: 'bg-indigo-100 text-indigo-900',
    tables: [
      {
        id: 't3a',
        name: 'Bảng 3A: Phân tích nguyên nhân gốc sự cố 26 ca',
        columns: ['Trạm', 'Cụm thiết bị', 'Mã sự cố', 'Số lần (26 ca)', 'Tổng phút dừng', 'MTTR TB', 'Ghi chú kỹ thuật'],
        sampleRow: ['ST-03', 'Cảm biến lực & Tầm nhìn', 'T1 - Trôi chuẩn', '18 lần', '1.010p', '56,1p/lần', 'Tăng vọt từ W3, gây báo lỗi giả'],
        summary: 'Cảm biến ST-03 trôi chuẩn T1 lặp lại 18 lần = 1.010p (MTTR 56,1p), chiếm tỷ trọng dừng kỹ thuật lớn nhất.',
      },
      {
        id: 't3b',
        name: 'Bảng 3B: Nhật ký hiệu chuẩn & vật tư thay thế',
        columns: ['Mã thiết bị', 'Hạng mục kiểm tra', 'Hạn hiệu chuẩn', 'Tình trạng thực tế', 'Mốc phát hiện', 'Đề xuất xử lý'],
        sampleRow: ['SNS-ST03-T1', 'Hiệu chuẩn đầu đo lực', '07/08/2026', 'Quá hạn hiệu chuẩn', 'Tuần W3 / D22', 'Thay cảm biến + khóa Interlock'],
        summary: 'Cảm biến ST-03 quá hạn hiệu chuẩn từ 07/08; gãy chốt cửa bảo vệ ngày D22 tạo khe hở 35mm.',
      },
    ],
    crossLinks: 'Tài chính (Gửi dự toán thay cảm biến & chốt cửa Interlock) · EHS (Khắc phục khe hở 35mm & khe kẹp 25mm)',
  },
  {
    id: 'qc',
    code: '03 · CHẤT LƯỢNG (QC)',
    sheetId: 'QC_ChatLuong',
    badgeBg: 'bg-purple-100 text-purple-900',
    tables: [
      {
        id: 't5a',
        name: 'Bảng 5A: Thống kê Rework 470 SP, Scrap 56 SP & chờ mẫu',
        columns: ['Trạm', 'Công đoạn', 'Rework (SP)', 'Tỷ trọng RW', 'Scrap (SP)', 'Tỷ trọng SC', 'Dừng Q1/C2 (p)', 'Dạng lỗi chính'],
        sampleRow: ['ST-03', 'Kiểm tra & Siết lực', '230 SP', '48,9%', '25 SP', '44,6%', '310p', 'Sai mô-men siết & báo lỗi giả'],
        summary: 'ST-03 chiếm 48,9% Rework (230/470 SP) & 44,6% Scrap (25/56 SP). ST-02 mất 250p do lệch gioăng mã C2.',
      },
      {
        id: 't5b',
        name: 'Bảng 5B: Đối soát lô vật tư LOT-B & lệch gioăng mã C2',
        columns: ['Mốc thời gian', 'Mã lô / Mã hàng', 'Trạm ảnh hưởng', 'Biến động lỗi', 'Giả thuyết đối chiếu', 'Phòng cần xác minh'],
        sampleRow: ['Từ Tuần W3', 'Lô vật tư LOT-B', 'ST-03 & ST-02', 'Rework tăng gấp 2,6 lần', 'Trùng mốc cảm biến T1 quá hạn', 'Kỹ thuật (KT) & EHS'],
        summary: 'Lỗi tăng vọt từ Tuần W3 trùng thời điểm nhập LOT-B và cảm biến ST-03 trôi chuẩn; mã C2 lệch gioăng ở ST-02.',
      },
    ],
    crossLinks: 'Kỹ thuật (Tách bạch lỗi do cảm biến T1 hay lô LOT-B) · Tài chính (Chuyển số liệu 470 SP Rework & 56 SP Scrap)',
  },
  {
    id: 'ehs',
    code: '04 · AN TOÀN (EHS)',
    sheetId: 'EHS_AnToan',
    badgeBg: 'bg-emerald-100 text-emerald-900',
    tables: [
      {
        id: 't7a',
        name: 'Bảng 7A: Hồ sơ 6 vụ Near-Miss (NM-L3-01..06) & đo đạc',
        columns: ['Mã sự cố', 'Ngày/Ca', 'Trạm', 'Phân loại mối nguy', 'Thông số đo đạc', 'Tác động OEE', 'Hành động tức thời'],
        sampleRow: ['NM-L3-02', 'D10 / Ca 1', 'ST-02', 'Găng tay PPE không vừa', 'Găng size M thừa 12–18mm', 'Giảm tốc độ [P] 14%', 'Vướng đầu găng khi đặt gioăng C2'],
        summary: '6 vụ Near-Miss: găng tay M thừa 12–18mm ở ST-02; thò tay khe kẹp 25mm chưa ngắt khí nén (dừng 50p).',
      },
      {
        id: 't7b',
        name: 'Bảng 7B: Điều kiện nghiệm thu an toàn & quyền phủ quyết',
        columns: ['Mã điều kiện', 'Hạng mục bắt buộc', 'Tiêu chuẩn kỹ thuật', 'Trạm áp dụng', 'Trạng thái', 'Quyền hạn EHS'],
        sampleRow: ['EHS-GATE-01', 'Khóa liên động & che khe kẹp', 'Khe hở <= 6mm, ngắt khí tự động', 'ST-02 & ST-03', 'Bắt buộc trước chạy +30%', 'Phủ quyết vận hành nếu vi phạm'],
        summary: 'EHS giữ quyền phủ quyết nghiệm thu Line 3 nếu chưa xử lý khe kẹp 25mm, chốt cửa 35mm và PPE đúng cỡ.',
      },
    ],
    crossLinks: 'Nhân sự (Cấp phát găng tay ôm sát size S/XS & đào tạo LOTO) · Kỹ thuật (Nghiệm thu Interlock & van xả khí)',
  },
  {
    id: 'hr',
    code: '05 · NHÂN SỰ (HR)',
    sheetId: 'HR_NhanSu',
    badgeBg: 'bg-amber-100 text-amber-900',
    tables: [
      {
        id: 't4a',
        name: 'Bảng 4A: Định biên 32 CN/ca & năng lực đứng máy độc lập',
        columns: ['Phạm vi / Ca', 'Trạm phụ trách', 'Định biên chuẩn', 'CN độc lập thực tế', 'Chênh lệch thiếu', 'Tổn thất H1 phát sinh'],
        sampleRow: ['Ca 1 (Line 3)', 'Trạm ST-04 & dự phòng', '30 CN trực tiếp', '16–19 CN độc lập', 'Thiếu 11–14 CN đa trạm', 'Dừng H1 tại ST-04 mất 280p'],
        summary: 'Định biên 32 CN/ca (30 trực tiếp), nhưng Ca 1 chỉ có 16–19 CN đứng máy độc lập -> dừng H1 tại ST-04 mất 280p.',
      },
      {
        id: 't4b',
        name: 'Bảng 4B: Dự báo thiếu hụt nhân sự & đào tạo đến Ngày 56',
        columns: ['Mốc thời gian', 'Kịch bản sản lượng', 'Nhu cầu nhân sự', 'Nguồn cung hiện có', 'Rủi ro thiếu hụt', 'Giải pháp & Chi phí'],
        sampleRow: ['Mốc Ngày 56', 'Mở rộng +30% (Ca 1 + Ca 2)', '64 CN (2 ca × 32 CN)', '48 CN đạt chuẩn', 'Thiếu 16 CN đứng trạm ST-03/04', 'Đào tạo chéo 3 tuần + tuyển bổ sung'],
        summary: 'Nếu không khởi động đào tạo chéo ngay từ W1, đến Ngày 56 sẽ thiếu hụt nghiêm trọng nhân sự đứng máy độc lập.',
      },
    ],
    crossLinks: 'Sản xuất & QC (Khảo sát nhu cầu đứng máy Ca 2) · Tài chính (Gửi dự toán tuyển dụng & đào tạo đa trạm)',
  },
  {
    id: 'tc',
    code: '06 · TÀI CHÍNH (TC)',
    sheetId: 'TC_ChiPhi',
    badgeBg: 'bg-rose-100 text-rose-900',
    tables: [
      {
        id: 't6a',
        name: 'Bảng 6A: Chi phí tổn thất thực tế 26 ca (W1 → W5)',
        columns: ['Nhóm tổn thất', 'Hạng mục chi tiết', 'Đơn giá chuẩn', 'Khối lượng 26 ca', 'Giá trị (Triệu đ)', 'Xu hướng biến động'],
        sampleRow: ['Chi phí Rework', 'Sửa hàng lỗi toàn Line 3', '0,12 tr/SP', '470 SP (ST-03: 230 SP)', '56,40 triệu', 'Tăng từ 6,0tr (W1) lên 16,08tr (W5)'],
        summary: 'Riêng Rework tốn 56,4tr (0,12tr/SP), tăng vọt từ 6,0tr ở W1 lên 16,08tr ở W5; cộng thêm chi phí Scrap & dừng máy.',
      },
      {
        id: 't6b',
        name: 'Bảng 6B: Cơ cấu phân bổ & trần Pool ngân sách 1.710 triệu',
        columns: ['Gói ngân sách', 'Hạng mục được phép chi', 'Trần phân bổ', 'Đã cam kết', 'Khả dụng còn lại', 'Điều kiện giải ngân'],
        sampleRow: ['Tổng Pool Line 3', 'CAPEX thiết bị + EHS + Đào tạo HR', '1.710,0 triệu', '0,0 triệu (Chờ duyệt)', '1.710,0 triệu', 'Không vượt trần & đạt OEE +30%'],
        summary: 'Kiểm soát tổng mức đầu tư cải tiến của KT, EHS, HR nằm gọn trong trần Pool 1.710 triệu đồng.',
      },
    ],
    crossLinks: 'KT · EHS · HR (Thẩm định báo giá giải pháp) · Tổng Quan (Khóa cân đối không vượt trần 1.710 triệu)',
  },
]

function DataStructureExplorer() {
  const [searchTerm, setSearchTerm] = useState('')
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    overview: true,
    sx: true,
    kt: false,
    qc: false,
    ehs: false,
    hr: false,
    tc: false,
  })
  const [selectedRef, setSelectedRef] = useState({
    node: DATA_TREE_NODES[1],
    table: DATA_TREE_NODES[1].tables[0],
  })

  const filteredTree = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return DATA_TREE_NODES.map((node) => {
      const matchedTables = node.tables.filter((tbl) => {
        if (!q) return true
        return (
          node.code.toLowerCase().includes(q) ||
          node.sheetId.toLowerCase().includes(q) ||
          tbl.name.toLowerCase().includes(q) ||
          tbl.summary.toLowerCase().includes(q) ||
          tbl.columns.some((c) => c.toLowerCase().includes(q)) ||
          tbl.sampleRow.some((v) => String(v).toLowerCase().includes(q))
        )
      })
      return { ...node, matchedTables }
    }).filter((n) => n.matchedTables.length > 0)
  }, [searchTerm])

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="border-b border-slate-200 bg-slate-900 px-5 py-4 text-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Database size={18} className="text-amber-400" />
            <div>
              <h2 className="text-base font-extrabold tracking-tight">
                Tra Cứu Cấu Trúc Dữ Liệu 6 Phòng Ban &amp; Tổng Quan
              </h2>
              <p className="text-[11px] text-slate-400">
                Gõ tên chỉ số, trạm, sự cố hoặc cột dữ liệu để biết chính xác nằm ở bảng nào của phòng nào
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => {
                const next: Record<string, boolean> = {}
                DATA_TREE_NODES.forEach((n) => (next[n.id] = true))
                setExpanded(next)
              }}
              className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 font-semibold text-slate-300 hover:bg-slate-700 hover:text-white"
            >
              Mở hết
            </button>
            <button
              type="button"
              onClick={() => setExpanded({})}
              className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 font-semibold text-slate-300 hover:bg-slate-700 hover:text-white"
            >
              Thu gọn
            </button>
          </div>
        </div>

        <div className="relative mt-3">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm dữ liệu... (VD: cảm biến, LOT-B, găng tay, 1.710, Ngày 56, Rework, MTTR...)"
            className="w-full rounded-xl border border-slate-700 bg-slate-800/90 py-2.5 pl-9 pr-16 text-xs font-medium text-white placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded bg-slate-700 px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:bg-slate-600"
            >
              Xóa
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className="max-h-[440px] overflow-y-auto border-b border-slate-200 bg-slate-50/70 p-3 lg:col-span-5 lg:border-b-0 lg:border-r">
          {filteredTree.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
              Không tìm thấy bảng nào khớp từ khóa <strong>“{searchTerm}”</strong>.
            </div>
          ) : (
            <div className="space-y-1">
              {filteredTree.map((node) => {
                const isOpen = searchTerm.trim() !== '' || Boolean(expanded[node.id])
                return (
                  <div key={node.id}>
                    <button
                      type="button"
                      onClick={() => setExpanded((prev) => ({ ...prev, [node.id]: !prev[node.id] }))}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-extrabold text-slate-800 hover:bg-slate-200/60"
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <ChevronRight
                          size={14}
                          className={`shrink-0 text-slate-400 transition-transform ${isOpen ? 'rotate-90' : ''}`}
                        />
                        <span className="truncate">{node.code}</span>
                      </span>
                      <span className="ml-2 shrink-0 rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                        {node.matchedTables.length}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="ml-4 mt-0.5 space-y-0.5 border-l border-slate-300 pl-2.5">
                        {node.matchedTables.map((tbl) => {
                          const isSelected = selectedRef.table.id === tbl.id
                          return (
                            <button
                              key={tbl.id}
                              type="button"
                              onClick={() => setSelectedRef({ node, table: tbl })}
                              className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                                isSelected
                                  ? 'bg-slate-900 font-bold text-white shadow-2xs'
                                  : 'font-medium text-slate-700 hover:bg-white hover:text-slate-900'
                              }`}
                            >
                              <Table2
                                size={13}
                                className={`shrink-0 ${isSelected ? 'text-amber-400' : 'text-slate-400'}`}
                              />
                              <span className="truncate">{tbl.name}</span>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between p-5 lg:col-span-7">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
                  <span className={`rounded px-2 py-0.5 text-[10px] font-black ${selectedRef.node.badgeBg}`}>
                    {selectedRef.node.code}
                  </span>
                  <span>/</span>
                  <span className="font-mono text-slate-700">{selectedRef.node.sheetId}</span>
                </div>
                <h3 className="mt-1.5 text-base font-extrabold text-slate-900">{selectedRef.table.name}</h3>
              </div>

              <Link
                to="/board"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-800"
              >
                <FileSpreadsheet size={14} /> Mở Bảng Tính ({selectedRef.node.sheetId})
              </Link>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700">
              <span className="font-extrabold text-slate-900">Nội dung dữ liệu: </span>
              {selectedRef.table.summary}
            </div>

            <div>
              <div className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                Các trường thông tin (Cột) có trong bảng ({selectedRef.table.columns.length} cột)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {selectedRef.table.columns.map((col, idx) => (
                  <span
                    key={col}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 shadow-2xs"
                  >
                    <span className="font-mono text-[10px] font-bold text-slate-400">
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span>{col}</span>
                  </span>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                Ví dụ 1 dòng số liệu thực tế
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      {selectedRef.table.columns.map((c) => (
                        <th key={c} className="whitespace-nowrap px-3 py-2 font-bold">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="bg-white">
                    <tr>
                      {selectedRef.table.sampleRow.map((val, i) => (
                        <td key={i} className="whitespace-nowrap border-t border-slate-100 px-3 py-2 font-semibold text-slate-900">
                          {val}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 py-2.5 text-xs text-sky-950">
            <span className="font-extrabold">🔗 Cần đối chiếu chéo với: </span>
            {selectedRef.node.crossLinks}
          </div>
        </div>
      </div>
    </section>
  )
}