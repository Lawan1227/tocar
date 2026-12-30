import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  Volume2,
  XCircle,
} from 'lucide-react'
import type { PedagogicalFeedback } from '../audio/types.ts'

interface FeedbackBannerProps {
  feedback: PedagogicalFeedback
}

export function FeedbackBanner({ feedback }: FeedbackBannerProps) {
  let Icon = Volume2
  let bg = 'var(--surface-elevated)'
  let color = 'var(--ink-muted)'

  switch (feedback.status) {
    case 'correct':
      Icon = CheckCircle2
      bg = 'var(--ok-soft)'
      color = 'var(--ok)'
      break
    case 'sharp':
      Icon = ArrowUp
      bg = 'var(--err-soft)'
      color = 'var(--err)'
      break
    case 'flat':
      Icon = ArrowDown
      bg = 'var(--warn-soft)'
      color = 'var(--warn)'
      break
    case 'wrong':
      Icon = XCircle
      bg = 'var(--err-soft)'
      color = 'var(--err)'
      break
    case 'early':
    case 'late':
      Icon = Clock
      bg = 'var(--warn-soft)'
      color = 'var(--warn)'
      break
    case 'unstable':
      Icon = AlertTriangle
      bg = 'var(--warn-soft)'
      color = 'var(--warn)'
      break
    default:
      Icon = Volume2
      bg = 'var(--surface-elevated)'
      color = 'var(--ink-muted)'
  }

  return (
    <div
      className="flex items-start gap-3 rounded-xl px-4 py-3"
      style={{ backgroundColor: bg }}
      role="status"
      aria-live="polite"
    >
      <Icon className="mt-0.5 h-5 w-5 shrink-0" style={{ color }} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold" style={{ color }}>
          {feedback.titlePt}
        </p>
        <p className="mt-0.5 text-sm leading-snug text-(--ink)">{feedback.tipPt}</p>
      </div>
    </div>
  )
}
