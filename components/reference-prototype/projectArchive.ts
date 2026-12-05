import type { BoardCanvasItem } from "@/components/reference-prototype/BoardCanvasCard";
import { isBoardStroke, type BoardStroke } from "@/components/reference-prototype/boardPen";

/**
 * 등록한 프로젝트와 그때 만든 캔버스(카드·펜 선)를 이 브라우저에 모아 둔다.
 * 마이페이지 '프로젝트' 탭에서 골라 캔버스를 다시 불러온다. (프로필처럼 브라우저 저장 — 로그인 계정 동기화는 아직 없음)
 */
export type SavedProject = {
  id: string;
  name: string;
  goal: string;
  createdAt: number;
  updatedAt: number;
  board: BoardCanvasItem[];
  strokes: BoardStroke[];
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
  };
}

/** 저장된 프로젝트 목록(최근에 손댄 것부터). */
export function listSavedProjects(): SavedProject[] {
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

export function getSavedProject(id: string): SavedProject | null {
  return listSavedProjects().find((project) => project.id === id) ?? null;
}

function writeAll(projects: SavedProject[]) {
  let list = projects.slice(0, MAX_PROJECTS);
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
export function saveProjectCanvas(entry: {
  id: string;
  name: string;
  goal: string;
  board: BoardCanvasItem[];
  strokes: BoardStroke[];
}) {
  const projects = listSavedProjects();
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
  };
  writeAll([next, ...projects.filter((project) => project.id !== entry.id)]);
}

export function deleteSavedProject(id: string) {
  writeAll(listSavedProjects().filter((project) => project.id !== id));
}
