import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";
import { format, isValid, parseISO } from "date-fns";
import { UI_STRINGS as S } from "./uiStrings";
import {
  AppStatePayload,
  Column,
  ColumnDragEvent,
  CompletionEvent,
  CompletionStats,
  PersistedState,
  Task,
  TaskDraft,
} from "./types";
import { CompletionPanel } from "./components/CompletionPanel";
import { DataPanel } from "./components/DataPanel";
import { DebugPanel } from "./components/DebugPanel";
import { HeaderBar } from "./components/HeaderBar";
import { OverlayPanel } from "./components/OverlayPanel";
import { TaskColumn } from "./components/TaskColumn";
import { TaskModal } from "./components/TaskModal";
import { UndoToast } from "./components/UndoToast";

type QuickDuePreset = {
  id: string;
  label: string;
  getValue: () => string;
};

const defaultColumns: Record<string, Column> = {
  todo: {
    id: "todo",
    title: S.columns.todo,
    tasks: [],
  },
  doing: {
    id: "doing",
    title: S.columns.doing,
    tasks: [],
  },
  done: {
    id: "done",
    title: S.columns.done,
    tasks: [],
  },
};

const defaultOrder = ["todo", "doing", "done"];

const confettiPalette = [
  "#f97316",
  "#facc15",
  "#22c55e",
  "#38bdf8",
  "#a855f7",
  "#fb7185",
];

const MAX_COMPLETION_HISTORY = 10;
const MAX_COLUMN_DRAG_HISTORY = 8;
const TOAST_DURATION_MS = 2400;
const DEBUG_ENCODING = true;
const DEBUG_CODEPOINT_SAMPLE = 60;
const SHOW_DEBUG_PANELS = import.meta.env.DEV;
const SAMPLE_TASK_IDS = new Set(["t-1", "t-2", "t-3"]);

const formatShortDateTime = (value: string, fallback: string) => {
  if (!value) return fallback;
  const date = parseISO(value);
  if (!isValid(date)) return fallback;
  const hasTime = value.includes("T");
  return format(date, hasTime ? "yyyy.MM.dd HH:mm" : "yyyy.MM.dd");
};

const formatDueLabel = (value: string) => {
  if (!value) return S.task.noDue;
  const date = parseISO(value);
  if (!isValid(date)) return S.task.invalidDue;
  const hasTime = value.includes("T");
  return format(date, hasTime ? "yyyy.MM.dd HH:mm" : "yyyy.MM.dd");
};

const logStringDebug = (label: string, value: string) => {
  if (!DEBUG_ENCODING) return;
  const safeValue = value ?? "";
  const truncated = Array.from(safeValue).slice(0, DEBUG_CODEPOINT_SAMPLE);
  const codepoints = truncated.map((char) => {
    const code = char.codePointAt(0);
    if (code === undefined) return "U+----";
    return `U+${code.toString(16).toUpperCase().padStart(4, "0")}`;
  });
  const hasReplacement = truncated.some((char) => char.codePointAt(0) === 0xfffd);
  console.debug("[encoding]", label, {
    preview: truncated.join(""),
    codepoints,
    hasReplacement,
  });
};

