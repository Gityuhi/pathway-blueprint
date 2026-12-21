import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Clock, X } from 'lucide-react';
import clsx from 'clsx';
import {
  formatMinutesAsTimelineTime,
  normalizeTypedTimelineTime,
  parseTimelineTime,
} from '../utils/time';

interface TimePickerProps {
  value: string;
  onChange: (next: string) => void;
  label: string;
  /** 終了時刻ピッカー用: 開始時刻を渡すと +30分 / +1時間 などのクイック設定を表示 */
  referenceStart?: string;
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

export default function TimePicker({
  value,
  onChange,
  label,
  referenceStart,
}: TimePickerProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [coords, setCoords] = useState<{ top: number; left: number; mobile: boolean }>({
    top: 0,
    left: 0,
    mobile: false,
  });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const hourListRef = useRef<HTMLDivElement | null>(null);
  const minuteListRef = useRef<HTMLDivElement | null>(null);

  const parsed = parseTimelineTime(value);
  const selectedHour = parsed?.displayHour ?? '09';
  const selectedMinute = parsed?.minute ?? '00';
  const isNextDay = parsed?.isNextDay ?? false;
  const refStartParsed = referenceStart ? parseTimelineTime(referenceStart) : null;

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
    const popHeight = 408;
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
      setDraft(`${selectedHour}:${selectedMinute}`);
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

  const buildStoredValue = (displayH: string, m: string, nextDay: boolean): string => {
    const hNum = Number(displayH) + (nextDay ? 24 : 0);
    return `${String(hNum).padStart(2, '0')}:${m}`;
  };

  const applyHour = (h: string) => {
    const next = buildStoredValue(h, selectedMinute, isNextDay);
    setDraft(`${h}:${selectedMinute}`);
    onChange(next);
  };

  const applyMinute = (m: string) => {
    const next = buildStoredValue(selectedHour, m, isNextDay);
    setDraft(`${selectedHour}:${m}`);
    onChange(next);
  };

  const applyNextDay = (nextDay: boolean) => {
    const next = buildStoredValue(selectedHour, selectedMinute, nextDay);
    setDraft(`${selectedHour}:${selectedMinute}`);
    onChange(next);
  };

  const applyNow = () => {
    const now = new Date();
    const next = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    setDraft(next);
    onChange(next);
  };

  const commitDraft = () => {
    const normalized = normalizeTypedTimelineTime(draft, isNextDay);
    if (normalized) {
      const normalizedParsed = parseTimelineTime(normalized);
      setDraft(
        normalizedParsed
          ? `${normalizedParsed.displayHour}:${normalizedParsed.minute}`
          : normalized
      );
      onChange(normalized);
    } else {
      setDraft(`${selectedHour}:${selectedMinute}`);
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

      {/* 当日 / 翌日 切り替え */}
      <div className="px-4 pt-3 pb-1">
        <div
          className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-gray-100"
          role="group"
          aria-label="日付選択"
        >
          <button
            type="button"
            onClick={() => applyNextDay(false)}
            className={clsx(
              'py-1 rounded-lg text-xs font-semibold transition-all',
              !isNextDay
                ? 'bg-white text-gray-800 shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            )}
          >
            当日
          </button>
          <button
            type="button"
            onClick={() => applyNextDay(true)}
            className={clsx(
              'py-1 rounded-lg text-xs font-semibold transition-all',
              isNextDay
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            )}
          >
            翌日
          </button>
        </div>
      </div>

      {/* 直接入力できる時刻表示 */}
      <div className="px-4 pt-2 pb-2">
        <input
          type="text"
          inputMode="numeric"
          value={draft}
          onChange={(e) => {
            const val = e.target.value;
            setDraft(val);
            const normalized = normalizeTypedTimelineTime(val, isNextDay);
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
                const target = formatMinutesAsTimelineTime(
                  refStartParsed.totalMinutes + preset.delta
                );
                const targetParsed = parseTimelineTime(target);
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      if (targetParsed) {
                        setDraft(`${targetParsed.displayHour}:${targetParsed.minute}`);
                      }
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
          'h-9 px-3 rounded-xl border text-sm font-semibold tabular-nums inline-flex items-center gap-1.5 transition-all',
          open
            ? 'bg-white border-blue-500 ring-2 ring-blue-500/20 text-blue-600'
            : 'bg-gray-50/90 border-gray-200 text-gray-800 hover:bg-white hover:border-gray-300'
        )}
      >
        {parsed?.isNextDay && (
          <span className="px-1 py-0.5 rounded bg-indigo-50 text-indigo-600 text-[10px] font-bold leading-none">
            翌
          </span>
        )}
        <span>{parsed ? `${parsed.displayHour}:${parsed.minute}` : '--:--'}</span>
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
