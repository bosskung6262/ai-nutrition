'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Beef,
  BookmarkPlus,
  CakeSlice,
  Camera,
  Candy,
  Check,
  CupSoda,
  Droplet,
  Flame,
  ImagePlus,
  Loader2,
  Plus,
  RotateCcw,
  ScanLine,
  Soup,
  Sparkles,
  Trash2,
  Utensils,
  Wheat,
  X,
} from 'lucide-react'
import { useModalA11y } from '@/lib/use-modal-a11y'
import type {
  ScanFoodCategory,
  ScanFoodIngredient,
  ScanFoodPortion,
  ScanFoodResult,
  ScanFoodSweetness,
} from '@/types/scan-food'

interface FoodScannerModalProps {
  /** Called after a successful save so the parent can refresh its meal list. */
  onSaved?: (result: ScanFoodResult) => void
  onClose: () => void
}

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2'

type MealTime = 'breakfast' | 'lunch' | 'dinner' | 'snack'

const MEAL_TIMES: ReadonlyArray<{ id: MealTime; label: string; icon: typeof Flame }> = [
  { id: 'breakfast', label: 'เช้า', icon: Flame },
  { id: 'lunch', label: 'เที่ยง', icon: Utensils },
  { id: 'dinner', label: 'เย็น', icon: Soup },
  { id: 'snack', label: 'ของว่าง', icon: Candy },
]

const CATEGORIES: ReadonlyArray<{ id: ScanFoodCategory; label: string; icon: typeof Flame }> = [
  { id: 'main_dish', label: 'จานหลัก', icon: Utensils },
  { id: 'beverage', label: 'เครื่องดื่ม', icon: CupSoda },
  { id: 'snack', label: 'ของหวาน / ของว่าง', icon: CakeSlice },
]

const PORTIONS: ReadonlyArray<{ id: ScanFoodPortion; label: string; factor: string }> = [
  { id: 'small', label: 'จานเล็ก', factor: '0.75x' },
  { id: 'regular', label: 'จานปกติ', factor: '1.0x' },
  { id: 'large', label: 'จานใหญ่', factor: '1.25x' },
]

const SWEETNESS_LEVELS: ReadonlyArray<ScanFoodSweetness> = ['0%', '25%', '50%', '100%']

/** Best-guess slot from the wall clock; the user can still override it. */
function guessMealTime(): MealTime {
  const hour = new Date().getHours()
  if (hour < 11) return 'breakfast'
  if (hour < 16) return 'lunch'
  return 'dinner'
}

/** An ingredient row the user can edit in place. */
type EditableIngredient = { id: string; name: string; calories: number; weight_g: number }

/** Coerce any AI/JSON value to a finite number >= 0; bad input collapses to 0 (never NaN). */
function toNumber(value: unknown): number {
  const n = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''))
  return Number.isFinite(n) ? Math.max(0, n) : 0
}

/** First present, parseable candidate wins — reads flat and nested API shapes alike. */
function firstNumber(...values: unknown[]): number {
  for (const value of values) {
    if (value === null || value === undefined || value === '') continue
    const n = typeof value === 'number' ? value : Number.parseFloat(String(value))
    if (Number.isFinite(n)) return Math.max(0, n)
  }
  return 0
}

/**
 * Normalise the `/api/scan-food` payload into the shared `ScanFoodResult`.
 * Accepts both the current nested shape (`totalNutrition.*`) and a flat shape
 * (`caloriesKcal`, …), and guarantees every number is finite so the tiles
 * can never render "NaN".
 */
