"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ExploreReferenceGrid } from "@/components/reference-prototype/ExploreReferenceGrid";
import type { ReferenceItem } from "@/components/reference-prototype/data";
import type { SavedProject } from "@/components/reference-prototype/projectArchive";

/** 마이페이지 프로필(로그인이 없어 이 브라우저에 저장한다). */
export type MyProfile = {
  name: string;
  handle: string;
  role: string;
  /** 정사각형으로 줄인 사진(data URL). 없으면 기본 실루엣 */
  avatar: string | null;
};

const PROFILE_KEY = "ideave.profile";
const DEFAULT_PROFILE: MyProfile = { name: "내 프로필", handle: "", role: "", avatar: null };
const AVATAR_PX = 256;

function readProfile(): MyProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (!raw) {
      return DEFAULT_PROFILE;
    }
    const parsed = JSON.parse(raw) as Partial<MyProfile>;
    return {
      name: typeof parsed.name === "string" && parsed.name.trim() ? parsed.name : DEFAULT_PROFILE.name,
      handle: typeof parsed.handle === "string" ? parsed.handle : "",
      role: typeof parsed.role === "string" ? parsed.role : "",
      avatar: typeof parsed.avatar === "string" && parsed.avatar.startsWith("data:image/") ? parsed.avatar : null,
    };
  } catch {
    return DEFAULT_PROFILE;
  }
}

function writeProfile(profile: MyProfile) {
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // 저장 불가(사생활 보호 모드 등) — 이번 방문 동안만 유지
  }
}

