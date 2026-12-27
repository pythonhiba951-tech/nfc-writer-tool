import { useEffect, useState } from 'react';
import { Lock, X, AlertTriangle } from 'lucide-react';

interface LockConfirmModalProps {
  open: boolean;
  isBusy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function LockConfirmModal({
  open,
  isBusy,
  onCancel,
  onConfirm,
}: LockConfirmModalProps) {
  const [understood, setUnderstood] = useState(false);

  useEffect(() => {
    if (open) {
      setUnderstood(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isBusy) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isBusy, onCancel, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lock-dialog-title"
      onClick={() => {
        if (!isBusy) onCancel();
      }}
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl border border-[#E2E6EC] p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#FEF2F2] text-[#B91C1C] shrink-0">
              <Lock className="w-5 h-5" aria-hidden="true" />
            </span>
            <h3
              id="lock-dialog-title"
              className="text-lg font-semibold text-[#111827] leading-snug"
            >
              タグをロックしますか？
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            aria-label="閉じる"
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#111827] hover:bg-[#F1F5F9] transition-colors disabled:opacity-50"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-4 text-sm text-[#7F1D1D]">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-[#DC2626]" aria-hidden="true" />
            <div className="space-y-1.5 leading-relaxed">
              <p className="font-semibold">この操作は元に戻せない場合があります。</p>
              <p>
                ロックしたNFCタグは「読み取り専用」になり、あとから内容を書き換えたり消去したりできなくなります。
              </p>
            </div>
          </div>
        </div>

        <p className="mt-4 text-sm text-[#475569] leading-relaxed">
          実行する前に、正しい内容が書き込まれており、タグがリーダーに置かれていることをもう一度確認してください。
        </p>

        <label
          htmlFor="lock-confirm-checkbox"
          className="mt-4 flex items-start gap-3 p-3.5 rounded-xl border border-[#E2E6EC] bg-[#F8FAFC] hover:bg-[#F1F5F9] transition-colors select-none"
        >
          <input
            id="lock-confirm-checkbox"
            type="checkbox"
            checked={understood}
            onChange={(e) => setUnderstood(e.target.checked)}
            disabled={isBusy}
            className="mt-0.5 w-4 h-4 rounded border-[#CBD5E1] text-[#B91C1C] focus:ring-[#B91C1C]"
          />
          <span className="text-sm font-medium text-[#1E293B] leading-snug">
            元に戻せない場合があることを理解しました
          </span>
        </label>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            className="px-4 py-2.5 rounded-lg border border-[#CBD5E1] bg-white text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            やめる
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={!understood || isBusy}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#B91C1C] text-sm font-medium text-white hover:bg-[#991B1B] transition-colors whitespace-nowrap shrink-0 disabled:bg-[#E2E8F0] disabled:text-[#94A3B8] disabled:cursor-not-allowed"
          >
            <Lock className="w-4 h-4" aria-hidden="true" />
            <span>{isBusy ? 'ロック中…' : 'ロックを確定'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
