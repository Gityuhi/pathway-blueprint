import React, { useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  GripVertical,
  CheckCircle2,
  Clock,
  ArrowUpDown,
  AlertCircle,
  Pencil,
  X,
  Check,
} from 'lucide-react';
import clsx from 'clsx';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type { DragEndEvent } from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { generateId } from '../store';
import type { DailyTask, DailyTaskStatus, TimelineItem } from '../types';
import TimePicker from './TimePicker';
import {
  formatMinutesAsTimelineTime,
  formatTimelineDisplayLabel,
  parseTimelineTime,
} from '../utils/time';

export interface TimelineDescendantTask {
  task: DailyTask;
  /** 親タスクからの相対階層 (1, 2, ...) */
  relativeIndent: number;
  isParent: boolean;
  parentDone: boolean;
  childCount: number;
}

export interface TimelineSelectableTaskMeta {
  task: DailyTask;
  groupLabel: string;
  isParent: boolean;
  parentDone: boolean;
  childCount: number;
  descendants: TimelineDescendantTask[];
}

export interface TimelineSelectableGroup {
  id: string;
  label: string;
  items: TimelineSelectableTaskMeta[];
}

interface DailyTimelineViewProps {
  timeline: TimelineItem[];
  taskGroups: TimelineSelectableGroup[];
  onChangeTimeline: (next: TimelineItem[]) => void;
  onToggleTaskStatus: (taskId: string) => void;
  onSwitchToTasksTab: () => void;
  isMobile: boolean;
}

interface AssignedSlotInfo {
  itemId: string;
  label: string;
  viaParent: boolean;
}

interface DisplayTaskRow {
  task: DailyTask;
  displayIndent: number;
  isParent: boolean;
  parentDone: boolean;
  childCount: number;
}

function formatDuration(
  start: string,
  end: string
): { label: string; invalid: boolean; nextDayEndCandidate?: string } | null {
  const s = parseTimelineTime(start);
  const e = parseTimelineTime(end);
  if (!s || !e) return null;
  const diff = e.totalMinutes - s.totalMinutes;
  if (diff < 0) {
    const nextDayEndCandidate =
      !e.isNextDay && !s.isNextDay
        ? formatMinutesAsTimelineTime(e.totalMinutes + 24 * 60)
        : undefined;
    return { label: '終了が開始より前です', invalid: true, nextDayEndCandidate };
  }
  if (diff === 0) return { label: '0分', invalid: false };
  const h = Math.floor(diff / 60);
  const m = diff % 60;
  if (h > 0 && m > 0) return { label: `${h}時間${m}分`, invalid: false };
  if (h > 0) return { label: `${h}時間`, invalid: false };
  return { label: `${m}分`, invalid: false };
}

function statusLabel(status: DailyTaskStatus, isParent: boolean, parentDone: boolean): string {
  const effective: DailyTaskStatus = isParent ? (parentDone ? 'done' : 'todo') : status;
  if (effective === 'done') return '完了';
  if (effective === 'doing') return '進行中';
  return '未着手';
}

function shouldContinueVerticalAtDepth(
  depth: number,
  index: number,
  rows: DisplayTaskRow[]
): boolean {
  for (let j = index + 1; j < rows.length; j++) {
    if (rows[j].displayIndent >= depth) return true;
    if (rows[j].displayIndent < depth) return false;
  }
  return false;
}

