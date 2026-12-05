import { useEffect, useMemo, useState } from 'react'
import { Clock, EyeOff, Pause, Play, RotateCcw, SkipForward } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../features/auth/AuthProvider'

type TimerRow = {
  id: number
  status: 'running' | 'paused'
  accumulated_seconds: number
  started_at: string | null
  is_visible: boolean
}

type PhaseInfo = {
  index: number
  code: string
  title: string
  startSec: number
  endSec: number
  badgeClass: string
  barClass: string
}

const TOTAL_PROJECT_SEC = 150 * 60

const PHASES: PhaseInfo[] = [
  {
    index: 1,
    code: 'PHIÊN 01 · 20P',
    title: 'Define & Measure',
    startSec: 0,
    endSec: 20 * 60,
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
    barClass: 'bg-sky-400',
  },
  {
    index: 2,
    code: 'PHIÊN 02 · 40P',
    title: 'Analyze (Root Cause)',
    startSec: 20 * 60,
    endSec: 60 * 60,
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
    barClass: 'bg-amber-400',
  },
  {
    index: 3,
    code: 'PHIÊN 03 · 60P',
    title: 'Improve (Giải pháp & 4 Chốt)',
    startSec: 60 * 60,
    endSec: 120 * 60,
    badgeClass: 'bg-teal-500/20 text-teal-300 border-teal-400/40',
    barClass: 'bg-teal-400',
  },
  {
    index: 4,
    code: 'PHIÊN 04 · 30P',
    title: 'Pitching & Control',
    startSec: 120 * 60,
    endSec: 150 * 60,
    badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-400/40',
    barClass: 'bg-purple-400',
  },
]

