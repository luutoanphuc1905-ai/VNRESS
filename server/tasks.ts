import express from 'express';
import type { Request, Response } from 'express';
import type { TaskHistorySnapshot, TaskItem, TaskList, TaskSubtask } from '../src/types/vnress.ts';
import { getDb, persistDb } from './db.ts';
import { requireAuth } from './auth.ts';
import { createRateLimiter, generateId } from './security.ts';

const ALLOWED_LIST_COLORS = new Set([
  'aurora',
  'ocean',
  'sunset',
  'berry',
  'emerald',
  'violet',
  'amber',
  'indigo',
]);

function sanitizeSubtasks(raw: unknown): TaskSubtask[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 50).map((s, idx) => {
    const obj = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
    return {
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.slice(0, 64) : generateId(`sub${idx}`),
      title: String(obj.title || '').trim().slice(0, 200),
      completed: Boolean(obj.completed),
    };
  }).filter((s) => s.title.length > 0);
}

function sanitizeLists(raw: unknown): TaskList[] {
  if (!Array.isArray(raw)) return [];
  const now = new Date().toISOString();
  const seen = new Set<string>();
  const out: TaskList[] = [];
  for (const item of raw.slice(0, 30)) {
    const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.slice(0, 64) : generateId('list');
    if (seen.has(id)) continue;
    seen.add(id);
    const name = String(obj.name || '').trim().slice(0, 60);
    if (!name) continue;
    const rawColor = String(obj.color || 'ocean');
    out.push({
      id,
      name,
      color: ALLOWED_LIST_COLORS.has(rawColor) ? rawColor : 'ocean',
      createdAt: typeof obj.createdAt === 'string' ? obj.createdAt.slice(0, 40) : now,
    });
  }
  return out;
}

function sanitizeTasks(raw: unknown, validListIds: Set<string>, fallbackListId: string): TaskItem[] {
  if (!Array.isArray(raw)) return [];
  const now = new Date().toISOString();
  const seen = new Set<string>();
  const out: TaskItem[] = [];
  for (let i = 0; i < Math.min(raw.length, 500); i++) {
    const obj = (raw[i] && typeof raw[i] === 'object' ? raw[i] : {}) as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.slice(0, 64) : generateId('tsk');
    if (seen.has(id)) continue;
    seen.add(id);
    const title = String(obj.title || '').trim().slice(0, 240);
    if (!title) continue;
    const listIdRaw = typeof obj.listId === 'string' ? obj.listId : fallbackListId;
    const dueDateRaw = typeof obj.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.dueDate) ? obj.dueDate : null;
    const dueTimeRaw = typeof obj.dueTime === 'string' && /^\d{2}:\d{2}$/.test(obj.dueTime) ? obj.dueTime : null;
    const completed = Boolean(obj.completed);
    out.push({
      id,
      listId: validListIds.has(listIdRaw) ? listIdRaw : fallbackListId,
      title,
      notes: String(obj.notes || '').slice(0, 2000),
      dueDate: dueDateRaw,
      dueTime: dueTimeRaw,
      starred: Boolean(obj.starred),
      completed,
      completedAt: completed && typeof obj.completedAt === 'string' ? obj.completedAt.slice(0, 40) : completed ? now : null,
      subtasks: sanitizeSubtasks(obj.subtasks),
      order: Number.isFinite(Number(obj.order)) ? Number(obj.order) : i,
      createdAt: typeof obj.createdAt === 'string' ? obj.createdAt.slice(0, 40) : now,
      updatedAt: now,
    });
  }
  return out;
}

function appendHistorySnapshot(params: {
  userId: string;
  label: string;
  action: TaskHistorySnapshot['action'];
  lists: TaskList[];
  tasks: TaskItem[];
}): TaskHistorySnapshot {
  const db = getDb();
  const snap: TaskHistorySnapshot = {
    id: generateId('tsnap'),
    userId: params.userId,
    label: params.label.slice(0, 120),
    action: params.action,
    totalTasks: params.tasks.length,
    completedCount: params.tasks.filter((t) => t.completed).length,
    listsCount: params.lists.length,
    lists: structuredClone(params.lists),
    tasks: structuredClone(params.tasks),
    createdAt: new Date().toISOString(),
  };
  db.taskHistory.unshift(snap);

  // Keep latest 50 snapshots per user
  let countForUser = 0;
  db.taskHistory = db.taskHistory.filter((h) => {
    if (h.userId !== params.userId) return true;
    countForUser += 1;
    return countForUser <= 50;
  });
  return snap;
}