/** DailyTodoApp の TaskTreeGuides と同一のツリー線描画 */
function TimelineTaskTreeGuides({
  indentLevel,
  index,
  rows,
  indentPx,
}: {
  indentLevel: number;
  index: number;
  rows: DisplayTaskRow[];
  indentPx: number;
}) {
  if (indentLevel <= 0) return null;

  const lineColor = 'bg-black';
  const rowPad = '0.25rem';

  return (
    <>
      {Array.from({ length: indentLevel }, (_, i) => i + 1).map((depth) => {
        const columnLeft = (depth - 0.5) * indentPx;
        const isConnectorDepth = depth === indentLevel;
        const continuesBelow = shouldContinueVerticalAtDepth(depth, index, rows);

        if (!isConnectorDepth) {
          const centerMobile = 'calc(0.375rem + 1rem + 0.25rem)';
          const centerDesktop = 'calc(0.25rem + 1.25rem + 0.25rem)';

          if (continuesBelow) {
            return (
              <span
                key={depth}
                className={clsx('absolute w-px pointer-events-none', lineColor)}
                style={{
                  left: columnLeft,
                  top: `calc(-1 * ${rowPad})`,
                  bottom: `calc(-1 * ${rowPad})`,
                }}
                aria-hidden="true"
              />
            );
          }

          return (
            <React.Fragment key={depth}>
              <span
                className={clsx('absolute w-px pointer-events-none md:hidden', lineColor)}
                style={{
                  left: columnLeft,
                  top: `calc(-1 * ${rowPad})`,
                  height: centerMobile,
                }}
                aria-hidden="true"
              />
              <span
                className={clsx('absolute w-px pointer-events-none hidden md:block', lineColor)}
                style={{
                  left: columnLeft,
                  top: `calc(-1 * ${rowPad})`,
                  height: centerDesktop,
                }}
                aria-hidden="true"
              />
            </React.Fragment>
          );
        }

        const centerMobile = 'calc(0.375rem + 1rem)';
        const centerDesktop = 'calc(0.25rem + 1.25rem)';

        return (
          <React.Fragment key={depth}>
            <span
              className={clsx('absolute w-px pointer-events-none md:hidden', lineColor)}
              style={{
                left: columnLeft,
                top: `calc(-1 * ${rowPad})`,
                height: `calc(${centerMobile} + ${rowPad})`,
              }}
              aria-hidden="true"
            />
            <span
              className={clsx('absolute w-px pointer-events-none hidden md:block', lineColor)}
              style={{
                left: columnLeft,
                top: `calc(-1 * ${rowPad})`,
                height: `calc(${centerDesktop} + ${rowPad})`,
              }}
              aria-hidden="true"
            />
            <span
              className={clsx(
                'absolute h-px pointer-events-none -translate-y-1/2 md:hidden',
                lineColor
              )}
              style={{ left: columnLeft, width: indentPx / 2, top: centerMobile }}
              aria-hidden="true"
            />
            <span
              className={clsx(
                'absolute h-px pointer-events-none -translate-y-1/2 hidden md:block',
                lineColor
              )}
              style={{ left: columnLeft, width: indentPx / 2, top: centerDesktop }}
              aria-hidden="true"
            />
            {continuesBelow && (
              <>
                <span
                  className={clsx('absolute w-px pointer-events-none md:hidden', lineColor)}
                  style={{
                    left: columnLeft,
                    top: centerMobile,
                    bottom: `calc(-1 * ${rowPad})`,
                  }}
                  aria-hidden="true"
                />
                <span
                  className={clsx('absolute w-px pointer-events-none hidden md:block', lineColor)}
                  style={{
                    left: columnLeft,
                    top: centerDesktop,
                    bottom: `calc(-1 * ${rowPad})`,
                  }}
                  aria-hidden="true"
                />
              </>
            )}
          </React.Fragment>
        );
      })}
    </>
  );
}

interface SortableTimelineRowProps {
  item: TimelineItem;
  index: number;
  totalCount: number;
  taskMetaMap: Map<string, TimelineSelectableTaskMeta>;
  isMobile: boolean;
  onUpdateItem: (id: string, patch: Partial<TimelineItem>) => void;
  onEditItem: (item: TimelineItem) => void;
  onRemoveItem: (id: string) => void;
  onToggleTaskStatus: (taskId: string) => void;
}