/** 고른 사진을 가운데 기준 정사각형 256px JPEG로 줄인다(브라우저 저장 용량을 아끼려고). */
async function squareAvatarDataUrl(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("이미지를 읽지 못했어요"));
      el.src = url;
    });
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = AVATAR_PX;
    canvas.height = AVATAR_PX;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("canvas unavailable");
    }
    ctx.drawImage(
      image,
      (image.naturalWidth - side) / 2,
      (image.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      AVATAR_PX,
      AVATAR_PX,
    );
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function ProfileAvatar({ src, size }: { src: string | null; size: number }) {
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- data URL 사진이라 next/image 최적화 대상이 아니다
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        className="shrink-0 rounded-[6px] object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  // 헤더 프로필 아이콘과 같은 실루엣을 크게
  return (
    <div
      aria-hidden
      className="flex shrink-0 flex-col items-center justify-end gap-[6%] overflow-hidden rounded-[6px] bg-[#F0F0F0]"
      style={{ width: size, height: size }}
    >
      <span className="block h-[34%] w-[34%] rounded-full bg-[rgba(132,132,132,0.6)]" />
      <span className="block h-[30%] w-[66%] rounded-t-[40%] bg-[rgba(132,132,132,0.6)]" />
    </div>
  );
}

// 컬렉션 탭은 기능이 생길 때까지 뺐다.
type MyPageTab = "elements" | "projects";

const TABS: { id: MyPageTab; label: string }[] = [
  { id: "elements", label: "엘리먼트" },
  { id: "projects", label: "프로젝트" },
];

type MyPageProps = {
  /** 내가 모은 레퍼런스: 캔버스에 담은 것 · 만들기로 올린 것 · 최근 본 것 */
  elements: ReferenceItem[];
  project: { id: string; name: string; goal: string; keywords: string[] } | null;
  getItemKey: (item: ReferenceItem) => string;
  renderItem: (item: ReferenceItem) => ReactNode;
  columnCountOverride?: number;
  onOpenProject: () => void;
  /** 보관함에 저장된 프로젝트를 고르면: 그 프로젝트와 당시 캔버스를 다시 불러온다 */
  onOpenSavedProject: (id: string) => void;
  /** 보관함 프로젝트의 주제·스타일 및 무드를 고친다 */
  onEditSavedProject: (id: string, name: string, goal: string) => void;
  /** 보관함 프로젝트를 지운다(캔버스 포함) */
  onDeleteSavedProject: (id: string) => void;
  /** 보관함 프로젝트(로그인 계정과 합친 것, 최근 것부터) */
  savedProjects: SavedProject[];
  /** 계정 저장·불러오기에 문제가 있으면 그 코드(없으면 null) */
  accountSyncProblem?: string | null;
  /** 로그인한 IDEAVE 계정. 있으면 아이디는 계정 것을, 이름은 직접 바꾸지 않았을 때 계정 것을 보여 준다. */
  account?: { userId?: string; handle: string | null; name: string | null } | null;
};

export function MyPage({
  elements,
  project,
  getItemKey,
  renderItem,
  columnCountOverride,
  onOpenProject,
  onOpenSavedProject,
  onEditSavedProject,
  onDeleteSavedProject,
  savedProjects,
  accountSyncProblem = null,
  account = null,
}: MyPageProps) {
  // 마이페이지는 아이콘을 누른 뒤에만 그려지므로(서버 렌더 없음) 저장된 프로필을 바로 읽는다.
  const [profile, setProfile] = useState<MyProfile>(readProfile);
  const [tab, setTab] = useState<MyPageTab>("elements");
  const [editing, setEditing] = useState(false);
  const [editingProject, setEditingProject] = useState<SavedProject | null>(null);
  const [deletingProject, setDeletingProject] = useState<SavedProject | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const shareTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
      }
    },
    [],
  );

  const shownName = profile.name === DEFAULT_PROFILE.name && account?.name ? account.name : profile.name;
  const shownHandle = account?.handle || profile.handle;

  const counts: Record<MyPageTab, number> = {
    elements: elements.length,
    projects: savedProjects.length,
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setShareCopied(true);
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
      }
      shareTimerRef.current = window.setTimeout(() => setShareCopied(false), 1800);
    } catch {
      // 클립보드 권한이 없으면 조용히 넘어간다
    }
  };

  return (
    <div data-mypage className="font-[family-name:var(--font-pretendard)] text-[#222222]">
      {/* 프로필 (P-5) */}
      <section aria-label="내 프로필" className="flex items-center gap-7">
        <ProfileAvatar src={profile.avatar} size={112} />
        <div className="min-w-0 flex-1">
          <h1 className="flex flex-wrap items-center gap-2.5 text-[22px] font-semibold leading-tight">
            <span className="truncate">{shownName}</span>
            {profile.role ? (
              <span className="rounded-[4px] bg-[#F0F0F0] px-2 py-1 text-[12px] font-semibold leading-none">
                {profile.role}
              </span>
            ) : null}
          </h1>
          {shownHandle ? (
            <p className="mt-1 text-[14px] text-[#848484]">@{shownHandle.replace(/^@/, "")}</p>
          ) : null}
          <p className="mt-2.5 flex gap-5 text-[14px] text-[#848484]">
            {TABS.map(({ id, label }) => (
              <span key={id}>
                <b className="mr-1 font-semibold text-[#222222]">{counts[id]}</b>
                {label}
              </span>
            ))}
          </p>
          <div className="mt-3.5 flex gap-2">
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="h-9 rounded-[5px] bg-[#F0F0F0] px-3.5 text-[14px] font-medium transition-colors hover:bg-[color-mix(in_srgb,#000000_8%,#F0F0F0)]"
            >
              프로필 수정
            </button>
            <button
              type="button"
              onClick={() => void handleShare()}
              data-mypage-share
              className="h-9 min-w-[64px] rounded-[5px] bg-[#222222] px-3.5 text-[14px] font-medium text-white transition-colors hover:bg-[#333333]"
            >
              {shareCopied ? "링크 복사됨" : "공유"}
            </button>
          </div>
        </div>
      </section>

      {/* 밑줄 탭 (M-3) */}
      <nav aria-label="마이페이지 탭" className="mt-7 flex gap-7 border-b border-[#E5E5E5]">
        {TABS.map(({ id, label }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => setTab(id)}
              data-mypage-tab={active ? "on" : "off"}
              className={`shrink-0 whitespace-nowrap py-3 text-[15px] transition-colors ${
                active
                  ? "font-semibold text-[#222222] shadow-[inset_0_-3px_0_#222222]"
                  : "font-medium text-[#848484] hover:text-[#222222]"
              }`}
            >
              {label}
            </button>
          );
        })}
      </nav>

      <div className="mt-7">
        {tab === "elements" ? (
          elements.length > 0 ? (
            <ExploreReferenceGrid
              items={elements}
              columnCountOverride={columnCountOverride}
              getItemKey={getItemKey}
              renderItem={renderItem}
            />
          ) : (
            <EmptyNote>아직 모은 레퍼런스가 없어요</EmptyNote>
          )
        ) : null}

        {tab === "projects" && accountSyncProblem ? (
          <p className="mb-5 text-[13px] text-[#848484]">
            계정에 저장하지 못해 이 브라우저에만 보관 중이에요 (오류 {accountSyncProblem}). 잠시 뒤 다시 시도해요.
          </p>
        ) : null}
        {tab === "projects" ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-10">
            {savedProjects.map((saved) => (
              <SavedProjectCard
                key={saved.id}
                saved={saved}
                current={saved.id === project?.id}
                onOpen={() => onOpenSavedProject(saved.id)}
                onEdit={() => setEditingProject(saved)}
                onDelete={() => setDeletingProject(saved)}
              />
            ))}
            <button type="button" onClick={onOpenProject} className="group text-left">
              <div className="flex aspect-square items-center justify-center rounded-[5px] border-[1.5px] border-dashed border-[#C8C8C8] bg-[#F0F0F0] text-[34px] text-[#848484] transition-colors group-hover:bg-[color-mix(in_srgb,#000000_8%,#F0F0F0)]">
                ＋
              </div>
              <p className="mt-2.5 text-[15px] font-semibold">{project ? "프로젝트 보기·새로 등록" : "프로젝트 등록"}</p>
            </button>
          </div>
        ) : null}
      </div>

      {editingProject ? (
        <ProjectEditDialog
          saved={editingProject}
          onClose={() => setEditingProject(null)}
          onSave={(name, goal) => {
            onEditSavedProject(editingProject.id, name, goal);
            setEditingProject(null);
          }}
        />
      ) : null}
      {deletingProject ? (
        <ProjectDeleteDialog
          saved={deletingProject}
          current={deletingProject.id === project?.id}
          onClose={() => setDeletingProject(null)}
          onConfirm={() => {
            onDeleteSavedProject(deletingProject.id);
            setDeletingProject(null);
          }}
        />
      ) : null}
      {editing ? (
        <ProfileEditDialog
          profile={profile}
          onClose={() => setEditing(false)}
          onSave={(next) => {
            setProfile(next);
            writeProfile(next);
            setEditing(false);
          }}
        />
      ) : null}
    </div>
  );
}

