'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useRouter } from 'next/navigation'
import { AlertCircle, ArrowRight, CheckCircle2, ChefHat, Maximize2 } from 'lucide-react'
import { LoadingModal } from '@/components/LoadingModal'
import { saveResult, setDailyQuota } from '@/lib/store'
import {
  DAILY_QUOTA_MAX,
  type GenerateResponse,
  type Pantry,
  type Profile,
} from '@/lib/types'

/**
 * Global, background-capable AI meal generation.
 *
 * The whole lifecycle (fetch + progress simulation + result + toast) lives in
 * this provider which is mounted once in `app/layout.tsx`. Because the root
 * layout survives client-side navigation, a mobile user can minimize the modal,
 * browse to `/dashboard` or `/smart-swap`, and the request keeps running — the
 * compact floating pill follows them everywhere.
 */

/** Progress milestones; the label shown in the modal / pill. */
const STAGES: { label: string; at: number }[] = [
  { label: 'กำลังวิเคราะห์โภชนาการเป้าหมายของคุณ...', at: 0 },
  { label: 'กำลังกรองอาหารที่แพ้และข้อจำกัดสุขภาพ...', at: 22 },
  { label: 'กำลังจับคู่ส่วนผสมตามช่วงเวลาและเวลาเตรียม...', at: 46 },
  { label: 'กำลังคัดสรรและจัดอันดับ 3 เมนูที่เหมาะสมที่สุด...', at: 72 },
  { label: 'เกือบเสร็จแล้ว กำลังตรวจสอบความปลอดภัย...', at: 90 },
]

export interface GenerationInput {
  profile: Profile
  pantry: Pantry
  mealTimeLabel: string
}

interface ToastState {
  kind: 'success' | 'error'
  message: string
}

interface MealGenerationContextValue {
  isGenerating: boolean
  isMinimized: boolean
  progress: number
  statusMessage: string
  mealTimeLabel: string
  generatedResult: GenerateResponse | null
  error: string | null
  startGeneration: (input: GenerationInput) => void
  minimize: () => void
  expand: () => void
}

const MealGenerationContext = createContext<MealGenerationContextValue | null>(null)

export function MealGenerationProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [isGenerating, setIsGenerating] = useState(false)
  const [isMinimized, setIsMinimized] = useState(false)
  const [progress, setProgress] = useState(0)
  const [mealTimeLabel, setMealTimeLabel] = useState('')
  const [generatedResult, setGeneratedResult] = useState<GenerateResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<ToastState | null>(null)

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastInputRef = useRef<GenerationInput | null>(null)

  const stopProgress = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }, [])

  const showToast = useCallback((next: ToastState) => {
    setToast(next)
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    toastTimerRef.current = setTimeout(
      () => setToast(null),
      next.kind === 'success' ? 9000 : 6500,
    )
  }, [])

  const runGeneration = useCallback(
    async (input: GenerationInput) => {
      lastInputRef.current = input
      stopProgress()
      setError(null)
      setGeneratedResult(null)
      setMealTimeLabel(input.mealTimeLabel)
      setProgress(0)
      setIsMinimized(false)
      setIsGenerating(true)

      intervalRef.current = setInterval(() => {
        setProgress((p) => (p >= 94 ? 94 : Math.min(94, p + Math.random() * 6 + 2)))
      }, 450)

      try {
        const res = await fetch('/api/generate-recipe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profile: input.profile, pantry: input.pantry }),
        })
        const data = (await res.json().catch(() => null)) as
          | (GenerateResponse & {
              error?: string
              quota?: { max: number; used: number }
              _meta?: { remaining: number; usedSoFar: number }
            })
          | null

        if (!res.ok || !data) {
          if (res.status === 429 && data) {
            const used = data.quota?.used ?? data._meta?.usedSoFar ?? DAILY_QUOTA_MAX
            const max = data.quota?.max ?? DAILY_QUOTA_MAX
            setDailyQuota(used, max)
          }
          throw new Error(data?.error || `HTTP ${res.status}`)
        }

        saveResult(data)
        setDailyQuota(data._meta?.usedSoFar ?? 1, DAILY_QUOTA_MAX)
        stopProgress()
        setProgress(100)
        // Hold 100% briefly so the user perceives completion.
        await new Promise((resolve) => setTimeout(resolve, 650))
        setIsGenerating(false)
        setIsMinimized(false)
        setGeneratedResult(data)
        showToast({ kind: 'success', message: 'คัดสรรเมนูอาหารเสร็จเรียบร้อยแล้ว!' })
      } catch (err) {
        stopProgress()
        const raw = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการเชื่อมต่อ AI'
        const message =
          raw.includes('โควต้า') || raw.includes('ความปลอดภัย')
            ? raw
            : 'ไม่สามารถสร้างเมนูได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง (หากซ้ำหลายครั้งอาจเกิดจากปัญหา API Key หรือเครือข่าย)'
        console.error('[meal-generation]', raw, err)
        setIsGenerating(false)
        setIsMinimized(false)
        setError(message)
        showToast({ kind: 'error', message })
      }
    },
    [showToast, stopProgress],
  )

  const startGeneration = useCallback(
    (input: GenerationInput) => {
      void runGeneration(input)
    },
    [runGeneration],
  )

  const minimize = useCallback(() => setIsMinimized(true), [])
  const expand = useCallback(() => setIsMinimized(false), [])

  const dismissToast = useCallback(() => setToast(null), [])

  const goToResults = useCallback(() => {
    setToast(null)
    router.push('/recipes')
  }, [router])

  const retry = useCallback(() => {
    setToast(null)
    if (lastInputRef.current) void runGeneration(lastInputRef.current)
  }, [runGeneration])

  useEffect(
    () => () => {
      stopProgress()
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    },
    [stopProgress],
  )

  const statusMessage = useMemo(() => {
    let label = STAGES[0].label
    for (const stage of STAGES) if (progress >= stage.at) label = stage.label
    return label
  }, [progress])

  const value = useMemo<MealGenerationContextValue>(
    () => ({
      isGenerating,
      isMinimized,
      progress,
      statusMessage,
      mealTimeLabel,
      generatedResult,
      error,
      startGeneration,
      minimize,
      expand,
    }),
    [
      isGenerating,
      isMinimized,
      progress,
      statusMessage,
      mealTimeLabel,
      generatedResult,
      error,
      startGeneration,
      minimize,
      expand,
    ],
  )

  return (
    <MealGenerationContext.Provider value={value}>
      {children}
      {isGenerating && isMinimized && (
        <GenerationPill progress={progress} statusMessage={statusMessage} onExpand={expand} />
      )}
      {isGenerating && !isMinimized && (
        <LoadingModal
          progress={progress}
          statusMessage={statusMessage}
          mealTimeLabel={mealTimeLabel}
          onMinimize={minimize}
        />
      )}
      {toast && (
        <CompletionToast
          toast={toast}
          onAction={toast.kind === 'success' ? goToResults : retry}
          onDismiss={dismissToast}
        />
      )}
    </MealGenerationContext.Provider>
  )
}

