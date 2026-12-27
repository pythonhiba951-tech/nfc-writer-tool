import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Trash2,
} from 'lucide-react';
import type { LogDirection, LogEntry } from '../types/nfc';
import { formatTimeWithMs } from '../utils/nfcFormat';

type LogFilter = 'all' | 'protocol' | 'raw';

interface LogPanelProps {
  logs: LogEntry[];
  onClear: () => void;
}

const DIRECTION_META: Record<
  LogDirection,
  { label: string; colorClass: string }
> = {
  tx: { label: '送信', colorClass: 'text-[#1D4ED8]' },
  rx: { label: '受信', colorClass: 'text-[#15803D]' },
  raw: { label: '生データ', colorClass: 'text-[#64748B]' },
  info: { label: '案内', colorClass: 'text-[#475569]' },
  error: { label: 'エラー', colorClass: 'text-[#B91C1C]' },
  timeout: { label: '時間切れ', colorClass: 'text-[#B45309]' },
};

export function LogPanel({ logs, onClear }: LogPanelProps) {
  // Collapsed by default for a calm beginner-friendly layout.
  const [expanded, setExpanded] = useState(false);
  const [filter, setFilter] = useState<LogFilter>('all');
  const [copied, setCopied] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);

  const filteredLogs = useMemo(() => {
    if (filter === 'all') return logs;
    if (filter === 'protocol') {
      return logs.filter(
        (item) =>
          item.direction === 'tx' ||
          item.direction === 'rx' ||
          item.direction === 'error' ||
          item.direction === 'timeout'
      );
    }
    return logs.filter((item) => item.direction === 'raw');
  }, [filter, logs]);

  useEffect(() => {
    if (!expanded || !listRef.current) return;
    listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [expanded, filteredLogs.length]);

  const handleCopy = async () => {
    if (logs.length === 0) return;
    const text = logs
      .map(
        (entry) =>
          `[${formatTimeWithMs(entry.timestamp)}] ${DIRECTION_META[entry.direction].label}: ${entry.text}`
      )
      .join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback for restricted clipboard environments.
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <section
      aria-labelledby="log-panel-heading"
      className="bg-white border border-[#E2E6EC] rounded-2xl overflow-hidden"
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="w-full flex items-center justify-between gap-4 px-6 py-4 text-left hover:bg-[#F8FAFC] transition-colors"
      >
        <div className="min-w-0">
          <h2
            id="log-panel-heading"
            className="text-sm font-semibold text-[#334155]"
          >
            くわしい通信ログ（うまく動かないときの確認用）
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B] tabular-nums">
            記録件数: {logs.length}件
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] whitespace-nowrap shrink-0">
          {expanded ? '閉じる' : '開いて見る'}
          {expanded ? (
            <ChevronUp className="w-4 h-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4" aria-hidden="true" />
          )}
        </span>
      </button>

      {expanded ? (
        <div className="border-t border-[#EEF1F5] px-6 py-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label="ログの表示切り替え"
              className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F1F5F9]"
            >
              {(
                [
                  { id: 'all', label: 'すべて' },
                  { id: 'protocol', label: '送受信のみ' },
                  { id: 'raw', label: '生データ' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    filter === tab.id
                      ? 'bg-white text-[#0F172A] shadow-sm'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                disabled={logs.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-medium text-[#334155] hover:bg-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                    <span>コピーしました</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>コピー</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onClear}
                disabled={logs.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-medium text-[#334155] hover:bg-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>クリア</span>
              </button>
            </div>
          </div>

          <div
            ref={listRef}
            className="h-64 overflow-y-auto rounded-xl border border-[#E2E6EC] bg-[#F8FAFC] p-3 font-mono text-xs leading-relaxed"
          >
            {filteredLogs.length === 0 ? (
              <p className="font-sans text-xs text-[#64748B] text-center py-10">
                まだ記録はありません。USBをつないで操作すると、ここに送受信の履歴が表示されます。
              </p>
            ) : (
              <ul className="space-y-1.5">
                {filteredLogs.map((entry) => {
                  const meta = DIRECTION_META[entry.direction];
                  return (
                    <li
                      key={entry.id}
                      className="flex items-start gap-2.5 border-b border-[#E2E8F0]/70 pb-1.5 last:border-b-0 last:pb-0"
                    >
                      <span className="text-[#94A3B8] tabular-nums shrink-0">
                        {formatTimeWithMs(entry.timestamp)}
                      </span>
                      <span
                        className={`font-sans font-semibold w-14 shrink-0 ${meta.colorClass}`}
                      >
                        {meta.label}
                      </span>
                      <span className="text-[#1E293B] break-all whitespace-pre-wrap min-w-0 flex-1">
                        {entry.text}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <p className="text-xs text-[#64748B]">
            ※ この画面は内部の通信（1行ごとのデータ、通信速度 115200）を確認するためのものです。ふだんは閉じたままお使いいただけます。
          </p>
        </div>
      ) : null}
    </section>
  );
}