function formatSavedAt(time: number): string {
  const date = new Date(time);
  return `${date.getMonth() + 1}월 ${date.getDate()}일 ${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes(),
  ).padStart(2, "0")}`;
}

/** 보관함 프로젝트 카드: 검정 칸에 이름·키워드, 캔버스에 담은 이미지 미리보기. 누르면 당시 캔버스를 연다. */
function SavedProjectCard({
  saved,
  current,
  onOpen,
  onEdit,
  onDelete,
}: {
  saved: SavedProject;
  current: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const keywords = saved.goal
    .split(/[,，、·|/]+/)
    .map((word) => word.trim())
    .filter(Boolean)
    .slice(0, 4);
  const thumbs = saved.board
    .filter((item) => item.type === "image" && item.imageUrl)
    .slice(0, 3)
    .map((item) => item.imageUrl!);
  const count = saved.board.length + (saved.strokes.length > 0 ? 1 : 0);
  return (
    <div className="group relative">
    <button type="button" onClick={onOpen} className="block w-full text-left" aria-label={`${saved.name} 캔버스 열기`}>
      <div
        data-index-tab="dark"
        className={`relative flex aspect-square flex-col justify-between overflow-hidden rounded-[5px] bg-[#222222] p-5 text-white transition-[outline-color] ${
          current ? "outline outline-[3px] outline-offset-2 outline-[#F5F53D]" : "group-hover:outline group-hover:outline-[3px] group-hover:outline-offset-2 group-hover:outline-[#F5F53D]"
        }`}
      >
        <span className="text-[20px] font-semibold leading-snug">{saved.name}</span>
        <div className="flex flex-col gap-3">
          {thumbs.length > 0 ? (
            <span className="flex gap-1.5">
              {thumbs.map((src) => (
                // eslint-disable-next-line @next/next/no-img-element -- 캔버스에 담은 외부 이미지 미리보기
                <img key={src} src={src} alt="" className="h-12 w-12 rounded-[3px] object-cover" />
              ))}
            </span>
          ) : null}
          <span className="flex flex-wrap gap-1.5">
            {keywords.map((keyword) => (
              <span key={keyword} className="rounded-[4px] bg-[#F5F53D] px-2 py-1 text-[12px] font-medium text-[#222222]">
                {keyword}
              </span>
            ))}
          </span>
        </div>
      </div>
      <p className="mt-2.5 flex items-baseline justify-between gap-2 text-[15px] font-semibold">
        <span className="min-w-0 truncate">{current ? "현재 프로젝트" : saved.name}</span>
        <span
          className="shrink-0 text-[13px] font-normal text-[#848484]"
          title={`마지막 저장 ${formatSavedAt(saved.updatedAt)}`}
        >
          {count > 0 ? `요소 ${count}개` : "빈 캔버스"}
        </span>
      </p>
    </button>
    {/* 수정·삭제: 카드에 올리면 오른쪽 위에 나타난다(터치 화면에서는 늘 보인다). */}
    <div className="absolute right-3 top-3 flex gap-1.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
      <CardIconButton label={`${saved.name} 수정`} onClick={onEdit}>
        <path d="M9.5 1.5L12.5 4.5L4.75 12.25H1.75V9.25L9.5 1.5Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
      </CardIconButton>
      <CardIconButton label={`${saved.name} 삭제`} onClick={onDelete}>
        <path
          d="M2 3.5H12M5.5 3.5V2H8.5V3.5M3.5 3.5L4 12H10L10.5 3.5M5.75 6V9.75M8.25 6V9.75"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </CardIconButton>
    </div>
    </div>
  );
}

function CardIconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label.endsWith("삭제") ? "삭제" : "수정"}
      onClick={onClick}
      data-project-card-action
      className="flex h-8 w-8 items-center justify-center rounded-[5px] bg-white/15 text-white transition-colors hover:bg-[#F5F53D] hover:text-[#222222] focus-visible:bg-[#F5F53D] focus-visible:text-[#222222]"
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
        {children}
      </svg>
    </button>
  );
}

