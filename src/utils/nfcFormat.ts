import type { RecordKind } from '../types/nfc';

const utf8Encoder = new TextEncoder();

export function getUtf8ByteLength(value: string): number {
  return utf8Encoder.encode(value).length;
}

export function formatTimeWithMs(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  const ms = String(date.getMilliseconds()).padStart(3, '0');
  return `${hh}:${mm}:${ss}.${ms}`;
}

export function formatShortTime(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function getRecordKindLabel(kind?: string): string {
  if (!kind) return '不明';
  const normalized = kind.toLowerCase();
  if (normalized === 'uri' || normalized === 'url') return 'URL（リンク）';
  if (normalized === 'text' || normalized === 'txt') return 'テキスト';
  if (normalized === 'empty') return '空のタグ';
  return kind;
}

export function getFriendlyErrorMessage(rawError?: string): string {
  if (!rawError) return 'うまく通信できませんでした。もう一度お試しください。';
  const lower = rawError.toLowerCase();

  if (lower.includes('no tag') || lower.includes('not found') || lower.includes('no card')) {
    return 'タグが見つかりませんでした。タグをリーダーに近づけたままお試しください。';
  }
  if (lower.includes('timeout')) {
    return '時間内に応答がありませんでした。USBケーブルやタグの位置を確認してください。';
  }
  if (lower.includes('locked') || lower.includes('read-only') || lower.includes('readonly') || lower.includes('write protect')) {
    return 'このタグはロックされているため、書き込みできません。';
  }
  if (lower.includes('too large') || lower.includes('overflow') || lower.includes('capacity') || lower.includes('length')) {
    return '文字が長すぎて、このタグの容量に入りませんでした。内容を短くしてください。';
  }
  if (lower.includes('auth') || lower.includes('password')) {
    return 'このタグは保護されているため操作できません。';
  }
  return rawError;
}

export function getPayloadGuide(kind: RecordKind, bytes: number): {
  level: 'normal' | 'caution' | 'warn';
  message: string;
} {
  // Typical NTAG213 user memory is ~144 bytes; NDEF header takes ~7-12 bytes.
  if (bytes === 0) {
    return {
      level: 'normal',
      message: kind === 'uri'
        ? '例: https://example.com'
        : 'タグに保存したい短い文字を入力してください',
    };
  }
  if (bytes <= 120) {
    return {
      level: 'normal',
      message: '一般的なNFCタグ（NTAG213など）にそのまま収まる長さです。',
    };
  }
  if (bytes <= 480) {
    return {
      level: 'caution',
      message: 'やや長めです。NTAG213では入らない場合があるため、NTAG215以上のタグをおすすめします。',
    };
  }
  return {
    level: 'warn',
    message: 'かなり長いため、多くのNFCタグに書き込めない可能性があります。',
  };
}
