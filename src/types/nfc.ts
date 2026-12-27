export type RecordKind = 'text' | 'uri';

export type ConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'disconnecting';

export type BusyAction =
  | null
  | 'ping'
  | 'read'
  | 'write'
  | 'lock';

export type OutgoingCommand =
  | { cmd: 'ping' }
  | { cmd: 'read' }
  | { cmd: 'write'; type: RecordKind; payload: string }
  | { cmd: 'lock' };

export interface PicoResponse {
  ok: boolean;
  action?: 'boot' | 'ping' | 'read' | 'write' | 'lock' | string;
  uid?: string;
  type?: RecordKind | string;
  payload?: string;
  content?: string;
  text?: string;
  url?: string;
  uri?: string;
  message?: string;
  error?: string;
  locked?: boolean;
  [key: string]: unknown;
}

export type LogDirection = 'tx' | 'rx' | 'raw' | 'info' | 'error' | 'timeout';

export interface LogEntry {
  id: string;
  timestamp: Date;
  direction: LogDirection;
  text: string;
  action?: string;
}

export interface ReadTagResult {
  uid?: string;
  type?: string;
  content?: string;
  readAt: Date;
  raw?: PicoResponse;
}

export type FeedbackTone = 'idle' | 'info' | 'success' | 'warning' | 'error';

export interface OperationFeedback {
  tone: FeedbackTone;
  title: string;
  detail?: string;
  uid?: string;
  timestamp: Date;
}

// Minimal Web Serial API typings so the app compiles without extra @types packages.
export interface SerialPortFilter {
  usbVendorId?: number;
  usbProductId?: number;
}

export interface SerialPortRequestOptions {
  filters?: SerialPortFilter[];
}

export interface SerialOptions {
  baudRate: number;
  dataBits?: 7 | 8;
  stopBits?: 1 | 2;
  parity?: 'none' | 'even' | 'odd';
  bufferSize?: number;
  flowControl?: 'none' | 'hardware';
}

export interface SerialPortInfo {
  usbVendorId?: number;
  usbProductId?: number;
}

export interface SerialPortLike {
  readonly readable: ReadableStream<Uint8Array> | null;
  readonly writable: WritableStream<Uint8Array> | null;
  open(options: SerialOptions): Promise<void>;
  close(): Promise<void>;
  getInfo(): SerialPortInfo;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
}

export interface SerialLike {
  requestPort(options?: SerialPortRequestOptions): Promise<SerialPortLike>;
  getPorts(): Promise<SerialPortLike[]>;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
}

export type NavigatorWithSerial = Omit<Navigator, 'serial'> & {
  serial?: SerialLike;
};
