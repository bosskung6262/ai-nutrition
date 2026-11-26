'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  ShieldAlert,
  Trash2,
  UserCog,
  X,
} from 'lucide-react'
import { useAuth } from '@/components/AuthProvider'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Mandatory safety cooldown before the permanent-delete button unlocks. */
const DELETE_COOLDOWN_MS = 5000
const COOLDOWN_TICK_MS = 50

export default function ProfilePage() {
  const { user, loading, updateAccount, changePassword, logout, deleteAccount } = useAuth()
  const router = useRouter()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [infoError, setInfoError] = useState<string | null>(null)
  const [infoSuccess, setInfoSuccess] = useState<string | null>(null)
  const [savingInfo, setSavingInfo] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [pwError, setPwError] = useState<string | null>(null)
  const [pwSuccess, setPwSuccess] = useState<string | null>(null)
  const [savingPw, setSavingPw] = useState(false)

  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [remainingMs, setRemainingMs] = useState(DELETE_COOLDOWN_MS)
  const cancelRef = useRef<HTMLButtonElement | null>(null)

  const isLocked = remainingMs > 0
  const secondsLeft = Math.ceil(remainingMs / 1000)
  const progressPercent = (remainingMs / DELETE_COOLDOWN_MS) * 100

  // Seed the form from the signed-in user once it is restored.
  useEffect(() => {
    if (user) {
      setName(user.name)
      setEmail(user.email)
    }
  }, [user])

  // The proxy already redirects, but guard the client-only logout race.
  useEffect(() => {
    if (!loading && !user) router.replace('/login?next=/profile')
  }, [loading, user, router])

  // Escape closes the delete confirmation, and focus lands on the safe action.
  useEffect(() => {
    if (!confirmOpen) return
    cancelRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleting) setConfirmOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [confirmOpen, deleting])

  // 5-second safety cooldown: tick down smoothly while the modal is open and
  // reset to full whenever it closes.
  useEffect(() => {
    if (!confirmOpen) {
      setRemainingMs(DELETE_COOLDOWN_MS)
      return
    }
    const id = setInterval(() => {
      setRemainingMs((ms) => (ms <= COOLDOWN_TICK_MS ? 0 : ms - COOLDOWN_TICK_MS))
    }, COOLDOWN_TICK_MS)
    return () => clearInterval(id)
  }, [confirmOpen])

  const onSaveInfo = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user) return
    setInfoError(null)
    setInfoSuccess(null)

    const trimmedName = name.trim()
    const trimmedEmail = email.trim().toLowerCase()
    if (!trimmedName) {
      setInfoError('กรุณากรอกชื่อ-นามสกุล')
      return
    }
    if (!EMAIL_RE.test(trimmedEmail)) {
      setInfoError('รูปแบบอีเมลไม่ถูกต้อง')
      return
    }

    const patch: { name?: string; email?: string } = {}
    if (trimmedName !== user.name) patch.name = trimmedName
    if (trimmedEmail !== user.email) patch.email = trimmedEmail
    if (!patch.name && !patch.email) {
      setInfoSuccess('ข้อมูลเป็นปัจจุบันอยู่แล้ว')
      return
    }

    setSavingInfo(true)
    const res = await updateAccount(patch)
    setSavingInfo(false)
    if (!res.ok) {
      setInfoError(res.error || 'ไม่สามารถบันทึกข้อมูลได้')
      return
    }
    setInfoSuccess('บันทึกข้อมูลบัญชีเรียบร้อยแล้ว')
  }

  const onChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setPwError(null)
    setPwSuccess(null)
    if (!currentPassword) {
      setPwError('กรุณากรอกรหัสผ่านปัจจุบัน')
      return
    }
    if (newPassword.length < 6) {
      setPwError('รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร')
      return
    }
    if (newPassword !== confirmPassword) {
      setPwError('รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน')
      return
    }
    if (newPassword === currentPassword) {
      setPwError('รหัสผ่านใหม่ต้องไม่เหมือนรหัสผ่านปัจจุบัน')
      return
    }

    setSavingPw(true)
    const res = changePassword(currentPassword, newPassword)
    setSavingPw(false)
    if (!res.ok) {
      setPwError(res.error || 'ไม่สามารถเปลี่ยนรหัสผ่านได้')
      return
    }
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')
    setPwSuccess('เปลี่ยนรหัสผ่านเรียบร้อยแล้ว')
  }

  const handleDelete = async () => {
    setDeleting(true)
    await deleteAccount()
  }

  if (loading || !user) {
    return (
      <div style={{ minHeight: '80vh', background: 'var(--bg)', display: 'grid', placeItems: 'center' }}>
        <div style={{ fontFamily: 'var(--font-kanit)', fontSize: 18, color: 'var(--muted)' }}>
          กำลังโหลด...
        </div>
      </div>
    )
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', paddingBottom: 80 }}>
      {/* Header */}
      <div className="shell" style={{ padding: '40px 0 24px' }}>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary)]/10 px-3 py-1.5 text-[12px] font-semibold tracking-wide text-[var(--primary)] uppercase">
          Account
        </span>
        <h1 className="mt-3 font-[var(--font-kanit)] text-3xl font-semibold text-[var(--foreground)] sm:text-4xl">
          จัดการบัญชีของคุณ
        </h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          อัปเดตข้อมูลส่วนตัว เปลี่ยนรหัสผ่าน และจัดการเซสชันการใช้งานของคุณ
        </p>
      </div>

      <div className="shell">
        <div className="mx-auto grid max-w-3xl gap-6">
          {/* ── Account info ─────────────────────────────────────────── */}
          <section className="rounded-3xl border border-[var(--border)] bg-white p-6 shadow-sm sm:p-8">
            <header className="mb-6 flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-2xl bg-[var(--accent)]/25 text-[var(--primary)]">
                <UserCog className="w-5 h-5" />
              </span>
              <div>
                <h2 className="font-[var(--font-kanit)] text-xl font-semibold text-[var(--foreground)]">
                  ข้อมูลบัญชี
                </h2>
                <p className="text-xs text-[var(--muted)]">ชื่อที่แสดงและอีเมลสำหรับเข้าสู่ระบบ</p>
              </div>
            </header>

            <form onSubmit={onSaveInfo} className="grid gap-5">
              <label className="grid gap-1.5 text-[13px]">
                <span className="font-medium text-[var(--foreground)]">ชื่อ-นามสกุล</span>
                <input
                  className="input-field"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="เช่น อัครเดช ใจดี"
                  autoComplete="name"
                />
              </label>
              <label className="grid gap-1.5 text-[13px]">
                <span className="font-medium text-[var(--foreground)]">อีเมล</span>
                <input
                  type="email"
                  className="input-field"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                />
              </label>

              {infoError && (
                <div className="error-msg" role="alert">
                  <AlertCircle />
                  {infoError}
                </div>
              )}
              {infoSuccess && (
                <div className="success-msg" role="status">
                  <CheckCircle2 />
                  {infoSuccess}
                </div>
              )}

              <div className="flex justify-end">
                <button type="submit" className="btn-primary w-full sm:w-auto" disabled={savingInfo}>
                  {savingInfo ? 'กำลังบันทึก...' : 'บันทึกการเปลี่ยนแปลง'}
                </button>
              </div>
            </form>
          </section>

          {/* ── Change password ──────────────────────────────────────── */}
          <section className="rounded-3xl border border-[var(--border)] bg-white p-6 shadow-sm sm:p-8">
            <header className="mb-6 flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-2xl bg-[var(--accent)]/25 text-[var(--primary)]">
                  <KeyRound className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="font-[var(--font-kanit)] text-xl font-semibold text-[var(--foreground)]">
                    เปลี่ยนรหัสผ่าน
                  </h2>
                  <p className="text-xs text-[var(--muted)]">ตั้งรหัสผ่านใหม่เพื่อความปลอดภัยของบัญชี</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[var(--primary)] transition hover:bg-[var(--accent)]/20"
                aria-pressed={showPassword}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                {showPassword ? 'ซ่อน' : 'แสดง'}
              </button>
            </header>

            <form onSubmit={onChangePassword} className="grid gap-5">
              <label className="grid gap-1.5 text-[13px]">
                <span className="font-medium text-[var(--foreground)]">รหัสผ่านปัจจุบัน</span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="input-field"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
              </label>
              <label className="grid gap-1.5 text-[13px]">
                <span className="font-medium text-[var(--foreground)]">รหัสผ่านใหม่</span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="input-field"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="อย่างน้อย 6 ตัวอักษร"
                  autoComplete="new-password"
                />
              </label>
              <label className="grid gap-1.5 text-[13px]">
                <span className="font-medium text-[var(--foreground)]">ยืนยันรหัสผ่านใหม่</span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="input-field"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="พิมพ์รหัสผ่านใหม่อีกครั้ง"
                  autoComplete="new-password"
                />
              </label>

              {pwError && (
                <div className="error-msg" role="alert">
                  <AlertCircle />
                  {pwError}
                </div>
              )}
              {pwSuccess && (
                <div className="success-msg" role="status">
                  <CheckCircle2 />
                  {pwSuccess}
                </div>
              )}

              <div className="flex justify-end">
                <button type="submit" className="btn-primary w-full sm:w-auto" disabled={savingPw}>
                  {savingPw ? 'กำลังบันทึก...' : 'เปลี่ยนรหัสผ่าน'}
                </button>
              </div>
            </form>
          </section>

          {/* ── Session & danger zone ────────────────────────────────── */}
          <section className="rounded-3xl border border-[var(--border)] bg-white p-6 shadow-sm sm:p-8">
            <header className="mb-6 flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-2xl bg-[var(--accent)]/25 text-[var(--primary)]">
                <ShieldAlert className="w-5 h-5" />
              </span>
              <div>
                <h2 className="font-[var(--font-kanit)] text-xl font-semibold text-[var(--foreground)]">
                  จัดการบัญชี
                </h2>
                <p className="text-xs text-[var(--muted)]">เซสชันการใช้งานและตัวเลือกที่ไม่สามารถย้อนกลับได้</p>
              </div>
            </header>

            <div className="grid gap-4">
              <div className="flex flex-col gap-3 rounded-2xl bg-[var(--bg)] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium text-[var(--foreground)]">ออกจากระบบ</p>
                  <p className="text-xs text-[var(--muted)]">ออกจากบัญชีนี้บนอุปกรณ์ปัจจุบัน</p>
                </div>
                <button type="button" className="btn-secondary w-full sm:w-auto" onClick={logout}>
                  <LogOut className="w-4 h-4" />
                  ออกจากระบบ
                </button>
              </div>

              <div className="flex flex-col gap-3 rounded-2xl border border-[var(--color-danger)]/25 bg-[var(--color-danger-bg)]/40 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium text-[var(--color-danger)]">ลบบัญชีถาวร</p>
                  <p className="text-xs text-[var(--muted)]">ลบข้อมูลทั้งหมดและไม่สามารถกู้คืนได้</p>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--color-danger)] px-5 py-3 text-sm font-medium text-white transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-danger)]/40 sm:w-auto"
                >
                  <Trash2 className="w-4 h-4" />
                  ลบบัญชี
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Delete confirmation */}
      {confirmOpen && (
        <div className="modal-overlay" onClick={() => !deleting && setConfirmOpen(false)}>
          <div
            className="modal-card relative"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="modal-close"
              onClick={() => setConfirmOpen(false)}
              aria-label="ปิด"
              disabled={deleting}
            >
              <X />
            </button>
            <div className="flex flex-col items-center gap-3 text-center">
              <span className="grid size-12 place-items-center rounded-full bg-[var(--color-danger-bg)] text-[var(--color-danger)]">
                <ShieldAlert className="w-6 h-6" />
              </span>
              <h2
                id="delete-account-title"
                className="font-[var(--font-kanit)] text-xl font-semibold text-[var(--foreground)]"
              >
                ยืนยันการลบบัญชีถาวรใช่หรือไม่?
              </h2>
              <p className="text-sm text-[var(--muted)]">
                ข้อมูลโปรไฟล์ มื้ออาหารที่บันทึกไว้ และเพลย์ลิสต์ทั้งหมดจะถูกลบอย่างถาวร
                และไม่สามารถกู้คืนได้
              </p>

              {/* Left-shrinking cooldown bar */}
              <div
                className="mt-1 h-2 w-full overflow-hidden rounded-xl bg-red-100"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progressPercent)}
              >
                <div
                  className="h-full rounded-xl bg-red-600 transition-all duration-75 ease-linear"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              <div className="mt-2 grid w-full grid-cols-2 gap-3">
                <button
                  ref={cancelRef}
                  type="button"
                  className="btn-secondary"
                  onClick={() => setConfirmOpen(false)}
                  disabled={deleting}
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={isLocked || deleting}
                  className={`inline-flex items-center justify-center gap-2 rounded-full px-5 py-3.5 text-sm font-medium text-white transition ${
                    isLocked || deleting
                      ? 'cursor-not-allowed bg-red-600 opacity-60'
                      : 'cursor-pointer bg-red-600 hover:bg-red-700'
                  }`}
                >
                  <Trash2 className="w-4 h-4" />
                  {deleting
                    ? 'กำลังลบ...'
                    : isLocked
                      ? `กรุณารอ ${secondsLeft} วินาที...`
                      : 'ยืนยันการลบบัญชีถาวร'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