function formatClock(totalSec: number): string {
  const clamped = Math.max(0, Math.min(TOTAL_PROJECT_SEC, Math.floor(totalSec)))
  const mins = Math.floor(clamped / 60)
  const secs = clamped % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export function ProjectTimerBar() {
  const { profile } = useAuth()
  const isAdmin = profile?.role === 'admin'

  const [timer, setTimer] = useState<TimerRow>({
    id: 1,
    status: 'paused',
    accumulated_seconds: 0,
    started_at: null,
    is_visible: false,
  })
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true

    supabase
      .from('project_timer')
      .select('id, status, accumulated_seconds, started_at, is_visible')
      .eq('id', 1)
      .single()
      .then(({ data }) => {
        if (active && data) setTimer(data as TimerRow)
      })

    const channel = supabase
      .channel('project_timer_sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'project_timer', filter: 'id=eq.1' },
        (payload) => {
          if (payload.new) setTimer(payload.new as TimerRow)
        }
      )
      .subscribe()

    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [])

  useEffect(() => {
    if (timer.status !== 'running') return
    const id = window.setInterval(() => setNowMs(Date.now()), 500)
    return () => window.clearInterval(id)
  }, [timer.status])

  const elapsedSec = useMemo(() => {
    if (timer.status === 'paused' || !timer.started_at) {
      return Math.min(TOTAL_PROJECT_SEC, timer.accumulated_seconds)
    }
    const delta = Math.max(0, (nowMs - new Date(timer.started_at).getTime()) / 1000)
    return Math.min(TOTAL_PROJECT_SEC, timer.accumulated_seconds + delta)
  }, [timer, nowMs])

  const isFinished = elapsedSec >= TOTAL_PROJECT_SEC

  const currentPhase = useMemo(() => {
    return (
      PHASES.find((p) => elapsedSec >= p.startSec && elapsedSec < p.endSec) ??
      PHASES[PHASES.length - 1]
    )
  }, [elapsedSec])

  const liveMilestoneHint = useMemo(() => {
    const m = Math.floor(elapsedSec / 60)
    if (isFinished) return 'HẾT GIỜ 150 PHÚT · KẾT THÚC DỰ ÁN'
    if (m < 10) return '10p đầu: Đọc hồ sơ & họp nội bộ phòng'
    if (m < 20) return '10p cuối Phiên 01: Trao đổi & chốt Bảng Liên Đới'
    if (m < 35) return '15p đầu Phiên 02: Vẽ Fishbone & 5 Why nội bộ'
    if (m < 60) return '25p họp liên phòng: Trình bày 1p/phòng, Monthly Talk & RAISE'
    if (m < 85) return '25p đầu Phiên 03: Brainstorm 7-Way & Ma trận Tác động – Nỗ lực'
    if (m < 120) return '35p họp liên phòng: Duyệt VETO & khóa Master Plan trước phút 120'
    return 'Phiên 04 (30p cuối): Chốt kịch bản, Training Demo & Pitching BOD'
  }, [elapsedSec, isFinished])

  // Nếu Admin chưa kích hoạt hiển thị thì ẩn hoàn toàn khỏi màn hình các phòng
  if (!isAdmin && !timer.is_visible) return null

  const phaseElapsedSec = Math.max(0, elapsedSec - currentPhase.startSec)
  const phaseRemainingSec = Math.max(0, currentPhase.endSec - elapsedSec)
  const totalPct = Math.min(100, (elapsedSec / TOTAL_PROJECT_SEC) * 100)

  async function syncPatch(patch: Partial<TimerRow>) {
    if (!isAdmin || busy) return
    setBusy(true)
    const nowIso = new Date().toISOString()
    const next: TimerRow = { ...timer, ...patch }
    setTimer(next)
    setNowMs(Date.now())
    await supabase
      .from('project_timer')
      .update({
        status: next.status,
        accumulated_seconds: next.accumulated_seconds,
        started_at: next.started_at,
        is_visible: next.is_visible,
        updated_at: nowIso,
      })
      .eq('id', 1)
    setBusy(false)
  }

  return (
    <div className="border-b border-slate-800 bg-slate-950 text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5">
            <Clock
              size={16}
              className={
                timer.status === 'running' && !isFinished
                  ? 'animate-pulse text-emerald-400'
                  : 'text-amber-400'
              }
            />
            <div>
              <div className="font-mono text-base font-black tracking-wider text-white">
                {formatClock(elapsedSec)}{' '}
                <span className="text-xs font-normal text-slate-400">/ 150:00</span>
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                {!timer.is_visible
                  ? 'Đang ẩn với các phòng (Chờ Admin bật)'
                  : isFinished
                    ? 'Đã kết thúc dự án'
                    : timer.status === 'running'
                      ? 'Đang chạy toàn nhà máy'
                      : 'Đang tạm dừng'}
              </div>
            </div>
          </div>

          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${currentPhase.badgeClass}`}
              >
                {currentPhase.code} · {currentPhase.title}
              </span>
              <span className="font-mono text-xs font-bold text-slate-200">
                Đã trôi phiên này: {formatClock(phaseElapsedSec)} · Còn lại:{' '}
                <span className="text-amber-300">{formatClock(phaseRemainingSec)}</span>
              </span>
            </div>
            <div className="text-[11px] font-medium text-slate-300">{liveMilestoneHint}</div>
          </div>
        </div>

        {/* Chỉ Admin mới thấy cụm nút Kích hoạt / Dừng / Ẩn */}
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-1.5">
            {timer.status === 'running' ? (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void syncPatch({
                    status: 'paused',
                    accumulated_seconds: Math.floor(elapsedSec),
                    started_at: null,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
              >
                <Pause size={13} /> Tạm dừng
              </button>
            ) : (
              <button
                type="button"
                disabled={busy || isFinished}
                onClick={() =>
                  void syncPatch({
                    status: 'running',
                    accumulated_seconds: Math.floor(elapsedSec),
                    started_at: new Date().toISOString(),
                    is_visible: true,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                <Play size={13} />
                {elapsedSec > 0 ? 'Tiếp tục' : 'Kích hoạt & Bắt đầu'}
              </button>
            )}

            <button
              type="button"
              disabled={busy || elapsedSec === 0}
              onClick={() =>
                void syncPatch({
                  status: 'paused',
                  accumulated_seconds: 0,
                  started_at: null,
                })
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800 disabled:opacity-40"
              title="Đặt lại đồng hồ về 00:00"
            >
              <RotateCcw size={12} /> 00:00
            </button>

            {timer.is_visible && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void syncPatch({
                    status: 'paused',
                    accumulated_seconds: Math.floor(elapsedSec),
                    started_at: null,
                    is_visible: false,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/60 px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-900/60"
                title="Dừng và ẩn đồng hồ khỏi màn hình các phòng"
              >
                <EyeOff size={12} /> Ẩn khỏi các phòng
              </button>
            )}

            <div className="hidden items-center gap-1 border-l border-slate-800 pl-2 sm:flex">
              <SkipForward size={12} className="text-slate-500" />
              {PHASES.map((p) => (
                <button
                  key={p.index}
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void syncPatch({
                      accumulated_seconds: p.startSec,
                      started_at: timer.status === 'running' ? new Date().toISOString() : null,
                    })
                  }
                  className={`rounded px-2 py-1 text-[10px] font-bold transition ${
                    currentPhase.index === p.index
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                  }`}
                  title={`Chuyển tới ${p.code}: ${p.title}`}
                >
                  P{p.index}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="relative h-1.5 w-full bg-slate-800">
        <div
          className={`h-full transition-all duration-500 ${currentPhase.barClass}`}
          style={{ width: `${totalPct}%` }}
        />
        <span className="absolute top-0 h-full w-0.5 bg-slate-950/90" style={{ left: '13.33%' }} />
        <span className="absolute top-0 h-full w-0.5 bg-slate-950/90" style={{ left: '40%' }} />
        <span className="absolute top-0 h-full w-0.5 bg-slate-950/90" style={{ left: '80%' }} />
      </div>
    </div>
  )
}