/** Compact, mobile-friendly floating pill shown while the modal is minimized. */
function GenerationPill({
  progress,
  statusMessage,
  onExpand,
}: {
  progress: number
  statusMessage: string
  onExpand: () => void
}) {
  return (
    <div className="fixed bottom-4 inset-x-4 z-50 sm:inset-x-auto sm:right-6 sm:w-80">
      <button
        type="button"
        onClick={onExpand}
        aria-label="ขยายหน้าต่างการสร้างเมนู"
        className="block w-full overflow-hidden rounded-2xl bg-[var(--ink-soft)] text-left text-white shadow-[0_16px_40px_rgba(74,87,72,0.35)] transition-transform active:scale-[0.99]"
      >
        <div className="flex items-center gap-3 px-4 py-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/10 text-[var(--accent)]">
            <ChefHat className="size-4 animate-pulse" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold">
              เชฟ AI กำลังสร้างเมนู... {Math.round(progress)}%
            </span>
            <span className="block truncate text-[11px] text-white/70">{statusMessage}</span>
          </span>
          <Maximize2 className="size-4 shrink-0 text-white/70" aria-hidden="true" />
        </div>
        <div className="h-1 w-full bg-white/15">
          <div
            className="h-full rounded-r-full bg-[var(--accent)] transition-[width] duration-500 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      </button>
    </div>
  )
}

/** Completion / error toast, rendered globally so it follows the user. */
function CompletionToast({
  toast,
  onAction,
  onDismiss,
}: {
  toast: ToastState
  onAction: () => void
  onDismiss: () => void
}) {
  const isSuccess = toast.kind === 'success'
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 inset-x-4 z-[60] sm:inset-x-auto sm:right-6 sm:w-96"
    >
      <div className="flex items-start gap-3 rounded-2xl border border-white/60 bg-white p-4 shadow-[0_18px_50px_rgba(74,87,72,0.28)]">
        <span
          className={`grid size-9 shrink-0 place-items-center rounded-full ${
            isSuccess ? 'bg-[var(--color-card)] text-[var(--primary)]' : 'bg-red-50 text-red-600'
          }`}
        >
          {isSuccess ? <CheckCircle2 className="size-5" /> : <AlertCircle className="size-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-snug text-[var(--foreground)]">
            {toast.message}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn-primary px-3.5 py-2 text-xs" onClick={onAction}>
              {isSuccess ? 'ดูเมนูเลย' : 'ลองใหม่'}
              <ArrowRight className="size-3.5" />
            </button>
            <button type="button" className="btn-ghost px-3.5 py-2 text-xs" onClick={onDismiss}>
              ปิด
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function useMealGeneration(): MealGenerationContextValue {
  const ctx = useContext(MealGenerationContext)
  if (!ctx) throw new Error('useMealGeneration must be used within MealGenerationProvider')
  return ctx
}
