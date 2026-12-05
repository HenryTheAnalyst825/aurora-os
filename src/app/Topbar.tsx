import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, CheckCheck, ClipboardList, LogOut, Mail, Menu, MessageSquare } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../features/auth/AuthProvider'

type NotiItem = {
  id: string
  kind: 'task' | 'mail' | 'chat'
  title: string
  subtitle: string
  time: string
  route: string
  unread: boolean
}

const OUTLOOK_PREFIX = '__OUTLOOK_JSON__:'
const REPLY_PREFIX = '__OUTLOOK_REPLY__:'
const CHAT_PACKET_PREFIX = '__CHAT_PKT__:'

export function Topbar({ onMenu }: { onMenu?: () => void }) {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()

  const myId = profile?.id ?? ''
  const myName = profile?.full_name ?? ''
  const myDept = profile?.departments?.name ?? ''

  const [notiOpen, setNotiOpen] = useState(false)
  const [notis, setNotis] = useState<NotiItem[]>([])
  const [seenIds, setSeenIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('aurora_seen_notis') || '[]')
    } catch {
      return []
    }
  })

  const dropdownRef = useRef<HTMLDivElement | null>(null)

  // Đóng dropdown khi bấm ra ngoài
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setNotiOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Tải thông báo từ Tasks + Outlook Mail + Teams Chat/DM
  useEffect(() => {
    if (!myId) return
    void fetchUnifiedNotifications()

    const channel = supabase
      .channel(`topbar-noti-${myId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'tasks' }, () => {
        void fetchUnifiedNotifications()
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => {
        void fetchUnifiedNotifications()
      })
      .subscribe()

    const timer = setInterval(() => {
      void fetchUnifiedNotifications()
    }, 15000)

    return () => {
      clearInterval(timer)
      void supabase.removeChannel(channel)
    }
  }, [myId, myDept, myName, seenIds])

  async function fetchUnifiedNotifications() {
    const collected: NotiItem[] = []

    // 1. Kiểm tra đầu việc được giao cho mình (chưa hoàn thành)
    const { data: taskRows } = await supabase
      .from('tasks')
      .select('id, title, status, created_at')
      .eq('assignee_id', myId)
      .neq('status', 'done')
      .order('created_at', { ascending: false })
      .limit(10)

    if (taskRows) {
      for (const t of taskRows as Record<string, unknown>[]) {
        const nid = `task_${t.id}`
        collected.push({
          id: nid,
          kind: 'task',
          title: 'Bạn được giao việc mới',
          subtitle: String(t.title ?? 'Đầu việc mới'),
          time: formatTime(t.created_at),
          route: '/board',
          unread: !seenIds.includes(nid),
        })
      }
    }

    // 2. Kiểm tra Email Outlook, Lịch họp, Reply có nhắc tên & DM 1-1 mới
    const { data: msgRows } = await supabase
      .from('messages')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(60)

    if (msgRows) {
      const firstName = myName.trim().split(' ').pop()?.toLowerCase() || ''

      for (const row of msgRows as Record<string, unknown>[]) {
        const raw = String(row.body ?? row.content ?? '')
        const senderId = String(row.user_id ?? row.sender_id ?? '')
        if (senderId === myId) continue // Bỏ qua tin do chính mình gửi

        // A. Outlook Mail / Lịch họp gửi tới phòng ban của mình hoặc ALL
        if (raw.startsWith(OUTLOOK_PREFIX)) {
          try {
            const mail = JSON.parse(raw.slice(OUTLOOK_PREFIX.length)) as {
              subject: string
              fromName: string
              toLabel: string
              ccLabel: string
              kind: 'mail' | 'meeting'
            }
            const targetStr = `${mail.toLabel} ${mail.ccLabel}`.toLowerCase()
            const isForMe =
              targetStr.includes('all') ||
              (myDept && targetStr.includes(myDept.toLowerCase())) ||
              (myName && targetStr.includes(myName.toLowerCase()))

            if (isForMe) {
              const nid = `mail_${row.id}`
              collected.push({
                id: nid,
                kind: 'mail',
                title: mail.kind === 'meeting' ? `📅 Lời mời họp từ ${mail.fromName}` : `✉️ Email mới từ ${mail.fromName}`,
                subtitle: mail.subject,
                time: formatTime(row.created_at),
                route: '/chat',
                unread: !seenIds.includes(nid),
              })
            }
          } catch {}
          continue
        }

        // B. Reply Outlook có nhắc @Tên hoặc @All
        if (raw.startsWith(REPLY_PREFIX)) {
          try {
            const rep = JSON.parse(raw.slice(REPLY_PREFIX.length)) as {
              sender: string
              text: string
            }
            const lower = rep.text.toLowerCase()
            if (lower.includes('@all') || (firstName && lower.includes(`@${firstName}`))) {
              const nid = `rep_${row.id}`
              collected.push({
                id: nid,
                kind: 'mail',
                title: `↩️ ${rep.sender} đã phản hồi Email`,
                subtitle: rep.text,
                time: formatTime(row.created_at),
                route: '/chat',
                unread: !seenIds.includes(nid),
              })
            }
          } catch {}
          continue
        }

        // C. Tin nhắn DM 1-1 gửi riêng cho mình hoặc @nhắc tên trong kênh Teams
        if (raw.startsWith(CHAT_PACKET_PREFIX)) {
          try {
            const pkt = JSON.parse(raw.slice(CHAT_PACKET_PREFIX.length)) as {
              roomSlug: string
              senderName: string
              text: string
            }
            const isDmToMe = pkt.roomSlug.startsWith('dm_') && pkt.roomSlug.includes(myId)
            const isMentionMe = firstName && pkt.text.toLowerCase().includes(`@${firstName}`)

            if (isDmToMe || isMentionMe) {
              const nid = `chat_${row.id}`
              collected.push({
                id: nid,
                kind: 'chat',
                title: isDmToMe
                  ? `💬 Tin nhắn riêng từ ${pkt.senderName}`
                  : `🔔 ${pkt.senderName} nhắc đến bạn`,
                subtitle: pkt.text,
                time: formatTime(row.created_at),
                route: '/chat',
                unread: !seenIds.includes(nid),
              })
            }
          } catch {}
        }
      }
    }

    setNotis(collected.slice(0, 15))
  }

  function markAllAsRead() {
    const allIds = Array.from(new Set([...seenIds, ...notis.map((n) => n.id)]))
    setSeenIds(allIds)
    localStorage.setItem('aurora_seen_notis', JSON.stringify(allIds))
    setNotis((prev) => prev.map((n) => ({ ...n, unread: false })))
  }

  function handleOpenNoti(item: NotiItem) {
    const nextSeen = Array.from(new Set([...seenIds, item.id]))
    setSeenIds(nextSeen)
    localStorage.setItem('aurora_seen_notis', JSON.stringify(nextSeen))
    setNotiOpen(false)
    navigate(item.route)
  }

  const unreadCount = notis.filter((n) => n.unread).length

  return (
    <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2 md:px-6">
      {/* Bên trái: Nút mở menu mobile + Thẻ định danh nhân sự & Tiến độ */}
      <div className="flex items-center gap-3">
        {onMenu && (
          <button
            type="button"
            onClick={onMenu}
            aria-label="Mở menu"
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
          >
            <Menu size={20} />
          </button>
        )}

        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
            {(myName || 'NV').slice(0, 2).toUpperCase()}
          </div>
          <div className="leading-tight">
            <div className="text-xs font-bold text-slate-900">{myName || 'Thành viên'}</div>
            <div className="text-[10px] text-slate-500">
              {profile?.role === 'admin' ? 'Quản trị viên' : 'Nhân sự vận hành'}
            </div>
          </div>
        </div>

        {myDept && (
          <span className="hidden rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 sm:inline-block">
            {myDept}
          </span>
        )}
      </div>

      {/* Bên phải: Chuông thông báo + Hồ sơ + Credits + Đăng xuất */}
      <div className="flex items-center gap-3">
        {/* CHUÔNG THÔNG BÁO HỢP NHẤT */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setNotiOpen((v) => !v)}
            aria-label="Thông báo"
            className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 transition hover:bg-slate-100"
          >
            <Bell size={17} />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white shadow-2xs">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {notiOpen && (
            <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-96">
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-4 py-2.5">
                <div className="text-xs font-extrabold text-slate-900">
                  Thông báo ({unreadCount} chưa đọc)
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllAsRead}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 hover:underline"
                  >
                    <CheckCheck size={13} /> Đánh dấu đã đọc
                  </button>
                )}
              </div>

              <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                {notis.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    Hiện chưa có thông báo mới nào.
                  </div>
                ) : (
                  notis.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleOpenNoti(item)}
                      className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50 ${
                        item.unread ? 'bg-sky-50/60' : ''
                      }`}
                    >
                      <div
                        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                          item.kind === 'task'
                            ? 'bg-teal-100 text-teal-800'
                            : item.kind === 'mail'
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {item.kind === 'task' ? (
                          <ClipboardList size={14} />
                        ) : item.kind === 'mail' ? (
                          <Mail size={14} />
                        ) : (
                          <MessageSquare size={14} />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-bold text-slate-900">{item.title}</span>
                          <span className="shrink-0 text-[10px] text-slate-400">{item.time}</span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">{item.subtitle}</p>
                      </div>

                      {item.unread && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-rose-600" />}
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => navigate('/profile')}
          className="text-xs font-semibold text-slate-700 underline-offset-2 hover:underline"
        >
          Hồ sơ
        </button>

        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-900">
          {profile?.credits ?? 0} Credits
        </span>

        <button
          type="button"
          onClick={() => void signOut()}
          title="Đăng xuất"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <LogOut size={16} />
        </button>
      </div>
    </header>
  )
}

function formatTime(raw: unknown): string {
  if (!raw) return ''
  try {
    return new Date(String(raw)).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}