const toLocalInputValue = (date: Date) => {
  const pad = (value: number) => String(value).padStart(2, "0");
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

const hasDueDate = (value: string) => /^\d{4}-\d{2}-\d{2}/.test(value);

function App() {
  const [columns, setColumns] = useState<Record<string, Column>>(defaultColumns);
  const [columnOrder, setColumnOrder] = useState<string[]>(defaultOrder);
  const [newColumnTitle, setNewColumnTitle] = useState("");
  const [celebrate, setCelebrate] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [showCompletionPanel, setShowCompletionPanel] = useState(false);
  const [showDebugPanel, setShowDebugPanel] = useState(false);
  const [showDataPanel, setShowDataPanel] = useState(false);
  const [taskDraft, setTaskDraft] = useState<TaskDraft>({
    title: "",
    description: "",
    due: "",
  });
  const [taskColumnId, setTaskColumnId] = useState(defaultOrder[0]);
  const [completionStats, setCompletionStats] = useState<CompletionStats>({
    totalCompleted: 0,
    lastCompletedAt: null,
  });
  const [completionHistory, setCompletionHistory] = useState<CompletionEvent[]>([]);
  const [columnDragHistory, setColumnDragHistory] = useState<ColumnDragEvent[]>([]);
  const [draggingColumnId, setDraggingColumnId] = useState<string | null>(null);
  const [dragOverColumnId, setDragOverColumnId] = useState<string | null>(null);
  const [undoToast, setUndoToast] = useState<{ title: string; id: number } | null>(
    null,
  );
  const [statusToast, setStatusToast] = useState<{
    message: string;
    tone: "success" | "error";
  } | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<
    "unknown" | "granted" | "denied"
  >("unknown");
  const notificationTimeouts = useRef<Record<string, number>>({});
  const notificationPermissionAsked = useRef(false);
  const undoToastTimeout = useRef<number | null>(null);
  const statusToastTimeout = useRef<number | null>(null);

  const confettiPieces = useMemo(
    () =>
      Array.from({ length: 22 }).map((_, index) => ({
        id: `confetti-${index}`,
        left: Math.random() * 92 + 4,
        delay: Math.random() * 0.6,
        color: confettiPalette[index % confettiPalette.length],
      })),
    [],
  );

  useEffect(() => {
    let active = true;

    const loadState = async () => {
      try {
        const stored = await invoke<PersistedState>("load_app_state");
        if (!active || !stored) return;
        if (DEBUG_ENCODING) {
          Object.values(stored.columns ?? {}).forEach((column) => {
            logStringDebug(`loaded.column.title.${column.id}`, column.title);
            column.tasks.forEach((task) => {
              logStringDebug(`loaded.task.title.${task.id}`, task.title);
              logStringDebug(`loaded.task.desc.${task.id}`, task.description);
            });
          });
          stored.completionHistory?.forEach((event) => {
            logStringDebug(`loaded.completion.title.${event.taskId}`, event.title);
          });
        }
        if (stored.columns && Object.keys(stored.columns).length > 0) {
          const cleanedColumns = Object.fromEntries(
            Object.entries(stored.columns).map(([key, column]) => [
              key,
              {
                ...column,
                tasks: column.tasks.filter((task) => !SAMPLE_TASK_IDS.has(task.id)),
              },
            ]),
          );
          setColumns(cleanedColumns);
        }
        if (stored.columnOrder && stored.columnOrder.length > 0) {
          setColumnOrder(stored.columnOrder);
        }
        if (typeof stored.darkMode === "boolean") {
          setDarkMode(stored.darkMode);
        }
        setCompletionStats({
          totalCompleted: 0,
          lastCompletedAt: null,
        });
        setCompletionHistory([]);
        setColumnDragHistory([]);
      } catch (error) {
        console.error(S.errors.loadState, error);
      }
    };

    void loadState();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const payload: AppStatePayload = {
      columns,
      columnOrder,
      darkMode,
    };

    const handle = window.setTimeout(() => {
      invoke("save_app_state", { payload }).catch((error) =>
        console.error(S.errors.saveState, error),
      );
    }, 250);

    return () => window.clearTimeout(handle);
  }, [columns, columnOrder, darkMode]);

  useEffect(() => {
    const schedule = async () => {
      const tasks = Object.values(columns).flatMap((column) => column.tasks);
      const hasPendingNotifications = tasks.some(
        (task) => !task.completed && task.due,
      );
      Object.values(notificationTimeouts.current).forEach((timeoutId) =>
        window.clearTimeout(timeoutId),
      );
      notificationTimeouts.current = {};

      const shouldAskPermission =
        !notificationPermissionAsked.current &&
        tasks.some((task) => !task.completed && task.due);
      if (shouldAskPermission) {
        notificationPermissionAsked.current = true;
      }

      let permissionGranted = await isPermissionGranted();
      if (!permissionGranted && shouldAskPermission) {
        await requestPermission();
        permissionGranted = await isPermissionGranted();
      }

      if (!permissionGranted) {
        if (hasPendingNotifications) {
          setNotificationPermission("denied");
        } else {
          setNotificationPermission("unknown");
        }
        return;
      }
      setNotificationPermission("granted");

      tasks.forEach((task) => {
        if (task.completed || !task.due) return;
        const dueAt = new Date(task.due);
        if (Number.isNaN(dueAt.getTime())) return;
        const delay = dueAt.getTime() - Date.now();
        if (delay <= 0) return;

        const timeoutId = window.setTimeout(() => {
          sendNotification({
            title: S.notification.title,
            body: `${task.title}${task.description ? ` - ${task.description}` : ""}`,
          });
        }, delay);

        notificationTimeouts.current[task.id] = timeoutId;
      });
    };

    void schedule();

    return () => {
      Object.values(notificationTimeouts.current).forEach((timeoutId) =>
        window.clearTimeout(timeoutId),
      );
      notificationTimeouts.current = {};
    };
  }, [columns]);

  const latestCompletionLabel = useMemo(() => {
    if (!completionStats.lastCompletedAt) return S.header.noRecord;
    return formatShortDateTime(completionStats.lastCompletedAt, S.header.noRecord);
  }, [completionStats.lastCompletedAt]);

  const currentCompletedCount = useMemo(
    () =>
      Object.values(columns).reduce(
        (sum, column) => sum + column.tasks.filter((task) => task.completed).length,
        0,
      ),
    [columns],
  );

  const hasPendingNotifications = useMemo(
    () =>
      Object.values(columns).some((column) =>
        column.tasks.some((task) => !task.completed && task.due),
      ),
    [columns],
  );

  const notificationStatusLabel =
    notificationPermission === "denied"
      ? S.notification.permissionDenied
      : notificationPermission === "unknown"
        ? S.notification.permissionUnknown
        : "";

  const completionSummary = S.header.completionSummary(
    completionStats.totalCompleted,
    latestCompletionLabel,
  );

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  useEffect(
    () => () => {
      if (undoToastTimeout.current) {
        window.clearTimeout(undoToastTimeout.current);
      }
      if (statusToastTimeout.current) {
        window.clearTimeout(statusToastTimeout.current);
      }
    },
    [],
  );

  const triggerCelebrate = () => {
    setCelebrate(true);
    window.setTimeout(() => setCelebrate(false), 1800);
  };

  const showUndoToast = (title: string) => {
    if (undoToastTimeout.current) {
      window.clearTimeout(undoToastTimeout.current);
    }
    const id = Date.now();
    setUndoToast({ title, id });
    undoToastTimeout.current = window.setTimeout(
      () => setUndoToast(null),
      TOAST_DURATION_MS,
    );
  };

  const showStatusToast = (message: string, tone: "success" | "error") => {
    if (statusToastTimeout.current) {
      window.clearTimeout(statusToastTimeout.current);
    }
    setStatusToast({ message, tone });
    statusToastTimeout.current = window.setTimeout(() => {
      setStatusToast(null);
    }, 2600);
  };

  const logColumnDrag = (
    columnId: string,
    fromIndex: number,
    toIndex: number,
  ) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    const event: ColumnDragEvent = {
      columnId,
      fromIndex,
      toIndex,
      movedAt: new Date().toISOString(),
    };
    setColumnDragHistory((prev) =>
      [event, ...prev].slice(0, MAX_COLUMN_DRAG_HISTORY),
    );
    void invoke("log_column_drag", { event }).catch((error) =>
      console.error(S.errors.columnDrag, error),
    );
  };

  const reorderColumn = (sourceId: string, targetId: string) => {
    if (sourceId === "done" || targetId === "done") return;
    if (sourceId === targetId) return;
    const fromIndex = columnOrder.indexOf(sourceId);
    const toIndex = columnOrder.indexOf(targetId);
    if (fromIndex === -1 || toIndex === -1) return;
    const next = [...columnOrder];
    next.splice(fromIndex, 1);
    next.splice(toIndex, 0, sourceId);
    setColumnOrder(next);
    logColumnDrag(sourceId, fromIndex, toIndex);
  };
  const handleDragStart =
    (columnId: string) => (event: React.DragEvent<HTMLElement>) => {
      if (columnId === "done") return;
      event.dataTransfer.setData("text/plain", columnId);
      event.dataTransfer.effectAllowed = "move";
      setDraggingColumnId(columnId);
    };

  const handleDragOver = (event: React.DragEvent<HTMLElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  };

  const handleDrop =
    (targetId: string) => (event: React.DragEvent<HTMLElement>) => {
      event.preventDefault();
      if (targetId === "done") return;
      const sourceId =
        event.dataTransfer.getData("text/plain") || draggingColumnId;
      if (!sourceId) return;
      if (sourceId === "done") return;
      reorderColumn(sourceId, targetId);
      setDraggingColumnId(null);
      setDragOverColumnId(null);
    };

  const handleDragEnd = () => {
    setDraggingColumnId(null);
    setDragOverColumnId(null);
  };

  const handleDragEnter =
    (targetId: string) => (event: React.DragEvent<HTMLElement>) => {
      event.preventDefault();
      if (targetId === "done") return;
      if (draggingColumnId && targetId !== draggingColumnId) {
        setDragOverColumnId(targetId);
      }
    };

  const handleDragLeave =
    (targetId: string) => () => {
      setDragOverColumnId((prev) => (prev === targetId ? null : prev));
    };

  const addColumn = () => {
    const title = newColumnTitle.trim();
    if (!title) return;
    const id = `custom-${Date.now()}`;
    setColumns((prev) => ({
      ...prev,
      [id]: {
        id,
        title,
        tasks: [],
      },
    }));
    setColumnOrder((prev) => {
      const doneIndex = prev.indexOf("done");
      if (doneIndex === -1) return [...prev, id];
      const next = [...prev];
      next.splice(doneIndex, 0, id);
      return next;
    });
    setNewColumnTitle("");
  };

  const deleteColumn = (columnId: string) => {
    setColumns((prev) => {
      const next = { ...prev };
      delete next[columnId];
      return next;
    });
    setColumnOrder((prev) => prev.filter((id) => id !== columnId));
    if (taskColumnId === columnId) {
      setTaskColumnId(defaultOrder[0]);
    }
  };

  const addTask = (columnId: string, draft: Omit<Task, "id" | "completed">) => {
    if (DEBUG_ENCODING) {
      logStringDebug("create.task.title", draft.title);
      logStringDebug("create.task.desc", draft.description);
    }
    setColumns((prev) => {
      const column = prev[columnId];
      if (!column) return prev;
      const nextTask: Task = {
        id: `task-${Date.now()}`,
        title: draft.title,
        description: draft.description,
        due: draft.due,
        completed: columnId === "done",
      };
      return {
        ...prev,
        [columnId]: {
          ...column,
          tasks: [nextTask, ...column.tasks],
        },
      };
    });
  };

  const resetTaskDraft = () => {
    setTaskDraft({ title: "", description: "", due: "" });
    setTaskColumnId(defaultOrder[0]);
  };

  const handleCreateTask = (event: React.FormEvent) => {
    event.preventDefault();
    if (!taskDraft.title.trim() || !hasDueDate(taskDraft.due.trim())) return;
    addTask(taskColumnId, {
      title: taskDraft.title.trim(),
      description: taskDraft.description.trim(),
      due: taskDraft.due,
    });
    resetTaskDraft();
    setShowTaskModal(false);
  };

  const toggleComplete = (columnId: string, taskId: string) => {
    const column = columns[columnId];
    if (!column) return;
    const target = column.tasks.find((task) => task.id === taskId);
    if (!target) return;
    const nextTask = { ...target, completed: !target.completed };
    if (columnId === "done" && !nextTask.completed) {
      showUndoToast(nextTask.title);
    }

    if (nextTask.completed) {
      triggerCelebrate();
      if (DEBUG_ENCODING) {
        logStringDebug("create.completion.title", nextTask.title);
      }
      const completionEvent: CompletionEvent = {
        taskId: nextTask.id,
        title: nextTask.title,
        columnId,
        completedAt: new Date().toISOString(),
      };
      setCompletionHistory((prevHistory) =>
        [completionEvent, ...prevHistory].slice(0, MAX_COMPLETION_HISTORY),
      );
      void invoke<CompletionStats>("log_completion", { event: completionEvent })
        .then((stats) => setCompletionStats(stats))
        .catch((error) => console.error(S.errors.completionLog, error));
    }

    setColumns((prev) => {
      const currentColumn = prev[columnId];
      if (!currentColumn) return prev;
      const existingTask = currentColumn.tasks.find((task) => task.id === taskId);
      if (!existingTask) return prev;
      const updatedTask = { ...existingTask, completed: nextTask.completed };

      if (updatedTask.completed) {
        const without = currentColumn.tasks.filter((task) => task.id !== taskId);
        const doneColumn = prev.done;
        return {
          ...prev,
          [columnId]: { ...currentColumn, tasks: without },
          done: {
            ...doneColumn,
            tasks: [updatedTask, ...doneColumn.tasks],
          },
        };
      }

      if (columnId === "done") {
        const without = currentColumn.tasks.filter((task) => task.id !== taskId);
        const todoColumn = prev.todo;
        return {
          ...prev,
          done: { ...currentColumn, tasks: without },
          todo: {
            ...todoColumn,
            tasks: [updatedTask, ...todoColumn.tasks],
          },
        };
      }

      return {
        ...prev,
        [columnId]: {
          ...currentColumn,
          tasks: currentColumn.tasks.map((task) =>
            task.id === taskId ? updatedTask : task,
          ),
        },
      };
    });
  };

  const quickDuePresets: QuickDuePreset[] = useMemo(
    () => [
      {
        id: "in-1h",
        label: S.newTask.quickPresets.in1h,
        getValue: () => toLocalInputValue(new Date(Date.now() + 60 * 60 * 1000)),
      },
      {
        id: "in-3h",
        label: S.newTask.quickPresets.in3h,
        getValue: () => toLocalInputValue(new Date(Date.now() + 3 * 60 * 60 * 1000)),
      },
      {
        id: "today-18",
        label: S.newTask.quickPresets.todayEvening,
        getValue: () => {
          const date = new Date();
          date.setHours(18, 0, 0, 0);
          if (date.getTime() < Date.now()) {
            date.setDate(date.getDate() + 1);
          }
          return toLocalInputValue(date);
        },
      },
      {
        id: "tomorrow-9",
        label: S.newTask.quickPresets.tomorrowMorning,
        getValue: () => {
          const date = new Date();
          date.setDate(date.getDate() + 1);
          date.setHours(9, 0, 0, 0);
          return toLocalInputValue(date);
        },
      },
    ],
    [],
  );

  const handleExportData = async () => {
    const suggestedName = `focus-memo-${format(new Date(), "yyyyMMdd-HHmm")}.json`;
    try {
      await invoke("export_db", { suggestedName });
      showStatusToast(S.data.exportSuccess, "success");
    } catch (error) {
      console.error("export_db failed", error);
      showStatusToast(S.data.exportFailed, "error");
    }
  };

  const handleImportData = async () => {
    try {
      await invoke("import_db");
      showStatusToast(S.data.importSuccess, "success");
    } catch (error) {
      console.error("import_db failed", error);
      showStatusToast(S.data.importFailed, "error");
    }
  };

  const handleResetData = async () => {
    const confirmed = window.confirm(S.data.resetConfirm);
    if (!confirmed) return;
    try {
      await invoke("reset_db");
      showStatusToast(S.data.resetSuccess, "success");
    } catch (error) {
      console.error("reset_db failed", error);
      showStatusToast(S.data.resetFailed, "error");
    }
  };

  return (
    <main className="flex h-screen w-full flex-col p-6">
      {undoToast ? (
        <UndoToast
          title={undoToast.title}
          targetLabel={columns.todo?.title ?? S.toast.todoFallback}
        />
      ) : null}
      {statusToast ? (
        <div
          className={`fixed bottom-6 left-6 z-50 rounded-xl border px-4 py-2 text-xs font-semibold shadow-lg backdrop-blur ${
            statusToast.tone === "success"
              ? "border-emerald-200/70 bg-white/90 text-emerald-600 dark:border-emerald-500/40 dark:bg-slate-900/90 dark:text-emerald-300"
              : "border-rose-200/70 bg-white/90 text-rose-600 dark:border-rose-500/40 dark:bg-slate-900/90 dark:text-rose-300"
          }`}
        >
          {statusToast.message}
        </div>
      ) : null}

      <section className="flex flex-1 flex-col gap-4 p-6 min-h-0">
        <HeaderBar
          newColumnTitle={newColumnTitle}
          onChangeNewColumnTitle={setNewColumnTitle}
          onAddColumn={addColumn}
          onOpenTaskModal={() => setShowTaskModal(true)}
          onToggleTheme={() => setDarkMode((prev) => !prev)}
          darkMode={darkMode}
          completionSummary={completionSummary}
          notificationHint={
            hasPendingNotifications && notificationPermission !== "granted"
              ? notificationStatusLabel
              : undefined
          }
          onOpenCompletion={() => setShowCompletionPanel(true)}
          onOpenDebug={() => setShowDebugPanel(true)}
          onOpenData={() => setShowDataPanel(true)}
          showDebugButton={SHOW_DEBUG_PANELS}
        />
        {draggingColumnId ? (
          <div className="rounded-xl border border-slate-200/70 bg-white/80 px-4 py-2 text-xs font-semibold text-slate-600 shadow-sm dark:border-slate-700/70 dark:bg-slate-900/60 dark:text-slate-200">
            {S.column.dragging(columns[draggingColumnId]?.title ?? draggingColumnId)}
          </div>
        ) : null}

        <div className="flex-1 min-h-0 mt-auto">
          <div className="flex h-full min-h-0 gap-4 overflow-x-auto pb-4">
            {columnOrder.map((columnId, index) => {
              const column = columns[columnId];
              if (!column) return null;
              const isDoneColumn = columnId === "done";
              return (
                <TaskColumn
                  key={column.id}
                  column={column}
                  onToggleComplete={(taskId) => toggleComplete(column.id, taskId)}
                  isDragging={draggingColumnId === column.id}
                  isDragOver={dragOverColumnId === column.id}
                  onDragStart={handleDragStart(column.id)}
                  onDragEnter={handleDragEnter(column.id)}
                  onDragLeave={handleDragLeave(column.id)}
                  onDragOver={handleDragOver}
                  onDrop={handleDrop(column.id)}
                  onDragEnd={handleDragEnd}
                  formatDueLabel={formatDueLabel}
                  onDeleteColumn={() => deleteColumn(column.id)}
                  disableReorder={isDoneColumn}
                />
              );
            })}
          </div>
        </div>
      </section>

      {celebrate ? (
        <div className="pointer-events-none fixed left-0 top-0 z-50 h-full w-full">
          <div className="absolute left-1/2 top-12 -translate-x-1/2 rounded-full bg-white/90 px-6 py-3 text-sm font-semibold text-slate-900 shadow-lg">
            {S.celebrate.message}
          </div>
          {confettiPieces.map((piece) => (
            <span
              key={piece.id}
              className="confetti-piece"
              style={{
                left: `${piece.left}%`,
                top: 0,
                backgroundColor: piece.color,
                animationDelay: `${piece.delay}s`,
              }}
            />
          ))}
        </div>
      ) : null}

      <OverlayPanel
        isOpen={showCompletionPanel}
        title={S.dashboard.completionTitle}
        description={S.dashboard.completionLabel}
        onClose={() => setShowCompletionPanel(false)}
      >
        <CompletionPanel
          completionStats={completionStats}
          latestCompletionLabel={latestCompletionLabel}
          currentCompletedCount={currentCompletedCount}
          completionHistory={completionHistory}
          maxHistory={MAX_COMPLETION_HISTORY}
          formatShortDateTime={formatShortDateTime}
        />
      </OverlayPanel>

      <OverlayPanel
        isOpen={showDataPanel}
        title={S.data.panelTitle}
        description={S.data.panelDescription}
        onClose={() => setShowDataPanel(false)}
      >
        <DataPanel
          disabled={false}
          onExport={handleExportData}
          onImport={handleImportData}
          onReset={handleResetData}
        />
      </OverlayPanel>

      <OverlayPanel
        isOpen={showDebugPanel}
        title={S.debug.columnDragTitle}
        description={S.debug.label}
        onClose={() => setShowDebugPanel(false)}
      >
        <DebugPanel
          columnDragHistory={columnDragHistory}
          columns={columns}
          maxHistory={MAX_COLUMN_DRAG_HISTORY}
          formatShortDateTime={formatShortDateTime}
        />
      </OverlayPanel>

      <TaskModal
        isOpen={showTaskModal}
        taskDraft={taskDraft}
        taskColumnId={taskColumnId}
        columnOrder={columnOrder}
        columns={columns}
        quickDuePresets={quickDuePresets}
        onChangeDraft={setTaskDraft}
        onChangeColumn={setTaskColumnId}
        onClose={() => {
          resetTaskDraft();
          setShowTaskModal(false);
        }}
        onSubmit={handleCreateTask}
      />
    </main>
  );
}

export default App;
