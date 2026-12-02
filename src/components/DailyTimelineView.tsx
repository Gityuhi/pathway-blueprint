import React, { useMemo } from 'react';
import {
  Plus,
  Trash2,
  GripVertical,
  CheckCircle2,
  Clock,
  ArrowUpDown,
  AlertCircle,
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

export interface TimelineSelectableTaskMeta {
  task: DailyTask;
  groupLabel: string;
  isParent: boolean;
  parentDone: boolean;
  childCount: number;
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

function parseMinutes(hhmm: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function formatMinutesAsHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function formatDuration(start: string, end: string): { label: string; invalid: boolean } | null {
  const s = parseMinutes(start);
  const e = parseMinutes(end);
  if (s === null || e === null) return null;
  const diff = e - s;
  if (diff < 0) return { label: '終了が開始より前です', invalid: true };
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

interface SortableTimelineRowProps {
  item: TimelineItem;
  index: number;
  totalCount: number;
  taskGroups: TimelineSelectableGroup[];
  taskMetaMap: Map<string, TimelineSelectableTaskMeta>;
  assignedTimeByTaskId: Map<string, { itemId: string; label: string }[]>;
  isMobile: boolean;
  onUpdateItem: (id: string, patch: Partial<TimelineItem>) => void;
  onRemoveItem: (id: string) => void;
  onToggleTaskStatus: (taskId: string) => void;
}

function SortableTimelineRow({
  item,
  index,
  totalCount,
  taskGroups,
  taskMetaMap,
  assignedTimeByTaskId,
  isMobile,
  onUpdateItem,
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

  const effectiveStatus: DailyTaskStatus | null = task
    ? isParent
      ? parentDone
        ? 'done'
        : 'todo'
      : task.status
    : null;

  const duration = formatDuration(item.start, item.end);
  const currentStatusLabel = task ? statusLabel(task.status, isParent, parentDone) : '';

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
      className="flex items-stretch gap-2 md:gap-4 group"
      {...attributes}
      {...(dragListeners ?? {})}
    >
      {/* 左側タイムライン縦線＋ノード（ブロック上下の中心に揃える） */}
      <div className="hidden sm:flex items-center justify-center w-6 flex-shrink-0 relative">
        {index > 0 && (
          <span
            className="absolute left-1/2 -translate-x-1/2 -top-3 bottom-1/2 w-0.5 bg-gray-200"
            aria-hidden="true"
          />
        )}
        {index < totalCount - 1 && (
          <span
            className="absolute left-1/2 -translate-x-1/2 top-1/2 bottom-0 w-0.5 bg-gray-200"
            aria-hidden="true"
          />
        )}
        <span
          className={clsx(
            'relative z-10 w-3.5 h-3.5 rounded-full border-2 transition-colors',
            railDotColor
          )}
          aria-hidden="true"
        />
      </div>

      {/* カード本体 */}
      <div
        className={clsx(
          'flex-1 min-w-0 rounded-2xl border bg-white p-3.5 md:p-4 transition-all',
          isDragging && 'shadow-lg ring-2 ring-blue-200',
          effectiveStatus === 'doing' && !isDragging && 'border-blue-300 bg-blue-50/20',
          effectiveStatus === 'done' && !isDragging && 'border-green-200 bg-gray-50/50',
          (!effectiveStatus || effectiveStatus === 'todo') &&
            !isDragging &&
            'border-gray-200 hover:border-gray-300'
        )}
      >
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          {/* ドラッグハンドル + 時刻入力 */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <div
              {...(handleListeners ?? {})}
              onPointerDown={(e) => {
                if (!isMobile) e.stopPropagation();
              }}
              className="hidden md:flex p-1 text-gray-300 hover:text-gray-600 cursor-grab active:cursor-grabbing flex-shrink-0"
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
              <span
                className={clsx(
                  'text-xs font-medium px-2 py-0.5 rounded-full tabular-nums whitespace-nowrap',
                  duration.invalid
                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                    : 'bg-gray-100 text-gray-500'
                )}
              >
                {duration.label}
              </span>
            )}
          </div>

          {/* ステータスボタン + ToDo プルダウン + 削除 */}
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <button
              type="button"
              disabled={!task || isParent}
              onClick={() => {
                if (task && !isParent) onToggleTaskStatus(task.id);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              title={
                !task
                  ? 'Todoを選択するとステータスを変更できます'
                  : isParent
                    ? '小タスクの完了状態に連動します'
                    : 'クリックでステータスを切り替え'
              }
              aria-label={
                !task
                  ? 'Todo未選択'
                  : isParent
                    ? parentDone
                      ? '小タスク完了'
                      : `小タスク${childCount}件`
                    : `ステータス変更（現在: ${currentStatusLabel}）`
              }
              className={clsx(
                'flex-shrink-0 w-9 h-9 rounded-full border-[2.5px] flex items-center justify-center transition-all duration-200',
                !task && 'border-gray-200 bg-gray-50 cursor-not-allowed opacity-60',
                task &&
                  isParent &&
                  parentDone &&
                  'border-green-500 bg-green-500 text-white cursor-default',
                task &&
                  isParent &&
                  !parentDone &&
                  'border-gray-300 bg-white text-gray-600 cursor-default',
                task &&
                  !isParent &&
                  task.status === 'todo' &&
                  'border-gray-300 bg-white hover:border-gray-400',
                task &&
                  !isParent &&
                  task.status === 'doing' &&
                  'border-blue-500 bg-blue-50 text-blue-500',
                task &&
                  !isParent &&
                  task.status === 'done' &&
                  'border-green-500 bg-green-500 text-white'
              )}
            >
              {task && isParent && parentDone && <CheckCircle2 size={20} strokeWidth={2.5} />}
              {task && isParent && !parentDone && (
                <span className="text-xs font-bold tabular-nums leading-none">{childCount}</span>
              )}
              {task && !isParent && task.status === 'doing' && (
                <div className="w-3 h-3 bg-blue-500 rounded-full" />
              )}
              {task && !isParent && task.status === 'done' && (
                <CheckCircle2 size={20} strokeWidth={2.5} />
              )}
            </button>

            <div
              className="flex-1 min-w-0 flex items-center"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <select
                value={task ? task.id : ''}
                onChange={(e) => {
                  const val = e.target.value;
                  onUpdateItem(item.id, { taskId: val || null });
                }}
                aria-label="実行するTodoを選択"
                className={clsx(
                  'w-full h-10 px-3 rounded-xl border text-sm md:text-base font-medium bg-white transition-colors',
                  'focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500',
                  task
                    ? effectiveStatus === 'done'
                      ? 'border-green-200 text-gray-400 line-through'
                      : 'border-gray-200 text-gray-800'
                    : 'border-dashed border-gray-300 text-gray-500'
                )}
              >
                <option value="">-- Todoを選択 --</option>
                {taskGroups.map((group) => (
                  <optgroup key={group.id} label={group.label}>
                    {group.items.map((opt) => {
                      const otherSlots = (assignedTimeByTaskId.get(opt.task.id) ?? []).filter(
                        (s) => s.itemId !== item.id
                      );
                      const scheduledHint =
                        otherSlots.length > 0
                          ? ` [設定済 ${otherSlots.map((s) => s.label).join(', ')}]`
                          : '';
                      const indentPrefix =
                        opt.task.indentLevel > 0 ? `${'　'.repeat(opt.task.indentLevel)}└ ` : '';
                      return (
                        <option key={opt.task.id} value={opt.task.id}>
                          {`${indentPrefix}${opt.task.text}${scheduledHint}`}
                        </option>
                      );
                    })}
                  </optgroup>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => onRemoveItem(item.id)}
              onPointerDown={(e) => e.stopPropagation()}
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-gray-300 hover:text-red-500 hover:bg-red-50 transition-colors flex-shrink-0"
              aria-label="タイムライン枠を削除"
              title="タイムライン枠を削除（Todo自体は削除されません）"
            >
              <Trash2 size={18} />
            </button>
          </div>
        </div>
        {isMissingTask && (
          <div className="mt-2 flex items-center gap-1 text-[11px] text-amber-700 bg-amber-50 px-2.5 py-1 rounded-md w-fit">
            <AlertCircle size={12} />
            選択されていたTodoが見つかりません（再選択してください）
          </div>
        )}
      </div>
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
    const map = new Map<string, { itemId: string; label: string }[]>();
    for (const item of timeline) {
      if (!item.taskId) continue;
      const label =
        item.start && item.end
          ? `${item.start}-${item.end}`
          : item.start || item.end || '時間未定';
      const list = map.get(item.taskId) ?? [];
      list.push({ itemId: item.id, label });
      map.set(item.taskId, list);
    }
    return map;
  }, [timeline]);

  const totalSelectableCount = taskMetaMap.size;
  const unscheduledLeafCount = useMemo(() => {
    let count = 0;
    for (const meta of taskMetaMap.values()) {
      if (meta.isParent) continue;
      if (!assignedTimeByTaskId.has(meta.task.id)) count++;
    }
    return count;
  }, [taskMetaMap, assignedTimeByTaskId]);

  const handleAddRow = () => {
    const last = timeline[timeline.length - 1];
    let start = '09:00';
    let end = '10:00';
    if (last) {
      const lastEndMin = parseMinutes(last.end);
      const lastStartMin = parseMinutes(last.start);
      if (lastEndMin !== null) {
        start = last.end;
        end = formatMinutesAsHHMM(lastEndMin + 60);
      } else if (lastStartMin !== null) {
        start = formatMinutesAsHHMM(lastStartMin + 60);
        end = formatMinutesAsHHMM(lastStartMin + 120);
      }
    }
    const nextItem: TimelineItem = {
      id: generateId(),
      start,
      end,
      taskId: null,
    };
    onChangeTimeline([...timeline, nextItem]);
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
      const aStart = parseMinutes(a.start);
      const bStart = parseMinutes(b.start);
      if (aStart === null && bStart === null) return 0;
      if (aStart === null) return 1;
      if (bStart === null) return -1;
      if (aStart !== bStart) return aStart - bStart;

      const aEnd = parseMinutes(a.end);
      const bEnd = parseMinutes(b.end);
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
              この日のTodoがまだありません。先に「目標・ToDo」タブでTodoを作成するとプルダウンから選択できます。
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
              下の「＋」ボタンから時間帯を追加し、今日作成したTodoを割り当てましょう。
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
                    taskGroups={taskGroups}
                    taskMetaMap={taskMetaMap}
                    assignedTimeByTaskId={assignedTimeByTaskId}
                    isMobile={isMobile}
                    onUpdateItem={handleUpdateItem}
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
            onClick={handleAddRow}
            className="w-full py-3.5 px-4 rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/30 hover:bg-blue-50 hover:border-blue-400 text-blue-600 font-semibold text-sm md:text-base flex items-center justify-center gap-2 transition-colors"
          >
            <Plus size={20} />
            タイムラインを追加
          </button>
        </div>
      </div>
    </div>
  );
}

