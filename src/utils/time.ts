/** 1日あたり 00:00〜翌23:59 (47:59) までを分として扱う上限 */
export const MAX_TIMELINE_MINUTES = 47 * 60 + 59;

export interface ParsedTimelineTime {
  hourNum: number;
  minuteNum: number;
  /** 00〜23 に正規化した時（2桁） */
  displayHour: string;
  /** 00〜59 の分（2桁） */
  minute: string;
  isNextDay: boolean;
  totalMinutes: number;
}

/** `"HH:MM"` (00:00〜47:59) をパースする */
export function parseTimelineTime(hhmm: string): ParsedTimelineTime | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m) return null;
  const hourNum = Number(m[1]);
  const minuteNum = Number(m[2]);
  if (hourNum < 0 || hourNum > 47 || minuteNum < 0 || minuteNum > 59) return null;
  return {
    hourNum,
    minuteNum,
    displayHour: String(hourNum % 24).padStart(2, '0'),
    minute: m[2],
    isNextDay: hourNum >= 24,
    totalMinutes: hourNum * 60 + minuteNum,
  };
}

/** 分数を `"HH:MM"` (00:00〜47:59) に変換する */
export function formatMinutesAsTimelineTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(MAX_TIMELINE_MINUTES, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** 表示用の時刻ラベル（翌日なら `翌01:00` のように表記） */
export function formatTimelineDisplayLabel(hhmm: string): string {
  const parsed = parseTimelineTime(hhmm);
  if (!parsed) return hhmm || '--:--';
  const base = `${parsed.displayHour}:${parsed.minute}`;
  return parsed.isNextDay ? `翌${base}` : base;
}

/** 手入力文字列を `"HH:MM"` (00:00〜47:59) に正規化する */
export function normalizeTypedTimelineTime(
  raw: string,
  defaultNextDay: boolean
): string | null {
  const trimmed = raw.trim();
  let h: number | null = null;
  let m: number | null = null;

  const colonMatch = /^(\d{1,2}):(\d{1,2})$/.exec(trimmed);
  if (colonMatch) {
    h = Number(colonMatch[1]);
    m = Number(colonMatch[2]);
  } else {
    const digitsMatch = /^(\d{4})$/.exec(trimmed);
    if (digitsMatch) {
      h = Number(digitsMatch[1].slice(0, 2));
      m = Number(digitsMatch[1].slice(2, 4));
    }
  }

  if (h === null || m === null || m < 0 || m > 59 || h < 0 || h > 47) {
    return null;
  }

  // 00〜23 で入力された場合は現在選択中の当日/翌日タブを引き継ぐ
  const resolvedHour = h < 24 && defaultNextDay ? h + 24 : h;
  return `${String(resolvedHour).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
