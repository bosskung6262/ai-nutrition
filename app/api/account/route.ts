import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { z } from 'zod'
import { getDb, isSupabaseConfigError, stableUserId } from '@/lib/supabase/data'
import { SESSION_COOKIE, sessionCookieOptions, signSession, verifySession } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Password fields are accepted for contract completeness. Password hashes are
 * kept client-side only (`lib/store.ts` localStorage), so the server can never
 * re-verify `currentPassword` — the browser does the real check via
 * `AuthProvider.changePassword` and only the identical-password guard applies here.
 */
const patchSchema = z.object({
  name: z.string().trim().min(1, 'กรุณากรอกชื่อ-นามสกุล').max(80).optional(),
  email: z.string().trim().email('อีเมลไม่ถูกต้อง').optional(),
  currentPassword: z.string().min(1).optional(),
  newPassword: z.string().min(6, 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร').optional(),
})

/** Resolve the caller's identity from the signed session cookie (never from the request body). */
async function sessionEmail(): Promise<string | null> {
  const cookieStore = await cookies()
  return verifySession(cookieStore.get(SESSION_COOKIE)?.value)
}

export async function PATCH(req: Request) {
  const STEP = '[PATCH /api/account]'
  try {
    const email = await sessionEmail()
    if (!email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const parsed = patchSchema.safeParse(await req.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' },
        { status: 400 },
      )
    }
    const { name, email: rawEmail, currentPassword, newPassword } = parsed.data

    if (currentPassword && newPassword && currentPassword === newPassword) {
      return NextResponse.json(
        { error: 'รหัสผ่านใหม่ต้องไม่เหมือนรหัสผ่านปัจจุบัน' },
        { status: 400 },
      )
    }

    const db = getDb()
    const oldId = await stableUserId(email)
    const nextEmail = rawEmail?.toLowerCase()
    const updated: { email: string; name?: string } = { email }

    if (name) {
      // `profiles` stores no email — the display name lives in `full_name`.
      const { error } = await db.from('profiles').update({ full_name: name }).eq('id', oldId)
      if (error) {
        console.error(`${STEP} name update error:`, error.message, error.code)
        throw error
      }
      updated.name = name
    }

    if (nextEmail && nextEmail !== email) {
      const newId = await stableUserId(nextEmail)
      // Uniqueness: a profile already owned by the target identity means it is taken.
      const { data: clash } = await db.from('profiles').select('id').eq('id', newId).maybeSingle()
      if (clash) {
        return NextResponse.json({ error: 'อีเมลนี้ถูกใช้งานแล้ว' }, { status: 409 })
      }

      // `profiles` is keyed by the derived uuid (no email column) — re-key the row
      // so the health profile survives the identity change.
      const { data: oldProfile } = await db.from('profiles').select('*').eq('id', oldId).maybeSingle()
      if (oldProfile) {
        const row = { ...(oldProfile as Record<string, unknown>) }
        delete row.id
        const { error: moveError } = await db.from('profiles').upsert({ ...row, id: newId })
        if (moveError) {
          console.error(`${STEP} profile re-key error:`, moveError.message)
          throw moveError
        }
        await db.from('profiles').delete().eq('id', oldId)
      }

      // Migrate every row the old email owns to the new one.
      const results = await Promise.all([
        db.from('saved_meals').update({ user_email: nextEmail }).eq('user_email', email),
        db.from('quota').update({ user_email: nextEmail }).eq('user_email', email),
        db.from('meal_plans').update({ user_email: nextEmail }).eq('user_email', email),
        db.from('meal_playlists').update({ created_by_email: nextEmail }).eq('created_by_email', email),
      ])
      const failed = results.find((r) => r.error)?.error
      if (failed) {
        console.error(`${STEP} migrate error:`, failed.message)
        throw failed
      }
      updated.email = nextEmail
    }

    // Re-mint the signed cookie so the proxy sees the new identity at once.
    if (updated.email !== email) {
      const token = await signSession(updated.email)
      const store = await cookies()
      store.set(SESSION_COOKIE, token, sessionCookieOptions)
    }

    console.info(`${STEP} Updated account for ${email} → ${updated.email}`)
    return NextResponse.json({ ok: true, user: updated }, { status: 200 })
  } catch (error: unknown) {
    if (isSupabaseConfigError(error)) {
      console.error(`${STEP} Supabase is not configured`)
      return NextResponse.json({ error: error.message }, { status: 503 })
    }
    const msg = error instanceof Error ? error.message : String(error)
    console.error(`${STEP} Unhandled error:`, msg, error)
    return NextResponse.json(
      {
        error: 'ไม่สามารถอัปเดตบัญชีได้ในขณะนี้',
        detail: process.env.NODE_ENV === 'development' ? msg : undefined,
      },
      { status: 500 },
    )
  }
}

export async function DELETE() {
  const STEP = '[DELETE /api/account]'
  try {
    const email = await sessionEmail()
    if (!email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const db = getDb()
    const userId = await stableUserId(email)
    const results = await Promise.all([
      db.from('saved_meals').delete().eq('user_email', email),
      db.from('meal_plans').delete().eq('user_email', email),
      db.from('meal_playlists').delete().eq('created_by_email', email),
      db.from('quota').delete().eq('user_email', email),
      db.from('profiles').delete().eq('id', userId),
    ])
    const failed = results.find((r) => r.error)?.error
    if (failed) {
      console.error(`${STEP} delete error:`, failed.message)
      throw failed
    }

    const store = await cookies()
    store.set(SESSION_COOKIE, '', { ...sessionCookieOptions, maxAge: 0 })

    console.info(`${STEP} Deleted account for ${email}`)
    return NextResponse.json({ ok: true }, { status: 200 })
  } catch (error: unknown) {
    if (isSupabaseConfigError(error)) {
      console.error(`${STEP} Supabase is not configured`)
      return NextResponse.json({ error: error.message }, { status: 503 })
    }
    const msg = error instanceof Error ? error.message : String(error)
    console.error(`${STEP} Unhandled error:`, msg, error)
    return NextResponse.json(
      {
        error: 'ไม่สามารถลบบัญชีได้ในขณะนี้',
        detail: process.env.NODE_ENV === 'development' ? msg : undefined,
      },
      { status: 500 },
    )
  }
}
