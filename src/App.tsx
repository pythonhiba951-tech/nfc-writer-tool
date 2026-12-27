import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  Copy,
  Link as LinkIcon,
  Loader2,
  Lock,
  PlugZap,
  RefreshCw,
  Repeat,
  Square,
  Type,
  Unplug,
  X,
} from 'lucide-react';
import { LockConfirmModal } from './components/LockConfirmModal';
import { LogPanel } from './components/LogPanel';
import { StatusFeedback } from './components/StatusFeedback';
import { StepCard } from './components/StepCard';
import { usePicoSerial } from './hooks/usePicoSerial';
import type { RecordKind } from './types/nfc';
import {
  formatShortTime,
  getPayloadGuide,
  getRecordKindLabel,
  getUtf8ByteLength,
} from './utils/nfcFormat';

export default function App() {
  const {
    isSerialSupported,
    isSecureContext,
    connectionState,
    busyAction,
    hasPreviousPort,
    logs,
    lastRead,
    feedback,
    continuousActive,
    continuousCount,
    continuousStatusText,
    connect,
    reconnect,
    disconnect,
    ping,
    readTag,
    writeTagOnce,
    lockTag,
    toggleContinuousWrite,
    clearLogs,
  } = usePicoSerial();

  const [recordKind, setRecordKind] = useState<RecordKind>('uri');
  const [payload, setPayload] = useState('');
  const [lockModalOpen, setLockModalOpen] = useState(false);
  const [copiedRead, setCopiedRead] = useState(false);

  const effectiveKind: RecordKind = recordKind;

  const isConnected = connectionState === 'connected';
  const isConnecting = connectionState === 'connecting';
  const isDisconnecting = connectionState === 'disconnecting';
  const isBusy = busyAction !== null;

  const byteLength = useMemo(() => getUtf8ByteLength(payload), [payload]);
  const charLength = useMemo(() => Array.from(payload).length, [payload]);
  const payloadGuide = useMemo(
    () => getPayloadGuide(effectiveKind, byteLength),
    [byteLength, effectiveKind]
  );

  const canWrite = isConnected && !isBusy && payload.trim().length > 0 && !continuousActive;
  const canRead = isConnected && !isBusy && !continuousActive;
  const canLock = isConnected && !isBusy && !continuousActive;

  const statusSummary = useMemo(() => {
    if (isConnecting) {
      return { label: '接続中…', dotClass: 'bg-[#2563EB]', spinning: true };
    }
    if (isDisconnecting) {
      return { label: '切断中…', dotClass: 'bg-[#64748B]', spinning: true };
    }
    if (!isConnected) {
      return { label: '未接続', dotClass: 'bg-[#94A3B8]', spinning: false };
    }
    if (continuousActive) {
      return {
        label: '連続書き込み中',
        dotClass: 'bg-[#2563EB]',
        spinning: true,
      };
    }
    if (busyAction === 'write') {
      return { label: '書き込み中…', dotClass: 'bg-[#2563EB]', spinning: true };
    }
    if (busyAction === 'read') {
      return { label: '読み取り中…', dotClass: 'bg-[#2563EB]', spinning: true };
    }
    if (busyAction === 'lock') {
      return { label: 'ロック中…', dotClass: 'bg-[#B91C1C]', spinning: true };
    }
    if (busyAction === 'ping') {
      return { label: '確認中…', dotClass: 'bg-[#2563EB]', spinning: true };
    }
    return { label: '接続中', dotClass: 'bg-[#16A34A]', spinning: false };
  }, [busyAction, continuousActive, isConnected, isConnecting, isDisconnecting]);

  const handleWriteOnce = () => {
    if (!canWrite) return;
    void writeTagOnce(effectiveKind, payload);
  };

  const handleToggleContinuous = () => {
    if (!isConnected) return;
    if (!continuousActive && payload.trim().length === 0) return;
    toggleContinuousWrite(effectiveKind, payload);
  };

  const handleConfirmLock = async () => {
    const res = await lockTag();
    if (res.ok || res.timedOut || !res.cancelled) {
      setLockModalOpen(false);
    }
  };

  const handleCopyReadContent = async () => {
    if (!lastRead?.content) return;
    try {
      await navigator.clipboard.writeText(lastRead.content);
      setCopiedRead(true);
      window.setTimeout(() => setCopiedRead(false), 1600);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = lastRead.content;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedRead(true);
      window.setTimeout(() => setCopiedRead(false), 1600);
    }
  };

  const showEnvWarning = !isSerialSupported || !isSecureContext;

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-[#111827] flex flex-col">
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-[#E2E6EC]">
        <div className="max-w-4xl mx-auto px-5 md:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-base md:text-lg font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0"
          >
            NFCタグ かんたんライター
          </a>

          <div
            className="inline-flex items-center gap-2 text-sm font-medium text-[#334155] whitespace-nowrap shrink-0"
            aria-live="polite"
          >
            {statusSummary.spinning ? (
              <Loader2
                className="w-3.5 h-3.5 animate-spin text-[#2563EB]"
                aria-hidden="true"
              />
            ) : (
              <span
                aria-hidden="true"
                className={`w-2 h-2 rounded-full ${statusSummary.dotClass}`}
              />
            )}
            <span>{statusSummary.label}</span>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 w-full max-w-4xl mx-auto px-5 md:px-8 py-8 md:py-10 space-y-6">
        <div className="space-y-2 pb-1">
          <h1
            className="text-2xl md:text-3xl font-bold tracking-tight text-[#111827]"
            style={{ textWrap: 'balance' }}
          >
            3つのステップで、NFCタグを操作できます
          </h1>
          <p className="text-sm md:text-base text-[#5B6472] leading-relaxed">
            1. USBをつなぐ
            <span className="mx-2 text-[#94A3B8]" aria-hidden="true">→</span>
            2. 内容を入力
            <span className="mx-2 text-[#94A3B8]" aria-hidden="true">→</span>
            3. タグにかざして実行
          </p>
        </div>

        {showEnvWarning ? (
          <div
            role="alert"
            className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-5 text-sm text-[#78350F]"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="w-5 h-5 mt-0.5 shrink-0 text-[#D97706]"
                aria-hidden="true"
              />
              <div className="space-y-1.5 leading-relaxed">
                {!isSecureContext ? (
                  <>
                    <p className="font-semibold">
                      安全な接続（HTTPS または localhost）で開いてください
                    </p>
                    <p>
                      現在のURLではセキュリティ上の理由によりUSB機器と通信できません。HTTPSのアドレスか、パソコン上の localhost から開き直してください。
                    </p>
                  </>
                ) : null}
                {!isSerialSupported ? (
                  <>
                    <p className="font-semibold">
                      このブラウザはUSB接続に対応していません
                    </p>
                    <p>
                      パソコン版の <strong>Google Chrome</strong> または{' '}
                      <strong>Microsoft Edge</strong>{' '}
                      でこのページを開くと、Raspberry Pi Pico とUSB通信できます。（Safari やスマートフォンでは使えません）
                    </p>
                  </>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        <div className="space-y-5">
          {/* Step 1: USB接続 */}
          <StepCard
            stepNumber={1}
            title="USBをつなぐ"
            description="Raspberry Pi Pico をパソコンにUSBケーブルでつないで、接続ボタンを押します。"
            isComplete={isConnected}
            rightSlot={
              <span
                className={`text-sm font-semibold whitespace-nowrap ${
                  isConnected
                    ? 'text-[#15803D]'
                    : isConnecting
                      ? 'text-[#1D4ED8]'
                      : 'text-[#64748B]'
                }`}
              >
                {statusSummary.label}
              </span>
            }
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                {!isConnected ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void connect()}
                      disabled={!isSerialSupported || !isSecureContext || isConnecting}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#1D4ED8] text-sm font-semibold text-white hover:bg-[#1E40AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 transition-colors whitespace-nowrap shrink-0 disabled:bg-[#CBD5E1] disabled:text-[#64748B] disabled:cursor-not-allowed"
                    >
                      {isConnecting ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <PlugZap className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>{isConnecting ? '接続しています…' : 'USBをつなぐ'}</span>
                    </button>

                    {hasPreviousPort ? (
                      <button
                        type="button"
                        onClick={() => void reconnect()}
                        disabled={!isSerialSupported || !isSecureContext || isConnecting}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white text-sm font-medium text-[#334155] hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        <RefreshCw className="w-4 h-4" aria-hidden="true" />
                        <span>前回の機器に再接続</span>
                      </button>
                    ) : null}
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => void ping()}
                      disabled={isBusy || continuousActive}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white text-sm font-medium text-[#1E293B] hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      {busyAction === 'ping' ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <RefreshCw className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>接続テスト</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void disconnect()}
                      disabled={isDisconnecting}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white text-sm font-medium text-[#475569] hover:text-[#B91C1C] hover:border-[#FECACA] hover:bg-[#FEF2F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B91C1C] focus-visible:ring-offset-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      <Unplug className="w-4 h-4" aria-hidden="true" />
                      <span>切断する</span>
                    </button>
                  </>
                )}
              </div>

              <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-sm text-[#78350F] flex items-start gap-2.5">
                <AlertTriangle
                  className="w-4 h-4 mt-0.5 shrink-0 text-[#D97706]"
                  aria-hidden="true"
                />
                <p className="leading-relaxed">
                  <strong>Thonnyを閉じてから接続してください。</strong>
                  別のソフトがUSBを使っていると、つながらないことがあります。
                </p>
              </div>
            </div>
          </StepCard>

          {/* Step 2: 内容を入力 */}
          <StepCard
            stepNumber={2}
            title="内容を入力"
            description="タグに書き込みたい種類を選んで、文字やリンクを入力します。（読み取りだけなら空のままでOKです）"
            isComplete={payload.trim().length > 0}
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  role="radiogroup"
                  aria-label="書き込む種類"
                  className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F1F5F9]"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={effectiveKind === 'uri'}
                    onClick={() => setRecordKind('uri')}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                      effectiveKind === 'uri'
                        ? 'bg-white text-[#111827] shadow-sm'
                        : 'text-[#5B6472] hover:text-[#111827]'
                    }`}
                  >
                    <LinkIcon className="w-4 h-4" aria-hidden="true" />
                    <span>URL（リンク）</span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={effectiveKind === 'text'}
                    onClick={() => setRecordKind('text')}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                      effectiveKind === 'text'
                        ? 'bg-white text-[#111827] shadow-sm'
                        : 'text-[#5B6472] hover:text-[#111827]'
                    }`}
                  >
                    <Type className="w-4 h-4" aria-hidden="true" />
                    <span>テキスト（文字）</span>
                  </button>
                </div>

                {payload.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setPayload('')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#64748B] hover:text-[#111827] hover:bg-[#F1F5F9] transition-colors whitespace-nowrap shrink-0"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>入力を消す</span>
                  </button>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="nfc-payload-input"
                  className="block text-sm font-medium text-[#334155] mb-1.5"
                >
                  {effectiveKind === 'uri'
                    ? '開かせたいWebページのURL'
                    : 'タグに保存したい文字'}
                </label>

                {effectiveKind === 'uri' ? (
                  <input
                    id="nfc-payload-input"
                    type="url"
                    value={payload}
                    onChange={(e) => setPayload(e.target.value)}
                    disabled={continuousActive}
                    placeholder="https://example.com"
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-4 py-3 text-base text-[#111827] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 disabled:bg-[#F8FAFC] disabled:text-[#64748B]"
                  />
                ) : (
                  <textarea
                    id="nfc-payload-input"
                    rows={3}
                    value={payload}
                    onChange={(e) => setPayload(e.target.value)}
                    disabled={continuousActive}
                    placeholder="こんにちは！ここに好きな文字を入力できます。"
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-4 py-3 text-base text-[#111827] placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 resize-y disabled:bg-[#F8FAFC] disabled:text-[#64748B]"
                  />
                )}

                <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2 text-xs">
                  <p
                    className={
                      payloadGuide.level === 'warn'
                        ? 'text-[#B91C1C] font-medium'
                        : payloadGuide.level === 'caution'
                          ? 'text-[#B45309] font-medium'
                          : 'text-[#64748B]'
                    }
                  >
                    {payloadGuide.message}
                  </p>
                  <p className="text-[#64748B] tabular-nums whitespace-nowrap shrink-0">
                    {charLength}文字
                    <span className="mx-1.5 text-[#CBD5E1]" aria-hidden="true">·</span>
                    容量の目安 約{byteLength}バイト
                  </p>
                </div>
              </div>
            </div>
          </StepCard>

          {/* Step 3: タグにかざして実行 */}
          <StepCard
            stepNumber={3}
            title="タグにかざして実行"
            description="NFCタグをリーダーの上にそっと置いてから、したい操作のボタンを押してください。"
          >
            <div className="space-y-6">
              <StatusFeedback feedback={feedback} />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
                {/* 書き込みエリア */}
                <div className="flex flex-col justify-between gap-5 md:pr-6 md:border-r border-[#EEF1F5]">
                  <div className="space-y-2">
                    <h3 className="text-base font-semibold text-[#111827]">
                      タグに書き込む
                    </h3>
                    <p className="text-sm text-[#5B6472] leading-relaxed">
                      ステップ2で入力した内容をタグに保存します。
                    </p>
                  </div>

                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={handleWriteOnce}
                      disabled={!canWrite}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-xl bg-[#1D4ED8] text-sm font-semibold text-white hover:bg-[#1E40AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 transition-colors whitespace-nowrap disabled:bg-[#CBD5E1] disabled:text-[#64748B] disabled:cursor-not-allowed"
                    >
                      {busyAction === 'write' && !continuousActive ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <ArrowDownToLine className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>
                        {busyAction === 'write' && !continuousActive
                          ? '書き込んでいます…'
                          : '書き込む'}
                      </span>
                    </button>

                    <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E6EC] p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#1E293B]">
                            連続で書き込む
                          </p>
                          <p className="text-xs text-[#64748B] mt-0.5 leading-snug">
                            たくさんのタグに続けて書き込むときに便利です
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={continuousActive}
                          onClick={handleToggleContinuous}
                          disabled={
                            !isConnected ||
                            (!continuousActive && payload.trim().length === 0)
                          }
                          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 disabled:opacity-40 disabled:cursor-not-allowed ${
                            continuousActive ? 'bg-[#1D4ED8]' : 'bg-[#CBD5E1]'
                          }`}
                        >
                          <span className="sr-only">連続で書き込む</span>
                          <span
                            className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                              continuousActive ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>

                      {continuousActive ? (
                        <div className="pt-2 border-t border-[#E2E6EC] flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-2 text-[#1D4ED8] font-medium min-w-0">
                            <Repeat className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">
                              {continuousStatusText || 'タグをかざしてください…'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="tabular-nums font-semibold text-[#111827]">
                              {continuousCount}枚
                            </span>
                            <button
                              type="button"
                              onClick={handleToggleContinuous}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F1F5F9] font-medium"
                            >
                              <Square className="w-3 h-3" aria-hidden="true" />
                              <span>停止</span>
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>

                {/* 読み取りエリア */}
                <div className="flex flex-col gap-4 pt-6 border-t border-[#EEF1F5] md:pt-0 md:border-t-0">
                  <div className="space-y-2">
                    <h3 className="text-base font-semibold text-[#111827]">
                      タグを読み取る
                    </h3>
                    <p className="text-sm text-[#5B6472] leading-relaxed">
                      今タグの中に入っている内容を確かめます。
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void readTag()}
                    disabled={!canRead}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-xl border border-[#CBD5E1] bg-white text-sm font-semibold text-[#111827] hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 transition-colors whitespace-nowrap disabled:bg-[#F8FAFC] disabled:text-[#94A3B8] disabled:cursor-not-allowed"
                  >
                    {busyAction === 'read' ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <ArrowUpFromLine className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>
                      {busyAction === 'read' ? '読み取っています…' : '読み取る'}
                    </span>
                  </button>

                  <div className="flex-1 rounded-xl bg-[#F8FAFC] border border-[#E2E6EC] p-4">
                    {lastRead ? (
                      <div className="space-y-2.5 text-sm">
                        <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
                          <span>最後に読み取った結果</span>
                          <span className="tabular-nums">
                            {formatShortTime(lastRead.readAt)}
                          </span>
                        </div>
                        <dl className="space-y-2">
                          <div className="flex items-baseline gap-2">
                            <dt className="text-xs text-[#64748B] w-14 shrink-0">
                              種類
                            </dt>
                            <dd className="font-medium text-[#111827]">
                              {getRecordKindLabel(lastRead.type)}
                            </dd>
                          </div>
                          <div className="flex items-start gap-2">
                            <dt className="text-xs text-[#64748B] w-14 shrink-0 pt-0.5">
                              内容
                            </dt>
                            <dd className="min-w-0 flex-1 space-y-1.5">
                              <p className="text-[#111827] font-medium break-all whitespace-pre-wrap">
                                {lastRead.content ?? '（内容はありません）'}
                              </p>
                              {lastRead.content ? (
                                <button
                                  type="button"
                                  onClick={() => void handleCopyReadContent()}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline"
                                >
                                  {copiedRead ? (
                                    <>
                                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>コピーしました</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>内容をコピー</span>
                                    </>
                                  )}
                                </button>
                              ) : null}
                            </dd>
                          </div>
                          {lastRead.uid ? (
                            <div className="flex items-baseline gap-2 pt-1.5 border-t border-[#E2E6EC]">
                              <dt className="text-xs text-[#64748B] w-14 shrink-0">
                                識別番号
                              </dt>
                              <dd className="font-mono text-xs text-[#475569] tabular-nums break-all">
                                {lastRead.uid}
                              </dd>
                            </div>
                          ) : null}
                        </dl>
                      </div>
                    ) : (
                      <div className="h-full flex items-center justify-center py-4 text-center">
                        <p className="text-xs text-[#64748B] leading-relaxed">
                          ここに読み取った内容が表示されます。
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 書き込みロック（読み取り専用化） */}
              <div className="pt-6 border-t border-[#EEF1F5]">
                <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-sm font-semibold text-[#7F1D1D] flex items-center gap-2">
                      <Lock className="w-4 h-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
                      <span>書き込みロック（上書きできないようにする）</span>
                    </h3>
                    <p className="text-xs md:text-sm text-[#991B1B] leading-relaxed">
                      <strong>注意：ロックは元に戻せない場合があります。</strong>
                      実行すると、そのタグは「読み取り専用」になり、内容を変えられなくなります。
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setLockModalOpen(true)}
                    disabled={!canLock}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-[#FCA5A5] bg-white text-sm font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B91C1C] focus-visible:ring-offset-2 transition-colors whitespace-nowrap shrink-0 disabled:border-[#E2E8F0] disabled:bg-[#F8FAFC] disabled:text-[#94A3B8] disabled:cursor-not-allowed"
                  >
                    <Lock className="w-4 h-4" aria-hidden="true" />
                    <span>{busyAction === 'lock' ? 'ロック中…' : 'ロックする'}</span>
                  </button>
                </div>
              </div>
            </div>
          </StepCard>
        </div>

        {/* 折りたたみ式の詳細ログ */}
        <LogPanel logs={logs} onClear={clearLogs} />
      </main>

      <footer className="py-6 text-center text-xs text-[#64748B] px-5">
        パソコン版の Google Chrome / Microsoft Edge で USB 接続してお使いください。
      </footer>

      <LockConfirmModal
        open={lockModalOpen}
        isBusy={busyAction === 'lock'}
        onCancel={() => setLockModalOpen(false)}
        onConfirm={() => void handleConfirmLock()}
      />
    </div>
  );
}
