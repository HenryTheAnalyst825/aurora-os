import { useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from './AuthProvider'

export function Shell({ title, footer, children }: { title: string; footer: ReactNode; children: ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center bg-slate-100 p-4">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-8">
        <div className="text-lg font-bold text-ink">Aurora OS</div>
        <h1 className="mb-6 mt-1 text-xl font-semibold text-slate-900">{title}</h1>
        {children}
        <p className="mt-6 text-sm text-slate-600">{footer}</p>
      </div>
    </div>
  )
}

export function Field({ label, ...props }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="mb-4 block text-sm font-medium text-slate-700">
      {label}
      <input
        {...props}
        className="mt-1 block min-h-11 w-full rounded-md border border-slate-300 px-3 text-base font-normal text-slate-900 focus:outline-2 focus:outline-accent"
      />
    </label>
  )
}

export function Submit({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="min-h-11 w-full rounded-md bg-accent px-4 font-semibold text-white disabled:opacity-60"
    >
      {busy ? 'Đang xử lý…' : children}
    </button>
  )
}

export function LoginPage() {
  const { session } = useAuth()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (session) return <Navigate to="/" replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')

    try {
      const raw = identifier.trim()
      let loginEmail = raw

      if (!raw.includes('@')) {
        const { data, error: rpcErr } = await supabase.rpc('resolve_login_identifier', {
          p_identifier: raw,
        })
        if (rpcErr || !data) {
          setError('Không tìm thấy tài khoản với Mã nhân viên này')
          setBusy(false)
          return
        }
        loginEmail = data as string
      }

      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: loginEmail,
        password,
      })
      if (signInErr) {
        setError('Email / Mã nhân viên hoặc mật khẩu không đúng')
      }
    } catch {
      setError('Có lỗi kết nối. Vui lòng thử lại.')
    } finally {
      setBusy(false)
    }
  }

  async function loginAsDemo() {
    setBusy(true)
    setError('')
    try {
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: 'demo@aurora-os.com',
        password: 'AuroraDemo2026',
      })
      if (signInErr) {
        setError('Chưa kích hoạt tài khoản demo@aurora-os.com trên hệ thống. Hãy tạo tài khoản này trước nhé!')
      }
    } catch {
      setError('Có lỗi kết nối. Vui lòng thử lại.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell
      title="Đăng nhập"
      footer={
        <>
          Chưa có tài khoản?{' '}
          <Link to="/register" className="font-semibold text-accent underline">
            Đăng ký bằng Gmail
          </Link>
          <br />
          <Link to="/forgot" className="font-semibold text-accent underline">
            Quên mật khẩu?
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit}>
        <Field
          label="Email hoặc Mã nhân viên (ID)"
          type="text"
          required
          placeholder="vd: ten@gmail.com hoặc 260048200"
          autoComplete="username"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
        />
        <Field
          label="Mật khẩu"
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <p role="alert" className="mb-4 text-sm text-red-700">{error}</p>}
        <Submit busy={busy}>Đăng nhập</Submit>
      </form>

      <div className="mt-4 border-t border-slate-200 pt-4">
        <button
          type="button"
          disabled={busy}
          onClick={loginAsDemo}
          className="min-h-11 w-full rounded-md bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
        >
          👀 Try Live Demo (1-Click View-Only)
        </button>
        <p className="mt-1.5 text-center text-xs text-slate-500">
          Vào thẳng không gian 7 đơn vị ở chế độ chỉ xem — không cần đăng ký
        </p>
      </div>
    </Shell>
  )
}

