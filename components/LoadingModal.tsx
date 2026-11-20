'use client'

import { CheckCircle2, ChefHat, ChevronDown, Clock, Sparkles } from 'lucide-react'

interface LoadingModalProps {
  /** Overall completion 0–100, driven by the global generation context. */
  progress: number
  /** Human-readable current stage, e.g. "กำลังวิเคราะห์โภชนาการ..." */
  statusMessage: string
  mealTimeLabel: string
  /** Tapping "พับเก็บ" (or the backdrop) shrinks to the floating pill. */
  onMinimize: () => void
}

const STAGE_ICONS = [Sparkles, Sparkles, Clock, ChefHat, CheckCircle2]

export function LoadingModal({
  progress,
  statusMessage,
  mealTimeLabel,
  onMinimize,
}: LoadingModalProps) {
  // Pick an icon that matches how far along we are.
  const iconIndex = Math.min(STAGE_ICONS.length - 1, Math.floor((progress / 100) * STAGE_ICONS.length))
  const StageIcon = STAGE_ICONS[iconIndex]

  return (
    <div
      className="modal-overlay"
      role="alertdialog"
      aria-modal="true"
      onClick={onMinimize}
    >
      <div
        className="modal-card relative"
        style={{ textAlign: 'center' }}
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={onMinimize}
          className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-full bg-[rgba(119,136,115,0.08)] px-3 py-2 text-[11px] font-semibold text-[var(--primary)] transition-colors hover:bg-[rgba(119,136,115,0.16)]"
        >
          <ChevronDown className="size-3.5" />
          พับเก็บ
        </button>

        <div style={{ position: 'relative', width: 120, height: 120, margin: '0 auto 22px' }}>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              background:
                'radial-gradient(circle, rgba(161,188,152,0.25) 0%, rgba(161,188,152,0) 70%)',
            }}
            className="animate-pulse-ring"
          />
          <div
            className="animate-chef-bounce"
            style={{
              position: 'relative',
              width: '100%',
              height: '100%',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <svg viewBox="0 0 120 120" width="110" height="110" aria-hidden="true">
              <defs>
                <linearGradient id="chefBody" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#D2DCB6" />
                  <stop offset="100%" stopColor="#A1BC98" />
                </linearGradient>
                <linearGradient id="chefHat" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="100%" stopColor="#F1F3E0" />
                </linearGradient>
              </defs>
              <ellipse cx="60" cy="82" rx="34" ry="28" fill="url(#chefBody)" stroke="#778873" strokeWidth="1.5" />
              <path
                d="M30 72 Q22 58 32 50 L88 50 Q98 58 90 72 Z"
                fill="url(#chefHat)"
                stroke="#778873"
                strokeWidth="1.5"
              />
              <circle cx="40" cy="44" r="6" fill="#FFFFFF" stroke="#778873" strokeWidth="1.2" />
              <circle cx="60" cy="38" r="7" fill="#FFFFFF" stroke="#778873" strokeWidth="1.2" />
              <circle cx="80" cy="44" r="6" fill="#FFFFFF" stroke="#778873" strokeWidth="1.2" />
              <circle cx="49" cy="76" r="2.5" fill="#4a5748" />
              <circle cx="71" cy="76" r="2.5" fill="#4a5748" />
              <path d="M53 88 Q60 94 67 88" stroke="#4a5748" strokeWidth="2" strokeLinecap="round" fill="none" />
              <circle cx="40" cy="86" r="4" fill="#F8B4B4" opacity="0.55" />
              <circle cx="80" cy="86" r="4" fill="#F8B4B4" opacity="0.55" />
            </svg>
          </div>
        </div>
        <h3
          style={{
            fontFamily: 'var(--font-kanit)',
            margin: 0,
            fontSize: 22,
            color: 'var(--foreground)',
          }}
        >
          เชฟ AI กำลังคัดสรรเมนู{mealTimeLabel}
        </h3>
        <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--muted)' }}>
          ที่ปลอดภัยและเหมาะสมที่สุดสำหรับคุณ
        </p>

        <div style={{ marginTop: 26, textAlign: 'left' }}>
          <div className="progress-bar" aria-hidden="true">
            <div className="progress-bar-fill" style={{ width: `${progress}%` }} />
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginTop: 14,
              fontSize: 12,
              color: 'var(--primary)',
              fontWeight: 500,
            }}
          >
            <StageIcon style={{ width: 15, height: 15, flexShrink: 0 }} className="spin" />
            <span>{statusMessage}</span>
          </div>
          <div
            style={{
              marginTop: 18,
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 11,
              color: 'var(--muted)',
            }}
          >
            <span>ทำงานต่อในพื้นหลังได้ · กด &quot;พับเก็บ&quot;</span>
            <span>{Math.round(progress)}%</span>
          </div>
        </div>
      </div>
    </div>
  )
}