function normalizeScanResult(raw: unknown): ScanFoodResult {
  const data = (raw ?? {}) as Record<string, unknown>
  const total = (data.totalNutrition ?? data.macronutrients ?? {}) as Record<string, unknown>

  const ingredientsRaw = Array.isArray(data.ingredients) ? data.ingredients : []
  const ingredients: ScanFoodIngredient[] = ingredientsRaw.map((entry) => {
    const item = (entry ?? {}) as Record<string, unknown>
    return {
      name: String(item.name ?? '').trim() || 'ไม่ทราบชื่อ',
      calories: firstNumber(item.calories, item.calories_kcal, item.kcal),
      weight_g: firstNumber(item.weight_g, item.weight, item.grams),
    }
  })

  const healthTags = Array.isArray(data.healthTags)
    ? data.healthTags.map((tag) => String(tag).trim()).filter(Boolean).slice(0, 8)
    : []

  return {
    foodName: String(data.foodName ?? '').trim() || 'เมนูที่สแกน',
    totalNutrition: {
      caloriesKcal: firstNumber(data.caloriesKcal, total.caloriesKcal, total.calories, data.kcal),
      protein_g: firstNumber(data.protein_g, total.protein_g, total.protein),
      carbs_g: firstNumber(data.carbs_g, total.carbs_g, total.carbs),
      fat_g: firstNumber(data.fat_g, total.fat_g, total.fat),
    },
    ingredients,
    healthTags,
    healthNote: String(data.healthNote ?? data.safetyNote ?? '').trim(),
  }
}

/** One nutrition tile — Lucide icon + large value + Thai label. */
function NutritionCard({
  icon: Icon,
  label,
  value,
  unit,
  tone = 'default',
}: {
  icon: typeof Flame
  label: string
  value: number
  unit: string
  tone?: 'default' | 'primary'
}) {
  const shell =
    tone === 'primary'
      ? 'border-[var(--primary)]/30 bg-[var(--primary)]/5'
      : 'border-[var(--border)] bg-[var(--bg)]'
  return (
    <div className={`flex flex-col items-center justify-center rounded-2xl border p-3.5 text-center ${shell}`}>
      <Icon className="h-4 w-4 text-[var(--primary)]" />
      <div className="mt-1.5 font-[var(--font-kanit)] text-2xl leading-none font-bold tabular-nums text-[var(--foreground)]">
        {Math.round(value).toLocaleString()}
      </div>
      <div className="mt-1 text-[11px] leading-tight font-medium text-[var(--muted)]">
        {label} · {unit}
      </div>
    </div>
  )
}

/**
 * "สแกนอาหาร" flow — attach optional context, take or pick a food photo, POST it
 * to `/api/scan-food`, then review and edit the breakdown before saving.
 * All AI work happens server-side; this component owns form + review state.
 */
