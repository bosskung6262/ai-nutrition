'use client'

import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import {
  changeUserPassword,
  clearAllAppStorage,
  clearAuth,
  createUser,
  findUserByEmail,
  generateOTP,
  getCurrentUser,
  resetUserPassword,
  setAuthUser,
  updateStoredUser,
  verifyAndActivateUser,
  verifyUserLogin,
} from '@/lib/store'
import type { AuthUser } from '@/lib/types'

/* ─── Cookie helpers ────────────────────────────────────────────────── */

/**
 * The session cookie is httpOnly + signed, so it can only be minted by the
 * server via `/api/auth/session` — client JS can neither read nor forge it.
 */
function setSessionCookie(email: string) {
  void fetch('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  }).catch(() => null)
}

async function clearSessionCookie() {
  await fetch('/api/auth/session', { method: 'DELETE' }).catch(() => null)
}

/* ─── Context ───────────────────────────────────────────────────────── */

interface AuthContextValue {
  user: AuthUser | null
  loading: boolean
  refresh: () => void
  logout: () => void
  requestSignupOtp: (
    name: string,
    email: string,
    phone: string,
    password: string,
  ) =>
    | { ok: true; autoVerified: true; user: AuthUser }
    | { ok: true; autoVerified?: false }
    | { ok: false; error?: string }
  verifySignupOtp: (input: string) => { ok: boolean; error?: string }
  requestForgotOtp: (email: string) => { ok: boolean; error?: string }
  confirmForgotAndReset: (
    input: string,
    newPassword: string,
  ) => { ok: boolean; error?: string }
  login: (
    email: string,
    password: string,
    rememberMe: boolean,
  ) => { ok: boolean; error?: string }
  updateAccount: (patch: { name?: string; email?: string }) => Promise<{
    ok: boolean
    user?: AuthUser
    error?: string
  }>
  changePassword: (
    currentPassword: string,
    newPassword: string,
  ) => { ok: boolean; error?: string }
  deleteAccount: () => Promise<void>
  cancelOtpFlow: () => void
  otp: string | null
  otpTargetEmail: string | null
  otpPurpose: 'signup' | 'forgot'
}

const AuthContext = createContext<AuthContextValue | null>(null)

/* ─── Provider ──────────────────────────────────────────────────────── */

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [otp, setOtp] = useState<string | null>(null)
  const [otpTargetEmail, setOtpTargetEmail] = useState<string | null>(null)
  const [otpPurpose, setOtpPurpose] = useState<'signup' | 'forgot'>('signup')

  /* On mount: restore session from storage and sync cookie once. */
  useEffect(() => {
    const stored = getCurrentUser()
    setUser(stored)
    if (stored?.email) setSessionCookie(stored.email)
    setLoading(false)
  }, [])

  const refresh = () => {
    const u = getCurrentUser()
    setUser(u)
    if (u?.email) setSessionCookie(u.email)
    else void clearSessionCookie()
  }

  const logout = async () => {
    clearAuth()
    setUser(null)
    // Await the server-side cookie clear so the proxy does not bounce us back
    // to a protected page still holding the old session.
    await clearSessionCookie()
    window.location.href = '/'
  }

  /* ── Account management ─────────────────────────────────────────── */

  const updateAccount = async (patch: { name?: string; email?: string }) => {
    const current = getCurrentUser()
    if (!current) return { ok: false as const, error: 'ไม่พบผู้ใช้ที่เข้าสู่ระบบ' }

    const nextEmail = patch.email?.trim().toLowerCase()
    if (nextEmail && nextEmail !== current.email && findUserByEmail(nextEmail)) {
      return { ok: false as const, error: 'อีเมลนี้มีบัญชีอยู่แล้ว กรุณาใช้อีเมลอื่น' }
    }

    // Server first: migrate the Supabase rows + re-mint the cookie while the
    // current (old) session cookie is still the valid identity.
    const res = await fetch('/api/account', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }).catch(() => null)
    // 4xx = a real rejection (bad format / email taken) — abort. 5xx or a
    // network failure only means the server store is unavailable, so the
    // client-side credentials still update below.
    if (res && res.status >= 400 && res.status < 500) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null
      return { ok: false as const, error: data?.error || 'ไม่สามารถอัปเดตบัญชีได้' }
    }

    const updated = updateStoredUser(patch)
    if (!updated) return { ok: false as const, error: 'ไม่พบผู้ใช้ที่เข้าสู่ระบบ' }
    setUser(updated)
    // Fallback cookie re-mint for when the API call above was unreachable.
    if (updated.email !== current.email) setSessionCookie(updated.email)
    return { ok: true as const, user: updated }
  }

  const changePassword = (currentPassword: string, newPassword: string) => {
    const current = getCurrentUser()
    if (!current) return { ok: false as const, error: 'ไม่พบผู้ใช้ที่เข้าสู่ระบบ' }
    if (!changeUserPassword(current.email, currentPassword, newPassword)) {
      return { ok: false as const, error: 'รหัสผ่านปัจจุบันไม่ถูกต้อง' }
    }
    return { ok: true as const }
  }

  const deleteAccount = async () => {
    // Purge server-side rows first while the session cookie is still valid.
    await fetch('/api/account', { method: 'DELETE' }).catch(() => null)
    clearAllAppStorage()
    setUser(null)
    await clearSessionCookie()
    window.location.href = '/'
  }

  /* ── Signup ─────────────────────────────────────────────────────── */

  const requestSignupOtp = (
    name: string,
    email: string,
    phone: string,
    password: string,
  ) => {
    const existing = findUserByEmail(email)
    if (existing)
      return {
        ok: false as const,
        error: 'อีเมลนี้มีบัญชีอยู่แล้ว กรุณาเข้าสู่ระบบหรือใช้อีเมลอื่น',
      }
    createUser(name, email, phone, password)
    const code = generateOTP()
    setOtp(code)
    setOtpTargetEmail(email)
    setOtpPurpose('signup')
    console.info(
      '[OTP] Signup code for',
      email,
      ':',
      code,
      '(OTP bypass enabled — auto-verifying)',
    )
    const activated = verifyAndActivateUser(email)
    if (activated) {
      setAuthUser(activated, false)
      setSessionCookie(activated.email)
      setOtp(null)
      setOtpTargetEmail(null)
      setUser(activated)
      return { ok: true as const, autoVerified: true as const, user: activated }
    }
    return { ok: true as const, autoVerified: false as const }
  }

  const verifySignupOtp = (input: string) => {
    if (!otp || !otpTargetEmail)
      return { ok: false, error: 'ไม่พบรายการยืนยัน กรุณาลงทะเบียนใหม่' }
    if (input !== otp)
      return { ok: false, error: 'รหัส OTP ไม่ถูกต้อง กรุณาลองอีกครั้ง' }
    const activated = verifyAndActivateUser(otpTargetEmail)
    if (!activated) return { ok: false, error: 'ไม่สามารถยืนยันบัญชีได้' }
    setAuthUser(activated, false)
    setSessionCookie(activated.email)
    setUser(activated)
    setOtp(null)
    setOtpTargetEmail(null)
    return { ok: true }
  }

  /* ── Forgot password ────────────────────────────────────────────── */

  const requestForgotOtp = (email: string) => {
    const u = findUserByEmail(email)
    if (!u) return { ok: false, error: 'ไม่พบบัญชีที่ใช้อีเมลนี้' }
    const code = generateOTP()
    setOtp(code)
    setOtpTargetEmail(email)
    setOtpPurpose('forgot')
    console.info('[OTP] Forgot password code for', email, ':', code)
    return { ok: true }
  }

  const confirmForgotAndReset = (input: string, newPassword: string) => {
    if (!otp || !otpTargetEmail)
      return { ok: false, error: 'ไม่พบรายการรีเซ็ต กรุณาขอใหม่อีกครั้ง' }
    if (input !== otp)
      return { ok: false, error: 'รหัส OTP ไม่ถูกต้อง กรุณาลองอีกครั้ง' }
    const ok = resetUserPassword(otpTargetEmail, newPassword)
    if (!ok) return { ok: false, error: 'ไม่สามารถรีเซ็ตรหัสผ่านได้' }
    setOtp(null)
    setOtpTargetEmail(null)
    return { ok: true }
  }

  /* ── Login ──────────────────────────────────────────────────────── */

  const login = (email: string, password: string, rememberMe: boolean) => {
    const u = verifyUserLogin(email, password)
    if (!u) return { ok: false, error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' }
    if (!u.verified)
      return { ok: false, error: 'บัญชียังไม่ได้รับการยืนยัน OTP' }
    setAuthUser(u, rememberMe)
    setSessionCookie(u.email)
    setUser(u)
    return { ok: true }
  }

  /* ── Cancel OTP ─────────────────────────────────────────────────── */

  const cancelOtpFlow = () => {
    setOtp(null)
    setOtpTargetEmail(null)
  }

  /* ── Context value ──────────────────────────────────────────────── */

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      refresh,
      logout,
      requestSignupOtp,
      verifySignupOtp,
      requestForgotOtp,
      confirmForgotAndReset,
      login,
      updateAccount,
      changePassword,
      deleteAccount,
      cancelOtpFlow,
      otp,
      otpTargetEmail,
      otpPurpose,
    }),
    [user, loading, otp, otpTargetEmail, otpPurpose],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