function SortableTimelineRow({
  item,
  index,
  totalCount,
  taskMetaMap,
  isMobile,
  onUpdateItem,
  onEditItem,
  onRemoveItem,
  onToggleTaskStatus,
}: SortableTimelineRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 20 : 0,
    opacity: isDragging ? 0.7 : 1,
    touchAction: isMobile ? 'pan-y' : undefined,
  };

  const dragListeners = isMobile ? listeners : undefined;
  const handleListeners = !isMobile ? listeners : undefined;

  const meta = item.taskId ? taskMetaMap.get(item.taskId) : undefined;
  const isMissingTask = Boolean(item.taskId && !meta);
  const task = meta?.task;
  const isParent = meta?.isParent ?? false;
  const parentDone = meta?.parentDone ?? false;
  const childCount = meta?.childCount ?? 0;
  const indentPx = isMobile ? 16 : 40;

  const displayRows: DisplayTaskRow[] = useMemo(() => {
    if (!meta || !task) return [];
    const root: DisplayTaskRow = {
      task,
      displayIndent: 0,
      isParent,
      parentDone,
      childCount,
    };
    const subs: DisplayTaskRow[] = meta.descendants.map((d) => ({
      task: d.task,
      displayIndent: d.relativeIndent,
      isParent: d.isParent,
      parentDone: d.parentDone,
      childCount: d.childCount,
    }));
    return [root, ...subs];
  }, [meta, task, isParent, parentDone, childCount]);

  const effectiveStatus: DailyTaskStatus | null = task
    ? isParent
      ? parentDone
        ? 'done'
        : 'todo'
      : task.status
    : null;

  const duration = formatDuration(item.start, item.end);

  const railDotColor =
    effectiveStatus === 'done'
      ? 'bg-green-500 border-green-500'
      : effectiveStatus === 'doing'
        ? 'bg-blue-500 border-blue-500 ring-4 ring-blue-100'
        : task
          ? 'bg-white border-gray-400'
          : 'bg-gray-100 border-gray-300';

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex items-stretch gap-2 md:gap-4 group/card"
      {...attributes}
      {...(dragListeners ?? {})}
    >
      {/* 左側タイムライン縦線＋ノード（カードヘッダーの上下中心に揃える） */}
      <div className="hidden sm:flex justify-center w-6 flex-shrink-0 relative">
        {index > 0 && (
          <span
            className="absolute left-1/2 -translate-x-1/2 -top-3 h-[calc(1.75rem+0.75rem)] w-0.5 bg-gray-200"
            aria-hidden="true"
          />
        )}
        {index < totalCount - 1 && (
          <span
            className="absolute left-1/2 -translate-x-1/2 top-7 bottom-0 w-0.5 bg-gray-200"
            aria-hidden="true"
          />
        )}
        <span
          className={clsx(
            'absolute top-7 -translate-y-1/2 z-10 w-3.5 h-3.5 rounded-full border-2 transition-colors',
            railDotColor
          )}
          aria-hidden="true"
        />
      </div>

      {/* カード本体（todopage のブロックデザインと統一） */}
      <section
        className={clsx(
          'flex-1 min-w-0 rounded-2xl border bg-white overflow-hidden transition-all',
          isDragging && 'shadow-lg ring-2 ring-blue-200',
          effectiveStatus === 'doing' && !isDragging && 'border-blue-300',
          effectiveStatus === 'done' && !isDragging && 'border-green-200',
          (!effectiveStatus || effectiveStatus === 'todo') &&
            !isDragging &&
            'border-gray-200 hover:border-gray-300'
        )}
      >
        {/* ヘッダー: 時間帯 + 所要時間 + 編集・削除 */}
        <div className="flex items-center justify-between gap-2 px-3 md:px-4 py-2.5 bg-gray-50/80 border-b border-gray-100">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <div
              {...(handleListeners ?? {})}
              onPointerDown={(e) => {
                if (!isMobile) e.stopPropagation();
              }}
              className="hidden md:flex p-1 rounded-md text-gray-300 hover:text-gray-600 cursor-grab active:cursor-grabbing flex-shrink-0"
              aria-label="タイムラインを並べ替え"
            >
              <GripVertical size={18} />
            </div>

            <div
              className="flex items-center gap-1.5 flex-wrap"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <TimePicker
                value={item.start}
                onChange={(nextStart) => onUpdateItem(item.id, { start: nextStart })}
                label="開始時刻"
              />
              <span className="text-gray-400 text-sm font-medium">〜</span>
              <TimePicker
                value={item.end}
                onChange={(nextEnd) => onUpdateItem(item.id, { end: nextEnd })}
                label="終了時刻"
                referenceStart={item.start}
              />
            </div>

            {duration && (
              <div
                className="flex items-center gap-1.5 flex-wrap"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <span
                  className={clsx(
                    'text-xs font-medium px-2 py-0.5 rounded-full tabular-nums whitespace-nowrap',
                    duration.invalid
                      ? 'bg-amber-50 text-amber-700 border border-amber-200'
                      : 'bg-white border border-gray-200 text-gray-500'
                  )}
                >
                  {duration.label}
                </span>
                {duration.nextDayEndCandidate && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateItem(item.id, { end: duration.nextDayEndCandidate })
                    }
                    className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 transition-colors whitespace-nowrap"
                  >
                    {formatTimelineDisplayLabel(duration.nextDayEndCandidate)} にする
                  </button>
                )}
              </div>
            )}
          </div>

          <div
            className="flex items-center gap-1 flex-shrink-0"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => onEditItem(item)}
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-gray-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
              aria-label="Todoや時間を変更"
              title="Todoや時間を変更"
            >
              <Pencil size={15} />
            </button>
            <button
              type="button"
              onClick={() => onRemoveItem(item.id)}
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors"
              aria-label="タイムライン枠を削除"
              title="タイムライン枠を削除（Todo自体は削除されません）"
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>

        {/* ボディ: todopage と同じ見た目でタスク（親＋子階層 or 単一タスク）を表示 */}
        <div className="p-2 md:p-4">
          {displayRows.length > 0 ? (
            <div onPointerDown={(e) => e.stopPropagation()}>
              {displayRows.map((row, rIdx) => {
                const textLooksDone = row.isParent
                  ? row.parentDone
                  : row.task.status === 'done';
                const rowStatusText = statusLabel(
                  row.task.status,
                  row.isParent,
                  row.parentDone
                );

                return (
                  <div
                    key={row.task.id}
                    className="flex items-start gap-2 group relative py-1 px-2 rounded-xl overflow-visible"
                  >
                    <div
                      className="flex-1 flex items-start gap-2 md:gap-5 min-w-0 relative self-stretch"
                      style={{ paddingLeft: `${row.displayIndent * indentPx}px` }}
                    >
                      <TimelineTaskTreeGuides
                        indentLevel={row.displayIndent}
                        index={rIdx}
                        rows={displayRows}
                        indentPx={indentPx}
                      />

                      <button
                        type="button"
                        disabled={row.isParent}
                        onClick={() => {
                          if (!row.isParent) onToggleTaskStatus(row.task.id);
                        }}
                        aria-label={
                          row.isParent
                            ? row.parentDone
                              ? '小タスク完了'
                              : `小タスク${row.childCount}件`
                            : `${row.task.text} のステータス変更（現在: ${rowStatusText}）`
                        }
                        className={clsx(
                          'flex-shrink-0 rounded-full border-[3px] flex items-center justify-center transition-all duration-200',
                          'w-8 h-8 mt-1.5 md:w-10 md:h-10 md:mt-1',
                          row.isParent &&
                            row.parentDone &&
                            'border-green-500 bg-green-500 text-white cursor-default',
                          row.isParent &&
                            !row.parentDone &&
                            'border-gray-300 bg-white text-gray-600 cursor-default',
                          !row.isParent &&
                            row.task.status === 'todo' &&
                            'border-gray-300 bg-white hover:border-gray-400',
                          !row.isParent &&
                            row.task.status === 'doing' &&
                            'border-blue-500 bg-blue-50 text-blue-500',
                          !row.isParent &&
                            row.task.status === 'done' &&
                            'border-green-500 bg-green-500 text-white'
                        )}
                      >
                        {row.isParent && row.parentDone && (
                          <>
                            <CheckCircle2 size={20} strokeWidth={3} className="md:hidden" />
                            <CheckCircle2 size={24} strokeWidth={3} className="hidden md:block" />
                          </>
                        )}
                        {row.isParent && !row.parentDone && (
                          <span className="text-xs md:text-sm font-bold tabular-nums leading-none">
                            {row.childCount}
                          </span>
                        )}
                        {!row.isParent && row.task.status === 'doing' && (
                          <div className="w-3 h-3 md:w-4 md:h-4 bg-blue-500 rounded-full" />
                        )}
                        {!row.isParent && row.task.status === 'done' && (
                          <>
                            <CheckCircle2 size={20} strokeWidth={3} className="md:hidden" />
                            <CheckCircle2 size={24} strokeWidth={3} className="hidden md:block" />
                          </>
                        )}
                      </button>

                      <div
                        className={clsx(
                          'flex-1 min-w-0 py-1 font-medium leading-relaxed break-words whitespace-pre-wrap transition-all',
                          isMobile ? 'text-xl' : 'text-3xl',
                          textLooksDone
                            ? 'text-gray-300 line-through decoration-gray-300 decoration-2'
                            : 'text-gray-800'
                        )}
                      >
                        {row.task.text}
                      </div>

                      <div className="mt-3 md:mt-4 opacity-0 group-hover:opacity-100 text-xs text-gray-300 font-mono transition-opacity hidden md:block flex-shrink-0">
                        {row.isParent
                          ? row.parentDone
                            ? 'DONE'
                            : String(row.childCount)
                          : row.task.status.toUpperCase()}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div
              className="flex flex-wrap items-center justify-between gap-2 px-2 py-2 text-sm text-amber-800 bg-amber-50/70 rounded-xl"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <span className="inline-flex items-center gap-1.5">
                <AlertCircle size={15} className="text-amber-600 flex-shrink-0" />
                {isMissingTask
                  ? '選択されていたTodoが見つかりません。別のTodoを選択してください。'
                  : 'Todoが未選択です。'}
              </span>
              <button
                type="button"
                onClick={() => onEditItem(item)}
                className="px-3 py-1 rounded-lg bg-white border border-amber-200 text-amber-800 font-medium text-xs hover:bg-amber-100/60 transition-colors"
              >
                Todoを選択
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default function DailyTimelineView({
  timeline,
  taskGroups,
  onChangeTimeline,
  onToggleTaskStatus,
  onSwitchToTasksTab,
  isMobile,
}: DailyTimelineViewProps) {
  const [modalState, setModalState] = useState<{
    mode: 'add' | 'edit';
    editingId: string | null;
    start: string;
    end: string;
    taskId: string | null;
  } | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: isMobile
        ? { delay: 320, tolerance: 8 }
        : { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const taskMetaMap = useMemo(() => {
    const map = new Map<string, TimelineSelectableTaskMeta>();
    for (const group of taskGroups) {
      for (const item of group.items) {
        map.set(item.task.id, item);
      }
    }
    return map;
  }, [taskGroups]);

  const assignedTimeByTaskId = useMemo(() => {
    const map = new Map<string, AssignedSlotInfo[]>();
    const pushSlot = (taskId: string, info: AssignedSlotInfo) => {
      const list = map.get(taskId) ?? [];
      list.push(info);
      map.set(taskId, list);
    };

    for (const item of timeline) {
      if (!item.taskId) continue;
      const label =
        item.start && item.end
          ? `${formatTimelineDisplayLabel(item.start)}-${formatTimelineDisplayLabel(item.end)}`
          : item.start
            ? formatTimelineDisplayLabel(item.start)
            : item.end
              ? formatTimelineDisplayLabel(item.end)
              : '時間未定';
      pushSlot(item.taskId, { itemId: item.id, label, viaParent: false });

      const meta = taskMetaMap.get(item.taskId);
      if (meta) {
        for (const desc of meta.descendants) {
          pushSlot(desc.task.id, { itemId: item.id, label, viaParent: true });
        }
      }
    }
    return map;
  }, [timeline, taskMetaMap]);

  const totalSelectableCount = taskMetaMap.size;
  const unscheduledLeafCount = useMemo(() => {
    let count = 0;
    for (const meta of taskMetaMap.values()) {
      if (meta.isParent) continue;
      if (!assignedTimeByTaskId.has(meta.task.id)) count++;
    }
    return count;
  }, [taskMetaMap, assignedTimeByTaskId]);

  const openAddModal = () => {
    const last = timeline[timeline.length - 1];
    let start = '09:00';
    let end = '10:00';
    if (last) {
      const lastEnd = parseTimelineTime(last.end);
      const lastStart = parseTimelineTime(last.start);
      if (lastEnd) {
        start = last.end;
        end = formatMinutesAsTimelineTime(lastEnd.totalMinutes + 60);
      } else if (lastStart) {
        start = formatMinutesAsTimelineTime(lastStart.totalMinutes + 60);
        end = formatMinutesAsTimelineTime(lastStart.totalMinutes + 120);
      }
    }
    setModalState({
      mode: 'add',
      editingId: null,
      start,
      end,
      taskId: null,
    });
  };

  const openEditModal = (item: TimelineItem) => {
    setModalState({
      mode: 'edit',
      editingId: item.id,
      start: item.start || '09:00',
      end: item.end || '10:00',
      taskId: item.taskId,
    });
  };

  const handleConfirmModal = () => {
    if (!modalState || !modalState.taskId) return;
    if (modalState.mode === 'add') {
      const nextItem: TimelineItem = {
        id: generateId(),
        start: modalState.start,
        end: modalState.end,
        taskId: modalState.taskId,
      };
      onChangeTimeline([...timeline, nextItem]);
    } else if (modalState.editingId) {
      const next = timeline.map((item) =>
        item.id === modalState.editingId
          ? {
              ...item,
              start: modalState.start,
              end: modalState.end,
              taskId: modalState.taskId,
            }
          : item
      );
      onChangeTimeline(next);
    }
    setModalState(null);
  };

  const handleUpdateItem = (id: string, patch: Partial<TimelineItem>) => {
    const next = timeline.map((item) => (item.id === id ? { ...item, ...patch } : item));
    onChangeTimeline(next);
  };

  const handleRemoveItem = (id: string) => {
    onChangeTimeline(timeline.filter((item) => item.id !== id));
  };

  const handleSortByTime = () => {
    const sorted = [...timeline].sort((a, b) => {
      const aStart = parseTimelineTime(a.start)?.totalMinutes ?? null;
      const bStart = parseTimelineTime(b.start)?.totalMinutes ?? null;
      if (aStart === null && bStart === null) return 0;
      if (aStart === null) return 1;
      if (bStart === null) return -1;
      if (aStart !== bStart) return aStart - bStart;

      const aEnd = parseTimelineTime(a.end)?.totalMinutes ?? null;
      const bEnd = parseTimelineTime(b.end)?.totalMinutes ?? null;
      if (aEnd === null && bEnd === null) return 0;
      if (aEnd === null) return 1;
      if (bEnd === null) return -1;
      return aEnd - bEnd;
    });
    onChangeTimeline(sorted);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = timeline.findIndex((i) => i.id === active.id);
    const newIndex = timeline.findIndex((i) => i.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    onChangeTimeline(arrayMove(timeline, oldIndex, newIndex));
  };

  const modalDuration = modalState ? formatDuration(modalState.start, modalState.end) : null;

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-10 pt-4 md:pt-6 flex flex-col items-center min-h-0">
      <div className="max-w-5xl w-full space-y-4 pb-12 md:pb-32">
        {/* タイムライン上部サマリーバー */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-gray-50/80 border border-gray-200 rounded-2xl px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 text-xs md:text-sm text-gray-600">
            <span className="inline-flex items-center gap-1.5 font-semibold text-gray-800">
              <Clock size={16} className="text-blue-600" />
              タイムライン ({timeline.length}枠)
            </span>
            <span className="text-gray-300">|</span>
            <span>
              未割り当てのTodo:{' '}
              <strong className="tabular-nums text-gray-800">{unscheduledLeafCount}件</strong>
            </span>
          </div>

          {timeline.length >= 2 && (
            <button
              type="button"
              onClick={handleSortByTime}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs md:text-sm font-medium text-gray-600 hover:text-blue-600 hover:border-blue-200 hover:bg-blue-50/50 transition-colors"
            >
              <ArrowUpDown size={14} />
              時間順に並べる
            </button>
          )}
        </div>

        {/* Todoが1件もない場合の案内 */}
        {totalSelectableCount === 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-amber-900">
            <span>
              この日のTodoがまだありません。先に「目標・ToDo」タブでTodoを作成するとタイムラインに追加できます。
            </span>
            <button
              type="button"
              onClick={onSwitchToTasksTab}
              className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-white border border-amber-200 text-amber-800 font-medium text-xs hover:bg-amber-100/60 transition-colors flex-shrink-0"
            >
              目標・ToDoへ移動
            </button>
          </div>
        )}

        {/* タイムライン一覧 */}
        {timeline.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50/50 py-12 px-4 text-center">
            <Clock size={32} className="mx-auto text-gray-300 mb-3" />
            <p className="text-gray-600 font-medium text-sm md:text-base">
              タイムラインがまだありません
            </p>
            <p className="text-gray-400 text-xs md:text-sm mt-1">
              下の「＋」ボタンから時間とTodoを選択してタイムラインを追加しましょう。
            </p>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={timeline.map((t) => t.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-3">
                {timeline.map((item, index) => (
                  <SortableTimelineRow
                    key={item.id}
                    item={item}
                    index={index}
                    totalCount={timeline.length}
                    taskMetaMap={taskMetaMap}
                    isMobile={isMobile}
                    onUpdateItem={handleUpdateItem}
                    onEditItem={openEditModal}
                    onRemoveItem={handleRemoveItem}
                    onToggleTaskStatus={onToggleTaskStatus}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}

        {/* 下部に追加する + ボタン */}
        <div className="pt-1">
          <button
            type="button"
            onClick={openAddModal}
            className="w-full py-3.5 px-4 rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/30 hover:bg-blue-50 hover:border-blue-400 text-blue-600 font-semibold text-sm md:text-base flex items-center justify-center gap-2 transition-colors"
          >
            <Plus size={20} />
            タイムラインを追加
          </button>
        </div>
      </div>

      {/* タイムライン追加／編集モーダル */}
      {modalState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
          onClick={() => setModalState(null)}
          role="presentation"
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={modalState.mode === 'add' ? 'タイムラインを追加' : 'タイムラインを編集'}
          >
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h2 className="text-lg md:text-xl font-bold text-gray-800">
                  {modalState.mode === 'add' ? 'タイムラインを追加' : 'タイムラインを編集'}
                </h2>
                <p className="text-xs md:text-sm text-gray-500 mt-0.5">
                  実行時間と割り当てるTodoを選択してください
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalState(null)}
                className="p-2 hover:bg-gray-100 rounded-full transition-colors"
                aria-label="閉じる"
              >
                <X size={18} className="text-gray-500" />
              </button>
            </div>

            {/* 時間選択セクション */}
            <div className="px-5 py-4 border-b border-gray-100 bg-gray-50/60">
              <div className="text-xs font-semibold text-gray-500 mb-2">時間帯</div>
              <div className="flex items-center gap-2 flex-wrap">
                <TimePicker
                  value={modalState.start}
                  onChange={(nextStart) =>
                    setModalState((prev) => (prev ? { ...prev, start: nextStart } : prev))
                  }
                  label="開始時刻"
                />
                <span className="text-gray-400 text-sm font-medium">〜</span>
                <TimePicker
                  value={modalState.end}
                  onChange={(nextEnd) =>
                    setModalState((prev) => (prev ? { ...prev, end: nextEnd } : prev))
                  }
                  label="終了時刻"
                  referenceStart={modalState.start}
                />
                {modalDuration && (
                  <>
                    <span
                      className={clsx(
                        'text-xs font-medium px-2.5 py-1 rounded-full tabular-nums',
                        modalDuration.invalid
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-white border border-gray-200 text-gray-600'
                      )}
                    >
                      {modalDuration.label}
                    </span>
                    {modalDuration.nextDayEndCandidate && (
                      <button
                        type="button"
                        onClick={() =>
                          setModalState((prev) =>
                            prev
                              ? { ...prev, end: modalDuration.nextDayEndCandidate! }
                              : prev
                          )
                        }
                        className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 transition-colors"
                      >
                        {formatTimelineDisplayLabel(modalDuration.nextDayEndCandidate)} にする
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Todo 選択リスト */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {taskGroups.length === 0 ? (
                <div className="text-center py-10 space-y-3">
                  <p className="text-sm text-gray-500">
                    この日のTodoがまだ作成されていません。
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setModalState(null);
                      onSwitchToTasksTab();
                    }}
                    className="px-4 py-2 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 text-sm font-semibold transition-colors"
                  >
                    目標・ToDoタブでTodoを作成する
                  </button>
                </div>
              ) : (
                taskGroups.map((group) => (
                  <div key={group.id} className="space-y-1">
                    <div className="px-2.5 py-1 text-xs font-bold text-gray-500 bg-gray-100/80 rounded-lg">
                      {group.label}
                    </div>
                    <ul className="space-y-1">
                      {group.items.map((opt) => {
                        const selected = modalState.taskId === opt.task.id;
                        const otherSlots = (assignedTimeByTaskId.get(opt.task.id) ?? []).filter(
                          (s) => s.itemId !== modalState.editingId
                        );
                        const isDone = opt.isParent
                          ? opt.parentDone
                          : opt.task.status === 'done';

                        return (
                          <li key={opt.task.id}>
                            <button
                              type="button"
                              onClick={() =>
                                setModalState((prev) =>
                                  prev ? { ...prev, taskId: opt.task.id } : prev
                                )
                              }
                              className={clsx(
                                'w-full text-left pr-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors border',
                                selected
                                  ? 'bg-blue-50/90 border-blue-300 text-blue-900'
                                  : 'bg-white border-transparent hover:bg-gray-50 text-gray-700'
                              )}
                              style={{ paddingLeft: `${12 + opt.task.indentLevel * 18}px` }}
                            >
                              <span
                                className={clsx(
                                  'w-5 h-5 rounded-full border flex items-center justify-center flex-shrink-0 transition-colors',
                                  selected
                                    ? 'bg-blue-600 border-blue-600 text-white'
                                    : 'border-gray-300 bg-white'
                                )}
                              >
                                {selected && <Check size={13} strokeWidth={3} />}
                              </span>

                              <span
                                className={clsx(
                                  'flex-1 min-w-0 text-sm font-medium break-words',
                                  isDone && !selected && 'text-gray-400 line-through'
                                )}
                              >
                                {opt.task.text}
                              </span>

                              <div className="flex items-center gap-1.5 flex-shrink-0">
                                {opt.isParent && (
                                  <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[11px] font-semibold">
                                    子タスク {opt.childCount}件
                                  </span>
                                )}
                                {otherSlots.length > 0 && (
                                  <span className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-500 text-[11px] font-medium tabular-nums">
                                    {otherSlots.some((s) => !s.viaParent) ? '設定済' : '親で設定済'}{' '}
                                    {otherSlots[0].label}
                                  </span>
                                )}
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))
              )}
            </div>

            {/* フッター */}
            <div className="px-5 py-3.5 border-t border-gray-100 flex items-center justify-end gap-2 bg-gray-50/50">
              <button
                type="button"
                onClick={() => setModalState(null)}
                className="px-4 py-2 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-100 transition-colors"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={handleConfirmModal}
                disabled={!modalState.taskId}
                className="px-5 py-2 rounded-xl bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-sm font-semibold transition-colors"
              >
                {modalState.mode === 'add' ? '追加' : '保存'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
