import {
  AlertTriangle,
  CheckCircle2,
  Info,
  XCircle,
} from 'lucide-react';
import type { OperationFeedback } from '../types/nfc';
import { formatShortTime } from '../utils/nfcFormat';

interface StatusFeedbackProps {
  feedback: OperationFeedback | null;
}

export function StatusFeedback({ feedback }: StatusFeedbackProps) {
  if (!feedback) return null;

  const styleByTone = {
    idle: {
      container: 'bg-[#F8FAFC] border-[#E2E6EC] text-[#334155]',
      icon: Info,
      iconClass: 'text-[#64748B]',
    },
    info: {
      container: 'bg-[#F0F6FF] border-[#BFDBFE] text-[#1E3A8A]',
      icon: Info,
      iconClass: 'text-[#2563EB]',
    },
    success: {
      container: 'bg-[#F0FDF4] border-[#BBF7D0] text-[#14532D]',
      icon: CheckCircle2,
      iconClass: 'text-[#16A34A]',
    },
    warning: {
      container: 'bg-[#FFFBEB] border-[#FDE68A] text-[#78350F]',
      icon: AlertTriangle,
      iconClass: 'text-[#D97706]',
    },
    error: {
      container: 'bg-[#FEF2F2] border-[#FECACA] text-[#7F1D1D]',
      icon: XCircle,
      iconClass: 'text-[#DC2626]',
    },
  } as const;

  const theme = styleByTone[feedback.tone];
  const Icon = theme.icon;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-start gap-3 rounded-xl border px-4 py-3.5 text-sm ${theme.container}`}
    >
      <Icon className={`w-5 h-5 mt-0.5 shrink-0 ${theme.iconClass}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-semibold leading-snug">{feedback.title}</p>
          <span className="text-xs opacity-70 tabular-nums shrink-0">
            {formatShortTime(feedback.timestamp)}
          </span>
        </div>
        {feedback.detail ? (
          <p className="mt-1 leading-relaxed opacity-90 break-words">
            {feedback.detail}
          </p>
        ) : null}
        {feedback.uid ? (
          <p className="mt-1.5 text-xs opacity-80">
            タグ識別番号:{' '}
            <span className="font-mono tabular-nums">{feedback.uid}</span>
          </p>
        ) : null}
      </div>
    </div>
  );
}
