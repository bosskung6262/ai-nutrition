'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { SmartSwapInput, SmartSwapResponse } from '@/types/smart-swap'

/** Progress tick cadence. */
const TICK_MS = 240
/** How long the bar holds at 100% before the result swaps in. */
const HOLD_AT_100_MS = 250
/** The bar never passes this until the request actually resolves. */
const CEILING = 95

/**
 * Client binding for POST /api/smart-swap.
 *
 * Identity + quota live in the signed session cookie and are enforced
 * server-side, so this hook only sends the target, goal and the optional
 * per-meal extra restrictions, then surfaces the server's Thai error message
 * (400 / 401 / 429 / 500) to the UI.
 *
 * It also drives a simulated asymptotic `progress` (0–100) so the UI can show a
 * smooth bar while the (multi-second) AI call runs.
 */
export function useSmartSwap() {
  const [data, setData] = useState<SmartSwapResponse | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const holdRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearTimers = useCallback(() => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
    if (holdRef.current !== null) {
      clearTimeout(holdRef.current)
      holdRef.current = null
    }
  }, [])

  // Never let a tick or hold timer outlive the component.
  useEffect(() => clearTimers, [clearTimers])

  const startProgress = useCallback(() => {
    clearTimers()
    setProgress(0)
    intervalRef.current = setInterval(() => {
      setProgress((prev) => {
        if (prev >= CEILING) return prev
        // Fast start → slower middle → crawl near the end, never reaching 100 early.
        const step =
          prev < 45
            ? 3 + Math.random() * 2 //        +3%   … +5%
            : prev < 75
              ? 1.2 + Math.random() * 1 //    +1.2% … +2.2%
              : 0.2 + Math.random() * 0.4 //  +0.2% … +0.6%
        return Math.min(CEILING, prev + step)
      })
    }, TICK_MS)
  }, [clearTimers])

  const generateSwap = useCallback(
    async (input: SmartSwapInput) => {
      setIsLoading(true)
      setError(null)
      startProgress()

      try {
        const res = await fetch('/api/smart-swap', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        })
        const payload = (await res.json().catch(() => null)) as
          | (SmartSwapResponse & { error?: string })
          | null

        if (!res.ok) {
          clearTimers()
          setProgress(0)
          setData(null)
          setError(payload?.error || 'ไม่สามารถวิเคราะห์การเปลี่ยนส่วนผสมได้ กรุณาลองใหม่อีกครั้ง')
          return null
        }

        // Snap to 100% and hold briefly so the bar visibly completes before the
        // result swaps in.
        clearTimers()
        setProgress(100)
        setData(payload)
        await new Promise<void>((resolve) => {
          holdRef.current = setTimeout(resolve, HOLD_AT_100_MS)
        })
        return payload
      } catch {
        clearTimers()
        setProgress(0)
        setData(null)
        setError('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่')
        return null
      } finally {
        clearTimers()
        setIsLoading(false)
        setProgress(0)
      }
    },
    [clearTimers, startProgress],
  )

  return { generateSwap, data, isLoading, error, progress }
}