export function createTasksRouter() {
  const router = express.Router();
  const tasksLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 60,
    message: 'Quá nhiều yêu cầu đồng bộ công việc. Vui lòng thử lại sau ít giây.',
  });

  router.use(requireAuth);
  router.use(tasksLimiter);

  // Get current user's synced workspace + history snapshots
  router.get('/', (req: Request, res: Response) => {
    const db = getDb();
    const userId = req.authUser!.id;
    const workspace = db.taskWorkspaces[userId] || null;
    const history = db.taskHistory
      .filter((h) => h.userId === userId)
      .slice(0, 50)
      .map((h) => ({
        id: h.id,
        userId: h.userId,
        label: h.label,
        action: h.action,
        totalTasks: h.totalTasks,
        completedCount: h.completedCount,
        listsCount: h.listsCount,
        createdAt: h.createdAt,
      }));
    res.json({ workspace, history });
  });

  // Save/sync current workspace (optionally recording a history snapshot)
  router.put('/sync', async (req: Request, res: Response) => {
    const db = getDb();
    const userId = req.authUser!.id;
    const lists = sanitizeLists(req.body?.lists);
    if (lists.length === 0) {
      lists.push({
        id: 'list-default',
        name: 'Việc cần làm',
        color: 'ocean',
        createdAt: new Date().toISOString(),
      });
    }
    const validIds = new Set(lists.map((l) => l.id));
    const tasks = sanitizeTasks(req.body?.tasks, validIds, lists[0].id);
    const updatedAt = new Date().toISOString();

    db.taskWorkspaces[userId] = { lists, tasks, updatedAt };

    let snapshotSummary = null;
    if (req.body?.recordHistory) {
      const actionRaw = String(req.body?.action || 'manual_save');
      const action: TaskHistorySnapshot['action'] =
        actionRaw === 'auto_sync' || actionRaw === 'clear_completed' || actionRaw === 'restore'
          ? actionRaw
          : 'manual_save';
      const label = String(req.body?.label || '').trim() || `Bản lưu (${tasks.length} công việc)`;
      const snap = appendHistorySnapshot({ userId, label, action, lists, tasks });
      snapshotSummary = {
        id: snap.id,
        userId: snap.userId,
        label: snap.label,
        action: snap.action,
        totalTasks: snap.totalTasks,
        completedCount: snap.completedCount,
        listsCount: snap.listsCount,
        createdAt: snap.createdAt,
      };
    }

    await persistDb();
    res.json({
      workspace: db.taskWorkspaces[userId],
      snapshot: snapshotSummary,
    });
  });

  // Create a named snapshot directly
  router.post('/snapshots', async (req: Request, res: Response) => {
    const db = getDb();
    const userId = req.authUser!.id;
    const lists = sanitizeLists(req.body?.lists);
    if (lists.length === 0) {
      res.status(400).json({ error: 'Cần có ít nhất một danh sách công việc để lưu lịch sử.' });
      return;
    }
    const validIds = new Set(lists.map((l) => l.id));
    const tasks = sanitizeTasks(req.body?.tasks, validIds, lists[0].id);
    const label = String(req.body?.label || '').trim() || `Lưu thủ công (${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })})`;

    db.taskWorkspaces[userId] = {
      lists,
      tasks,
      updatedAt: new Date().toISOString(),
    };
    const snap = appendHistorySnapshot({
      userId,
      label,
      action: 'manual_save',
      lists,
      tasks,
    });

    await persistDb();
    res.status(201).json({
      workspace: db.taskWorkspaces[userId],
      snapshot: {
        id: snap.id,
        userId: snap.userId,
        label: snap.label,
        action: snap.action,
        totalTasks: snap.totalTasks,
        completedCount: snap.completedCount,
        listsCount: snap.listsCount,
        createdAt: snap.createdAt,
      },
    });
  });

  // Restore a saved snapshot belonging to the current user
  router.post('/snapshots/:snapshotId/restore', async (req: Request, res: Response) => {
    const db = getDb();
    const userId = req.authUser!.id;
    const snap = db.taskHistory.find((h) => h.id === req.params.snapshotId && h.userId === userId);
    if (!snap) {
      res.status(404).json({ error: 'Không tìm thấy bản lưu lịch sử này.' });
      return;
    }
    const restoredLists = structuredClone(snap.lists);
    const restoredTasks = structuredClone(snap.tasks);
    db.taskWorkspaces[userId] = {
      lists: restoredLists,
      tasks: restoredTasks,
      updatedAt: new Date().toISOString(),
    };
    const logSnap = appendHistorySnapshot({
      userId,
      label: `Khôi phục từ: ${snap.label}`,
      action: 'restore',
      lists: restoredLists,
      tasks: restoredTasks,
    });
    await persistDb();
    res.json({
      workspace: db.taskWorkspaces[userId],
      snapshot: {
        id: logSnap.id,
        userId: logSnap.userId,
        label: logSnap.label,
        action: logSnap.action,
        totalTasks: logSnap.totalTasks,
        completedCount: logSnap.completedCount,
        listsCount: logSnap.listsCount,
        createdAt: logSnap.createdAt,
      },
    });
  });

  // Delete a snapshot belonging to the current user
  router.delete('/snapshots/:snapshotId', async (req: Request, res: Response) => {
    const db = getDb();
    const userId = req.authUser!.id;
    const beforeLen = db.taskHistory.length;
    db.taskHistory = db.taskHistory.filter((h) => !(h.id === req.params.snapshotId && h.userId === userId));
    if (db.taskHistory.length === beforeLen) {
      res.status(404).json({ error: 'Không tìm thấy bản lưu cần xóa.' });
      return;
    }
    await persistDb();
    res.json({ ok: true });
  });

  return router;
}
