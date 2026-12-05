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