export function RegisterPage() {
  const { session, refreshProfile } = useAuth()
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [verifiedGuest, setVerifiedGuest] = useState<{
    full_name: string
    department_name: string
  } | null>(null)

  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)

  if (session && !busy && !info) return <Navigate to="/" replace />

  async function onCheckEmailSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setInfo('')

    const cleanEmail = email.trim().toLowerCase()
    try {
      const { data, error: rpcErr } = await supabase.rpc('check_guest_invite', {
        p_email: cleanEmail,
      })
      if (rpcErr) throw rpcErr

      if (!data?.valid) {
        if (data?.reason === 'ALREADY_CLAIMED') {
          setError('Gmail này đã được kích hoạt tài khoản rồi. Vui lòng chuyển sang trang Đăng nhập.')
        } else {
          setError(
            'Gmail này chưa có trong danh sách đăng ký sự kiện. Hãy nhập đúng Gmail đã điền Form hoặc báo bàn Check-in BTC.'
          )
        }
        setVerifiedGuest(null)
        return
      }

      setVerifiedGuest({
        full_name: data.full_name,
        department_name: data.department_name,
      })
    } catch (err) {
      setError((err as { message?: string })?.message ?? 'Không kiểm tra được Gmail. Vui lòng thử lại.')
    } finally {
      setBusy(false)
    }
  }

  async function onCreateAccountSubmit(e: FormEvent) {
    e.preventDefault()
    if (!verifiedGuest) return

    if (password.length < 6) {
      setError('Mật khẩu cần tối thiểu 6 ký tự.')
      return
    }
    if (password !== confirmPassword) {
      setError('Mật khẩu nhập lại chưa khớp.')
      return
    }

    setBusy(true)
    setError('')
    setInfo('')

    const cleanEmail = email.trim().toLowerCase()
    try {
      const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: { data: { full_name: verifiedGuest.full_name } },
      })

      if (signUpErr) {
        setError(signUpErr.message)
        setBusy(false)
        return
      }

      if (!signUpData.user) {
        setError('Không khởi tạo được tài khoản. Vui lòng thử lại.')
        setBusy(false)
        return
      }

      const { data: claimData, error: claimErr } = await supabase.rpc('claim_guest_invite', {
        p_user_id: signUpData.user.id,
        p_email: cleanEmail,
      })
      if (claimErr) throw claimErr

      if (signUpData.session) {
        await refreshProfile()
        navigate('/', { replace: true })
      } else {
        setInfo(
          `Kích hoạt thành công! Mã nhân viên của bạn là ${claimData?.employee_code ?? ''}. Hãy xác nhận email (nếu có) và đăng nhập ngay.`
        )
      }
    } catch (err) {
      setError((err as { message?: string })?.message ?? 'Đăng ký thất bại. Vui lòng thử lại.')
    } finally {
      setBusy(false)
    }
  }

  if (verifiedGuest) {
    return (
      <Shell
        title="Tạo mật khẩu đăng nhập"
        footer={
          <>
            Nhập nhầm Gmail?{' '}
            <button
              type="button"
              onClick={() => {
                setVerifiedGuest(null)
                setPassword('')
                setConfirmPassword('')
                setError('')
                setInfo('')
              }}
              className="font-semibold text-accent underline"
            >
              Đổi Gmail khác
            </button>
          </>
        }
      >
        <div className="mb-4 rounded-lg border border-teal-200 bg-teal-50/80 p-3 text-xs text-slate-800">
          <div className="font-bold text-slate-900">{verifiedGuest.full_name}</div>
          <div className="mt-0.5 text-slate-600">{email.trim().toLowerCase()}</div>
          <div className="mt-1 font-semibold text-teal-800">Đơn vị: {verifiedGuest.department_name}</div>
        </div>

        <form onSubmit={onCreateAccountSubmit}>
          <Field
            label="Mật khẩu mới (tối thiểu 6 ký tự)"
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Field
            label="Nhập lại mật khẩu"
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
          {error && <p role="alert" className="mb-4 text-sm text-red-700">{error}</p>}
          {info && <p role="status" className="mb-4 text-sm text-green-800">{info}</p>}
          <Submit busy={busy}>Hoàn tất & Vào hệ thống</Submit>
        </form>
      </Shell>
    )
  }

  return (
    <Shell
      title="Đăng ký bằng Gmail"
      footer={
        <>
          Đã có tài khoản?{' '}
          <Link to="/login" className="font-semibold text-accent underline">
            Đăng nhập
          </Link>
        </>
      }
    >
      <p className="mb-4 text-xs leading-relaxed text-slate-600">
        Nhập chính <b>Gmail bạn đã điền trong Form đăng ký</b>. Hệ thống sẽ tự động nhận diện phòng ban và cấp Mã nhân viên cho bạn.
      </p>
      <form onSubmit={onCheckEmailSubmit}>
        <Field
          label="Gmail đã đăng ký Form"
          type="email"
          required
          placeholder="vd: nguyenvana@gmail.com"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        {error && <p role="alert" className="mb-4 text-sm text-red-700">{error}</p>}
        <Submit busy={busy}>Tiếp tục →</Submit>
      </form>
    </Shell>
  )
}