const DIALOG_BACKDROP = "fixed inset-0 z-[80] flex items-center justify-center bg-black/30 px-4";
const DIALOG_PANEL =
  "w-full max-w-[400px] rounded-[10px] bg-white p-6 shadow-[0_12px_32px_rgba(0,0,0,0.16),0_2px_6px_rgba(0,0,0,0.06)]";
const DIALOG_CANCEL =
  "h-10 rounded-[5px] bg-[#F0F0F0] px-4 text-[14px] font-medium text-[#222222] hover:bg-[color-mix(in_srgb,#000000_8%,#F0F0F0)]";
const DIALOG_PRIMARY = "h-10 rounded-[5px] bg-[#F5F53D] px-4 text-[14px] font-medium text-[#222222]";

function useEscape(onClose: () => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
}

/** 보관함 프로젝트의 주제·스타일 및 무드 고치기(캔버스는 그대로). */
function ProjectEditDialog({
  saved,
  onClose,
  onSave,
}: {
  saved: SavedProject;
  onClose: () => void;
  onSave: (name: string, goal: string) => void;
}) {
  const [name, setName] = useState(saved.name);
  const [goal, setGoal] = useState(saved.goal);
  const [error, setError] = useState("");
  useEscape(onClose);

  const inputClass =
    "mt-1.5 h-12 w-full rounded-[5px] bg-[#F0F0F0] px-4 text-[14px] text-[#222222] outline-none focus:outline-2 focus:outline-[#222222]";
  return (
    <div
      className={DIALOG_BACKDROP}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-edit-title"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim() || !goal.trim()) {
            setError("프로젝트 주제와 스타일 및 무드를 모두 입력해 주세요.");
            return;
          }
          onSave(name.trim(), goal.trim());
        }}
        className={DIALOG_PANEL}
      >
        <p id="project-edit-title" className="text-[16px] font-medium text-[#222222]">
          프로젝트 수정
        </p>
        <div className="mt-5 flex flex-col gap-3.5">
          <label className="block">
            <span className="text-[13px] font-medium text-[#848484]">프로젝트 주제</span>
            <input
              value={name}
              maxLength={60}
              autoFocus
              placeholder="예: 홍보 포스터, 전시 리플렛"
              onChange={(event) => setName(event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="text-[13px] font-medium text-[#848484]">프로젝트 스타일 및 무드</span>
            <input
              value={goal}
              maxLength={120}
              placeholder="예: 레트로, 따뜻한, 미니멀"
              onChange={(event) => setGoal(event.target.value)}
              className={inputClass}
            />
          </label>
        </div>
        {error ? <p className="mt-3 text-[12px] font-medium text-red-600">{error}</p> : null}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onClose} className={DIALOG_CANCEL}>
            취소
          </button>
          <button type="submit" className={DIALOG_PRIMARY}>
            저장
          </button>
        </div>
      </form>
    </div>
  );
}

