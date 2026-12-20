import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Cloud,
  CloudOff,
  Download,
  History,
  ListTodo,
  Lock,
  LogIn,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Star,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  PublicUser,
  TaskHistorySnapshot,
  TaskItem,
  TaskList,
  TaskWorkspaceData,
} from '../../types/vnress.ts';
import { apiRequest, triggerBlobDownload } from '../../lib/api.ts';

const LOCAL_STORAGE_KEY = 'vnress_tasks_workspace_v1';

interface ListColorOption {
  id: string;
  label: string;
  dot: string;
  iconBg: string;
  softBg: string;
  accentBar: string;
  text: string;
}

const LIST_COLORS: ListColorOption[] = [
  {
    id: 'aurora',
    label: 'Cực quang',
    dot: 'bg-gradient-to-r from-teal-400 via-blue-500 to-purple-500',
    iconBg: 'bg-gradient-to-br from-teal-400 via-blue-500 to-purple-600',
    softBg: 'bg-gradient-to-r from-teal-50/90 via-blue-50/70 to-purple-50/90 dark:from-teal-950/40 dark:via-blue-950/30 dark:to-purple-950/40',
    accentBar: 'bg-gradient-to-r from-teal-400 via-blue-500 to-purple-600',
    text: 'text-indigo-700 dark:text-sky-300',
  },
  {
    id: 'ocean',
    label: 'Đại dương',
    dot: 'bg-gradient-to-r from-sky-400 to-cyan-500',
    iconBg: 'bg-gradient-to-br from-sky-500 via-cyan-500 to-teal-400',
    softBg: 'bg-gradient-to-r from-sky-50 to-cyan-50/80 dark:from-sky-950/40 dark:to-cyan-950/30',
    accentBar: 'bg-gradient-to-r from-sky-500 to-teal-400',
    text: 'text-cyan-700 dark:text-cyan-300',
  },
  {
    id: 'sunset',
    label: 'Hoàng hôn',
    dot: 'bg-gradient-to-r from-rose-500 to-amber-400',
    iconBg: 'bg-gradient-to-br from-rose-500 via-orange-500 to-amber-400',
    softBg: 'bg-gradient-to-r from-rose-50 to-amber-50/80 dark:from-rose-950/40 dark:to-amber-950/30',
    accentBar: 'bg-gradient-to-r from-rose-500 via-orange-500 to-amber-400',
    text: 'text-orange-700 dark:text-orange-300',
  },
  {
    id: 'berry',
    label: 'Dâu tây',
    dot: 'bg-gradient-to-r from-fuchsia-500 to-pink-500',
    iconBg: 'bg-gradient-to-br from-fuchsia-500 via-pink-500 to-rose-500',
    softBg: 'bg-gradient-to-r from-fuchsia-50 to-pink-50/80 dark:from-fuchsia-950/40 dark:to-pink-950/30',
    accentBar: 'bg-gradient-to-r from-fuchsia-500 to-rose-500',
    text: 'text-pink-700 dark:text-pink-300',
  },
  {
    id: 'emerald',
    label: 'Ngọc lục bảo',
    dot: 'bg-gradient-to-r from-emerald-500 to-teal-400',
    iconBg: 'bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-400',
    softBg: 'bg-gradient-to-r from-emerald-50 to-teal-50/80 dark:from-emerald-950/40 dark:to-teal-950/30',
    accentBar: 'bg-gradient-to-r from-emerald-500 to-cyan-400',
    text: 'text-emerald-700 dark:text-emerald-300',
  },
  {
    id: 'violet',
    label: 'Tím điện',
    dot: 'bg-gradient-to-r from-violet-600 to-fuchsia-500',
    iconBg: 'bg-gradient-to-br from-violet-600 via-purple-500 to-fuchsia-500',
    softBg: 'bg-gradient-to-r from-violet-50 to-fuchsia-50/80 dark:from-violet-950/40 dark:to-fuchsia-950/30',
    accentBar: 'bg-gradient-to-r from-violet-600 to-fuchsia-500',
    text: 'text-violet-700 dark:text-violet-300',
  },
  {
    id: 'amber',
    label: 'Hổ phách',
    dot: 'bg-gradient-to-r from-amber-400 to-orange-500',
    iconBg: 'bg-gradient-to-br from-amber-400 via-orange-500 to-red-400',
    softBg: 'bg-gradient-to-r from-amber-50 to-orange-50/80 dark:from-amber-950/40 dark:to-orange-950/30',
    accentBar: 'bg-gradient-to-r from-amber-400 to-orange-500',
    text: 'text-amber-700 dark:text-amber-300',
  },
  {
    id: 'indigo',
    label: 'Chàm xanh',
    dot: 'bg-gradient-to-r from-indigo-500 to-blue-500',
    iconBg: 'bg-gradient-to-br from-indigo-500 via-blue-500 to-cyan-400',
    softBg: 'bg-gradient-to-r from-indigo-50 to-sky-50/80 dark:from-indigo-950/40 dark:to-sky-950/30',
    accentBar: 'bg-gradient-to-r from-indigo-500 to-cyan-400',
    text: 'text-indigo-700 dark:text-indigo-300',
  },
];

function getColorMeta(id: string): ListColorOption {
  return LIST_COLORS.find((c) => c.id === id) || LIST_COLORS[0];
}

function makeUid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function getTodayStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDueDate(dateStr: string | null, timeStr: string | null): { label: string; status: 'overdue' | 'today' | 'upcoming' } {
  if (!dateStr) return { label: '', status: 'upcoming' };
  const today = getTodayStr();
  let label = '';
  if (dateStr === today) {
    label = 'Hôm nay';
  } else {
    const tomorrowDate = new Date();
    tomorrowDate.setDate(tomorrowDate.getDate() + 1);
    const tomorrow = `${tomorrowDate.getFullYear()}-${String(tomorrowDate.getMonth() + 1).padStart(2, '0')}-${String(tomorrowDate.getDate()).padStart(2, '0')}`;
    if (dateStr === tomorrow) {
      label = 'Ngày mai';
    } else {
      const [y, m, d] = dateStr.split('-');
      label = `${d}/${m}/${y}`;
    }
  }
  if (timeStr) label += ` · ${timeStr}`;
  if (dateStr < today) return { label, status: 'overdue' };
  if (dateStr === today) return { label, status: 'today' };
  return { label, status: 'upcoming' };
}

