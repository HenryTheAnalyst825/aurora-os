import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Calendar,
  Check,
  ChevronDown,
  FileText,
  Hash,
  Inbox,
  Mail,
  MessageSquare,
  Paperclip,
  Plus,
  Reply,
  Search,
  Send,
  User,
  Video,
  X,
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/AuthProvider'

type ChannelItem = {
  id: string
  dbId?: string
  name: string
  type?: 'general' | 'department' | 'project' | 'dm'
}

type MemberUser = {
  id: string
  full_name: string
  employee_code?: string
  role?: string
  departments?: { name: string } | null
}

type ChatMessage = {
  id: string
  channel_id: string
  sender_id: string
  sender_name: string
  content: string
  file_url?: string | null
  file_path?: string | null
  file_name?: string | null
  created_at: string
}

type OutlookEmail = {
  id: string
  kind: 'mail' | 'meeting'
  tag: string
  subject: string
  fromId: string
  fromName: string
  fromDept: string
  toLabel: string
  ccLabel: string
  body: string
  attachmentName?: string
  attachmentPath?: string
  attachmentUrl?: string
  meetingGate?: string
  meetingTime?: string
  meetingRoom?: string
  meetingStatus?: 'pending' | 'accepted' | 'declined'
  createdAt: string
  replies: { sender: string; time: string; text: string }[]
}

const DEFAULT_CHANNELS: ChannelItem[] = [
  { id: 'general-factory', name: 'general-factory', type: 'general' },
  { id: 'phong-san-xuat', name: 'phong-san-xuat', type: 'department' },
  { id: 'phong-qc', name: 'phong-qc', type: 'department' },
  { id: 'phong-rd', name: 'phong-rd', type: 'department' },
  { id: 'phong-ehs', name: 'phong-ehs', type: 'department' },
  { id: 'phong-hr', name: 'phong-hr', type: 'department' },
  { id: 'phong-tai-chinh', name: 'phong-tai-chinh', type: 'department' },
  { id: 'du-an-line-3', name: 'Mở rộng dây chuyền +30% sản lượng', type: 'project' },
]

const DEPT_MAIL_OPTIONS = [
  'Phòng Sản xuất (SX)',
  'Phòng Kỹ thuật (KT)',
  'Phòng Chất lượng (QC)',
  'Phòng An toàn (EHS)',
  'Phòng Nhân sự (HR)',
  'Phòng Tài chính (TC)',
]

const ALL_DEPTS_LABEL = 'ALL (Toàn bộ 6 phòng ban)'
const OUTLOOK_PREFIX = '__OUTLOOK_JSON__:'
const REPLY_PREFIX = '__OUTLOOK_REPLY__:'
const CHAT_PACKET_PREFIX = '__CHAT_PKT__:'

// Upload thẳng 1 request vào bucket documents (tốc độ < 1s)
async function uploadAttachmentToStorage(
  folder: string,
  file: File
): Promise<{ path: string; url: string; error?: string }> {
  const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
  const path = `${folder}/${safeName}`
  const bucket = 'documents'

  const { error } = await supabase.storage.from(bucket).upload(path, file, { upsert: true })
  if (error) {
    return { path: '', url: '', error: `Lỗi tải tệp (${error.message}). Kiểm tra lại quyền bucket documents.` }
  }
  const { data: pub } = supabase.storage.from(bucket).getPublicUrl(path)
  return {
    path: `${bucket}:${path}`,
    url: pub?.publicUrl || '',
  }
}

// Mở hoặc tải file đính kèm từ path đã lưu (tạo signed URL mới mỗi lần bấm)
async function openStorageAttachment(storagePath?: string, fallbackUrl?: string, fileName?: string) {
  if (storagePath && storagePath.includes(':')) {
    const [bucket, ...rest] = storagePath.split(':')
    const cleanPath = rest.join(':')
    const { data } = await supabase.storage.from(bucket).createSignedUrl(cleanPath, 3600)
    if (data?.signedUrl) {
      window.open(data.signedUrl, '_blank', 'noopener')
      return
    }
  }
  if (fallbackUrl) {
    window.open(fallbackUrl, '_blank', 'noopener')
    return
  }
  alert(`Không tìm thấy đường dẫn tải tệp "${fileName || 'đính kèm'}". Vui lòng kiểm tra quyền bucket Storage.`)
}

