import type { BoardCanvasItem } from "@/components/reference-prototype/BoardCanvasCard";
import { isBoardStroke, type BoardStroke } from "@/components/reference-prototype/boardPen";
import { getSupabaseBrowser } from "@/shared/lib/supabaseBrowser";

/**
 * 등록한 프로젝트와 그때 만든 캔버스(카드·펜 선)를 이 브라우저에 모아 둔다.
 * 마이페이지 '프로젝트' 탭에서 골라 캔버스를 다시 불러온다.
 * 로그인해 있으면 계정(Supabase project_canvases 표)에도 올려, 다른 기기에서 로그인해도 같은 캔버스를 연다.
 */
export type SavedProject = {
  id: string;
  name: string;
  goal: string;
  createdAt: number;
  updatedAt: number;
  board: BoardCanvasItem[];
  strokes: BoardStroke[];
  /** 로그인한 채 만든·받은 프로젝트면 그 계정 id. 없으면 로그인 전에 만든 것(처음 로그인하는 계정으로 올라간다) */
  owner?: string;
};

const ARCHIVE_KEY = "ideave.projects.v1";
/** 브라우저 저장 용량을 넘지 않게, 오래 손대지 않은 프로젝트부터 덜어 낸다. */
const MAX_PROJECTS = 30;

export function newProjectId(): string {
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function isBoardItem(value: unknown): value is BoardCanvasItem {
  if (!value || typeof value !== "object") {
    return false;
  }
  const item = value as Partial<BoardCanvasItem>;
  return (
    typeof item.id === "string" &&
    (item.type === "image" || item.type === "text") &&
    typeof item.x === "number" &&
    typeof item.y === "number" &&
    typeof item.width === "number" &&
    typeof item.height === "number"
  );
}

function sanitize(value: unknown): SavedProject | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const raw = value as Partial<SavedProject>;
  if (typeof raw.id !== "string" || typeof raw.name !== "string" || typeof raw.goal !== "string") {
    return null;
  }
  const now = Date.now();
  return {
    id: raw.id,
    name: raw.name,
    goal: raw.goal,
    createdAt: typeof raw.createdAt === "number" ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === "number" ? raw.updatedAt : now,
    board: Array.isArray(raw.board) ? raw.board.filter(isBoardItem) : [],
    strokes: Array.isArray(raw.strokes) ? raw.strokes.filter(isBoardStroke) : [],
    owner: typeof raw.owner === "string" && raw.owner ? raw.owner : undefined,
  };
}