function createDefaultWorkspace(): { lists: TaskList[]; tasks: TaskItem[] } {
  const now = new Date().toISOString();
  const today = getTodayStr();
  return {
    lists: [
      { id: 'list-default', name: 'Việc cần làm', color: 'aurora', createdAt: now },
      { id: 'list-work', name: 'Công việc', color: 'indigo', createdAt: now },
      { id: 'list-personal', name: 'Cá nhân', color: 'berry', createdAt: now },
    ],
    tasks: [
      {
        id: 'task-welcome-1',
        listId: 'list-default',
        title: 'Khám phá quản lý công việc miễn phí (không cần đăng nhập)',
        notes: 'Bạn có thể tạo danh sách, gắn dấu sao, thêm việc con và đặt hạn chót ngay tại đây.',
        dueDate: today,
        dueTime: null,
        starred: true,
        completed: false,
        completedAt: null,
        subtasks: [
          { id: 'sub-w1', title: 'Nhấn vào công việc này để chỉnh sửa chi tiết', completed: false },
          { id: 'sub-w2', title: 'Tạo danh sách mới theo màu gradient bạn thích', completed: false },
        ],
        order: 0,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'task-welcome-2',
        listId: 'list-work',
        title: 'Khi cần lưu lịch sử, nhấn "Lưu lịch sử & Đồng bộ"',
        notes: 'Đăng ký tài khoản miễn phí để lưu các bản lịch sử phiên bản và khôi phục bất cứ lúc nào.',
        dueDate: null,
        dueTime: null,
        starred: false,
        completed: false,
        completedAt: null,
        subtasks: [],
        order: 1,
        createdAt: now,
        updatedAt: now,
      },
    ],
  };
}

function loadLocalWorkspace(): { lists: TaskList[]; tasks: TaskItem[] } {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return createDefaultWorkspace();
    const parsed = JSON.parse(raw) as Partial<{ lists: TaskList[]; tasks: TaskItem[] }>;
    if (!Array.isArray(parsed.lists) || parsed.lists.length === 0) return createDefaultWorkspace();
    return {
      lists: parsed.lists,
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
    };
  } catch {
    return createDefaultWorkspace();
  }
}

function saveLocalWorkspace(lists: TaskList[], tasks: TaskItem[]): void {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify({ lists, tasks }));
  } catch {
    // ignore storage quota errors
  }
}

interface TasksToolUIProps {
  user: PublicUser | null;
  onOpenAuth: (mode?: 'login' | 'register' | 'setup-admin') => void;
}

type HistorySummary = Omit<TaskHistorySnapshot, 'lists' | 'tasks'>;
type SpecialView = 'all' | 'starred' | 'today' | 'upcoming';

