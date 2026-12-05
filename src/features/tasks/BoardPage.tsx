import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Circle,
  Clock,
  Filter,
  FolderKanban,
  ListTodo,
  Lock,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { useMyDepartmentId } from '../documents/hooks';
import { ProjectsPage } from './ProjectsPage';

type TodoStatus = 'todo' | 'in_progress' | 'complete';
type PriorityLevel = 'low' | 'medium' | 'high' | 'urgent';
type GateTag = 'M01 · 55p' | 'M02 · 110p' | 'M03 · 137p';

interface TaskItem {
  id: string;
  title: string;
  gate: GateTag;
  status: TodoStatus;
  priority: PriorityLevel;
  assignee_id?: string;
  assignee_name?: string;
  assigned_by?: string;
  department_id?: string | null;
  created_at?: string;
}

interface MemberProfile {
  id: string;
  full_name: string;
  employee_code?: string;
  role?: string;
  department_id?: string | null;
  departments?: { name: string } | null;
}

const STATUS_META: Record<
  TodoStatus,
  { label: string; badgeClass: string; next: TodoStatus; icon: typeof Circle }
> = {
  todo: {
    label: 'TO DO',
    badgeClass: 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200',
    next: 'in_progress',
    icon: Circle,
  },
  in_progress: {
    label: 'IN PROGRESS',
    badgeClass: 'border-sky-300 bg-sky-100 text-sky-800 hover:bg-sky-200',
    next: 'complete',
    icon: Clock,
  },
  complete: {
    label: 'COMPLETE',
    badgeClass: 'border-emerald-300 bg-emerald-100 text-emerald-800 hover:bg-emerald-200',
    next: 'todo',
    icon: CheckCircle2,
  },
};

const PRIORITY_META: Record<PriorityLevel, { label: string; cls: string }> = {
  urgent: { label: 'URGENT', cls: 'bg-rose-100 text-rose-700' },
  high: { label: 'HIGH', cls: 'bg-amber-100 text-amber-800' },
  medium: { label: 'MEDIUM', cls: 'bg-sky-100 text-sky-800' },
  low: { label: 'LOW', cls: 'bg-slate-100 text-slate-600' },
};

function parseGateFromTitle(rawTitle: string): { cleanTitle: string; gate: GateTag } {
  const m = rawTitle.match(/^\[(M01 · 55p|M02 · 110p|M03 · 137p)\]\s*(.*)$/);
  if (m) return { gate: m[1] as GateTag, cleanTitle: m[2] };
  return { gate: 'M01 · 55p', cleanTitle: rawTitle };
}

function normalizeStatus(raw: unknown): TodoStatus {
  const s = String(raw ?? '').toLowerCase();
  if (s === 'done' || s === 'complete' || s === 'completed') return 'complete';
  if (s === 'in_progress' || s === 'review' || s === 'doing') return 'in_progress';
  return 'todo';
}

