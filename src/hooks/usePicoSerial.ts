import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  BusyAction,
  ConnectionState,
  LogDirection,
  LogEntry,
  NavigatorWithSerial,
  OperationFeedback,
  OutgoingCommand,
  PicoResponse,
  ReadTagResult,
  RecordKind,
  SerialPortLike,
} from '../types/nfc';
import { getFriendlyErrorMessage } from '../utils/nfcFormat';

const BAUD_RATE = 115200;
const COMMAND_TIMEOUT_MS = 8000;
const MAX_LOGS = 300;
const CONTINUOUS_SUCCESS_DELAY_MS = 1800;
const CONTINUOUS_RETRY_DELAY_MS = 900;

interface PendingCommand {
  action: Exclude<BusyAction, null>;
  timerId: number;
  resolve: (result: CommandResult) => void;
}

export interface CommandResult {
  ok: boolean;
  timedOut?: boolean;
  cancelled?: boolean;
  response?: PicoResponse;
  error?: string;
}

function createLogId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function extractReadContent(res: PicoResponse): string | undefined {
  const candidates = [res.payload, res.content, res.text, res.uri, res.url];
  for (const item of candidates) {
    if (typeof item === 'string') return item;
  }
  return undefined;
}

export function usePicoSerial() {
  const isSerialSupported =
    typeof navigator !== 'undefined' &&
    Boolean((navigator as NavigatorWithSerial).serial);
  const isSecureContext =
    typeof window !== 'undefined' ? window.isSecureContext : true;

  const [connectionState, setConnectionState] =
    useState<ConnectionState>('disconnected');
  const [busyAction, setBusyAction] = useState<BusyAction>(null);
  const [hasPreviousPort, setHasPreviousPort] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [lastRead, setLastRead] = useState<ReadTagResult | null>(null);
  const [feedback, setFeedback] = useState<OperationFeedback | null>(null);
  const [continuousActive, setContinuousActive] = useState(false);
  const [continuousCount, setContinuousCount] = useState(0);
  const [continuousStatusText, setContinuousStatusText] = useState<string>('');

  const portRef = useRef<SerialPortLike | null>(null);
  const lastPortRef = useRef<SerialPortLike | null>(null);
  const readerRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const readLoopDoneRef = useRef<Promise<void> | null>(null);
  const pendingRef = useRef<PendingCommand | null>(null);
  const continuousRef = useRef(false);
  const continuousSleepCancelRef = useRef<(() => void) | null>(null);
  const isWritingTxRef = useRef(false);
  const encoderRef = useRef(new TextEncoder());
  const connectionStateRef = useRef<ConnectionState>('disconnected');

  useEffect(() => {
    connectionStateRef.current = connectionState;
  }, [connectionState]);

  const appendLog = useCallback(
    (direction: LogDirection, text: string, action?: string) => {
      const entry: LogEntry = {
        id: createLogId(),
        timestamp: new Date(),
        direction,
        text,
        action,
      };
      setLogs((prev) => {
        const next = [...prev, entry];
        return next.length > MAX_LOGS ? next.slice(next.length - MAX_LOGS) : next;
      });
    },
    []
  );

  const clearPending = useCallback((result?: CommandResult) => {
    const pending = pendingRef.current;
    if (!pending) return;
    window.clearTimeout(pending.timerId);
    pendingRef.current = null;
    setBusyAction(null);
    if (result) {
      pending.resolve(result);
    }
  }, []);

  const stopContinuousWrite = useCallback(
    (silent = false) => {
      continuousRef.current = false;
      setContinuousActive(false);
      setContinuousStatusText('');
      if (continuousSleepCancelRef.current) {
        continuousSleepCancelRef.current();
        continuousSleepCancelRef.current = null;
      }
      if (!silent) {
        appendLog('info', '連続書き込みモードを停止しました。');
      }
    },
    [appendLog]
  );

  const sleepInterruptible = useCallback((ms: number) => {
    return new Promise<boolean>((resolve) => {
      const timer = window.setTimeout(() => {
        continuousSleepCancelRef.current = null;
        resolve(true);
      }, ms);
      continuousSleepCancelRef.current = () => {
        window.clearTimeout(timer);
        resolve(false);
      };
    });
  }, []);

  const handleIncomingLine = useCallback(
    (rawLine: string) => {
      const trimmed = rawLine.replace(/\r$/, '');
      if (trimmed.length === 0) {
        appendLog('raw', '(空行)');
        return;
      }

      const trimmedWs = trimmed.trim();
      if (!trimmedWs.startsWith('{') || !trimmedWs.endsWith('}')) {
        appendLog('raw', trimmed);
        return;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(trimmedWs);
      } catch {
        appendLog('raw', trimmed);
        return;
      }

      if (!isPlainObject(parsed) || typeof parsed.ok !== 'boolean') {
        appendLog('raw', trimmed);
        return;
      }

      const res = parsed as PicoResponse;
      const action = typeof res.action === 'string' ? res.action : undefined;
      appendLog('rx', trimmedWs, action);

      if (action === 'boot') {
        setFeedback({
          tone: 'info',
          title: '本体の準備ができました',
          detail:
            typeof res.message === 'string'
              ? res.message
              : '内容を入力して、タグをかざして操作できます。',
          timestamp: new Date(),
        });
        return;
      }

      if (action === 'read') {
        if (res.ok) {
          const content = extractReadContent(res);
          const result: ReadTagResult = {
            uid: typeof res.uid === 'string' ? res.uid : undefined,
            type: typeof res.type === 'string' ? res.type : undefined,
            content,
            readAt: new Date(),
            raw: res,
          };
          setLastRead(result);
          setFeedback({
            tone: 'success',
            title: 'タグを読み取りました',
            detail: content
              ? `内容: ${content}`
              : typeof res.message === 'string'
                ? res.message
                : 'タグの情報を取得しました。',
            uid: result.uid,
            timestamp: new Date(),
          });
        } else {
          setFeedback({
            tone: 'error',
            title: '読み取りできませんでした',
            detail: getFriendlyErrorMessage(res.error),
            timestamp: new Date(),
          });
        }
      }

      const pending = pendingRef.current;
      if (pending) {
        const matchesAction = !action || action === pending.action;
        if (matchesAction) {
          clearPending({
            ok: res.ok,
            response: res,
            error: res.ok ? undefined : res.error,
          });
        }
      }
    },
    [appendLog, clearPending]
  );

  const startReadLoop = useCallback(
    (port: SerialPortLike) => {
      if (!port.readable) return;
      const reader = port.readable.getReader();
      readerRef.current = reader;

      const decoder = new TextDecoder('utf-8', { fatal: false });
      let buffer = '';

      const loop = (async () => {
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            if (value) {
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split('\n');
              buffer = lines.pop() ?? '';
              for (const line of lines) {
                handleIncomingLine(line);
              }
            }
          }
          buffer += decoder.decode();
          if (buffer.trim().length > 0) {
            handleIncomingLine(buffer);
          }
        } catch (err) {
          const isDisconnecting =
            connectionStateRef.current === 'disconnecting' ||
            connectionStateRef.current === 'disconnected';
          if (!isDisconnecting) {
            const message = err instanceof Error ? err.message : String(err);
            appendLog('error', `受信中にエラーが発生しました: ${message}`);
          }
        } finally {
          try {
            reader.releaseLock();
          } catch {
            // Reader may already be released.
          }
          if (readerRef.current === reader) {
            readerRef.current = null;
          }
        }
      })();

      readLoopDoneRef.current = loop;
    },
    [appendLog, handleIncomingLine]
  );

  const cleanupPort = useCallback(
    async (keepLastPort = true) => {
      stopContinuousWrite(true);
      clearPending({ ok: false, cancelled: true, error: '切断されました' });

      const reader = readerRef.current;
      if (reader) {
        try {
          await reader.cancel();
        } catch {
          // Ignore cancel errors during teardown.
        }
      }
      if (readLoopDoneRef.current) {
        try {
          await readLoopDoneRef.current;
        } catch {
          // Ignore read loop rejection during teardown.
        }
        readLoopDoneRef.current = null;
      }

      const port = portRef.current;
      portRef.current = null;
      if (port) {
        try {
          await port.close();
        } catch {
          // Ignore close errors if already closed or unplugged.
        }
        if (keepLastPort) {
          lastPortRef.current = port;
          setHasPreviousPort(true);
        }
      }
    },
    [clearPending, stopContinuousWrite]
  );

  const openPort = useCallback(
    async (port: SerialPortLike) => {
      setConnectionState('connecting');
      setFeedback({
        tone: 'info',
        title: 'USB機器に接続しています…',
        timestamp: new Date(),
      });

      try {
        await port.open({ baudRate: BAUD_RATE });
        portRef.current = port;
        lastPortRef.current = port;
        setHasPreviousPort(true);
        setConnectionState('connected');
        appendLog('info', `USB機器に接続しました（速度: ${BAUD_RATE}）。`);
        setFeedback({
          tone: 'success',
          title: 'USB接続できました',
          detail: '「接続テスト」で確認するか、すぐに読み取り・書き込みができます。',
          timestamp: new Date(),
        });
        startReadLoop(port);
      } catch (err) {
        setConnectionState('disconnected');
        const message = err instanceof Error ? err.message : String(err);
        const lower = message.toLowerCase();
        let friendly = '接続できませんでした。USBケーブルを挿し直してお試しください。';
        if (lower.includes('already open') || lower.includes('failed to open') || lower.includes('busy')) {
          friendly =
            '別のアプリ（Thonnyなど）が接続中です。Thonnyを閉じてからもう一度接続してください。';
        }
        appendLog('error', `接続エラー: ${message}`);
        setFeedback({
          tone: 'error',
          title: '接続できませんでした',
          detail: friendly,
          timestamp: new Date(),
        });
      }
    },
    [appendLog, startReadLoop]
  );

  const connect = useCallback(async () => {
    const serial = (navigator as NavigatorWithSerial).serial;
    if (!serial) {
      setFeedback({
        tone: 'warning',
        title: 'このブラウザはUSB接続に対応していません',
        detail: 'パソコン版のGoogle ChromeまたはMicrosoft Edgeで開いてください。',
        timestamp: new Date(),
      });
      return;
    }

    try {
      const port = await serial.requestPort();
      await openPort(port);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotFoundError') {
        appendLog('info', '接続するUSB機器の選択がキャンセルされました。');
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      appendLog('error', `ポート選択エラー: ${message}`);
      setFeedback({
        tone: 'error',
        title: '機器を選べませんでした',
        detail: message,
        timestamp: new Date(),
      });
    }
  }, [appendLog, openPort]);

  const reconnect = useCallback(async () => {
    const prev = lastPortRef.current;
    if (prev) {
      await openPort(prev);
      return;
    }
    await connect();
  }, [connect, openPort]);

  const disconnect = useCallback(async () => {
    if (connectionStateRef.current === 'disconnected') return;
    setConnectionState('disconnecting');
    await cleanupPort(true);
    setConnectionState('disconnected');
    appendLog('info', 'USB接続を切断しました。');
    setFeedback({
      tone: 'idle',
      title: 'USB接続を切断しました',
      detail: 'もう一度使うときは「USBをつなぐ」または「再接続」を押してください。',
      timestamp: new Date(),
    });
  }, [appendLog, cleanupPort]);

  const sendCommand = useCallback(
    async (command: OutgoingCommand): Promise<CommandResult> => {
      const port = portRef.current;
      if (!port || !port.writable || connectionStateRef.current !== 'connected') {
        const msg = 'USB機器が接続されていません。';
        setFeedback({
          tone: 'warning',
          title: '先にUSBをつないでください',
          detail: 'ステップ1の「USBをつなぐ」ボタンを押してから操作してください。',
          timestamp: new Date(),
        });
        return { ok: false, error: msg };
      }

      if (pendingRef.current || isWritingTxRef.current) {
        return { ok: false, error: '前の操作が終わるまでお待ちください。' };
      }

      const line = JSON.stringify(command);
      const action = command.cmd;

      isWritingTxRef.current = true;
      setBusyAction(action);

      try {
        const writer = port.writable.getWriter();
        try {
          await writer.write(encoderRef.current.encode(`${line}\n`));
          appendLog('tx', line, action);
        } finally {
          writer.releaseLock();
        }
      } catch (err) {
        isWritingTxRef.current = false;
        setBusyAction(null);
        const message = err instanceof Error ? err.message : String(err);
        appendLog('error', `送信エラー: ${message}`, action);
        setFeedback({
          tone: 'error',
          title: 'コマンドを送信できませんでした',
          detail: 'USBケーブルが抜けていないか確認してください。',
          timestamp: new Date(),
        });
        return { ok: false, error: message };
      } finally {
        isWritingTxRef.current = false;
      }

      return new Promise<CommandResult>((resolve) => {
        const timerId = window.setTimeout(() => {
          if (pendingRef.current && pendingRef.current.timerId === timerId) {
            pendingRef.current = null;
            setBusyAction(null);
            const timeoutMsg = '8秒以内にお返事がありませんでした。';
            appendLog('timeout', `${action} の応答がタイムアウトしました（8秒）。`, action);
            if (!continuousRef.current) {
              setFeedback({
                tone: 'warning',
                title: '応答がタイムアウトしました（8秒）',
                detail:
                  'タグをリーダーにかざしているか、Pico側のプログラムが動いているか確認してください。',
                timestamp: new Date(),
              });
            }
            resolve({ ok: false, timedOut: true, error: timeoutMsg });
          }
        }, COMMAND_TIMEOUT_MS);

        pendingRef.current = {
          action,
          timerId,
          resolve,
        };
      });
    },
    [appendLog]
  );

  const ping = useCallback(async () => {
    setFeedback({
      tone: 'info',
      title: '接続を確認しています…',
      timestamp: new Date(),
    });
    const res = await sendCommand({ cmd: 'ping' });
    if (res.cancelled || res.timedOut) return res;
    if (res.ok) {
      setFeedback({
        tone: 'success',
        title: '正しくつながっています',
        detail:
          typeof res.response?.message === 'string'
            ? res.response.message
            : 'Picoからの返事を確認できました。このまま操作できます。',
        timestamp: new Date(),
      });
    } else {
      setFeedback({
        tone: 'error',
        title: '接続テストに失敗しました',
        detail: getFriendlyErrorMessage(res.error),
        timestamp: new Date(),
      });
    }
    return res;
  }, [sendCommand]);

  const readTag = useCallback(async () => {
    if (continuousRef.current) {
      stopContinuousWrite(true);
    }
    setFeedback({
      tone: 'info',
      title: 'タグを読み取っています…',
      detail: 'リーダーにタグをぴたっと近づけてお待ちください。',
      timestamp: new Date(),
    });
    const res = await sendCommand({ cmd: 'read' });
    return res;
  }, [sendCommand, stopContinuousWrite]);

  const writeTagOnce = useCallback(
    async (type: RecordKind, payload: string) => {
      if (continuousRef.current) {
        stopContinuousWrite(true);
      }
      setFeedback({
        tone: 'info',
        title: 'タグに書き込んでいます…',
        detail: '終わるまでタグをリーダーから離さないでください。',
        timestamp: new Date(),
      });
      const res = await sendCommand({ cmd: 'write', type, payload });
      if (res.cancelled || res.timedOut) return res;
      if (res.ok) {
        setFeedback({
          tone: 'success',
          title: '書き込みが完了しました',
          detail:
            typeof res.response?.message === 'string'
              ? res.response.message
              : `「${payload}」をタグに保存しました。スマホなどで確認できます。`,
          uid: typeof res.response?.uid === 'string' ? res.response.uid : undefined,
          timestamp: new Date(),
        });
      } else {
        setFeedback({
          tone: 'error',
          title: '書き込みできませんでした',
          detail: getFriendlyErrorMessage(res.error),
          timestamp: new Date(),
        });
      }
      return res;
    },
    [sendCommand, stopContinuousWrite]
  );

  const lockTag = useCallback(async () => {
    if (continuousRef.current) {
      stopContinuousWrite(true);
    }
    setFeedback({
      tone: 'info',
      title: 'タグをロックしています…',
      detail: '完了するまでタグを離さないでください。',
      timestamp: new Date(),
    });
    const res = await sendCommand({ cmd: 'lock' });
    if (res.cancelled || res.timedOut) return res;
    if (res.ok) {
      const uid =
        typeof res.response?.uid === 'string' ? res.response.uid : undefined;
      const msg =
        typeof res.response?.message === 'string'
          ? res.response.message
          : 'このタグは読み取り専用になりました。以降は内容を変更できません。';
      appendLog('info', `ロック成功${uid ? ` (ID: ${uid})` : ''}: ${msg}`, 'lock');
      setFeedback({
        tone: 'success',
        title: 'タグを読み取り専用にロックしました',
        detail: msg,
        uid,
        timestamp: new Date(),
      });
    } else {
      const errMsg = getFriendlyErrorMessage(res.error);
      appendLog('error', `ロック失敗: ${res.error ?? '不明なエラー'}`, 'lock');
      setFeedback({
        tone: 'error',
        title: 'ロックできませんでした',
        detail: errMsg,
        timestamp: new Date(),
      });
    }
    return res;
  }, [appendLog, sendCommand, stopContinuousWrite]);

  const startContinuousWrite = useCallback(
    async (type: RecordKind, payload: string) => {
      if (connectionStateRef.current !== 'connected') {
        setFeedback({
          tone: 'warning',
          title: '先にUSBをつないでください',
          detail: 'ステップ1の「USBをつなぐ」ボタンを押してから開始してください。',
          timestamp: new Date(),
        });
        return;
      }
      if (!payload.trim()) {
        setFeedback({
          tone: 'warning',
          title: '書き込む内容を入力してください',
          detail: 'ステップ2に文字またはURLを入力してから開始してください。',
          timestamp: new Date(),
        });
        return;
      }

      continuousRef.current = true;
      setContinuousActive(true);
      setContinuousCount(0);
      setContinuousStatusText('タグをかざしてください…');
      appendLog('info', '連続書き込みモードを開始しました。');
      setFeedback({
        tone: 'info',
        title: '連続書き込みモードで待機中です',
        detail: 'タグを1枚ずつ近づけると自動で書き込みます。終わったら停止してください。',
        timestamp: new Date(),
      });

      let count = 0;

      while (continuousRef.current && connectionStateRef.current === 'connected') {
        setContinuousStatusText('タグを探しています…');
        const res = await sendCommand({ cmd: 'write', type, payload });

        if (!continuousRef.current || connectionStateRef.current !== 'connected') {
          break;
        }

        if (res.ok) {
          count += 1;
          setContinuousCount(count);
          const uid =
            typeof res.response?.uid === 'string' ? res.response.uid : undefined;
          setContinuousStatusText(
            `${count}枚目に書き込みました。次のタグにかえてください。`
          );
          setFeedback({
            tone: 'success',
            title: `${count}枚目の書き込みが完了しました`,
            detail: '書き終えたタグを離し、次のタグをリーダーに近づけてください。',
            uid,
            timestamp: new Date(),
          });
          const keepGoing = await sleepInterruptible(CONTINUOUS_SUCCESS_DELAY_MS);
          if (!keepGoing) break;
        } else if (res.cancelled) {
          break;
        } else {
          // Wait briefly and retry so user can place the next tag naturally.
          const isTimeout = Boolean(res.timedOut);
          setContinuousStatusText(
            isTimeout
              ? '応答を待っています… タグをかざしてください'
              : '次のタグを待っています…'
          );
          const keepGoing = await sleepInterruptible(CONTINUOUS_RETRY_DELAY_MS);
          if (!keepGoing) break;
        }
      }

      if (continuousRef.current) {
        stopContinuousWrite(true);
      }
    },
    [appendLog, sendCommand, sleepInterruptible, stopContinuousWrite]
  );

  const toggleContinuousWrite = useCallback(
    (type: RecordKind, payload: string) => {
      if (continuousRef.current) {
        stopContinuousWrite(false);
        setFeedback({
          tone: 'idle',
          title: '連続書き込みを止めました',
          detail:
            continuousCount > 0
              ? `合計 ${continuousCount} 枚のタグに書き込みました。`
              : undefined,
          timestamp: new Date(),
        });
      } else {
        void startContinuousWrite(type, payload);
      }
    },
    [continuousCount, startContinuousWrite, stopContinuousWrite]
  );

  const clearLogs = useCallback(() => {
    setLogs([]);
  }, []);

  // Check if user already granted a port previously.
  useEffect(() => {
    const serial = (navigator as NavigatorWithSerial).serial;
    if (!serial) return;

    let mounted = true;
    serial
      .getPorts()
      .then((ports) => {
        if (!mounted || ports.length === 0) return;
        if (!lastPortRef.current) {
          lastPortRef.current = ports[0];
        }
        setHasPreviousPort(true);
      })
      .catch(() => {
        // Ignore permission query failures.
      });

    const onSerialDisconnect = (event: Event) => {
      const targetPort = (event as Event & { target?: SerialPortLike }).target;
      if (portRef.current && (!targetPort || targetPort === portRef.current)) {
        appendLog('error', 'USBケーブルが抜かれたため、接続が切断されました。');
        void cleanupPort(false).then(() => {
          setConnectionState('disconnected');
          setHasPreviousPort(false);
          lastPortRef.current = null;
          setFeedback({
            tone: 'warning',
            title: 'USBケーブルが外れました',
            detail: 'もう一度つないでから「USBをつなぐ」を押してください。',
            timestamp: new Date(),
          });
        });
      }
    };

    serial.addEventListener('disconnect', onSerialDisconnect);
    return () => {
      mounted = false;
      serial.removeEventListener('disconnect', onSerialDisconnect);
    };
  }, [appendLog, cleanupPort]);

  // Clean up on unmount.
  useEffect(() => {
    return () => {
      void cleanupPort(false);
    };
  }, [cleanupPort]);

  return {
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
    stopContinuousWrite,
    clearLogs,
  };
}