function readAll(): SavedProject[] {
  try {
    const raw = window.localStorage.getItem(ARCHIVE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .map(sanitize)
      .filter((project): project is SavedProject => project !== null)
      .sort((left, right) => right.updatedAt - left.updatedAt);
  } catch {
    return [];
  }
}

/** 이 사람이 볼 수 있는 프로젝트: 로그인 전에 만든 것 + 지금 계정 것(다른 계정 것은 숨긴다). */
function visibleTo(project: SavedProject, owner: string | null | undefined): boolean {
  return !project.owner || project.owner === owner;
}

/** 저장된 프로젝트 목록(최근에 손댄 것부터). owner = 지금 로그인한 계정 id */
export function listSavedProjects(owner?: string | null): SavedProject[] {
  return readAll().filter((project) => visibleTo(project, owner));
}

export function getSavedProject(id: string): SavedProject | null {
  return readAll().find((project) => project.id === id) ?? null;
}

function writeAll(projects: SavedProject[]) {
  let list = projects.slice(0, MAX_PROJECTS);
  if (list.length === 0) {
    try {
      window.localStorage.setItem(ARCHIVE_KEY, "[]");
    } catch {
      // 비우지 못해도 넘어간다
    }
    return;
  }
  // 용량이 넘치면 가장 오래된 프로젝트부터 하나씩 빼고 다시 저장한다(지금 프로젝트는 맨 앞이라 남는다).
  while (list.length > 0) {
    try {
      window.localStorage.setItem(ARCHIVE_KEY, JSON.stringify(list));
      return;
    } catch {
      if (list.length === 1) {
        return;
      }
      list = list.slice(0, -1);
    }
  }
}

/** 프로젝트 이름·목표와 지금 캔버스를 저장한다(같은 id면 덮어쓴다). */
export function saveProjectCanvas(
  entry: {
    id: string;
    name: string;
    goal: string;
    board: BoardCanvasItem[];
    strokes: BoardStroke[];
  },
  owner?: string | null,
): SavedProject {
  const projects = readAll();
  const existing = projects.find((project) => project.id === entry.id);
  const now = Date.now();
  const next: SavedProject = {
    id: entry.id,
    name: entry.name,
    goal: entry.goal,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    board: entry.board,
    strokes: entry.strokes,
    owner: owner || existing?.owner,
  };
  writeAll([next, ...projects.filter((project) => project.id !== entry.id)]);
  return next;
}

/** 지운 프로젝트 id(다른 기기·계정에서 다시 살아나지 않게 잠시 기억한다). */
const DELETED_KEY = "ideave.projects.deleted.v1";
const MAX_DELETED = 200;

function readDeleted(): string[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(DELETED_KEY) ?? "[]") as unknown;
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function rememberDeleted(id: string) {
  try {
    const next = [id, ...readDeleted().filter((other) => other !== id)].slice(0, MAX_DELETED);
    window.localStorage.setItem(DELETED_KEY, JSON.stringify(next));
  } catch {
    // 저장 공간이 없어도 지우기는 그대로 한다
  }
}

/** 프로젝트 이름·목표만 고친다(캔버스는 그대로). 고친 프로젝트를 돌려준다. */
export function renameSavedProject(id: string, name: string, goal: string): SavedProject | null {
  const projects = readAll();
  const existing = projects.find((project) => project.id === id);
  if (!existing) {
    return null;
  }
  const next: SavedProject = { ...existing, name, goal, updatedAt: Date.now() };
  writeAll([next, ...projects.filter((project) => project.id !== id)]);
  return next;
}

/** 보관함에서 프로젝트를 지운다(캔버스 포함). */
export function deleteSavedProject(id: string) {
  rememberDeleted(id);
  writeAll(readAll().filter((project) => project.id !== id));
}

// ── 계정 저장(Supabase) ──
const TABLE = "project_canvases";
/** 표가 없거나(SQL 실행 전) 권한 오류면 잠시 쉬었다가 다시 시도한다(SQL을 실행하면 새로고침 없이도 이어진다). */
const RETRY_AFTER_MS = 30_000;
let accountSyncRetryAt = 0;
/** 마지막 계정 저장·불러오기 문제(마이페이지에 짧게 알린다). 성공하면 지운다. */
let accountSyncProblem: string | null = null;

export function getAccountSyncProblem(): string | null {
  return accountSyncProblem;
}

function accountSyncPaused(): boolean {
  return Date.now() < accountSyncRetryAt;
}

type ProjectRow = {
  id: string;
  name: string;
  goal: string;
  board: unknown;
  strokes: unknown;
  created_at: string;
  updated_at: string;
};

/** 오류면 true. 표 없음·권한 오류는 잠시 쉬고, 문제를 기록해 둔다. */
function noteSyncError(error: { code?: string; message?: string } | null): boolean {
  if (!error) {
    accountSyncProblem = null;
    return false;
  }
  // 42P01: 표 없음, PGRST205: API가 표를 못 찾음, 42501: 권한 없음
  if (error.code === "42P01" || error.code === "PGRST205" || error.code === "42501") {
    accountSyncRetryAt = Date.now() + RETRY_AFTER_MS;
  }
  accountSyncProblem = error.code ? `${error.code}` : "network";
  console.warn("[IDEAVE] 계정에 프로젝트 캔버스를 저장하지 못했어요:", error.code, error.message);
  return true;
}

/**
 * 계정에서 프로젝트를 지운다. 행을 바로 없애지 않고 '지움' 표시(board = {deleted:true})로 덮어써,
 * 아직 옛 사본을 가진 다른 기기가 다음에 맞출 때 그 사본도 지우게 한다.
 */
export async function deleteProjectFromAccount(userId: string, id: string): Promise<void> {
  const supabase = getSupabaseBrowser();
  if (!supabase || accountSyncPaused()) {
    return;
  }
  const now = new Date().toISOString();
  const { error } = await supabase.from(TABLE).upsert(
    { user_id: userId, id, name: "(deleted)", goal: "", board: { deleted: true }, strokes: [], updated_at: now },
    { onConflict: "user_id,id" },
  );
  noteSyncError(error);
}

function isDeletedRow(row: ProjectRow): boolean {
  return Boolean(row.board && typeof row.board === "object" && !Array.isArray(row.board) && (row.board as { deleted?: unknown }).deleted);
}

/** 한 프로젝트를 계정에 올린다(같은 id면 덮어쓴다). 실패해도 브라우저 저장은 그대로라 조용히 넘어간다. */
export async function pushProjectToAccount(userId: string, project: SavedProject): Promise<void> {
  const supabase = getSupabaseBrowser();
  if (!supabase || accountSyncPaused()) {
    return;
  }
  const { error } = await supabase.from(TABLE).upsert(
    {
      user_id: userId,
      id: project.id,
      name: project.name,
      goal: project.goal,
      board: project.board,
      strokes: project.strokes,
      created_at: new Date(project.createdAt).toISOString(),
      updated_at: new Date(project.updatedAt).toISOString(),
    },
    { onConflict: "user_id,id" },
  );
  noteSyncError(error);
}

/**
 * 계정에 있는 프로젝트를 받아 브라우저 보관함과 합친다(더 최근에 손댄 쪽이 이긴다).
 * 브라우저에만 있거나 브라우저 쪽이 더 새로운 프로젝트는 계정으로 올린다. 합친 뒤의 목록을 돌려준다.
 */
export async function syncProjectsWithAccount(userId: string): Promise<SavedProject[]> {
  const supabase = getSupabaseBrowser();
  if (!supabase || accountSyncPaused()) {
    return listSavedProjects(userId);
  }
  const { data, error } = await supabase
    .from(TABLE)
    .select("id, name, goal, board, strokes, created_at, updated_at")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(MAX_PROJECTS * 3);
  if (noteSyncError(error) || !data) {
    return listSavedProjects(userId);
  }

  const rows = data as ProjectRow[];
  const deletedHere = new Set(readDeleted());
  const local = readAll().filter((project) => !deletedHere.has(project.id));
  const byId = new Map(local.map((project) => [project.id, project]));
  const remoteIds = new Set<string>();
  const deletedRemote = new Set<string>();
  for (const row of rows) {
    if (isDeletedRow(row)) {
      // 다른 기기에서 지운 프로젝트: 여기 사본도 지운다.
      deletedRemote.add(row.id);
      byId.delete(row.id);
      continue;
    }
    if (deletedHere.has(row.id)) {
      continue;
    }
    const remote = sanitize({
      id: row.id,
      name: row.name,
      goal: row.goal,
      board: row.board,
      strokes: row.strokes,
      createdAt: Date.parse(row.created_at),
      updatedAt: Date.parse(row.updated_at),
      owner: userId,
    });
    if (!remote) {
      continue;
    }
    remoteIds.add(remote.id);
    const mine = byId.get(remote.id);
    if (!mine || remote.updatedAt > mine.updatedAt) {
      byId.set(remote.id, remote);
    }
  }

  const toUpload: SavedProject[] = [];
  for (const project of byId.values()) {
    if (!visibleTo(project, userId)) {
      continue;
    }
    const remoteRow = rows.find((row) => row.id === project.id);
    const remoteTime = remoteRow ? Date.parse(remoteRow.updated_at) : -1;
    if (!remoteIds.has(project.id) || project.updatedAt > remoteTime) {
      toUpload.push(project);
    }
    // 로그인 전에 만든 프로젝트는 이 계정 것으로 붙인다.
    if (!project.owner) {
      byId.set(project.id, { ...project, owner: userId });
    }
  }
  for (const id of deletedRemote) {
    rememberDeleted(id);
  }
  writeAll([...byId.values()].sort((left, right) => right.updatedAt - left.updatedAt));
  // 이 기기에서 지웠는데 계정엔 아직 남은 프로젝트는 계정에서도 지운다(지울 때 계정 저장이 실패했던 경우).
  const pendingDeletes = rows.filter((row) => deletedHere.has(row.id) && !isDeletedRow(row)).map((row) => row.id);
  await Promise.all([
    ...toUpload.map((project) => pushProjectToAccount(userId, project)),
    ...pendingDeletes.map((id) => deleteProjectFromAccount(userId, id)),
  ]);
  return listSavedProjects(userId);
}
