export type Task = {
  id: string;
  title: string;
  description: string;
  due: string;
  completed: boolean;
};

export type Column = {
  id: string;
  title: string;
  tasks: Task[];
};

export type CompletionStats = {
  totalCompleted: number;
  lastCompletedAt: string | null;
};

export type CompletionEvent = {
  taskId: string;
  title: string;
  columnId: string;
  completedAt: string;
};

export type ColumnDragEvent = {
  columnId: string;
  fromIndex: number;
  toIndex: number;
  movedAt: string;
};

export type PersistedState = {
  columns: Record<string, Column>;
  columnOrder: string[];
  darkMode: boolean;
  completionStats: CompletionStats;
  completionHistory: CompletionEvent[];
  columnDragHistory: ColumnDragEvent[];
};

export type AppStatePayload = {
  columns: Record<string, Column>;
  columnOrder: string[];
  darkMode: boolean;
};

export type TaskDraft = Omit<Task, "id" | "completed">;
