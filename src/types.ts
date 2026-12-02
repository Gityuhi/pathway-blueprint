export interface Todo {
  id: string;
  text: string;
  completed: boolean;
}

export interface NodeData {
  title: string;
  todos: Todo[];
  progress: number;
  /** ノードごとの自由メモ */
  memo?: string;
  deadline?: string;
  /** @deprecated 互換用。collapsedLeft/Right を優先 */
  collapsed?: boolean;
  /** 左側の子を折りたたみ */
  collapsedLeft?: boolean;
  /** 右側の子を折りたたみ */
  collapsedRight?: boolean;
  /** UI only — not persisted */
  hasChildren?: boolean;
  hasLeftChildren?: boolean;
  hasRightChildren?: boolean;
  childCount?: number;
  leftChildCount?: number;
  rightChildCount?: number;
  onToggleCollapse?: (nodeId: string, side: 'left' | 'right') => void;
  /** UI only — フォーカス中だけコピー／ペーストを出す */
  showCopyButton?: boolean;
  /** UI only — コピー直後の表示 */
  justCopied?: boolean;
  /** UI only — ペーストできる内容がクリップボードにある */
  canPaste?: boolean;
  /** UI only — ペースト直後の表示 */
  justPasted?: boolean;
  onCopySubtree?: (nodeId: string) => void;
  onPasteSubtree?: (nodeId: string) => void;
  /** UI only — ドラッグ中のドロップ候補 */
  isDropTarget?: boolean;
  /** UI only — ドラッグ中のノード */
  isDragging?: boolean;
  /** UI only — サブツリーが左向き */
  growsLeft?: boolean;
}

/** 進捗100%を完了とみなす。別フィールドは持たず、保存値から導出する */
export function isNodeDone(data: Pick<NodeData, 'progress'>): boolean {
  return (data.progress ?? 0) >= 100;
}

/** 1%以上かつ未完了。ノード色は変えず、表示用の status だけに使う */
export function isNodeInProgress(data: Pick<NodeData, 'progress'>): boolean {
  const progress = data.progress ?? 0;
  return progress >= 1 && progress < 100;
}

// --- Today's ToDo Types ---

export type DailyTaskStatus = 'todo' | 'doing' | 'done';

export interface DailyTask {
  id: string;
  text: string;
  status: DailyTaskStatus;
  indentLevel: number;
  /** null = ルーティン, 'spot' = 例外, 'other' = 旧その他（互換用）, それ以外 = ロードマップ目標 */
  goalId?: string | null;
}

/** 日付に紐づかない持ち越しタスク（Backlog） */
export type BacklogPriority = 'high' | 'medium' | 'low';

export interface BacklogTask {
  id: string;
  text: string;
  completed: boolean;
  /** 高 / 中 / 低 */
  priority: BacklogPriority;
  createdAt: string;
  completedAt?: string | null;
}

export type RoutineFrequency = 'daily' | 'weekly' | 'monthly' | 'custom' | 'off';

export interface RoutineTask {
  id: string;
  text: string;
  /**
   * 繰り返し頻度。
   * daily=毎日 / weekly=毎週（weekDay） / monthly=毎月（monthDay） /
   * custom=指定曜日（weekDays） / off=無効
   */
  frequency: RoutineFrequency;
  /** 毎週: 0=日 … 6=土（Date#getDay と同じ） */
  weekDay?: number;
  /** 毎月: 1–31 */
  monthDay?: number;
  /** カスタマイズ: 曜日配列（0=日 … 6=土） */
  weekDays?: number[];
  /** @deprecated frequency を優先。互換用 */
  enabled?: boolean;
}

export interface TimelineItem {
  id: string;
  /** 開始時刻 (HH:MM) */
  start: string;
  /** 終了時刻 (HH:MM) */
  end: string;
  /** 紐づくその日の DailyTask ID（未選択時は null） */
  taskId: string | null;
}

/**
 * 1日分のスナップショット。
 * その日に割り当てた目標・作成した todo・status・タイムラインを保持する。
 */
export interface DailyLog {
  date: string; // YYYY-MM-DD
  tasks: DailyTask[];
  /** その日の目標タブ（ロードマップノード ID）。ルーティン以外 */
  activeGoalIds?: string[];
  /** 時間ごとの実行計画 */
  timeline?: TimelineItem[];
  /** カレンダーログの振り返り（Markdown） */
  reflection?: string;
}