export function BoardPage() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const myDeptId = useMyDepartmentId().data ?? null;
  const myDeptName = profile?.departments?.name ?? 'Chưa phân phòng';
  const todayISO = new Date().toISOString().split('T')[0];

  const [activeTab, setActiveTab] = useState<'todo' | 'projects'>('todo');
  const [filterMode, setFilterMode] = useState<'all' | 'mine' | TodoStatus>('all');

  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [loading, setLoading] = useState(true);

  // Form giao việc 1 hàng
  const [assignTitle, setAssignTitle] = useState('');
  const [assignUserId, setAssignUserId] = useState('');
  const [assignGate, setAssignGate] = useState<GateTag>('M01 · 55p');
  const [assignPriority, setAssignPriority] = useState<PriorityLevel>('high');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Thông báo khi được giao việc
  const [toastAlert, setToastAlert] = useState<{ title: string; sender: string } | null>(null);
  const [unreadNotifs, setUnreadNotifs] = useState<{ id: string; title: string; sender: string; time: string }[]>([]);
  const [showNotifBox, setShowNotifBox] = useState(false);

  useEffect(() => {
    if (profile?.id) {
      void fetchAllData();
    }
  }, [profile?.id, myDeptId, isAdmin]);

  async function fetchAllData() {
    setLoading(true);
    // 1. Tải nhân sự thuộc đúng phòng ban của Leader (Admin tải toàn bộ)
    let profQuery = supabase
      .from('profiles')
      .select('id, full_name, employee_code, role, department_id, departments(name)')
      .order('full_name', { ascending: true });

    if (!isAdmin && myDeptId) {
      profQuery = profQuery.eq('department_id', myDeptId);
    }

    const { data: profilesData } = await profQuery;
    const typedMembers = (profilesData ?? []) as unknown as MemberProfile[];
    setMembers(typedMembers);

    if (typedMembers.length > 0 && !assignUserId) {
      const defaultTarget = typedMembers.find((m) => m.id !== profile?.id) ?? typedMembers[0];
      setAssignUserId(defaultTarget.id);
    }

    // 2. Tải công việc từ bảng tasks (lọc theo phòng ban)
    const { data: tasksData } = await supabase
      .from('tasks')
      .select('*')
      .order('created_at', { ascending: false });

    const memberIds = new Set(typedMembers.map((m) => m.id));
    if (tasksData) {
      const normalized: TaskItem[] = tasksData
        .filter((t: Record<string, unknown>) => {
          if (isAdmin) return true;
          const assignee = t.assignee_id ? String(t.assignee_id) : '';
          return memberIds.has(assignee);
        })
        .map((t: Record<string, unknown>) => {
          const assignee = typedMembers.find((m) => m.id === t.assignee_id);
          const { cleanTitle, gate } = parseGateFromTitle(String(t.title || 'Công việc'));
          return {
            id: String(t.id),
            title: cleanTitle,
            gate,
            status: normalizeStatus(t.status),
            priority: (['low', 'medium', 'high', 'urgent'].includes(String(t.priority))
              ? t.priority
              : 'medium') as PriorityLevel,
            assignee_id: t.assignee_id ? String(t.assignee_id) : undefined,
            assignee_name: assignee?.full_name || 'Thành viên phòng',
            assigned_by: t.created_by ? String(t.created_by) : undefined,
            department_id: assignee?.department_id ?? myDeptId,
            created_at: t.created_at ? String(t.created_at) : undefined,
          };
        });
      setTasks(normalized);
    }
    setLoading(false);
  }

  // 3. Lắng nghe Realtime trên bảng tasks để báo ngay khi có việc giao cho mình
  useEffect(() => {
    if (!profile?.id) return;
    const channel = supabase
      .channel(`tasks-notify-${profile.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'tasks' },
        (payload) => {
          void fetchAllData();
          const row = payload.new as Record<string, unknown>;
          if (String(row.assignee_id ?? '') === profile.id) {
            const { cleanTitle } = parseGateFromTitle(String(row.title ?? 'Nhiệm vụ mới'));
            const sender =
              members.find((m) => m.id === row.created_by)?.full_name ?? 'Team Leader';
            setToastAlert({ title: cleanTitle, sender });
            setUnreadNotifs((prev) => [
              {
                id: String(row.id ?? Date.now()),
                title: cleanTitle,
                sender,
                time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
              },
              ...prev,
            ]);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'tasks' },
        () => {
          void fetchAllData();
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'tasks' },
        () => {
          void fetchAllData();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [profile?.id, members]);

  // Giao việc mới (chỉ cho nhân viên cùng phòng ban)
  async function handleAssignTask(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    if (!assignTitle.trim()) return;

    const targetMember = members.find((m) => m.id === assignUserId);
    if (!isAdmin && (!targetMember || targetMember.department_id !== myDeptId)) {
      setErrorMsg('Chỉ được giao việc cho thành viên thuộc đúng phòng ban của bạn.');
      return;
    }

    setSubmitting(true);
    const fullTitle = `[${assignGate}] ${assignTitle.trim()}`;

    const { data, error } = await supabase
      .from('tasks')
      .insert([
        {
          title: fullTitle,
          description: `Cổng ${assignGate} · Phòng ${myDeptName}`,
          status: 'todo',
          priority: assignPriority,
          due_date: todayISO,
          assignee_id: assignUserId || profile?.id || null,
        },
      ])
      .select()
      .single();

    setSubmitting(false);

    if (error) {
      setErrorMsg(error.message || 'Không tạo được công việc.');
      return;
    }

    const newTaskObj: TaskItem = {
      id: data ? String(data.id) : `local-${Date.now()}`,
      title: assignTitle.trim(),
      gate: assignGate,
      status: 'todo',
      priority: assignPriority,
      assignee_id: assignUserId || profile?.id,
      assignee_name: targetMember?.full_name || profile?.full_name || 'Thành viên',
      assigned_by: profile?.id,
    };

    setTasks((prev) => [newTaskObj, ...prev]);
    setAssignTitle('');

    if (newTaskObj.assignee_id === profile?.id) {
      setToastAlert({ title: newTaskObj.title, sender: 'Bạn (Tự giao)' });
    }
  }

  // Chuyển đổi trạng thái 1 chạm (TO DO -> IN PROGRESS -> COMPLETE)
  async function cycleStatus(task: TaskItem) {
    const nextStatus = STATUS_META[task.status].next;
    const dbStatus = nextStatus === 'complete' ? 'done' : nextStatus;

    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t)));
    if (!task.id.startsWith('local-')) {
      await supabase.from('tasks').update({ status: dbStatus }).eq('id', task.id);
    }
  }

  async function deleteTask(taskId: string) {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    if (!taskId.startsWith('local-')) {
      await supabase.from('tasks').delete().eq('id', taskId);
    }
  }

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (filterMode === 'mine') return t.assignee_id === profile?.id;
      if (filterMode === 'todo' || filterMode === 'in_progress' || filterMode === 'complete') {
        return t.status === filterMode;
      }
      return true;
    });
  }, [tasks, filterMode, profile?.id]);

  const counts = useMemo(() => {
    return {
      all: tasks.length,
      todo: tasks.filter((t) => t.status === 'todo').length,
      in_progress: tasks.filter((t) => t.status === 'in_progress').length,
      complete: tasks.filter((t) => t.status === 'complete').length,
    };
  }, [tasks]);

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-12">
      {/* BANNER THÔNG BÁO NỔI KHI ĐƯỢC GIAO VIỆC */}
      {toastAlert && (
        <div className="fixed right-5 top-5 z-50 flex max-w-sm items-start gap-3 rounded-xl border border-teal-500/40 bg-slate-900 p-4 text-white shadow-lg">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-500 text-slate-950">
            <Bell size={16} />
          </div>
          <div className="min-w-0 flex-1 text-xs">
            <div className="font-extrabold uppercase tracking-wider text-teal-300">
              Nhiệm vụ mới được giao
            </div>
            <div className="mt-1 font-bold text-white">{toastAlert.title}</div>
            <div className="mt-0.5 text-slate-400">Giao bởi: {toastAlert.sender}</div>
          </div>
          <button
            type="button"
            onClick={() => setToastAlert(null)}
            className="text-slate-400 hover:text-white"
            aria-label="Đóng thông báo"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* HEADER TỐI GIẢN (KHÔNG DÒNG MÔ TẢ THỪA) */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-6 py-4 shadow-2xs">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold text-slate-900">Điều Phối Công Việc</h1>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
            <Lock size={11} className="text-teal-700" />
            {isAdmin ? 'Admin · Toàn nhà máy' : `Phòng ${myDeptName}`}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Chuông thông báo */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowNotifBox((v) => !v)}
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              aria-label="Thông báo công việc"
            >
              <Bell size={17} />
              {unreadNotifs.length > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white">
                  {unreadNotifs.length}
                </span>
              )}
            </button>

            {showNotifBox && (
              <div className="absolute right-0 z-40 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2 text-xs font-bold text-slate-900">
                  <span>Thông báo giao việc ({unreadNotifs.length})</span>
                  {unreadNotifs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setUnreadNotifs([])}
                      className="text-[11px] font-semibold text-teal-700 hover:underline"
                    >
                      Xóa hết
                    </button>
                  )}
                </div>
                {unreadNotifs.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-400">Chưa có thông báo mới</p>
                ) : (
                  <ul className="mt-2 max-h-60 space-y-2 overflow-y-auto">
                    {unreadNotifs.map((n) => (
                      <li key={n.id} className="rounded-lg bg-slate-50 p-2.5 text-xs">
                        <div className="font-bold text-slate-900">{n.title}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {n.sender} · {n.time}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* 2 Tab chính: To-do & Dự án & Targetsheet */}
          <div className="inline-flex rounded-xl bg-slate-100 p-1" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'todo'}
              onClick={() => setActiveTab('todo')}
              className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-xs font-bold transition ${
                activeTab === 'todo' ? 'bg-slate-900 text-white shadow-2xs' : 'text-slate-700 hover:bg-slate-200'
              }`}
            >
              <ListTodo size={15} />
              To-do
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'projects'}
              onClick={() => setActiveTab('projects')}
              className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-xs font-bold transition ${
                activeTab === 'projects' ? 'bg-slate-900 text-white shadow-2xs' : 'text-slate-700 hover:bg-slate-200'
              }`}
            >
              <FolderKanban size={15} />
              Dự án &amp; Targetsheet
            </button>
          </div>
        </div>
      </div>

      {/* TAB 1: TO-DO (QUICK ASSIGN THEO PHÒNG BAN + 1 BẢNG THỐNG NHẤT TO DO / IN PROGRESS / COMPLETE) */}
      {activeTab === 'todo' && (
        <div className="space-y-4">
          {/* Thanh Giao Việc 1 Hàng */}
          <form
            onSubmit={handleAssignTask}
            className="grid gap-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs md:grid-cols-12"
          >
            <input
              required
              value={assignTitle}
              onChange={(e) => setAssignTitle(e.target.value)}
              placeholder={`Nhập đầu việc giao cho thành viên ${isAdmin ? 'các phòng' : `Phòng ${myDeptName}`}...`}
              className="min-h-10 rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-xs font-medium text-slate-900 focus:bg-white focus:outline-2 focus:outline-teal-600 md:col-span-5"
            />

            <select
              value={assignUserId}
              onChange={(e) => setAssignUserId(e.target.value)}
              aria-label="Người nhận việc"
              className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 md:col-span-3"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name} {isAdmin && m.departments?.name ? `(${m.departments.name})` : ''}
                </option>
              ))}
            </select>

            <select
              value={assignGate}
              onChange={(e) => setAssignGate(e.target.value as GateTag)}
              aria-label="Mốc cổng"
              className="min-h-10 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-800 md:col-span-1"
            >
              <option value="M01 · 55p">M01</option>
              <option value="M02 · 110p">M02</option>
              <option value="M03 · 137p">M03</option>
            </select>

            <select
              value={assignPriority}
              onChange={(e) => setAssignPriority(e.target.value as PriorityLevel)}
              aria-label="Độ ưu tiên"
              className="min-h-10 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-800 md:col-span-1"
            >
              <option value="urgent">URGENT</option>
              <option value="high">HIGH</option>
              <option value="medium">MED</option>
              <option value="low">LOW</option>
            </select>

            <button
              type="submit"
              disabled={submitting || members.length === 0}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-4 text-xs font-extrabold text-white transition hover:bg-teal-700 disabled:opacity-50 md:col-span-2"
            >
              <Send size={13} /> {submitting ? 'Đang gửi...' : 'Giao việc'}
            </button>
          </form>

          {errorMsg && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{errorMsg}</p>
          )}

          {/* 1 BẢNG THỐNG NHẤT TOÀN BỘ TRẠNG THÁI (TO DO · IN PROGRESS · COMPLETE) */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-3">
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                <Filter size={13} className="mr-1 text-slate-400" />
                {[
                  { id: 'all', label: `Tất cả (${counts.all})` },
                  { id: 'mine', label: 'Việc của tôi' },
                  { id: 'todo', label: `To do (${counts.todo})` },
                  { id: 'in_progress', label: `In Progress (${counts.in_progress})` },
                  { id: 'complete', label: `Complete (${counts.complete})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilterMode(f.id as typeof filterMode)}
                    className={`rounded-lg px-2.5 py-1 transition ${
                      filterMode === f.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-white text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-semibold text-slate-500">
                Bấm vào thẻ trạng thái để chuyển nhanh TO DO → IN PROGRESS → COMPLETE
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Đầu việc</th>
                    <th className="px-4 py-3">Người nhận</th>
                    <th className="px-3 py-3">Cổng</th>
                    <th className="px-3 py-3">Ưu tiên</th>
                    <th className="px-4 py-3">Trạng thái (1-chạm)</th>
                    <th className="w-12 px-3 py-3 text-center">Xóa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        Đang tải danh sách công việc...
                      </td>
                    </tr>
                  )}
                  {!loading && filteredTasks.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        Chưa có đầu việc nào trong mục này.
                      </td>
                    </tr>
                  )}
                  {filteredTasks.map((t) => {
                    const st = STATUS_META[t.status];
                    const pr = PRIORITY_META[t.priority];
                    const Icon = st.icon;
                    const isMine = t.assignee_id === profile?.id;

                    return (
                      <tr
                        key={t.id}
                        className={`transition hover:bg-slate-50/80 ${
                          t.status === 'complete' ? 'bg-slate-50/40' : 'bg-white'
                        }`}
                      >
                        <td className="px-4 py-3">
                          <div
                            className={`font-bold ${
                              t.status === 'complete' ? 'text-slate-400 line-through' : 'text-slate-900'
                            }`}
                          >
                            {t.title}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center rounded-md px-2 py-0.5 font-semibold ${
                              isMine ? 'bg-teal-50 text-teal-800 ring-1 ring-teal-200' : 'text-slate-700'
                            }`}
                          >
                            {t.assignee_name}
                            {isMine ? ' (Bạn)' : ''}
                          </span>
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px] font-bold text-indigo-700">
                          {t.gate}
                        </td>
                        <td className="px-3 py-3">
                          <span className={`rounded px-2 py-0.5 text-[10px] font-extrabold ${pr.cls}`}>
                            {pr.label}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => void cycleStatus(t)}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-extrabold transition ${st.badgeClass}`}
                            title="Bấm để chuyển sang trạng thái kế tiếp"
                          >
                            <Icon size={12} />
                            {st.label}
                          </button>
                        </td>
                        <td className="px-3 py-3 text-center">
                          {(isAdmin || t.assigned_by === profile?.id || isMine) && (
                            <button
                              type="button"
                              onClick={() => void deleteTask(t.id)}
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="Xóa đầu việc"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DỰ ÁN & TARGETSHEET */}
      {activeTab === 'projects' && <ProjectsPage />}
    </div>
  );
}