/** 보관함 프로젝트 지우기 확인. */
function ProjectDeleteDialog({
  saved,
  current,
  onClose,
  onConfirm,
}: {
  saved: SavedProject;
  current: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  useEscape(onClose);
  return (
    <div
      className={DIALOG_BACKDROP}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div role="alertdialog" aria-modal="true" aria-labelledby="project-delete-title" className={DIALOG_PANEL}>
        <p id="project-delete-title" className="text-[16px] font-medium text-[#222222]">
          &lsquo;{saved.name}&rsquo; 프로젝트를 삭제할까요?
        </p>
        <p className="mt-2 text-[14px] leading-relaxed text-[#848484]">
          이 프로젝트의 캔버스도 함께 지워지고, 되돌릴 수 없어요.
          {current ? " 지금 열려 있는 프로젝트라 캔버스도 비워져요." : ""}
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onClose} className={DIALOG_CANCEL} autoFocus>
            취소
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="h-10 rounded-[5px] bg-[#222222] px-4 text-[14px] font-medium text-white hover:bg-[#333333]"
          >
            삭제
          </button>
        </div>
      </div>
    </div>
  );
}

function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-[5px] border border-dashed border-[#E5E5E5] bg-white py-16 text-center text-[14px] text-[#848484]">
      {children}
    </p>
  );
}

function ProfileEditDialog({
  profile,
  onClose,
  onSave,
}: {
  profile: MyProfile;
  onClose: () => void;
  onSave: (next: MyProfile) => void;
}) {
  const [draft, setDraft] = useState<MyProfile>(profile);
  const [photoError, setPhotoError] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const field = (key: "name" | "handle" | "role", label: string, placeholder: string) => (
    <label className="block">
      <span className="text-[13px] font-medium text-[#848484]">{label}</span>
      <input
        value={draft[key]}
        maxLength={key === "role" ? 20 : 30}
        placeholder={placeholder}
        onChange={(event) => setDraft((prev) => ({ ...prev, [key]: event.target.value }))}
        className="mt-1.5 h-12 w-full rounded-[5px] bg-[#F0F0F0] px-4 text-[14px] text-[#222222] outline-none focus:outline-2 focus:outline-[#222222]"
      />
    </label>
  );

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/30 px-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-edit-title"
        onSubmit={(event) => {
          event.preventDefault();
          onSave({
            ...draft,
            name: draft.name.trim() || DEFAULT_PROFILE.name,
            handle: draft.handle.trim().replace(/^@/, ""),
            role: draft.role.trim(),
          });
        }}
        className="w-full max-w-[400px] rounded-[10px] bg-white p-6 shadow-[0_12px_32px_rgba(0,0,0,0.16),0_2px_6px_rgba(0,0,0,0.06)]"
      >
        <p id="profile-edit-title" className="text-[16px] font-medium text-[#222222]">
          프로필 수정
        </p>
        <div className="mt-5 flex items-center gap-4">
          <ProfileAvatar src={draft.avatar} size={72} />
          <div className="flex flex-col items-start gap-1.5">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="h-8 rounded-[5px] bg-[#F0F0F0] px-3 text-[13px] font-medium text-[#222222] hover:bg-[color-mix(in_srgb,#000000_8%,#F0F0F0)]"
              >
                사진 바꾸기
              </button>
              {draft.avatar ? (
                <button
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, avatar: null }))}
                  className="h-8 rounded-[5px] px-2 text-[13px] font-medium text-[#848484] hover:text-[#222222]"
                >
                  지우기
                </button>
              ) : null}
            </div>
            {photoError ? <span className="text-[12px] text-[#848484]">{photoError}</span> : null}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) {
                return;
              }
              try {
                const avatar = await squareAvatarDataUrl(file);
                setPhotoError("");
                setDraft((prev) => ({ ...prev, avatar }));
              } catch {
                setPhotoError("이 사진은 읽을 수 없어요.");
              }
            }}
          />
        </div>
        <div className="mt-5 flex flex-col gap-3.5">
          {field("name", "이름", "이름")}
          {field("handle", "아이디", "아이디 (@ 없이)")}
          {field("role", "하는 일", "예: 시각 디자이너")}
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-[5px] bg-[#F0F0F0] px-4 text-[14px] font-medium text-[#222222] hover:bg-[color-mix(in_srgb,#000000_8%,#F0F0F0)]"
          >
            취소
          </button>
          <button
            type="submit"
            className="h-10 rounded-[5px] bg-[#F5F53D] px-4 text-[14px] font-medium text-[#222222]"
          >
            저장
          </button>
        </div>
      </form>
    </div>
  );
}
