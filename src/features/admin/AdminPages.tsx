import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/AuthProvider'

type Dept = { id: string; name: string }

type GuestInvite = {
  id: string
  email: string
  full_name: string
  department_id: string | null
  claimed_at: string | null
}

type InviteInsertRow = {
  email: string
  full_name: string
  department_id: string | null
}

type UserProfileRow = {
  id: string
  employee_code: string | null
  full_name: string | null
  role: 'admin' | 'user'
  is_active: boolean
  department_id: string | null
  departments: { name: string } | null
}

export function AdminCodes() {
  const { profile } = useAuth()
  const qc = useQueryClient()

  const [mode, setMode] = useState<'bulk' | 'single'>('bulk')
  const [bulkText, setBulkText] = useState('')
  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [deptId, setDeptId] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const { data: depts = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: async () =>
      ((await supabase.from('departments').select('id, name').order('name')).data ?? []) as Dept[],
  })

  const { data: invites = [], isLoading } = useQuery({
    queryKey: ['guest_invites'],
    queryFn: async () =>
      ((await supabase.from('guest_invites').select('*').order('created_at', { ascending: false })).data ??
        []) as GuestInvite[],
  })

  function resolveDeptId(raw: string): string | null {
    const q = raw.trim().toLowerCase()
    if (!q) return null
    const exact = depts.find((d) => d.name.toLowerCase().includes(q) || q.includes(d.name.toLowerCase()))
    if (exact) return exact.id
    if (q.includes('sx') || q.includes('sản xuất')) return depts.find((d) => d.name.toLowerCase().includes('sản xuất'))?.id ?? null
    if (q.includes('kt') || q.includes('kỹ thuật')) return depts.find((d) => d.name.toLowerCase().includes('kỹ thuật'))?.id ?? null
    if (q.includes('qc') || q.includes('chất lượng')) return depts.find((d) => d.name.toLowerCase().includes('chất lượng'))?.id ?? null
    if (q.includes('hr') || q.includes('nhân sự')) return depts.find((d) => d.name.toLowerCase().includes('nhân sự'))?.id ?? null
    if (q.includes('ehs') || q.includes('an toàn')) return depts.find((d) => d.name.toLowerCase().includes('an toàn'))?.id ?? null
    if (q.includes('tc') || q.includes('tài chính')) return depts.find((d) => d.name.toLowerCase().includes('tài chính'))?.id ?? null
    if (q.includes('pmo') || q.includes('dự án')) return depts.find((d) => d.name.toLowerCase().includes('dự án'))?.id ?? null
    return null
  }

  const addBulk = useMutation({
    mutationFn: async () => {
      setErr('')
      const rows: InviteInsertRow[] = bulkText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line): InviteInsertRow | null => {
          const parts = line.includes('\t') ? line.split('\t') : line.split(',')
          const cleanEmail = (parts[0] ?? '').trim().toLowerCase()
          const cleanName = (parts[1] ?? '').trim()
          const cleanDept = (parts[2] ?? '').trim()
          if (!cleanEmail.includes('@')) return null
          return {
            email: cleanEmail,
            full_name: cleanName || cleanEmail.split('@')[0],
            department_id: resolveDeptId(cleanDept),
          }
        })
        .filter((item): item is InviteInsertRow => item !== null)

      if (rows.length === 0) throw new Error('Không tìm thấy dòng Gmail hợp lệ nào.')
      const { error } = await supabase.from('guest_invites').upsert(rows, { onConflict: 'email' })
      if (error) throw error
      return rows.length
    },
    onSuccess: (count) => {
      setBulkText('')
      setMsg(`Đã nạp thành công ${count} Gmail vào danh sách đăng ký!`)
      qc.invalidateQueries({ queryKey: ['guest_invites'] })
    },
    onError: (e: unknown) => setErr((e as { message?: string })?.message ?? 'Lỗi khi nạp danh sách.'),
  })

  const addSingle = useMutation({
    mutationFn: async () => {
      setErr('')
      const row: InviteInsertRow = {
        email: email.trim().toLowerCase(),
        full_name: fullName.trim() || email.trim().split('@')[0],
        department_id: deptId || null,
      }
      const { error } = await supabase.from('guest_invites').upsert(row, { onConflict: 'email' })
      if (error) throw error
    },
    onSuccess: () => {
      setEmail('')
      setFullName('')
      setMsg('Đã thêm Gmail khách mời thành công!')
      qc.invalidateQueries({ queryKey: ['guest_invites'] })
    },
    onError: (e: unknown) => setErr((e as { message?: string })?.message ?? 'Không thêm được Gmail.'),
  })

  const removeInvite = useMutation({
    mutationFn: async (id: string) => {
      await supabase.from('guest_invites').delete().eq('id', id)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['guest_invites'] }),
  })

  if (profile?.role !== 'admin') {
    return <p className="p-6 text-sm text-slate-600">Chỉ Quản trị viên mới có quyền truy cập trang này.</p>
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-12">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Cấp quyền đăng ký bằng Gmail Form</h1>
        <p className="mt-1 text-sm text-slate-600">
          Admin nạp danh sách Gmail khách mời từ Form (kèm Họ tên &amp; Phòng ban). Khách nhập đúng Gmail sẽ tự động nhận Mã ID và vào đúng phòng.
        </p>
      </div>

      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap gap-6 text-sm font-medium text-slate-800">
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="radio"
              checked={mode === 'bulk'}
              onChange={() => setMode('bulk')}
              className="accent-accent"
            />
            <span>Dán danh sách hàng loạt từ Google Sheets / Excel</span>
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="radio"
              checked={mode === 'single'}
              onChange={() => setMode('single')}
              className="accent-accent"
            />
            <span>Nhập tay từng Gmail</span>
          </label>
        </div>

        {mode === 'bulk' ? (
          <div className="space-y-3">
            <p className="text-xs text-slate-500">
              Bôi đen 3 cột <b>Gmail | Họ tên | Phòng ban</b> trên Google Sheet kết quả Form rồi dán thẳng vào ô dưới đây:
            </p>
            <textarea
              rows={5}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={'0909149130a@gmail.com\tNguyễn Văn A\tSản xuất\nminh.tran@gmail.com\tTrần Văn Minh\tBan Dự Án (PMO)'}
              className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs text-slate-900 focus:outline-2 focus:outline-accent"
            />
            <button
              type="button"
              disabled={addBulk.isPending || !bulkText.trim()}
              onClick={() => addBulk.mutate()}
              className="min-h-10 rounded-lg bg-accent px-5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {addBulk.isPending ? 'Đang lưu...' : 'Nạp danh sách Gmail'}
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault()
              addSingle.mutate()
            }}
            className="grid gap-3 sm:grid-cols-3"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700">Gmail khách mời *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="0909149130a@gmail.com"
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Họ và tên</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nguyễn Văn A"
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Phòng ban / PMO</label>
              <select
                value={deptId}
                onChange={(e) => setDeptId(e.target.value)}
                className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="">-- Chọn đơn vị --</option>
                {depts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={addSingle.isPending}
                className="min-h-10 rounded-lg bg-accent px-5 text-sm font-semibold text-white disabled:opacity-50"
              >
                {addSingle.isPending ? 'Đang thêm...' : 'Thêm Gmail đăng ký'}
              </button>
            </div>
          </form>
        )}

        {msg && <p className="text-xs font-semibold text-emerald-700">{msg}</p>}
        {err && <p className="text-xs font-semibold text-red-700">{err}</p>}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
            <tr>
              <th className="px-4 py-3">Gmail đăng ký</th>
              <th className="px-4 py-3">Người sử dụng</th>
              <th className="px-4 py-3">Phòng ban</th>
              <th className="px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {isLoading && (
              <tr>
                <td colSpan={5} className="px-4 py-4 text-slate-500">
                  Đang tải danh sách...
                </td>
              </tr>
            )}
            {!isLoading && invites.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-4 text-slate-500">
                  Chưa có Gmail nào trong danh sách.
                </td>
              </tr>
            )}
            {invites.map((inv) => {
              const deptName = depts.find((d) => d.id === inv.department_id)?.name ?? '-'
              return (
                <tr key={inv.id}>
                  <td className="px-4 py-3 font-mono font-bold text-slate-900">{inv.email}</td>
                  <td className="px-4 py-3 text-slate-700">{inv.full_name}</td>
                  <td className="px-4 py-3 font-medium text-slate-800">{deptName}</td>
                  <td className="px-4 py-3">
                    {inv.claimed_at ? (
                      <span className="font-semibold text-emerald-700">Đã đăng ký</span>
                    ) : (
                      <span className="text-slate-500">Chưa dùng</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => removeInvite.mutate(inv.id)}
                      className="font-semibold text-red-600 hover:underline"
                    >
                      Thu hồi
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function AdminUsers() {
  const { profile } = useAuth()
  const qc = useQueryClient()

  const { data: depts = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: async () =>
      ((await supabase.from('departments').select('id, name').order('name')).data ?? []) as Dept[],
  })

  const { data: users = [], isLoading } = useQuery({
    queryKey: ['admin_users'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, employee_code, full_name, role, is_active, department_id, departments(name)')
        .order('employee_code', { ascending: true })
      if (error) throw error
      return (data ?? []) as unknown as UserProfileRow[]
    },
  })

  const updateUser = useMutation({
    mutationFn: async (patch: {
      id: string
      department_id?: string | null
      role?: 'admin' | 'user'
      is_active?: boolean
    }) => {
      const { id, ...fields } = patch
      const { error } = await supabase.from('profiles').update(fields).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin_users'] }),
  })

  if (profile?.role !== 'admin') {
    return <p className="p-6 text-sm text-slate-600">Chỉ Quản trị viên mới có quyền truy cập trang này.</p>
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Quản lý Người dùng &amp; Phân phòng</h1>
        <p className="mt-1 text-sm text-slate-600">
          Điều chỉnh phòng ban, quyền quản trị (Admin/User) hoặc khóa tài khoản thành viên trong hệ thống.
        </p>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Mã ID</th>
                <th className="px-4 py-3">Họ và tên</th>
                <th className="px-4 py-3">Phòng ban</th>
                <th className="px-4 py-3">Vai trò</th>
                <th className="px-4 py-3">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {isLoading && (
                <tr>
                  <td colSpan={5} className="px-4 py-4 text-slate-500">
                    Đang tải danh sách người dùng...
                  </td>
                </tr>
              )}
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-mono font-bold text-slate-900">{u.employee_code || '-'}</td>
                  <td className="px-4 py-3 font-medium text-slate-800">{u.full_name || '(Chưa đặt tên)'}</td>
                  <td className="px-4 py-3">
                    <select
                      value={u.department_id ?? ''}
                      onChange={(e) =>
                        updateUser.mutate({ id: u.id, department_id: e.target.value || null })
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                    >
                      <option value="">-- Chưa phân phòng --</option>
                      {depts.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={u.role}
                      onChange={(e) =>
                        updateUser.mutate({ id: u.id, role: e.target.value as 'admin' | 'user' })
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                    >
                      <option value="user">User (Thành viên)</option>
                      <option value="admin">Admin (Quản trị)</option>
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => updateUser.mutate({ id: u.id, is_active: !u.is_active })}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        u.is_active
                          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          : 'bg-rose-100 text-rose-800 hover:bg-rose-200'
                      }`}
                    >
                      {u.is_active ? 'Đang hoạt động' : 'Đã khóa'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}