export function ChatPage() {
  const { profile } = useAuth()
  const isAdmin = profile?.role === 'admin'
  const myId = profile?.id ?? 'guest'
  const myName = profile?.full_name ?? 'Thành viên'
  const myDept = profile?.departments?.name ?? 'Vận hành'

  const [commMode, setCommMode] = useState<'teams' | 'outlook'>('teams')

  // Teams Chat & DM state
  const [channels, setChannels] = useState<ChannelItem[]>(DEFAULT_CHANNELS)
  const [dbChannelsMap, setDbChannelsMap] = useState<Record<string, string>>({})
  const [generalBusId, setGeneralBusId] = useState<string>('general-factory')
  const [activeChannelId, setActiveChannelId] = useState<string>('general-factory')
  const [activeDmUser, setActiveDmUser] = useState<MemberUser | null>(null)
  const [recentDmUsers, setRecentDmUsers] = useState<MemberUser[]>([])
  const [members, setMembers] = useState<MemberUser[]>([])
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [msgText, setMsgText] = useState('')
  const [newChannelName, setNewChannelName] = useState('')
  const [uploadingChatFile, setUploadingChatFile] = useState(false)
  const chatFileRef = useRef<HTMLInputElement | null>(null)
  const bottomRef = useRef<HTMLDivElement | null>(null)

  // Outlook Mail & Calendar Meeting state
  const [mailFolder, setMailFolder] = useState<'inbox' | 'sent' | 'meetings'>('inbox')
  const [emails, setEmails] = useState<OutlookEmail[]>([])
  const [selectedEmailId, setSelectedEmailId] = useState<string | null>(null)
  const [mailSearch, setMailSearch] = useState('')
  const [replyText, setReplyText] = useState('')

  // Modal Soạn Email / Đặt Lịch Họp Outlook
  const [composeOpen, setComposeOpen] = useState(false)
  const [composeKind, setComposeKind] = useState<'mail' | 'meeting'>('mail')
  const [mailTo, setMailTo] = useState('Phòng Kỹ thuật (KT)')
  const [selectedCcList, setSelectedCcList] = useState<string[]>(['Phòng Tài chính (TC)'])
  const [ccDropdownOpen, setCcDropdownOpen] = useState(false)
  const [ccSearchQuery, setCcSearchQuery] = useState('')
  const [mailSubject, setMailSubject] = useState('')
  const [mailBody, setMailBody] = useState('')
  const [mailFile, setMailFile] = useState<File | null>(null)
  const [meetingGate, setMeetingGate] = useState('Cổng M01 (55p)')
  const [meetingTime, setMeetingTime] = useState('Phút 55 · Phòng họp Line 3')
  const [meetingRoom, setMeetingRoom] = useState('Kênh Hội Chẩn #general-factory')
  const [sendingMail, setSendingMail] = useState(false)

  function buildDmRoomId(uid1: string, uid2: string) {
    return `dm_${[uid1, uid2].sort().join('_')}`
  }

  const currentRoomSlug = activeDmUser ? buildDmRoomId(myId, activeDmUser.id) : activeChannelId

  // 1. Ánh xạ kênh thật trên Supabase & tải danh bạ thành viên
    useEffect(() => {
    // 1. Ánh xạ kênh thật trên Supabase & tải danh bạ thành viên
  useEffect(() => {
    async function initChannelsAndMembers() {
      const [{ data: chRows }, rpcRes] = await Promise.all([
        supabase.from('channels').select('id, name'),
        supabase.rpc('get_dm_directory'),
      ])

      if (chRows && chRows.length > 0) {
        const map: Record<string, string> = {}
        let genId = chRows[0].id
        for (const r of chRows as { id: string; name: string }[]) {
          map[r.name] = r.id
          if (r.name.toLowerCase().includes('general')) genId = r.id
        }
        setDbChannelsMap(map)
        setGeneralBusId(genId)
      }

      let rawUsers: Record<string, unknown>[] = (rpcRes.data as Record<string, unknown>[]) ?? []

      if (rpcRes.error || rawUsers.length === 0) {
        const { data: fallbackRows } = await supabase.from('profiles').select('*')
        if (fallbackRows) rawUsers = fallbackRows as Record<string, unknown>[]
      }

      const list: MemberUser[] = rawUsers
        .filter((u) => String(u.id) !== myId)
        .map((u) => ({
          id: String(u.id),
          full_name: String(u.full_name || u.email || u.employee_code || 'Thành viên'),
          employee_code: u.employee_code ? String(u.employee_code) : undefined,
          role: String(u.role || 'user'),
          departments: {
            name: String(u.department_name || u.department || 'Thành viên'),
          },
        }))

      setMembers(list)
      if (list.length > 0 && recentDmUsers.length === 0) {
        setRecentDmUsers(list.slice(0, 3))
      }
    }
    if (profile?.id) void initChannelsAndMembers()
  }, [profile?.id, myId])
  // 2. Đồng bộ Realtime + Polling dự phòng 15 giây (giảm tải cho 50 users đồng thời)
  useEffect(() => {
    if (!profile?.id) return
    void loadAllSyncedData()

    const sub = supabase
      .channel(`aurora-comm-sync-${myId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => {
        void loadAllSyncedData()
      })
      .subscribe()

    const timer = setInterval(() => {
      void loadAllSyncedData()
    }, 15000)

    return () => {
      clearInterval(timer)
      void supabase.removeChannel(sub)
    }
  }, [profile?.id, currentRoomSlug, generalBusId, dbChannelsMap, members])

  async function loadAllSyncedData() {
    const targetDbChannel = dbChannelsMap[currentRoomSlug] ?? currentRoomSlug
    const MAIL_BUS = 'outlook-mail-bus'

    const { data } = await supabase
      .from('messages')
      .select('*')
      .in('channel_id', Array.from(new Set([targetDbChannel, currentRoomSlug, generalBusId, MAIL_BUS])))
      .order('created_at', { ascending: false })
      .limit(200)

    if (!data) return

    const chronological = [...data].reverse()
    const roomMsgs: ChatMessage[] = []
    const mailMap = new Map<string, OutlookEmail>()
    const pendingReplies: { parentId: string; sender: string; time: string; text: string }[] = []

    for (const row of chronological as Record<string, unknown>[]) {
      const raw = String(row.body ?? row.content ?? '')

      if (raw.startsWith(OUTLOOK_PREFIX)) {
        try {
          const obj = JSON.parse(raw.slice(OUTLOOK_PREFIX.length)) as OutlookEmail
          obj.id = String(row.id)
          obj.replies = Array.isArray(obj.replies) ? [...obj.replies] : []
          mailMap.set(obj.id, obj)
        } catch {}
        continue
      }

      if (raw.startsWith(REPLY_PREFIX)) {
        try {
          const rep = JSON.parse(raw.slice(REPLY_PREFIX.length)) as {
            parentId: string
            sender: string
            time: string
            text: string
          }
          pendingReplies.push(rep)
        } catch {}
        continue
      }

      if (raw.startsWith(CHAT_PACKET_PREFIX)) {
        try {
          const pkt = JSON.parse(raw.slice(CHAT_PACKET_PREFIX.length)) as {
            roomSlug: string
            senderId: string
            senderName: string
            text: string
            fileUrl?: string
            filePath?: string
            fileName?: string
          }
          if (pkt.roomSlug === currentRoomSlug) {
            roomMsgs.push({
              id: String(row.id),
              channel_id: pkt.roomSlug,
              sender_id: pkt.senderId,
              sender_name: pkt.senderName,
              content: pkt.text,
              file_url: pkt.fileUrl ?? null,
              file_path: pkt.filePath ?? null,
              file_name: pkt.fileName ?? null,
              created_at: String(row.created_at ?? new Date().toISOString()),
            })
          }
        } catch {}
        continue
      }

      if (String(row.channel_id) === String(targetDbChannel) && !activeDmUser) {
        const senderId = String(row.user_id ?? row.sender_id ?? '')
        const senderProfile = members.find((m) => m.id === senderId)
        roomMsgs.push({
          id: String(row.id),
          channel_id: currentRoomSlug,
          sender_id: senderId,
          sender_name:
            senderId === myId
              ? myName
              : String(row.sender_name ?? senderProfile?.full_name ?? 'Thành viên'),
          content: raw,
          file_url: row.file_url ? String(row.file_url) : null,
          file_name: row.file_name ? String(row.file_name) : null,
          created_at: String(row.created_at ?? new Date().toISOString()),
        })
      }
    }

    for (const rep of pendingReplies) {
      const parent = mailMap.get(rep.parentId)
      if (parent) {
        parent.replies.push({ sender: rep.sender, time: rep.time, text: rep.text })
      }
    }

    setMessages(roomMsgs)

    const sortedMails = Array.from(mailMap.values()).reverse()
    setEmails(sortedMails)
    if (!selectedEmailId && sortedMails.length > 0) {
      setSelectedEmailId(sortedMails[0].id)
    }
  }

  async function insertMessageRecord(targetChannelId: string, payloadText: string) {
    const channelVal = targetChannelId || 'general-factory'

    // 1. Ghi theo schema chuẩn của bảng messages (channel_id, user_id, body)
    const { data, error } = await supabase
      .from('messages')
      .insert([{ channel_id: channelVal, user_id: myId, body: payloadText }])
      .select()
      .single()

    if (!error) return { data, error: null }

    // 2. Dự phòng nếu bảng dùng cột content thay vì body (không dùng sender_id)
    const fallback = await supabase
      .from('messages')
      .insert([{ channel_id: channelVal, user_id: myId, content: payloadText }])
      .select()
      .single()

    return { data: fallback.data, error: fallback.error }
  }

  async function handleSendChat(e: React.FormEvent) {
    e.preventDefault()
    if (!msgText.trim()) return
    const text = msgText.trim()
    setMsgText('')

    const optimistic: ChatMessage = {
      id: `tmp-${Date.now()}`,
      channel_id: currentRoomSlug,
      sender_id: myId,
      sender_name: myName,
      content: text,
      created_at: new Date().toISOString(),
    }
    setMessages((prev) => [...prev, optimistic])
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50)

    const targetDbChannel = dbChannelsMap[currentRoomSlug] ?? generalBusId
    const packet = `${CHAT_PACKET_PREFIX}${JSON.stringify({
      roomSlug: currentRoomSlug,
      senderId: myId,
      senderName: myName,
      text,
    })}`

    const { error } = await insertMessageRecord(targetDbChannel, packet)
    if (error) {
      alert('Không gửi được tin nhắn: ' + error.message)
    } else {
      void loadAllSyncedData()
    }
  }

  async function handleChatFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 10 * 1024 * 1024) {
      alert('Tệp đính kèm tối đa 10 MB để đảm bảo tốc độ gửi nhanh cho cả 50 người.')
      e.target.value = ''
      return
    }
    setUploadingChatFile(true)

    const uploaded = await uploadAttachmentToStorage(`chat/${currentRoomSlug}`, file)
    if (uploaded.error) {
      alert(uploaded.error)
      setUploadingChatFile(false)
      e.target.value = ''
      return
    }

    const targetDbChannel = dbChannelsMap[currentRoomSlug] ?? generalBusId
    const packet = `${CHAT_PACKET_PREFIX}${JSON.stringify({
      roomSlug: currentRoomSlug,
      senderId: myId,
      senderName: myName,
      text: `📎 Đã gửi tệp đính kèm: ${file.name}`,
      fileUrl: uploaded.url,
      filePath: uploaded.path,
      fileName: file.name,
    })}`

    const { error } = await insertMessageRecord(targetDbChannel, packet)
    if (error) {
      alert('Không lưu được thông tin tệp đính kèm: ' + error.message)
    } else {
      void loadAllSyncedData()
    }
    setUploadingChatFile(false)
    e.target.value = ''
  }

  async function deleteChatMessage(id: string) {
    setMessages((prev) => prev.filter((m) => m.id !== id))
    if (!id.startsWith('tmp-')) {
      await supabase.from('messages').delete().eq('id', id)
    }
  }

  function promoteChatToOutlook(m: ChatMessage) {
    setComposeKind('mail')
    setMailSubject(
      `Xác nhận nội dung trao đổi từ ${activeDmUser ? `DM với ${activeDmUser.full_name}` : `#${activeChannelId}`}`
    )
    setMailBody(
      `Kính gửi các bộ phận liên quan,\n\nĐề nghị xác nhận chính thức nội dung đã trao đổi:\n"${m.content}" — (${m.sender_name})\n\nTrân trọng,\n${myName} (${myDept})`
    )
    setCommMode('outlook')
    setComposeOpen(true)
  }

  function toggleCcOption(option: string) {
    if (option === ALL_DEPTS_LABEL) {
      setSelectedCcList((prev) => (prev.includes(ALL_DEPTS_LABEL) ? [] : [ALL_DEPTS_LABEL]))
      return
    }
    setSelectedCcList((prev) => {
      const withoutAll = prev.filter((x) => x !== ALL_DEPTS_LABEL)
      return withoutAll.includes(option)
        ? withoutAll.filter((x) => x !== option)
        : [...withoutAll, option]
    })
  }

  const filteredCcOptions = useMemo(() => {
    const allOpts = [ALL_DEPTS_LABEL, ...DEPT_MAIL_OPTIONS]
    if (!ccSearchQuery.trim()) return allOpts
    const q = ccSearchQuery.toLowerCase()
    return allOpts.filter((o) => o.toLowerCase().includes(q))
  }, [ccSearchQuery])

  async function handleSendOutlook(e: React.FormEvent) {
    e.preventDefault()
    if (!mailSubject.trim() || !mailBody.trim()) return
    if (mailFile && mailFile.size > 10 * 1024 * 1024) {
      alert('Tệp đính kèm tối đa 10 MB để đảm bảo tốc độ gửi nhanh cho cả 50 người.')
      return
    }
    setSendingMail(true)

    let uploadedUrl = ''
    let uploadedPath = ''
    if (mailFile) {
      const uploaded = await uploadAttachmentToStorage('outlook', mailFile)
      if (uploaded.error) {
        alert(uploaded.error)
        setSendingMail(false)
        return
      }
      uploadedUrl = uploaded.url
      uploadedPath = uploaded.path
    }

    const ccSummary = selectedCcList.join(', ')

    const newMail: OutlookEmail = {
      id: `mail-${Date.now()}`,
      kind: composeKind,
      tag: composeKind === 'meeting' ? '[Lịch họp]' : '[Email]',
      subject: mailSubject.trim(),
      fromId: myId,
      fromName: myName,
      fromDept: myDept,
      toLabel: mailTo,
      ccLabel: ccSummary,
      body: mailBody.trim(),
      attachmentName: mailFile?.name,
      attachmentPath: uploadedPath || undefined,
      attachmentUrl: uploadedUrl || undefined,
      meetingGate: composeKind === 'meeting' ? meetingGate : undefined,
      meetingTime: composeKind === 'meeting' ? meetingTime : undefined,
      meetingRoom: composeKind === 'meeting' ? meetingRoom : undefined,
      meetingStatus: composeKind === 'meeting' ? 'pending' : undefined,
      createdAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' · Hôm nay',
      replies: [],
    }

    const encodedMail = `${OUTLOOK_PREFIX}${JSON.stringify(newMail)}`
    const { data: inserted, error } = await insertMessageRecord('outlook-mail-bus', encodedMail)

    if (error) {
      alert('Lỗi gửi Email lên hệ thống: ' + error.message)
      setSendingMail(false)
      return
    }
    if (inserted) {
      newMail.id = String((inserted as Record<string, unknown>).id)
    }

    setEmails((prev) => [newMail, ...prev])
    setSelectedEmailId(newMail.id)
    setMailSubject('')
    setMailBody('')
    setMailFile(null)
    setCcDropdownOpen(false)
    setSendingMail(false)
    setComposeOpen(false)
  }

  async function handleReplyOutlook(e: React.FormEvent) {
    e.preventDefault()
    if (!replyText.trim() || !selectedEmail) return
    const text = replyText.trim()
    setReplyText('')

    const newReply = {
      parentId: selectedEmail.id,
      sender: `${myName} (${myDept})`,
      time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' · Hôm nay',
      text,
    }

    setEmails((prev) =>
      prev.map((item) =>
        item.id === selectedEmail.id
          ? {
              ...item,
              replies: [...item.replies, { sender: newReply.sender, time: newReply.time, text: newReply.text }],
            }
          : item
      )
    )

    const encodedReply = `${REPLY_PREFIX}${JSON.stringify(newReply)}`
    const { error } = await insertMessageRecord('outlook-mail-bus', encodedReply)
    if (error) {
      alert('Không gửi được phản hồi: ' + error.message)
    }
  }

  async function updateMeetingDecision(target: OutlookEmail, status: 'accepted' | 'declined') {
    const decisionText =
      status === 'accepted'
        ? `✅ ĐÃ CHẤP NHẬN tham gia lịch họp (${target.meetingGate} · ${target.meetingTime})`
        : `❌ TỪ CHỐI lịch họp (${target.meetingGate})`

    setEmails((prev) => prev.map((item) => (item.id === target.id ? { ...item, meetingStatus: status } : item)))

    const replyRecord = {
      parentId: target.id,
      sender: `${myName} (${myDept})`,
      time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' · Hôm nay',
      text: decisionText,
    }
    await insertMessageRecord('outlook-mail-bus', `${REPLY_PREFIX}${JSON.stringify(replyRecord)}`)
    void loadAllSyncedData()
  }

  function startDirectMessage(userId: string) {
    const found = members.find((m) => m.id === userId)
    if (!found) return
    setActiveDmUser(found)
    setRecentDmUsers((prev) => (prev.some((x) => x.id === found.id) ? prev : [found, ...prev]))
  }

  const visibleEmails = useMemo(() => {
    return emails.filter((m) => {
      if (mailFolder === 'sent' && m.fromId !== myId) return false
      if (mailFolder === 'meetings' && m.kind !== 'meeting') return false
      if (mailSearch.trim()) {
        const q = mailSearch.toLowerCase()
        return (
          m.subject.toLowerCase().includes(q) ||
          m.fromName.toLowerCase().includes(q) ||
          m.toLabel.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [emails, mailFolder, myId, mailSearch])

  const selectedEmail = emails.find((e) => e.id === selectedEmailId) ?? visibleEmails[0] ?? null

  return (
    <div className="mx-auto max-w-6xl space-y-4 pb-8">
      {/* HEADER COMMUNICATION CHANNEL */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <h1 className="text-lg font-bold text-slate-900">Communication Channel</h1>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
            Teams + Outlook
          </span>
        </div>

        <div className="inline-flex rounded-xl bg-slate-100 p-1" role="tablist">
          <button
            type="button"
            onClick={() => setCommMode('teams')}
            className={`inline-flex min-h-9 items-center gap-2 rounded-lg px-4 text-xs font-bold transition ${
              commMode === 'teams' ? 'bg-slate-900 text-white shadow-2xs' : 'text-slate-700 hover:bg-slate-200'
            }`}
          >
            <MessageSquare size={14} />
            Teams Chat &amp; DM
          </button>
          <button
            type="button"
            onClick={() => setCommMode('outlook')}
            className={`inline-flex min-h-9 items-center gap-2 rounded-lg px-4 text-xs font-bold transition ${
              commMode === 'outlook' ? 'bg-sky-700 text-white shadow-2xs' : 'text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Mail size={14} />
            Outlook Mail &amp; Họp ({emails.length})
          </button>
        </div>
      </div>

      {/* CHẾ ĐỘ 1: TEAMS CHAT & DM CÁ NHÂN */}
      {commMode === 'teams' && (
        <div className="grid min-h-[580px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs lg:grid-cols-12">
          <aside className="flex flex-col justify-between border-b border-slate-200 bg-slate-50/70 p-4 lg:col-span-3 lg:border-b-0 lg:border-r">
            <div className="space-y-4">
              <div>
                <div className="mb-1.5 px-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  Kênh chung
                </div>
                {channels
                  .filter((c) => c.type === 'general')
                  .map((ch) => {
                    const active = !activeDmUser && activeChannelId === ch.id
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          setActiveDmUser(null)
                          setActiveChannelId(ch.id)
                        }}
                        className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-bold transition ${
                          active ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-200/70'
                        }`}
                      >
                        <Hash size={13} /> {ch.name}
                      </button>
                    )
                  })}
              </div>

              <div>
                <div className="mb-1.5 px-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  Phòng ban
                </div>
                <div className="space-y-0.5">
                  {channels
                    .filter((c) => c.type === 'department')
                    .map((ch) => {
                      const active = !activeDmUser && activeChannelId === ch.id
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => {
                            setActiveDmUser(null)
                            setActiveChannelId(ch.id)
                          }}
                          className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold transition ${
                            active ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-200/70'
                          }`}
                        >
                          <Hash size={13} /> {ch.name}
                        </button>
                      )
                    })}
                </div>
              </div>

              <div>
                <div className="mb-1.5 px-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  Dự án
                </div>
                {channels
                  .filter((c) => c.type === 'project')
                  .map((ch) => {
                    const active = !activeDmUser && activeChannelId === ch.id
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          setActiveDmUser(null)
                          setActiveChannelId(ch.id)
                        }}
                        className={`flex w-full items-start gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold transition ${
                          active ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-200/70'
                        }`}
                      >
                        <Hash size={13} className="mt-0.5 shrink-0" />
                        <span className="line-clamp-2">{ch.name}</span>
                      </button>
                    )
                  })}
              </div>

              <div className="border-t border-slate-200 pt-3">
                <div className="mb-1.5 flex items-center justify-between px-2 text-[11px] font-extrabold uppercase tracking-wider text-teal-700">
                  <span>Tin nhắn riêng (DM 1-1)</span>
                  <User size={12} />
                </div>

                <div className="space-y-1">
                  {recentDmUsers.map((u) => {
                    const isDmActive = activeDmUser?.id === u.id
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setActiveDmUser(u)}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold transition ${
                          isDmActive ? 'bg-teal-700 text-white' : 'text-slate-800 hover:bg-slate-200/70'
                        }`}
                      >
                        <span className="truncate">{u.full_name}</span>
                        <span
                          className={`ml-1 shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold ${
                            isDmActive ? 'bg-teal-900 text-teal-200' : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {u.departments?.name ?? 'NV'}
                        </span>
                      </button>
                    )
                  })}
                </div>

                <select
                  value={activeDmUser?.id ?? ''}
                  onChange={(e) => {
                    if (e.target.value) startDirectMessage(e.target.value)
                  }}
                  aria-label="Nhắn riêng với cá nhân"
                  className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                >
                  <option value="">+ Nhắn riêng với cá nhân...</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name} {m.departments?.name ? `(${m.departments.name})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {isAdmin && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!newChannelName.trim()) return
                  const slug = newChannelName.trim().toLowerCase().replace(/\s+/g, '-')
                  setChannels((prev) => [...prev, { id: slug, name: slug, type: 'general' }])
                  setNewChannelName('')
                }}
                className="mt-4 space-y-1.5 border-t border-slate-200 pt-3"
              >
                <div className="text-[10px] font-bold uppercase text-slate-400">Tạo kênh chung mới (Admin)</div>
                <div className="flex gap-1.5">
                  <input
                    value={newChannelName}
                    onChange={(e) => setNewChannelName(e.target.value)}
                    placeholder="ten-kenh-moi"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    Tạo
                  </button>
                </div>
              </form>
            )}
          </aside>

          <div className="flex flex-col justify-between lg:col-span-9">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div className="flex items-center gap-2">
                {activeDmUser ? (
                  <>
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white">
                      {activeDmUser.full_name.slice(0, 2).toUpperCase()}
                    </span>
                    <div>
                      <div className="text-sm font-bold text-slate-900">DM riêng: {activeDmUser.full_name}</div>
                      <div className="text-[11px] text-slate-500">
                        Phòng {activeDmUser.departments?.name ?? 'Vận hành'} · Chỉ 2 người nhìn thấy
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="text-sm font-bold text-slate-900"># {activeChannelId}</div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setCommMode('outlook')
                  setComposeOpen(true)
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-800 hover:bg-sky-100"
              >
                <Mail size={13} /> Gửi Email chính thức
              </button>
            </div>

            <div className="max-h-[430px] flex-1 space-y-3 overflow-y-auto p-5">
              {messages.length === 0 ? (
                <div className="py-16 text-center text-xs text-slate-400">
                  Chưa có tin nhắn nào trong{' '}
                  {activeDmUser ? `cuộc trò chuyện riêng với ${activeDmUser.full_name}` : `#${activeChannelId}`}.
                </div>
              ) : (
                messages.map((m) => {
                  const isMine = m.sender_id === myId
                  return (
                    <div key={m.id} className="group flex items-start gap-3">
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          isMine ? 'bg-slate-900 text-white' : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {m.sender_name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">{m.sender_name}</span>
                          <span className="text-[11px] text-slate-400">
                            {new Date(m.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="mt-0.5 whitespace-pre-line text-xs leading-relaxed text-slate-800">{m.content}</p>
                        {(m.file_path || m.file_url || m.file_name) && (
                          <button
                            type="button"
                            onClick={() =>
                              void openStorageAttachment(
                                m.file_path ?? undefined,
                                m.file_url ?? undefined,
                                m.file_name ?? undefined
                              )
                            }
                            className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-teal-700 hover:bg-slate-100"
                          >
                            <FileText size={12} /> {m.file_name || 'Mở tệp đính kèm'}
                          </button>
                        )}
                        <div className="mt-1 flex items-center gap-3 text-[11px] text-slate-400">
                          <button
                            type="button"
                            onClick={() => promoteChatToOutlook(m)}
                            className="font-semibold text-sky-700 hover:underline"
                          >
                            ✉️ Chuyển thành Email
                          </button>
                          {(isMine || isAdmin) && (
                            <button
                              type="button"
                              onClick={() => void deleteChatMessage(m.id)}
                              className="hover:text-rose-600"
                            >
                              Xóa
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })
              )}
              <div ref={bottomRef} />
            </div>

            <form onSubmit={handleSendChat} className="flex items-center gap-2 border-t border-slate-200 p-3.5">
              <input ref={chatFileRef} type="file" onChange={handleChatFileUpload} className="hidden" />
              <button
                type="button"
                disabled={uploadingChatFile}
                onClick={() => chatFileRef.current?.click()}
                className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                <Paperclip size={14} /> {uploadingChatFile ? 'Đang tải...' : 'File'}
              </button>
              <input
                value={msgText}
                onChange={(e) => setMsgText(e.target.value)}
                placeholder={
                  activeDmUser
                    ? `Nhắn riêng cho ${activeDmUser.full_name}...`
                    : `Nhập tin nhắn vào #${activeChannelId}...`
                }
                className="min-h-10 flex-1 rounded-xl border border-slate-300 px-3.5 text-xs focus:outline-2 focus:outline-slate-900"
              />
              <button
                type="submit"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-orange-600 px-4 text-xs font-extrabold text-white hover:bg-orange-700"
              >
                Gửi <Send size={13} />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* CHẾ ĐỘ 2: OUTLOOK MAIL & LỊCH HỌP */}
      {commMode === 'outlook' && (
        <div className="grid min-h-[580px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs lg:grid-cols-12">
          <aside className="space-y-3 border-b border-slate-200 bg-slate-50/80 p-4 lg:col-span-2 lg:border-b-0 lg:border-r">
            <button
              type="button"
              onClick={() => {
                setComposeKind('mail')
                setComposeOpen(true)
              }}
              className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-sky-700 px-3 text-xs font-extrabold text-white shadow-2xs hover:bg-sky-800"
            >
              <Plus size={14} /> Soạn Mail mới
            </button>

            <button
              type="button"
              onClick={() => {
                setComposeKind('meeting')
                setComposeOpen(true)
              }}
              className="flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-sky-300 bg-white px-3 text-xs font-bold text-sky-800 hover:bg-sky-50"
            >
              <Calendar size={13} /> Đặt lịch họp
            </button>

            <nav className="space-y-1 pt-2 text-xs font-bold">
              {[
                { id: 'inbox', label: 'Hộp thư đến', icon: Inbox, count: emails.length },
                { id: 'sent', label: 'Thư đã gửi', icon: Send, count: emails.filter((e) => e.fromId === myId).length },
                {
                  id: 'meetings',
                  label: 'Lịch họp hội chẩn',
                  icon: Video,
                  count: emails.filter((e) => e.kind === 'meeting').length,
                },
              ].map((item) => {
                const Icon = item.icon
                const active = mailFolder === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMailFolder(item.id as typeof mailFolder)}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left transition ${
                      active ? 'bg-sky-100 text-sky-900' : 'text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Icon size={14} /> {item.label}
                    </span>
                    <span className="text-[11px]">{item.count}</span>
                  </button>
                )
              })}
            </nav>
          </aside>

          <div className="flex flex-col border-b border-slate-200 lg:col-span-4 lg:border-b-0 lg:border-r">
            <div className="border-b border-slate-200 p-3">
              <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5">
                <Search size={13} className="text-slate-400" />
                <input
                  value={mailSearch}
                  onChange={(e) => setMailSearch(e.target.value)}
                  placeholder="Tìm tiêu đề, phòng ban..."
                  className="w-full bg-transparent text-xs focus:outline-none"
                />
              </div>
            </div>

            <div className="max-h-[510px] flex-1 divide-y divide-slate-100 overflow-y-auto">
              {visibleEmails.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  Chưa có thư nào trong mục này. Bấm <b>Soạn Mail mới</b> hoặc <b>Đặt lịch họp</b>.
                </div>
              ) : (
                visibleEmails.map((mail) => {
                  const active = selectedEmail?.id === mail.id
                  return (
                    <button
                      key={mail.id}
                      type="button"
                      onClick={() => setSelectedEmailId(mail.id)}
                      className={`block w-full p-3.5 text-left transition ${
                        active ? 'bg-sky-50/90 ring-1 ring-inset ring-sky-300' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-extrabold text-slate-900">{mail.fromName}</span>
                        <span className="shrink-0 text-[10px] text-slate-400">{mail.createdAt}</span>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        {mail.kind === 'meeting' && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                            {mail.tag}
                          </span>
                        )}
                        <span className="truncate text-xs font-bold text-slate-800">{mail.subject}</span>
                        {mail.attachmentName && <Paperclip size={11} className="shrink-0 text-sky-700" />}
                      </div>
                      <p className="mt-1 line-clamp-1 text-[11px] text-slate-500">{mail.body}</p>
                    </button>
                  )
                })
              )}
            </div>
          </div>

          <div className="flex flex-col justify-between p-5 lg:col-span-6">
            {selectedEmail ? (
              <>
                <div className="space-y-4 overflow-y-auto">
                  <div className="space-y-2 border-b border-slate-100 pb-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {selectedEmail.kind === 'meeting' && (
                          <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-800">
                            {selectedEmail.tag}
                          </span>
                        )}
                        <h2 className="text-base font-bold text-slate-900">{selectedEmail.subject}</h2>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setReplyText(`@${selectedEmail.fromName}: `)
                            document.getElementById('outlook-reply-input')?.focus()
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50"
                        >
                          <Reply size={12} /> Reply
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReplyText(`@All (${selectedEmail.toLabel}): `)
                            document.getElementById('outlook-reply-input')?.focus()
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-800 hover:bg-sky-100"
                        >
                          <Reply size={12} /> Reply All
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                      <div>
                        <b className="text-slate-800">Từ:</b> {selectedEmail.fromName} ({selectedEmail.fromDept})
                      </div>
                      <div>
                        <b className="text-slate-800">Tới (To):</b> {selectedEmail.toLabel}
                      </div>
                      {selectedEmail.ccLabel && (
                        <div>
                          <b className="text-slate-800">Đồng kính gửi (Cc):</b> {selectedEmail.ccLabel}
                        </div>
                      )}
                    </div>

                    {selectedEmail.kind === 'meeting' && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50/80 p-3.5 text-xs">
                        <div className="space-y-1">
                          <div className="font-extrabold text-amber-950">
                            📅 Lịch họp: {selectedEmail.meetingGate} · {selectedEmail.meetingTime}
                          </div>
                          <div className="text-amber-800">Địa điểm / Kênh: {selectedEmail.meetingRoom}</div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void updateMeetingDecision(selectedEmail, 'accepted')}
                            className={`rounded-lg px-3 py-1.5 text-xs font-extrabold ${
                              selectedEmail.meetingStatus === 'accepted'
                                ? 'bg-emerald-600 text-white'
                                : 'border border-emerald-600 bg-white text-emerald-700'
                            }`}
                          >
                            ✓ Chấp nhận
                          </button>
                          <button
                            type="button"
                            onClick={() => void updateMeetingDecision(selectedEmail, 'declined')}
                            className={`rounded-lg px-3 py-1.5 text-xs font-extrabold ${
                              selectedEmail.meetingStatus === 'declined'
                                ? 'bg-rose-600 text-white'
                                : 'border border-rose-300 bg-white text-rose-700'
                            }`}
                          >
                            ✕ Từ chối
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="whitespace-pre-line text-xs leading-relaxed text-slate-800">
                    {selectedEmail.body}
                  </div>

                  {selectedEmail.attachmentName && (
                    <button
                      type="button"
                      onClick={() =>
                        void openStorageAttachment(
                          selectedEmail.attachmentPath,
                          selectedEmail.attachmentUrl,
                          selectedEmail.attachmentName
                        )
                      }
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
                    >
                      <Paperclip size={13} className="text-sky-700" />
                      <span>{selectedEmail.attachmentName}</span>
                      <span className="ml-2 text-sky-700 underline">Mở / Tải tệp →</span>
                    </button>
                  )}

                  {selectedEmail.replies.length > 0 && (
                    <div className="space-y-2 border-t border-slate-100 pt-3">
                      <div className="text-[11px] font-extrabold uppercase text-slate-400">
                        Phản hồi trong luồng ({selectedEmail.replies.length})
                      </div>
                      {selectedEmail.replies.map((r, i) => (
                        <div key={i} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
                          <div className="flex justify-between font-bold text-slate-900">
                            <span>{r.sender}</span>
                            <span className="text-[10px] font-normal text-slate-400">{r.time}</span>
                          </div>
                          <p className="mt-1 whitespace-pre-line text-slate-700">{r.text}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <form onSubmit={handleReplyOutlook} className="mt-4 flex gap-2 border-t border-slate-200 pt-3">
                  <input
                    id="outlook-reply-input"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Nhập phản hồi chính thức vào luồng thư này..."
                    className="min-h-10 flex-1 rounded-xl border border-slate-300 px-3 text-xs focus:outline-2 focus:outline-sky-700"
                  />
                  <button
                    type="submit"
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-sky-700 px-4 text-xs font-extrabold text-white hover:bg-sky-800"
                  >
                    <Reply size={13} /> Phản hồi
                  </button>
                </form>
              </>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Chọn một thư bên trái để đọc nội dung hoặc bấm <b>Soạn Mail mới</b>.
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL SOẠN EMAIL / ĐẶT LỊCH HỌP OUTLOOK */}
      {composeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <form
            onSubmit={handleSendOutlook}
            className="w-full max-w-xl space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setComposeKind('mail')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-extrabold ${
                    composeKind === 'mail' ? 'bg-sky-700 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  ✉️ Thư điện tử (Email)
                </button>
                <button
                  type="button"
                  onClick={() => setComposeKind('meeting')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-extrabold ${
                    composeKind === 'meeting' ? 'bg-amber-500 text-slate-950' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  📅 Thư mời họp (Meeting)
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setComposeOpen(false)
                  setCcDropdownOpen(false)
                }}
                className="text-slate-400 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid gap-3 text-xs sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-bold text-slate-700">Gửi tới (To)</label>
                <select
                  value={mailTo}
                  onChange={(e) => setMailTo(e.target.value)}
                  className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-semibold text-slate-900"
                >
                  <option value={ALL_DEPTS_LABEL}>{ALL_DEPTS_LABEL}</option>
                  {DEPT_MAIL_OPTIONS.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative">
                <label className="mb-1 block font-bold text-slate-700">Đồng kính gửi (Cc)</label>
                <div
                  onClick={() => setCcDropdownOpen((v) => !v)}
                  className="flex min-h-10 cursor-pointer flex-wrap items-center justify-between gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 focus-within:border-sky-600 focus-within:ring-2 focus-within:ring-sky-200"
                >
                  <div className="flex flex-wrap items-center gap-1">
                    {selectedCcList.length === 0 ? (
                      <span className="text-slate-400">Chọn phòng ban hoặc ALL...</span>
                    ) : (
                      selectedCcList.map((item) => (
                        <span
                          key={item}
                          className="inline-flex items-center gap-1 rounded-md bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-900"
                        >
                          <span>{item === ALL_DEPTS_LABEL ? 'ALL (6 phòng)' : item}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              toggleCcOption(item)
                            }}
                            className="text-sky-700 hover:text-rose-600"
                          >
                            <X size={11} />
                          </button>
                        </span>
                      ))
                    )}
                  </div>
                  <ChevronDown size={14} className="shrink-0 text-slate-400" />
                </div>

                {ccDropdownOpen && (
                  <div className="absolute left-0 right-0 z-30 mt-1 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                    <div className="mb-1.5 flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5">
                      <Search size={12} className="text-slate-400" />
                      <input
                        autoFocus
                        value={ccSearchQuery}
                        onChange={(e) => setCcSearchQuery(e.target.value)}
                        placeholder="Tìm phòng ban (KT, SX, QC, ALL)..."
                        className="w-full bg-transparent text-xs focus:outline-none"
                      />
                    </div>
                    <div className="max-h-44 space-y-0.5 overflow-y-auto">
                      {filteredCcOptions.map((opt) => {
                        const checked = selectedCcList.includes(opt)
                        const isAll = opt === ALL_DEPTS_LABEL
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => toggleCcOption(opt)}
                            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                              checked
                                ? 'bg-sky-50 font-bold text-sky-900'
                                : isAll
                                  ? 'font-bold text-teal-800 hover:bg-slate-100'
                                  : 'text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <span>{opt}</span>
                            {checked && <Check size={13} className="text-sky-700" />}
                          </button>
                        )
                      })}
                    </div>
                    <div className="mt-1.5 flex justify-end border-t border-slate-100 pt-1.5">
                      <button
                        type="button"
                        onClick={() => setCcDropdownOpen(false)}
                        className="rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        Xong
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {composeKind === 'meeting' && (
              <div className="grid gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-bold text-amber-950">Mốc cổng</label>
                  <select
                    value={meetingGate}
                    onChange={(e) => setMeetingGate(e.target.value)}
                    className="w-full rounded-lg border border-amber-300 bg-white px-2 py-1.5 font-semibold"
                  >
                    <option>Cổng M01 (55p)</option>
                    <option>Cổng M02 (110p)</option>
                    <option>Cổng M03 (137p)</option>
                    <option>Hội chẩn nhanh 5p</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-bold text-amber-950">Thời gian</label>
                  <input
                    value={meetingTime}
                    onChange={(e) => setMeetingTime(e.target.value)}
                    className="w-full rounded-lg border border-amber-300 bg-white px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold text-amber-950">Kênh / Phòng họp</label>
                  <input
                    value={meetingRoom}
                    onChange={(e) => setMeetingRoom(e.target.value)}
                    className="w-full rounded-lg border border-amber-300 bg-white px-2 py-1.5"
                  />
                </div>
              </div>
            )}

            <div className="text-xs">
              <label className="mb-1 block font-bold text-slate-700">Tiêu đề thư *</label>
              <input
                required
                value={mailSubject}
                onChange={(e) => setMailSubject(e.target.value)}
                placeholder="VD: Đề xuất hiệu chuẩn cảm biến ST-03 & dự toán chi phí..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold text-slate-900"
              />
            </div>

            <div className="text-xs">
              <label className="mb-1 block font-bold text-slate-700">Nội dung chi tiết *</label>
              <textarea
                required
                rows={5}
                value={mailBody}
                onChange={(e) => setMailBody(e.target.value)}
                placeholder="Trình bày rõ bằng chứng số liệu, đề xuất hành động và yêu cầu phản hồi..."
                className="w-full rounded-lg border border-slate-300 p-3 leading-relaxed"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100">
                <Paperclip size={13} />
                <span>{mailFile ? mailFile.name : 'Đính kèm file (.xlsx, .pdf, ảnh)'}</span>
                <input
                  type="file"
                  className="hidden"
                  onChange={(e) => setMailFile(e.target.files?.[0] ?? null)}
                />
              </label>

              <button
                type="submit"
                disabled={sendingMail}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-sky-700 px-5 text-xs font-extrabold text-white hover:bg-sky-800 disabled:opacity-50"
              >
                <Send size={13} /> {sendingMail ? 'Đang gửi...' : composeKind === 'meeting' ? 'Gửi lời mời họp' : 'Gửi Email'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}