export function TasksToolUI({ user, onOpenAuth }: TasksToolUIProps) {
  const initial = useMemo(() => loadLocalWorkspace(), []);
  const [lists, setLists] = useState<TaskList[]>(initial.lists);
  const [tasks, setTasks] = useState<TaskItem[]>(initial.tasks);

  const [activeTab, setActiveTab] = useState<'tasks' | 'history'>('tasks');
  const [activeView, setActiveView] = useState<string>('list-default'); // SpecialView or listId
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'manual' | 'dueDate' | 'starred' | 'title'>('manual');
  const [showCompleted, setShowCompleted] = useState(true);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);

  // Quick-add form
  const [newTitle, setNewTitle] = useState('');
  const [newDueDate, setNewDueDate] = useState('');
  const [newDueTime, setNewDueTime] = useState('');
  const [newStarred, setNewStarred] = useState(false);
  const [newTargetListId, setNewTargetListId] = useState<string>(initial.lists[0]?.id || 'list-default');

  // New list form
  const [addingList, setAddingList] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [newListColor, setNewListColor] = useState('ocean');
  const [renamingListId, setRenamingListId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  // Subtask input per task
  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<string, string>>({});

  // Cloud sync & History state
  const [history, setHistory] = useState<HistorySummary[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [snapshotLabel, setSnapshotLabel] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const [serverHasData, setServerHasData] = useState(false);
  const [showMergeBanner, setShowMergeBanner] = useState(false);
  const [pendingCloudWorkspace, setPendingCloudWorkspace] = useState<TaskWorkspaceData | null>(null);

  const loadedUserIdRef = useRef<string | null>(null);

  // Always persist working state in localStorage (free offline guest experience)
  useEffect(() => {
    saveLocalWorkspace(lists, tasks);
  }, [lists, tasks]);

  // Keep valid target list for quick add
  useEffect(() => {
    if (!lists.some((l) => l.id === newTargetListId)) {
      setNewTargetListId(lists[0]?.id || '');
    }
    const isSpecial = activeView === 'all' || activeView === 'starred' || activeView === 'today' || activeView === 'upcoming';
    if (!isSpecial && !lists.some((l) => l.id === activeView)) {
      setActiveView('all');
    }
  }, [lists, newTargetListId, activeView]);

  const showNotice = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 3500);
  }, []);

  // Load account tasks & history when logged in
  const loadCloudData = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiRequest<{ workspace: TaskWorkspaceData | null; history: HistorySummary[] }>('/api/tasks');
      setHistory(res.history || []);
      if (res.workspace && res.workspace.lists.length > 0) {
        setServerHasData(true);
        setLastSyncedAt(res.workspace.updatedAt);
        // Check if guest had non-welcome local changes
        const isOnlyDefault =
          tasks.length <= 2 &&
          tasks.every((t) => t.id.startsWith('task-welcome-'));
        if (isOnlyDefault) {
          setLists(res.workspace.lists);
          setTasks(res.workspace.tasks);
          setDirty(false);
          setShowMergeBanner(false);
          setPendingCloudWorkspace(null);
        } else {
          setPendingCloudWorkspace(res.workspace);
          setShowMergeBanner(true);
        }
      } else {
        setServerHasData(false);
        setLastSyncedAt(null);
      }
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Không thể tải dữ liệu đã lưu.');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    if (user && loadedUserIdRef.current !== user.id) {
      loadedUserIdRef.current = user.id;
      loadCloudData();
    } else if (!user) {
      loadedUserIdRef.current = null;
      setHistory([]);
      setLastSyncedAt(null);
      setServerHasData(false);
      setShowMergeBanner(false);
      setPendingCloudWorkspace(null);
    }
  }, [user, loadCloudData]);

  const markDirty = () => {
    setDirty(true);
  };

  // Sync / Save snapshot to server
  const handleSyncToAccount = async (opts?: { recordHistory?: boolean; label?: string; action?: TaskHistorySnapshot['action']; overrideLists?: TaskList[]; overrideTasks?: TaskItem[] }) => {
    if (!user) {
      setShowAuthPrompt(true);
      return;
    }
    setSyncing(true);
    try {
      const res = await apiRequest<{ workspace: TaskWorkspaceData; snapshot: HistorySummary | null }>('/api/tasks/sync', {
        method: 'PUT',
        body: JSON.stringify({
          lists: opts?.overrideLists || lists,
          tasks: opts?.overrideTasks || tasks,
          recordHistory: Boolean(opts?.recordHistory),
          label: opts?.label,
          action: opts?.action,
        }),
      });
      setLastSyncedAt(res.workspace.updatedAt);
      setDirty(false);
      setServerHasData(true);
      setShowMergeBanner(false);
      setPendingCloudWorkspace(null);
      if (res.snapshot) {
        setHistory((prev) => [res.snapshot!, ...prev].slice(0, 50));
        setSnapshotLabel('');
        showNotice('success', `Đã lưu bản lịch sử "${res.snapshot.label}".`);
      } else {
        showNotice('success', 'Đã đồng bộ công việc lên tài khoản.');
      }
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Đồng bộ thất bại.');
    } finally {
      setSyncing(false);
    }
  };

  const handleRestoreSnapshot = async (snap: HistorySummary) => {
    if (!user) return;
    setSyncing(true);
    try {
      const res = await apiRequest<{ workspace: TaskWorkspaceData; snapshot: HistorySummary }>(`/api/tasks/snapshots/${snap.id}/restore`, {
        method: 'POST',
      });
      setLists(res.workspace.lists);
      setTasks(res.workspace.tasks);
      setLastSyncedAt(res.workspace.updatedAt);
      setDirty(false);
      setHistory((prev) => [res.snapshot, ...prev].slice(0, 50));
      setActiveTab('tasks');
      showNotice('success', `Đã khôi phục "${snap.label}".`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Không thể khôi phục bản lưu.');
    } finally {
      setSyncing(false);
    }
  };

  const handleDeleteSnapshot = async (id: string) => {
    if (!user) return;
    try {
      await apiRequest(`/api/tasks/snapshots/${id}`, { method: 'DELETE' });
      setHistory((prev) => prev.filter((h) => h.id !== id));
      showNotice('info', 'Đã xóa bản lưu lịch sử.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Không thể xóa bản lưu.');
    }
  };

  // List CRUD
  const handleCreateList = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newListName.trim();
    if (!name) return;
    const list: TaskList = {
      id: makeUid('list'),
      name: name.slice(0, 60),
      color: newListColor,
      createdAt: new Date().toISOString(),
    };
    setLists((prev) => [...prev, list]);
    setActiveView(list.id);
    setNewTargetListId(list.id);
    setNewListName('');
    setAddingList(false);
    markDirty();
  };

  const handleSaveRenameList = (listId: string) => {
    const val = renameValue.trim();
    if (val) {
      setLists((prev) => prev.map((l) => (l.id === listId ? { ...l, name: val.slice(0, 60) } : l)));
      markDirty();
    }
    setRenamingListId(null);
  };

  const handleDeleteList = (listId: string) => {
    if (lists.length <= 1) {
      showNotice('info', 'Cần giữ lại ít nhất một danh sách công việc.');
      return;
    }
    setLists((prev) => prev.filter((l) => l.id !== listId));
    setTasks((prev) => prev.filter((t) => t.listId !== listId));
    if (activeView === listId) setActiveView('all');
    markDirty();
  };

  // Task CRUD
  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    const isSpecial = ['all', 'starred', 'today', 'upcoming'].includes(activeView);
    const listId = isSpecial ? (newTargetListId || lists[0]?.id || 'list-default') : activeView;
    const now = new Date().toISOString();
    const task: TaskItem = {
      id: makeUid('tsk'),
      listId,
      title: title.slice(0, 240),
      notes: '',
      dueDate: newDueDate || (activeView === 'today' ? getTodayStr() : null),
      dueTime: newDueTime || null,
      starred: newStarred || activeView === 'starred',
      completed: false,
      completedAt: null,
      subtasks: [],
      order: tasks.length,
      createdAt: now,
      updatedAt: now,
    };
    setTasks((prev) => [task, ...prev]);
    setNewTitle('');
    setNewDueDate('');
    setNewDueTime('');
    setNewStarred(false);
    markDirty();
  };

  const toggleComplete = (taskId: string) => {
    const now = new Date().toISOString();
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? { ...t, completed: !t.completed, completedAt: !t.completed ? now : null, updatedAt: now }
          : t
      )
    );
    markDirty();
  };

  const toggleStar = (taskId: string) => {
    const now = new Date().toISOString();
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, starred: !t.starred, updatedAt: now } : t))
    );
    markDirty();
  };

  const updateTaskField = (taskId: string, patch: Partial<TaskItem>) => {
    const now = new Date().toISOString();
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, ...patch, updatedAt: now } : t))
    );
    markDirty();
  };

  const deleteTask = (taskId: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    if (expandedTaskId === taskId) setExpandedTaskId(null);
    markDirty();
  };

  const moveTaskOrder = (taskId: string, dir: -1 | 1) => {
    setTasks((prev) => {
      const idx = prev.findIndex((t) => t.id === taskId);
      const nextIdx = idx + dir;
      if (idx < 0 || nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy.map((t, i) => ({ ...t, order: i }));
    });
    markDirty();
  };

  const addSubtask = (taskId: string) => {
    const title = (subtaskDrafts[taskId] || '').trim();
    if (!title) return;
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: [...t.subtasks, { id: makeUid('sub'), title: title.slice(0, 200), completed: false }],
              updatedAt: new Date().toISOString(),
            }
          : t
      )
    );
    setSubtaskDrafts((prev) => ({ ...prev, [taskId]: '' }));
    markDirty();
  };

  const toggleSubtask = (taskId: string, subId: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: t.subtasks.map((s) => (s.id === subId ? { ...s, completed: !s.completed } : s)),
              updatedAt: new Date().toISOString(),
            }
          : t
      )
    );
    markDirty();
  };

  const deleteSubtask = (taskId: string, subId: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: t.subtasks.filter((s) => s.id !== subId),
              updatedAt: new Date().toISOString(),
            }
          : t
      )
    );
    markDirty();
  };

  const handleClearCompleted = async () => {
    const completedCount = tasks.filter((t) => t.completed).length;
    if (completedCount === 0) return;
    if (user) {
      await handleSyncToAccount({
        recordHistory: true,
        action: 'clear_completed',
        label: `Trước khi xóa ${completedCount} việc đã xong`,
      });
    }
    setTasks((prev) => prev.filter((t) => !t.completed));
    markDirty();
    showNotice('info', `Đã dọn dẹp ${completedCount} công việc đã hoàn thành.`);
  };

  const handleExportJson = () => {
    const payload = JSON.stringify({ exportedAt: new Date().toISOString(), lists, tasks }, null, 2);
    triggerBlobDownload(new Blob([payload], { type: 'application/json;charset=utf-8' }), `vnress-tasks-${getTodayStr()}.json`);
    showNotice('success', 'Đã xuất tệp sao lưu JSON miễn phí.');
  };

  const todayStr = getTodayStr();
  const listMap = useMemo(() => new Map(lists.map((l) => [l.id, l])), [lists]);

  const counts = useMemo(() => {
    const active = tasks.filter((t) => !t.completed);
    return {
      all: active.length,
      starred: active.filter((t) => t.starred).length,
      today: active.filter((t) => t.dueDate && t.dueDate <= todayStr).length,
      upcoming: active.filter((t) => t.dueDate && t.dueDate > todayStr).length,
    };
  }, [tasks, todayStr]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let arr = tasks.filter((t) => {
      if (activeView === 'starred' && !t.starred) return false;
      if (activeView === 'today' && !(t.dueDate && t.dueDate <= todayStr)) return false;
      if (activeView === 'upcoming' && !(t.dueDate && t.dueDate > todayStr)) return false;
      if (!['all', 'starred', 'today', 'upcoming'].includes(activeView) && t.listId !== activeView) return false;
      if (q) {
        const hitTitle = t.title.toLowerCase().includes(q);
        const hitNotes = t.notes.toLowerCase().includes(q);
        const hitSub = t.subtasks.some((s) => s.title.toLowerCase().includes(q));
        if (!hitTitle && !hitNotes && !hitSub) return false;
      }
      return true;
    });

    if (sortBy === 'dueDate') {
      arr = [...arr].sort((a, b) => (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31'));
    } else if (sortBy === 'starred') {
      arr = [...arr].sort((a, b) => Number(b.starred) - Number(a.starred));
    } else if (sortBy === 'title') {
      arr = [...arr].sort((a, b) => a.title.localeCompare(b.title, 'vi'));
    }
    return arr;
  }, [tasks, activeView, searchQuery, sortBy, todayStr]);

  const activeTasks = filteredTasks.filter((t) => !t.completed);
  const completedTasks = filteredTasks.filter((t) => t.completed);

  const activeListObj = listMap.get(activeView);
  const activeColor = activeListObj
    ? getColorMeta(activeListObj.color)
    : activeView === 'starred'
      ? getColorMeta('amber')
      : activeView === 'today'
        ? getColorMeta('sunset')
        : activeView === 'upcoming'
          ? getColorMeta('ocean')
          : getColorMeta('aurora');

  const viewTitle = activeListObj
    ? activeListObj.name
    : activeView === 'starred'
      ? 'Đã gắn dấu sao'
      : activeView === 'today'
        ? 'Hôm nay & Quá hạn'
        : activeView === 'upcoming'
          ? 'Sắp tới'
          : 'Tất cả công việc';

  const specialViews: { id: SpecialView; label: string; count: number; color: ListColorOption; icon: typeof ListTodo }[] = [
    { id: 'all', label: 'Tất cả công việc', count: counts.all, color: getColorMeta('aurora'), icon: ListTodo },
    { id: 'starred', label: 'Đã gắn dấu sao', count: counts.starred, color: getColorMeta('amber'), icon: Star },
    { id: 'today', label: 'Hôm nay', count: counts.today, color: getColorMeta('sunset'), icon: Calendar },
    { id: 'upcoming', label: 'Sắp tới', count: counts.upcoming, color: getColorMeta('ocean'), icon: Clock },
  ];

  const actionLabel = (action: TaskHistorySnapshot['action']) => {
    if (action === 'manual_save') return 'Lưu thủ công';
    if (action === 'clear_completed') return 'Trước khi dọn xong';
    if (action === 'restore') return 'Khôi phục';
    return 'Đồng bộ tự động';
  };

  return (
    <div className="space-y-4">
      {/* Top Status & Save-History Bar */}
      <div
        className={`rounded-2xl border p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          user
            ? 'bg-gradient-to-r from-emerald-50/90 via-teal-50/60 to-cyan-50/90 dark:from-emerald-950/35 dark:via-teal-950/25 dark:to-cyan-950/35 border-emerald-200/80 dark:border-emerald-500/30'
            : 'bg-gradient-to-r from-teal-50/90 via-indigo-50/70 to-pink-50/90 dark:from-teal-950/35 dark:via-indigo-950/30 dark:to-pink-950/35 border-indigo-200/70 dark:border-indigo-500/30'
        }`}
      >
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white shadow-sm ${
              user
                ? 'bg-gradient-to-br from-emerald-500 to-teal-500'
                : 'bg-gradient-to-br from-teal-400 via-blue-500 to-purple-600'
            }`}
          >
            {user ? <Cloud className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
          </div>
          <div className="min-w-0 text-xs sm:text-[13px]">
            {user ? (
              <>
                <p className="font-bold text-slate-900 dark:text-white">
                  Đã kết nối tài khoản: {user.name}
                </p>
                <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                  {dirty
                    ? 'Có thay đổi chưa đồng bộ lên lịch sử tài khoản.'
                    : lastSyncedAt
                      ? `Đã lưu gần nhất lúc ${new Date(lastSyncedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} · ${history.length} bản lịch sử.`
                      : serverHasData
                        ? 'Sẵn sàng đồng bộ công việc.'
                        : 'Nhấn "Lưu lịch sử" để tạo bản lưu đầu tiên trên tài khoản.'}
                </p>
              </>
            ) : (
              <>
                <p className="font-bold text-slate-900 dark:text-white">
                  Miễn phí 100% — Không cần đăng nhập để sử dụng
                </p>
                <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                  Dữ liệu hiện lưu tạm trên trình duyệt này. Khi cần <span className="font-semibold text-indigo-700 dark:text-indigo-300">lưu lịch sử & khôi phục</span>, chỉ cần đăng ký miễn phí.
                </p>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={handleExportJson}
            className="h-9 px-3 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-400 flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Xuất JSON</span>
          </button>

          {user ? (
            <button
              type="button"
              disabled={syncing}
              onClick={() => handleSyncToAccount({ recordHistory: true, label: snapshotLabel.trim() || undefined })}
              className="h-9 px-4 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 hover:opacity-95 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{syncing ? 'Đang lưu...' : 'Lưu lịch sử'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowAuthPrompt(true)}
              className="h-9 px-4 rounded-xl bg-gradient-to-r from-teal-500 via-blue-600 to-purple-600 hover:opacity-95 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm shadow-indigo-500/25 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span>Lưu lịch sử & Đồng bộ</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline notification */}
      {feedback && (
        <div
          className={`px-3.5 py-2.5 rounded-xl text-xs font-medium border flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : feedback.type === 'error'
                ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300'
                : 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-500/30 text-sky-700 dark:text-sky-300'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Merge prompt when logging in with existing local tasks + existing cloud data */}
      {user && showMergeBanner && pendingCloudWorkspace && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300/70 dark:border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="text-amber-900 dark:text-amber-200">
            <strong>Phát hiện dữ liệu cả trên máy và tài khoản:</strong> Bạn muốn dùng danh sách đã lưu trên tài khoản ({pendingCloudWorkspace.tasks.length} việc) hay ghi đè bằng danh sách đang mở ({tasks.length} việc)?
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setLists(pendingCloudWorkspace.lists);
                setTasks(pendingCloudWorkspace.tasks);
                setDirty(false);
                setShowMergeBanner(false);
                setPendingCloudWorkspace(null);
                showNotice('info', 'Đã tải danh sách từ tài khoản.');
              }}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-200 font-semibold cursor-pointer"
            >
              Tải bản tài khoản
            </button>
            <button
              type="button"
              onClick={() => handleSyncToAccount({ recordHistory: true, label: 'Đồng bộ từ trình duyệt' })}
              className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-white font-semibold cursor-pointer"
            >
              Giữ & lưu bản đang mở
            </button>
          </div>
        </div>
      )}

      {/* Guest Register Prompt Modal (when clicking Save History) */}
      {showAuthPrompt && !user && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]">
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl">
            <div className="h-1.5 w-full bg-gradient-to-r from-teal-400 via-blue-500 to-pink-500" />
            <div className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-400 via-blue-500 to-purple-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/25">
                  <History className="w-6 h-6" />
                </div>
                <button
                  type="button"
                  onClick={() => setShowAuthPrompt(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  Đăng ký để lưu lịch sử công việc
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                  Bạn vẫn dùng quản lý công việc <strong>hoàn toàn miễn phí không cần tài khoản</strong>. Đăng ký miễn phí chỉ mất vài giây để mở khóa:
                </p>
              </div>
              <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-200">
                <li className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" />
                  </span>
                  <span>Lưu tới 50 bản lịch sử phiên bản và khôi phục chỉ bằng 1 lần nhấn</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-md bg-blue-100 dark:bg-blue-500/20 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" />
                  </span>
                  <span>Đồng bộ danh sách việc cần làm của bạn khi đổi thiết bị</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-md bg-purple-100 dark:bg-purple-500/20 text-purple-600 dark:text-purple-300 flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" />
                  </span>
                  <span>Tự động sao lưu trước khi xóa các việc đã hoàn thành</span>
                </li>
              </ul>
              <div className="flex flex-col sm:flex-row gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAuthPrompt(false);
                    onOpenAuth('register');
                  }}
                  className="flex-1 h-10 rounded-xl bg-gradient-to-r from-teal-500 via-blue-600 to-purple-600 hover:opacity-95 text-white text-sm font-semibold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Đăng ký miễn phí</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAuthPrompt(false);
                    onOpenAuth('login');
                  }}
                  className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-white text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Đăng nhập</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowAuthPrompt(false)}
                className="w-full py-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                Tiếp tục dùng miễn phí không cần đăng nhập
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Split Workspace: Left Lists Sidebar + Right Tasks/History Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Navigation Panel */}
        <div className="lg:col-span-4 xl:col-span-3 space-y-4">
          {/* Primary Tab Switcher: Tasks vs History */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => setActiveTab('tasks')}
              className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'tasks'
                  ? 'bg-gradient-to-r from-teal-500 via-blue-600 to-purple-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ListTodo className="w-3.5 h-3.5" />
              <span>Công việc</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-gradient-to-r from-violet-600 to-fuchsia-500 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {user ? <History className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              <span>Lịch sử{user && history.length > 0 ? ` (${history.length})` : ''}</span>
            </button>
          </div>

          {/* Special Views */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-2.5 space-y-1">
            <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Bộ lọc nhanh
            </p>
            {specialViews.map((sv) => {
              const Icon = sv.icon;
              const isActive = activeTab === 'tasks' && activeView === sv.id;
              return (
                <button
                  key={sv.id}
                  type="button"
                  onClick={() => {
                    setActiveTab('tasks');
                    setActiveView(sv.id);
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-sm transition-all cursor-pointer ${
                    isActive
                      ? `${sv.color.softBg} font-bold text-slate-900 dark:text-white shadow-2xs`
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                  }`}
                >
                  <span className={`w-6 h-6 rounded-lg ${sv.color.iconBg} text-white flex items-center justify-center shrink-0 shadow-xs`}>
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <span className="flex-1 text-left truncate">{sv.label}</span>
                  <span className={`text-xs font-mono font-semibold tabular-nums ${isActive ? sv.color.text : 'text-slate-400'}`}>
                    {sv.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Custom Task Lists */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-2.5 space-y-1">
            <div className="flex items-center justify-between px-2 pb-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Danh sách của tôi
              </p>
              <button
                type="button"
                onClick={() => setAddingList((v) => !v)}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tạo mới</span>
              </button>
            </div>

            {lists.map((list) => {
              const col = getColorMeta(list.color);
              const count = tasks.filter((t) => t.listId === list.id && !t.completed).length;
              const isActive = activeTab === 'tasks' && activeView === list.id;

              if (renamingListId === list.id) {
                return (
                  <form
                    key={list.id}
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSaveRenameList(list.id);
                    }}
                    className="flex items-center gap-1 px-1.5 py-1"
                  >
                    <input
                      autoFocus
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      className="flex-1 min-w-0 h-8 px-2 text-xs rounded-lg border border-indigo-400 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none"
                    />
                    <button type="submit" className="p-1.5 rounded-lg bg-indigo-600 text-white cursor-pointer">
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => setRenamingListId(null)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </form>
                );
              }

              return (
                <div
                  key={list.id}
                  className={`group flex items-center gap-1 rounded-xl transition-all ${
                    isActive
                      ? `${col.softBg} shadow-2xs`
                      : 'hover:bg-white dark:hover:bg-slate-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('tasks');
                      setActiveView(list.id);
                    }}
                    className="flex-1 min-w-0 flex items-center gap-2.5 px-2.5 py-2 text-sm cursor-pointer"
                  >
                    <span className={`w-3.5 h-3.5 rounded-full ${col.dot} shrink-0 ring-2 ring-white dark:ring-slate-900`} />
                    <span className={`flex-1 text-left truncate ${isActive ? 'font-bold text-slate-900 dark:text-white' : 'text-slate-700 dark:text-slate-200'}`}>
                      {list.name}
                    </span>
                    <span className={`text-xs font-mono font-semibold tabular-nums ${isActive ? col.text : 'text-slate-400'}`}>
                      {count}
                    </span>
                  </button>
                  <div className="hidden group-hover:flex items-center pr-1.5 gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingListId(list.id);
                        setRenameValue(list.name);
                      }}
                      title="Đổi tên danh sách"
                      className="p-1 rounded text-slate-400 hover:text-indigo-600 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    {lists.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteList(list.id)}
                        title="Xóa danh sách"
                        className="p-1 rounded text-slate-400 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {addingList && (
              <form onSubmit={handleCreateList} className="mt-2 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2.5">
                <input
                  autoFocus
                  type="text"
                  value={newListName}
                  onChange={(e) => setNewListName(e.target.value)}
                  placeholder="Tên danh sách mới..."
                  maxLength={60}
                  className="w-full h-8 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                />
                <div className="flex flex-wrap gap-1.5">
                  {LIST_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setNewListColor(c.id)}
                      title={c.label}
                      className={`w-6 h-6 rounded-full ${c.dot} cursor-pointer transition-transform ${
                        newListColor === c.id ? 'scale-110 ring-2 ring-offset-2 ring-slate-700 dark:ring-white dark:ring-offset-slate-900' : 'opacity-80 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAddingList(false)}
                    className="px-2.5 py-1 rounded-lg text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1 rounded-lg bg-gradient-to-r from-indigo-500 to-purple-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Tạo
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Right Main Panel */}
        <div className="lg:col-span-8 xl:col-span-9 min-w-0">
          {activeTab === 'history' ? (
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
              <div className="h-1.5 w-full bg-gradient-to-r from-violet-600 via-purple-500 to-fuchsia-500" />
              <div className="p-5 sm:p-6">
                {!user ? (
                  <div className="py-12 px-4 text-center max-w-md mx-auto space-y-4">
                    <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-violet-500 via-purple-500 to-fuchsia-500 text-white flex items-center justify-center shadow-lg shadow-purple-500/25">
                      <Lock className="w-7 h-7" />
                    </div>
                    <div>
                      <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                        Lưu lịch sử yêu cầu đăng ký tài khoản
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                        Bạn có thể tiếp tục dùng Tasks <strong>hoàn toàn miễn phí không cần đăng nhập</strong>. Khi muốn lưu lịch sử phiên bản, khôi phục khi lỡ xóa và đồng bộ giữa các thiết bị, hãy đăng ký miễn phí ngay!
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-1">
                      <button
                        type="button"
                        onClick={() => onOpenAuth('register')}
                        className="h-10 px-5 rounded-xl bg-gradient-to-r from-teal-500 via-blue-600 to-purple-600 text-white text-sm font-semibold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                      >
                        <UserPlus className="w-4 h-4" />
                        <span>Đăng ký miễn phí</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenAuth('login')}
                        className="h-10 px-5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <LogIn className="w-4 h-4" />
                        <span>Đăng nhập</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                      <div>
                        <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                          Lịch sử phiên bản đã lưu
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Giữ tối đa 50 bản lưu gần nhất trên tài khoản của bạn để khôi phục bất kỳ lúc nào.
                        </p>
                      </div>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleSyncToAccount({
                            recordHistory: true,
                            label: snapshotLabel.trim() || `Bản lưu (${tasks.length} việc)`,
                          });
                        }}
                        className="flex items-center gap-2 w-full sm:w-auto"
                      >
                        <input
                          type="text"
                          value={snapshotLabel}
                          onChange={(e) => setSnapshotLabel(e.target.value)}
                          placeholder="Ghi chú bản lưu..."
                          maxLength={80}
                          className="flex-1 sm:w-52 h-9 px-3 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:border-purple-500 focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={syncing}
                          className="h-9 px-4 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                        >
                          {syncing ? 'Đang lưu...' : '+ Lưu ngay'}
                        </button>
                      </form>
                    </div>

                    {history.length === 0 ? (
                      <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400 space-y-2">
                        <CloudOff className="w-8 h-8 mx-auto opacity-40" />
                        <p>Chưa có bản lưu lịch sử nào.</p>
                        <p className="text-xs">Nhấn <strong>"+ Lưu ngay"</strong> ở trên để lưu trạng thái hiện tại của bạn.</p>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {history.map((snap) => (
                          <div
                            key={snap.id}
                            className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-gradient-to-r from-violet-50/40 via-white to-fuchsia-50/40 dark:from-violet-950/20 dark:via-slate-900 dark:to-fuchsia-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-sm text-slate-900 dark:text-white truncate">
                                  {snap.label}
                                </span>
                                <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                                  {actionLabel(snap.action)}
                                </span>
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                                <span>{new Date(snap.createdAt).toLocaleString('vi-VN')}</span>
                                <span>{snap.listsCount} danh sách</span>
                                <span>{snap.totalTasks} công việc ({snap.completedCount} đã xong)</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={syncing}
                                onClick={() => handleRestoreSnapshot(snap)}
                                className="h-8 px-3 rounded-lg bg-gradient-to-r from-teal-500 to-cyan-500 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-60"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Khôi phục</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSnapshot(snap.id)}
                                className="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500 hover:border-rose-300 flex items-center justify-center cursor-pointer"
                                title="Xóa bản lưu"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
              <div className={`h-1.5 w-full ${activeColor.accentBar}`} />

              {/* View Header & Search/Sort */}
              <div className={`p-4 sm:p-5 border-b border-slate-200/70 dark:border-slate-800 ${activeColor.softBg}`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                      <span className={`w-3 h-3 rounded-full ${activeColor.dot}`} />
                      <span>{viewTitle}</span>
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 font-mono tabular-nums">
                      {activeTasks.length} chưa xong · {completedTasks.length} đã hoàn thành
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 sm:w-48">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Tìm công việc..."
                        className="w-full h-8 pl-8 pr-2.5 text-xs rounded-lg bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 focus:border-indigo-500 focus:outline-none text-slate-900 dark:text-white"
                      />
                    </div>
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as 'manual' | 'dueDate' | 'starred' | 'title')}
                      className="h-8 px-2 text-xs rounded-lg bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="manual">Thứ tự của tôi</option>
                      <option value="dueDate">Theo hạn chót</option>
                      <option value="starred">Ưu tiên sao</option>
                      <option value="title">Tên A → Z</option>
                    </select>
                  </div>
                </div>

                {/* Quick Add Task Form */}
                <form onSubmit={handleAddTask} className="mt-4 space-y-2.5">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder={`Thêm việc mới vào "${viewTitle}"...`}
                      maxLength={240}
                      className="flex-1 h-10 px-3.5 text-sm rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:border-indigo-500 focus:outline-none text-slate-900 dark:text-white placeholder:text-slate-400 shadow-2xs"
                    />
                    <button
                      type="submit"
                      className={`h-10 px-4 rounded-xl ${activeColor.iconBg} text-white text-sm font-semibold flex items-center gap-1.5 shadow-sm hover:opacity-95 shrink-0 cursor-pointer`}
                    >
                      <Plus className="w-4 h-4" />
                      <span className="hidden sm:inline">Thêm</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                      <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                      <input
                        type="date"
                        value={newDueDate}
                        onChange={(e) => setNewDueDate(e.target.value)}
                        className="bg-transparent focus:outline-none text-xs text-slate-700 dark:text-slate-200"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                      <Clock className="w-3.5 h-3.5 text-cyan-500" />
                      <input
                        type="time"
                        value={newDueTime}
                        onChange={(e) => setNewDueTime(e.target.value)}
                        className="bg-transparent focus:outline-none text-xs text-slate-700 dark:text-slate-200"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setNewStarred((v) => !v)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                        newStarred
                          ? 'bg-amber-100 border-amber-300 text-amber-700 dark:bg-amber-500/20 dark:border-amber-500/40 dark:text-amber-300'
                          : 'bg-white/80 dark:bg-slate-900/70 border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Star className="w-3.5 h-3.5" fill={newStarred ? 'currentColor' : 'none'} />
                      <span>Quan trọng</span>
                    </button>
                    {['all', 'starred', 'today', 'upcoming'].includes(activeView) && (
                      <select
                        value={newTargetListId}
                        onChange={(e) => setNewTargetListId(e.target.value)}
                        className="px-2 py-1 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 focus:outline-none"
                      >
                        {lists.map((l) => (
                          <option key={l.id} value={l.id}>
                            Vào: {l.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </form>
              </div>

              {/* Active Tasks List */}
              <div className="p-4 sm:p-5 space-y-2.5">
                {activeTasks.length === 0 ? (
                  <div className="py-10 text-center space-y-2">
                    <div className={`w-12 h-12 mx-auto rounded-2xl ${activeColor.iconBg} text-white flex items-center justify-center opacity-85 shadow-sm`}>
                      <Check className="w-6 h-6" />
                    </div>
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                      Không có công việc nào đang chờ trong mục này
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Thêm việc mới ở ô phía trên để bắt đầu sắp xếp ngày của bạn.
                    </p>
                  </div>
                ) : (
                  activeTasks.map((task, idx) => {
                    const listObj = listMap.get(task.listId);
                    const tColor = getColorMeta(listObj?.color || 'aurora');
                    const isExpanded = expandedTaskId === task.id;
                    const due = formatDueDate(task.dueDate, task.dueTime);
                    const subDone = task.subtasks.filter((s) => s.completed).length;

                    return (
                      <div
                        key={task.id}
                        className={`rounded-xl border transition-all ${
                          isExpanded
                            ? 'border-indigo-300 dark:border-indigo-500/50 bg-slate-50/70 dark:bg-slate-800/40 shadow-sm'
                            : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-300/70 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="p-3 flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() => toggleComplete(task.id)}
                            aria-label="Đánh dấu hoàn thành"
                            className="mt-0.5 w-5 h-5 rounded-full border-2 border-slate-300 dark:border-slate-600 hover:border-emerald-500 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                          />

                          <button
                            type="button"
                            onClick={() => setExpandedTaskId(isExpanded ? null : task.id)}
                            className="flex-1 min-w-0 text-left cursor-pointer"
                          >
                            <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug break-words">
                              {task.title}
                            </p>
                            {task.notes && !isExpanded && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                                {task.notes}
                              </p>
                            )}
                            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                              {listObj && ['all', 'starred', 'today', 'upcoming'].includes(activeView) && (
                                <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold ${tColor.softBg} ${tColor.text}`}>
                                  <span className={`w-1.5 h-1.5 rounded-full ${tColor.dot}`} />
                                  {listObj.name}
                                </span>
                              )}
                              {due.label && (
                                <span
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                    due.status === 'overdue'
                                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                                      : due.status === 'today'
                                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                        : 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300'
                                  }`}
                                >
                                  <Calendar className="w-2.5 h-2.5" />
                                  {due.label}
                                </span>
                              )}
                              {task.subtasks.length > 0 && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                  {subDone}/{task.subtasks.length} việc con
                                </span>
                              )}
                            </div>
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            {sortBy === 'manual' && !searchQuery && (
                              <div className="hidden sm:flex items-center">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => moveTaskOrder(task.id, -1)}
                                  className="p-1 text-slate-300 hover:text-slate-600 dark:text-slate-600 dark:hover:text-slate-300 disabled:opacity-30 cursor-pointer"
                                  title="Di chuyển lên"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === activeTasks.length - 1}
                                  onClick={() => moveTaskOrder(task.id, 1)}
                                  className="p-1 text-slate-300 hover:text-slate-600 dark:text-slate-600 dark:hover:text-slate-300 disabled:opacity-30 cursor-pointer"
                                  title="Di chuyển xuống"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={() => toggleStar(task.id)}
                              aria-label="Gắn dấu sao"
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                task.starred
                                  ? 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-500/10'
                                  : 'text-slate-300 dark:text-slate-600 hover:text-amber-500'
                              }`}
                            >
                              <Star className="w-4 h-4" fill={task.starred ? 'currentColor' : 'none'} />
                            </button>
                          </div>
                        </div>

                        {/* Expanded Task Details & Subtasks */}
                        {isExpanded && (
                          <div className="px-3 pb-3.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 space-y-3 ml-8">
                            <input
                              type="text"
                              value={task.title}
                              onChange={(e) => updateTaskField(task.id, { title: e.target.value })}
                              className="w-full h-9 px-3 text-sm font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                            />
                            <textarea
                              rows={2}
                              value={task.notes}
                              onChange={(e) => updateTaskField(task.id, { notes: e.target.value })}
                              placeholder="Thêm ghi chú chi tiết..."
                              className="w-full p-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:border-indigo-500 focus:outline-none resize-y"
                            />
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <input
                                type="date"
                                value={task.dueDate || ''}
                                onChange={(e) => updateTaskField(task.id, { dueDate: e.target.value || null })}
                                className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                              />
                              <input
                                type="time"
                                value={task.dueTime || ''}
                                onChange={(e) => updateTaskField(task.id, { dueTime: e.target.value || null })}
                                className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                              />
                              <select
                                value={task.listId}
                                onChange={(e) => updateTaskField(task.id, { listId: e.target.value })}
                                className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                              >
                                {lists.map((l) => (
                                  <option key={l.id} value={l.id}>
                                    Danh sách: {l.name}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => deleteTask(task.id)}
                                className="ml-auto h-8 px-2.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10 flex items-center gap-1 font-medium cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Xóa việc</span>
                              </button>
                            </div>

                            {/* Subtasks */}
                            <div className="space-y-1.5 pt-1">
                              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                                Việc con ({subDone}/{task.subtasks.length})
                              </p>
                              {task.subtasks.map((sub) => (
                                <div key={sub.id} className="flex items-center gap-2 text-xs">
                                  <button
                                    type="button"
                                    onClick={() => toggleSubtask(task.id, sub.id)}
                                    className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 cursor-pointer ${
                                      sub.completed
                                        ? 'bg-gradient-to-br from-emerald-500 to-teal-500 border-transparent text-white'
                                        : 'border-slate-300 dark:border-slate-600 hover:border-emerald-500'
                                    }`}
                                  >
                                    {sub.completed && <Check className="w-2.5 h-2.5" />}
                                  </button>
                                  <span className={`flex-1 ${sub.completed ? 'line-through text-slate-400' : 'text-slate-700 dark:text-slate-200'}`}>
                                    {sub.title}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => deleteSubtask(task.id, sub.id)}
                                    className="p-0.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              ))}
                              <div className="flex items-center gap-1.5 pt-1">
                                <input
                                  type="text"
                                  value={subtaskDrafts[task.id] || ''}
                                  onChange={(e) => setSubtaskDrafts((p) => ({ ...p, [task.id]: e.target.value }))}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      addSubtask(task.id);
                                    }
                                  }}
                                  placeholder="Thêm việc con rồi nhấn Enter..."
                                  className="flex-1 h-8 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:border-indigo-500 focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => addSubtask(task.id)}
                                  className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                                >
                                  + Thêm
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}

                {/* Collapsible Completed Section */}
                {completedTasks.length > 0 && (
                  <div className="pt-4 mt-4 border-t border-slate-200/80 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <button
                        type="button"
                        onClick={() => setShowCompleted((v) => !v)}
                        className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        {showCompleted ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        <span>Đã hoàn thành ({completedTasks.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleClearCompleted}
                        className="text-xs font-medium text-rose-500 hover:underline cursor-pointer"
                      >
                        Xóa việc đã xong
                      </button>
                    </div>
                    {showCompleted && (
                      <div className="space-y-1.5">
                        {completedTasks.map((task) => (
                          <div
                            key={task.id}
                            className="p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 flex items-center gap-3 text-sm"
                          >
                            <button
                              type="button"
                              onClick={() => toggleComplete(task.id)}
                              className="w-5 h-5 rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 text-white flex items-center justify-center shrink-0 cursor-pointer"
                              aria-label="Khôi phục công việc"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                            <span className="flex-1 line-through text-slate-400 dark:text-slate-500 truncate">
                              {task.title}
                            </span>
                            <button
                              type="button"
                              onClick={() => deleteTask(task.id)}
                              className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                              title="Xóa"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
