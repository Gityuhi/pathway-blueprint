import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Clock, X } from 'lucide-react';
import clsx from 'clsx';

interface TimePickerProps {
  value: string;
  onChange: (next: string) => void;
  label: string;
  /** 終了時刻ピッカー用: 開始時刻を渡すと +30分 / +1時間 などのクイック設定を表示 */
  referenceStart?: string;
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

function parseTime(hhmm: string): { hour: string; minute: string; totalMinutes: number } | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return {
    hour: m[1],
    minute: m[2],
    totalMinutes: h * 60 + min,
  };
}

function formatTotalMinutes(total: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, total));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function normalizeTypedTime(raw: string): string | null {
  const trimmed = raw.trim();
  const colonMatch = /^(\d{1,2}):(\d{1,2})$/.exec(trimmed);
  if (colonMatch) {
    const h = Number(colonMatch[1]);
    const m = Number(colonMatch[2]);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
    return null;
  }
  const digitsMatch = /^(\d{4})$/.exec(trimmed);
  if (digitsMatch) {
    const h = Number(digitsMatch[1].slice(0, 2));
    const m = Number(digitsMatch[1].slice(2, 4));
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }
  return null;
}

export default function TimePicker({
  value,
  onChange,
  label,
  referenceStart,
}: TimePickerProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [coords, setCoords] = useState<{ top: number; left: number; mobile: boolean }>({
    top: 0,
    left: 0,
    mobile: false,
  });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const hourListRef = useRef<HTMLDivElement | null>(null);
  const minuteListRef = useRef<HTMLDivElement | null>(null);

  const parsed = parseTime(value);
  const selectedHour = parsed?.hour ?? '09';
  const selectedMinute = parsed?.minute ?? '00';
  const refStartParsed = referenceStart ? parseTime(referenceStart) : null;

  const computePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return { top: 0, left: 0, mobile: false };
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (vw < 640) {
      return { top: 0, left: 0, mobile: true };
    }
    const rect = trigger.getBoundingClientRect();
    const popWidth = 280;
    const popHeight = 360;
    const spaceBelow = vh - rect.bottom;
    const openUp = spaceBelow < popHeight && rect.top > popHeight;
    const top = openUp
      ? Math.max(12, rect.top - popHeight - 8)
      : Math.min(vh - popHeight - 12, rect.bottom + 8);
    const left = Math.max(12, Math.min(vw - popWidth - 12, rect.left));
    return { top, left, mobile: false };
  }, []);

  const toggleOpen = () => {
    if (!open) {
      setDraft(value || `${selectedHour}:${selectedMinute}`);
      setCoords(computePosition());
    }
    setOpen((prev) => !prev);
  };

  useLayoutEffect(() => {
    if (!open) return;

    // 選択中の時・分をリスト中央へスクロール
    const scrollSelectedIntoCenter = (container: HTMLDivElement | null, attrValue: string) => {
      if (!container) return;
      const target = container.querySelector<HTMLElement>(`[data-value="${attrValue}"]`);
      if (!target) return;
      const offset = target.offsetTop - container.clientHeight / 2 + target.clientHeight / 2;
      container.scrollTop = Math.max(0, offset);
    };

    requestAnimationFrame(() => {
      scrollSelectedIntoCenter(hourListRef.current, selectedHour);
      scrollSelectedIntoCenter(minuteListRef.current, selectedMinute);
    });
  }, [open, selectedHour, selectedMinute]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setOpen(false);
    };

    const handleResize = () => setCoords(computePosition());

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [open, computePosition]);

  const applyHour = (h: string) => {
    const next = `${h}:${selectedMinute}`;
    setDraft(next);
    onChange(next);
  };

  const applyMinute = (m: string) => {
    const next = `${selectedHour}:${m}`;
    setDraft(next);
    onChange(next);
  };

  const applyNow = () => {
    const now = new Date();
    const next = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    setDraft(next);
    onChange(next);
  };

  const commitDraft = () => {
    const normalized = normalizeTypedTime(draft);
    if (normalized) {
      setDraft(normalized);
      onChange(normalized);
    } else {
      setDraft(value || `${selectedHour}:${selectedMinute}`);
    }
  };

  const modalContent = (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label={label}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      style={
        coords.mobile
          ? undefined
          : {
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: 280,
            }
      }
      className={clsx(
        'bg-white rounded-2xl shadow-2xl border border-gray-100 ring-1 ring-black/5 overflow-hidden select-none',
        coords.mobile && 'w-full max-w-[320px]'
      )}
    >
      {/* ヘッダー */}
      <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between bg-gray-50/70">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-600">
          <Clock size={14} className="text-blue-600" />
          <span>{label}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={applyNow}
            className="px-2 py-1 rounded-lg text-[11px] font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 transition-colors"
          >
            現在時刻
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-200/60 transition-colors"
            aria-label="閉じる"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* 直接入力できる時刻表示 */}
      <div className="px-4 pt-3 pb-2">
        <input
          type="text"
          inputMode="numeric"
          value={draft}
          onChange={(e) => {
            const val = e.target.value;
            setDraft(val);
            const normalized = normalizeTypedTime(val);
            if (normalized) onChange(normalized);
          }}
          onBlur={commitDraft}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitDraft();
              setOpen(false);
            }
          }}
          placeholder="09:00"
          aria-label={`${label}を直接入力`}
          className="w-full py-1.5 px-3 rounded-xl border border-gray-200 bg-gray-50/60 text-center text-xl font-bold text-gray-800 tabular-nums tracking-wider focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all"
        />
      </div>

      {/* 時・分 2カラムリスト */}
      <div className="grid grid-cols-2 gap-2 px-3 py-1">
        <div className="flex flex-col">
          <div className="text-[11px] font-semibold text-gray-400 text-center pb-1">時</div>
          <div
            ref={hourListRef}
            className="h-44 overflow-y-auto space-y-0.5 pr-1"
          >
            {HOURS.map((h) => {
              const active = h === selectedHour;
              return (
                <button
                  key={h}
                  type="button"
                  data-value={h}
                  onClick={() => applyHour(h)}
                  className={clsx(
                    'w-full py-1.5 rounded-lg text-sm font-medium tabular-nums transition-colors',
                    active
                      ? 'bg-blue-600 text-white font-semibold shadow-sm'
                      : 'text-gray-700 hover:bg-blue-50 hover:text-blue-600'
                  )}
                >
                  {h}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col border-l border-gray-100 pl-2">
          <div className="text-[11px] font-semibold text-gray-400 text-center pb-1">分</div>
          <div
            ref={minuteListRef}
            className="h-44 overflow-y-auto space-y-0.5 pr-1"
          >
            {MINUTES.map((m) => {
              const active = m === selectedMinute;
              return (
                <button
                  key={m}
                  type="button"
                  data-value={m}
                  onClick={() => applyMinute(m)}
                  className={clsx(
                    'w-full py-1.5 rounded-lg text-sm font-medium tabular-nums transition-colors',
                    active
                      ? 'bg-blue-600 text-white font-semibold shadow-sm'
                      : 'text-gray-700 hover:bg-blue-50 hover:text-blue-600'
                  )}
                >
                  {m}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* クイック選択 + 完了 */}
      <div className="px-3 py-2.5 border-t border-gray-100 bg-gray-50/50 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 flex-wrap">
          {refStartParsed
            ? [
                { label: '+30分', delta: 30 },
                { label: '+1h', delta: 60 },
                { label: '+2h', delta: 120 },
              ].map((preset) => {
                const target = formatTotalMinutes(refStartParsed.totalMinutes + preset.delta);
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setDraft(target);
                      onChange(target);
                    }}
                    className={clsx(
                      'px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors',
                      value === target
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-white border border-gray-200 text-gray-600 hover:border-blue-300 hover:text-blue-600'
                    )}
                  >
                    {preset.label}
                  </button>
                );
              })
            : ['00', '15', '30', '45'].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => applyMinute(m)}
                  className={clsx(
                    'px-2 py-1 rounded-lg text-[11px] font-semibold tabular-nums transition-colors',
                    selectedMinute === m
                      ? 'bg-blue-100 text-blue-700'
                      : 'bg-white border border-gray-200 text-gray-600 hover:border-blue-300 hover:text-blue-600'
                  )}
                >
                  :{m}
                </button>
              ))}
        </div>

        <button
          type="button"
          onClick={() => setOpen(false)}
          className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors flex-shrink-0"
        >
          完了
        </button>
      </div>
    </div>
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleOpen}
        onPointerDown={(e) => e.stopPropagation()}
        aria-label={label}
        aria-expanded={open}
        className={clsx(
          'h-9 px-3 rounded-xl border text-sm font-semibold tabular-nums inline-flex items-center gap-2 transition-all',
          open
            ? 'bg-white border-blue-500 ring-2 ring-blue-500/20 text-blue-600'
            : 'bg-gray-50/90 border-gray-200 text-gray-800 hover:bg-white hover:border-gray-300'
        )}
      >
        <span>{value || '--:--'}</span>
        <Clock size={14} className={open ? 'text-blue-500' : 'text-gray-400'} />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          coords.mobile ? (
            <div
              className="fixed inset-0 z-[60] flex items-center justify-center bg-black/30 backdrop-blur-sm p-4"
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
              }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              {modalContent}
            </div>
          ) : (
            <div className="fixed inset-0 z-[60] pointer-events-none">
              <div className="pointer-events-auto">{modalContent}</div>
            </div>
          ),
          document.body
        )}
    </>
  );
}