export function FoodScannerModal({ onSaved, onClose }: FoodScannerModalProps) {
  const cardRef = useRef<HTMLDivElement>(null)
  useModalA11y(cardRef, onClose)

  const [preview, setPreview] = useState<string | null>(null)
  const [scanning, setScanning] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const [result, setResult] = useState<ScanFoodResult | null>(null)
  const [ingredients, setIngredients] = useState<EditableIngredient[]>([])
  const [showAdd, setShowAdd] = useState(false)
  const [draft, setDraft] = useState({ name: '', calories: '', weight: '' })

  // Optional pre-scan context.
  const [category, setCategory] = useState<ScanFoodCategory>('main_dish')
  const [sweetness, setSweetness] = useState<ScanFoodSweetness>('0%')
  const [portion, setPortion] = useState<ScanFoodPortion>('regular')
  const [dishName, setDishName] = useState('')
  const [notes, setNotes] = useState('')

  const [mealTime, setMealTime] = useState<MealTime>(guessMealTime)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  // Revoke the previous object URL whenever the preview changes or unmounts.
  useEffect(() => {
    if (!preview) return
    return () => URL.revokeObjectURL(preview)
  }, [preview])

  // Simulated progress: 30% while reading the image → 70% analysing nutrition
  // → crawl to 95%, where it waits for the real response. `analyze` snaps it to 100.
  useEffect(() => {
    if (!scanning) return
    const startedAt = Date.now()
    const timer = setInterval(() => {
      const elapsed = Date.now() - startedAt
      const ceiling = elapsed < 650 ? 30 : elapsed < 1700 ? 70 : 95
      setProgress((prev) => (prev >= ceiling ? prev : Math.min(ceiling, prev + 3)))
    }, 80)
    return () => clearInterval(timer)
  }, [scanning])

  const progressLabel =
    progress >= 100
      ? 'สรุปผลเรียบร้อย'
      : progress >= 70
        ? 'กำลังวิเคราะห์โภชนาการ'
        : progress >= 30
          ? 'กำลังสแกนภาพอาหาร'
          : 'กำลังอ่านไฟล์รูปภาพ'

  // Totals follow the edited ingredients: macros keep the AI's ratios and scale
  // with the new calorie sum, so edits stay self-consistent.
  const originalTotal = result?.totalNutrition
  // Sum via the NaN-safe helper so a stray/blank edit can never poison the totals.
  const editedCalories = ingredients.reduce((sum, item) => sum + toNumber(item.calories), 0)
  const baseCalories = toNumber(originalTotal?.caloriesKcal)
  const scale = baseCalories > 0 ? editedCalories / baseCalories : 1
  const totals = useMemo(() => {
    if (!originalTotal) return null
    return {
      caloriesKcal: Math.round(toNumber(editedCalories)),
      protein_g: Math.round(toNumber(originalTotal.protein_g) * scale),
      carbs_g: Math.round(toNumber(originalTotal.carbs_g) * scale),
      fat_g: Math.round(toNumber(originalTotal.fat_g) * scale),
    }
  }, [originalTotal, editedCalories, scale])

  const analyze = async (file: File) => {
    setScanning(true)
    setProgress(0)
    setError(null)
    setResult(null)
    setSaved(false)
    setPreview(URL.createObjectURL(file))
    try {
      const form = new FormData()
      form.append('image', file)
      form.append('category', category)
      if (category === 'beverage') form.append('sweetness', sweetness)
      form.append('portionSize', portion)
      if (dishName.trim()) form.append('userDishName', dishName.trim())
      if (notes.trim()) form.append('userIngredients', notes.trim())

      const res = await fetch('/api/scan-food', {
        method: 'POST',
        body: form,
        credentials: 'same-origin',
      })
      const payload = (await res.json().catch(() => null)) as (Record<string, unknown> & { error?: string }) | null
      if (!res.ok || !payload || payload.error) {
        throw new Error((payload?.error as string) || `วิเคราะห์ภาพไม่สำเร็จ (HTTP ${res.status})`)
      }
      const data = normalizeScanResult(payload)
      // Snap to 100% and hold briefly so the bar visibly completes.
      setProgress(100)
      await new Promise((resolve) => setTimeout(resolve, 280))
      setResult(data)
      setIngredients(
        data.ingredients.map((item) => ({
          id: crypto.randomUUID(),
          name: item.name,
          calories: item.calories,
          weight_g: item.weight_g,
        })),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถวิเคราะห์ภาพได้ในขณะนี้')
    } finally {
      setScanning(false)
    }
  }

  const updateWeight = (id: string, raw: string) => {
    const weight = toNumber(raw)
    setIngredients((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item
        const perGram = item.weight_g > 0 ? toNumber(item.calories) / item.weight_g : 0
        return { ...item, weight_g: weight, calories: Math.round(perGram * weight) }
      }),
    )
  }

  const removeIngredient = (id: string) =>
    setIngredients((prev) => prev.filter((item) => item.id !== id))

  const addIngredient = () => {
    const name = draft.name.trim()
    if (!name) return
    const calories = toNumber(draft.calories)
    const weight = toNumber(draft.weight)
    setIngredients((prev) => [...prev, { id: crypto.randomUUID(), name, calories, weight_g: weight }])
    setDraft({ name: '', calories: '', weight: '' })
    setShowAdd(false)
  }

  const onFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    // Reset so picking the same file again still fires `change`.
    event.target.value = ''
    if (file) void analyze(file)
  }

  const rescan = () => {
    setResult(null)
    setIngredients([])
    setPreview(null)
    setError(null)
    setSaved(false)
    setShowAdd(false)
    setProgress(0)
  }

  /**
   * Save the reviewed dish into `saved_meals`. The endpoint expects the
   * `Recipe` envelope, so the numbers are mapped into it and the ingredient
   * rows become the human-readable strings the dashboard renders.
   */
  const onSave = async () => {
    if (!result || !totals || saving || saved) return
    if (totals.caloriesKcal <= 0 || ingredients.length === 0) return
    setSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/saved-meals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          mealTime,
          recipe: {
            rank: 'สแกนจากรูป',
            rankNum: 1,
            label: result.healthTags.join(' · ') || 'สแกนจากรูปภาพ',
            tone: 'sage',
            title: result.foodName || 'อาหารจากการสแกน',
            time: '',
            kcal: totals.caloriesKcal,
            macros: [`${totals.protein_g}g`, `${totals.carbs_g}g`, `${totals.fat_g}g`],
            ingredients: ingredients.map(
              (item) => `${item.name} ${Math.round(item.weight_g)} ก. (${item.calories} kcal)`,
            ),
            allergens: [],
            steps: [],
            safetyNote: result.healthNote,
          },
        }),
      })
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || `บันทึกไม่สำเร็จ (HTTP ${res.status})`)
      }
      setSaved(true)
      onSaved?.(result)
      // Let the success state render briefly, then close automatically.
      setTimeout(onClose, 900)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกเมนูได้ในขณะนี้')
    } finally {
      setSaving(false)
    }
  }

  const canSave = Boolean(result && totals && totals.caloriesKcal > 0 && ingredients.length > 0)

  const chip = (active: boolean) =>
    `inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${FOCUS_RING} ${
      active
        ? 'border-transparent bg-[var(--primary)] text-white'
        : 'border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--foreground)]'
    }`

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="scan-food-title">
      <div
        ref={cardRef}
        // `.modal-card` in globals.css is unlayered, so its width/padding/overflow
        // beat every Tailwind utility — the inline style carries the real sizing.
        className="modal-card relative flex w-[95vw] max-w-2xl max-h-[90vh] flex-col overflow-hidden p-0"
        style={{ textAlign: 'left', width: 'min(672px, 95vw)', maxHeight: '90vh', padding: 0, overflow: 'hidden' }}
      >
        <button className={`modal-close ${FOCUS_RING}`} onClick={onClose} aria-label="ปิด">
          <X />
        </button>

        {/* ---- Fixed header ---- */}
        <div className="flex shrink-0 items-center gap-2.5 border-b border-[var(--border)] p-4 pr-14 sm:p-5 sm:pr-14">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--accent)]/25 text-[var(--primary-dark)]">
            <ScanLine className="h-4 w-4" />
          </span>
          <div className="flex flex-col">
            <span className="text-[10px] font-bold tracking-wider text-[#708c77] uppercase">Food Scanner</span>
            <h2
              id="scan-food-title"
              className="font-[var(--font-kanit)] text-lg font-semibold text-[var(--foreground)]"
            >
              สแกนโภชนาการจากรูปอาหาร
            </h2>
          </div>
        </div>

        {/* ---- Scrollable body ---- */}
        <div className="min-h-0 flex-1 space-y-5 overflow-x-hidden overflow-y-auto p-4 sm:p-6">
          {!result ? (
            <>
              {/* ---- Pre-scan context ---- */}
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
                <div className="mb-3 flex items-center gap-2 text-[11px] font-bold tracking-wider text-[var(--muted)] uppercase">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" />
                  ข้อมูลก่อนสแกน (ไม่บังคับ)
                </div>

                <div className="mb-4">
                  <span className="mb-2 block text-xs font-medium text-[var(--foreground)]">ประเภทอาหาร</span>
                  <div className="flex flex-wrap gap-2">
                    {CATEGORIES.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={chip(category === item.id)}
                        aria-pressed={category === item.id}
                        onClick={() => setCategory(item.id)}
                        disabled={scanning}
                      >
                        <item.icon className="h-3.5 w-3.5" />
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                {category === 'beverage' && (
                  <div className="mb-4">
                    <span className="mb-2 block text-xs font-medium text-[var(--foreground)]">ระดับความหวาน</span>
                    <div className="flex flex-wrap gap-2">
                      {SWEETNESS_LEVELS.map((level) => (
                        <button
                          key={level}
                          type="button"
                          className={chip(sweetness === level)}
                          aria-pressed={sweetness === level}
                          onClick={() => setSweetness(level)}
                          disabled={scanning}
                        >
                          <Candy className="h-3.5 w-3.5" />
                          {level}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mb-4">
                  <span className="mb-2 block text-xs font-medium text-[var(--foreground)]">ขนาดจาน</span>
                  <div className="flex flex-wrap gap-2">
                    {PORTIONS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={chip(portion === item.id)}
                        aria-pressed={portion === item.id}
                        onClick={() => setPortion(item.id)}
                        disabled={scanning}
                      >
                        {item.label}
                        <span className="opacity-70">({item.factor})</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-[var(--foreground)]">ชื่อเมนู (ถ้าทราบ)</span>
                    <input
                      className="input-field"
                      placeholder="เช่น ผัดไทยกุ้งสด"
                      value={dishName}
                      onChange={(e) => setDishName(e.target.value)}
                      maxLength={120}
                      disabled={scanning}
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-[var(--foreground)]">
                      วัตถุดิบเพิ่มเติม / โน้ตกำกับ
                    </span>
                    <input
                      className="input-field"
                      placeholder="เช่น น้ำมันน้อย, ใช้อกไก่"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      maxLength={300}
                      disabled={scanning}
                    />
                  </label>
                </div>
              </div>

              {/* ---- Image picker (triggers the scan) ---- */}
              <label
                className={`relative flex min-h-[190px] cursor-pointer items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--bg)] transition-colors hover:border-[var(--primary)]/50 ${
                  scanning ? 'pointer-events-none' : ''
                }`}
              >
                {preview ? (
                  // eslint-disable-next-line @next/next/no-img-element -- local blob URL, not a remote asset
                  <img src={preview} alt="ตัวอย่างภาพอาหาร" className="max-h-[260px] w-full object-cover" />
                ) : (
                  <div className="flex flex-col items-center gap-3 px-6 py-9 text-center">
                    <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[var(--surface)] text-[var(--primary)]">
                      <ImagePlus className="h-7 w-7" />
                    </span>
                    <div>
                      <div className="text-sm font-semibold text-[var(--foreground)]">แตะเพื่อถ่ายหรือเลือกรูป</div>
                      <p className="mt-1 text-xs text-[var(--muted)]">รองรับไฟล์ภาพไม่เกิน 8 MB</p>
                    </div>
                  </div>
                )}

                {/* ---- Scanning overlay: animated progress bar ---- */}
                {scanning && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[var(--surface)]/85 px-6 backdrop-blur-sm">
                    <div className="w-full max-w-xs">
                      <div className="mb-2 flex items-center justify-between gap-3 text-xs font-semibold text-[var(--primary)]">
                        <span className="inline-flex items-center gap-1.5">
                          <ScanLine className="h-3.5 w-3.5 animate-pulse" />
                          กำลังสแกน
                        </span>
                        <span className="tabular-nums">{progress}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--border)]">
                        <div
                          className="h-full rounded-full bg-[var(--primary)] transition-[width] duration-300 ease-out"
                          style={{ width: `${progress}%` }}
                          role="progressbar"
                          aria-valuenow={progress}
                          aria-valuemin={0}
                          aria-valuemax={100}
                        />
                      </div>
                      <p className="mt-3 text-center text-xs text-[var(--muted)]">
                        {progressLabel}... {progress}%
                      </p>
                    </div>
                  </div>
                )}

                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="sr-only"
                  onChange={onFileChange}
                  disabled={scanning}
                />
              </label>
            </>
          ) : (
            <>
              {/* ---- Result: name + badges ---- */}
              <div className="flex items-start gap-3">
                {preview && (
                  // eslint-disable-next-line @next/next/no-img-element -- local blob URL, not a remote asset
                  <img
                    src={preview}
                    alt="ภาพอาหารที่สแกน"
                    className="h-16 w-16 shrink-0 rounded-2xl border border-[var(--border)] object-cover"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <h3 className="flex items-center gap-2 font-[var(--font-kanit)] text-xl font-semibold text-[var(--foreground)]">
                    <Utensils className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                    <span className="truncate">{result.foodName}</span>
                  </h3>
                  {result.healthTags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {result.healthTags.map((tag) => (
                        <span
                          key={tag}
                          className="tag-pill inline-flex items-center gap-1 border-none bg-primary/10 px-2.5 py-1 text-[10px] text-primary"
                        >
                          <Sparkles className="h-3 w-3" />
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* ---- Total nutrition: 2 cols mobile / 4 cols desktop ---- */}
              {totals && (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <NutritionCard icon={Flame} label="แคลอรี" value={totals.caloriesKcal} unit="kcal" tone="primary" />
                  <NutritionCard icon={Wheat} label="คาร์บ" value={totals.carbs_g} unit="g" />
                  <NutritionCard icon={Beef} label="โปรตีน" value={totals.protein_g} unit="g" />
                  <NutritionCard icon={Droplet} label="ไขมัน" value={totals.fat_g} unit="g" />
                </div>
              )}

              {result.healthNote && (
                <p className="rounded-xl bg-[var(--accent)]/20 p-3 text-xs leading-relaxed text-[var(--primary-dark)]">
                  {result.healthNote}
                </p>
              )}

              {/* ---- Ingredient breakdown (editable, mobile-first) ---- */}
              <div>
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[var(--foreground)]">ส่วนประกอบที่ตรวจพบ</span>
                  <span className="text-[11px] text-[var(--muted)]">{ingredients.length} รายการ</span>
                </div>

                <div className="space-y-2">
                  {ingredients.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5 sm:flex-row sm:items-center sm:gap-2.5"
                    >
                      <input
                        className="input-field w-full text-sm sm:min-w-0 sm:flex-1"
                        value={item.name}
                        onChange={(e) =>
                          setIngredients((prev) =>
                            prev.map((row) => (row.id === item.id ? { ...row, name: e.target.value } : row)),
                          )
                        }
                        maxLength={80}
                        aria-label="ชื่อส่วนประกอบ"
                      />
                      <div className="flex items-center gap-2 sm:shrink-0">
                        <div className="flex items-center gap-1">
                          <input
                            className="input-field h-9 w-20 text-right text-sm"
                            type="number"
                            min={0}
                            step={5}
                            value={item.weight_g}
                            onChange={(e) => updateWeight(item.id, e.target.value)}
                            aria-label={`น้ำหนัก ${item.name} (กรัม)`}
                          />
                          <span className="text-[11px] text-[var(--muted)]">ก.</span>
                        </div>
                        <span className="ml-auto text-sm font-semibold tabular-nums text-[var(--foreground)] sm:ml-0 sm:w-16 sm:text-right sm:text-xs">
                          {item.calories} kcal
                        </span>
                        <button
                          type="button"
                          onClick={() => removeIngredient(item.id)}
                          className={`grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--color-danger)]/10 text-[var(--color-danger)] ${FOCUS_RING}`}
                          aria-label={`ลบ ${item.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {showAdd ? (
                  <div className="mt-2 flex flex-col gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--bg)] p-2.5 sm:flex-row sm:items-center">
                    <input
                      className="input-field w-full text-sm sm:min-w-0 sm:flex-1"
                      placeholder="ชื่อส่วนประกอบ"
                      value={draft.name}
                      onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                      maxLength={80}
                      autoFocus
                    />
                    <div className="flex items-center gap-2">
                      <input
                        className="input-field h-9 w-24 text-right text-sm"
                        type="number"
                        min={0}
                        placeholder="กรัม"
                        value={draft.weight}
                        onChange={(e) => setDraft((d) => ({ ...d, weight: e.target.value }))}
                      />
                      <input
                        className="input-field h-9 w-24 text-right text-sm"
                        type="number"
                        min={0}
                        placeholder="kcal"
                        value={draft.calories}
                        onChange={(e) => setDraft((d) => ({ ...d, calories: e.target.value }))}
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className={`btn-primary h-9 px-4 text-xs ${FOCUS_RING}`}
                        onClick={addIngredient}
                        disabled={!draft.name.trim()}
                      >
                        เพิ่ม
                      </button>
                      <button
                        type="button"
                        className={`btn-ghost h-9 px-4 text-xs ${FOCUS_RING}`}
                        onClick={() => {
                          setShowAdd(false)
                          setDraft({ name: '', calories: '', weight: '' })
                        }}
                      >
                        ยกเลิก
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    className={`mt-2 inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-[var(--primary)] ${FOCUS_RING}`}
                    onClick={() => setShowAdd(true)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    เพิ่มส่วนประกอบ
                  </button>
                )}
              </div>

              {/* ---- Meal type ---- */}
              <div>
                <span className="mb-2 block text-xs font-medium text-[var(--foreground)]">บันทึกเป็นมื้อใด</span>
                <div className="flex flex-wrap gap-2">
                  {MEAL_TIMES.map((slot) => (
                    <button
                      key={slot.id}
                      type="button"
                      className={chip(mealTime === slot.id)}
                      aria-pressed={mealTime === slot.id}
                      onClick={() => setMealTime(slot.id)}
                      disabled={saving || saved}
                    >
                      <slot.icon className="h-3.5 w-3.5" />
                      {slot.label}
                    </button>
                  ))}
                </div>
              </div>

              <p className="text-[11px] text-[var(--muted)]">
                * ค่าประมาณจากภาพ อาจคลาดเคลื่อนตามปริมาณและส่วนผสมจริง — แก้ไขน้ำหนักด้านบนเพื่อปรับตัวเลขได้
              </p>
            </>
          )}

          {error && (
            <p className="flex items-start gap-2 rounded-xl bg-[var(--color-danger)]/10 p-3 text-xs text-[var(--color-danger)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </p>
          )}
        </div>

        {/* ---- Fixed footer actions ---- */}
        <div className="flex shrink-0 flex-col gap-2.5 border-t border-[var(--border)] p-4 sm:flex-row sm:p-5">
          {result ? (
            <>
              <button
                className={`btn-primary flex-1 ${FOCUS_RING}`}
                onClick={() => void onSave()}
                disabled={saving || saved || !canSave}
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : saved ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <BookmarkPlus className="h-4 w-4" />
                )}
                {saving ? 'กำลังบันทึก...' : saved ? 'บันทึกแล้ว' : 'บันทึกเข้าเมนูของฉัน'}
              </button>
              <button
                type="button"
                className={`btn-secondary flex-1 ${FOCUS_RING}`}
                onClick={rescan}
                disabled={saving}
              >
                <RotateCcw className="h-4 w-4" />
                สแกนอีกรูป
              </button>
            </>
          ) : (
            <label
              className={`btn-primary flex-1 ${FOCUS_RING} ${scanning ? 'pointer-events-none opacity-60' : ''}`}
            >
              <Camera className="h-4 w-4" />
              ถ่าย / เลือกรูปเพื่อสแกน
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={onFileChange}
                disabled={scanning}
              />
            </label>
          )}
        </div>
      </div>
    </div>
  )
}
