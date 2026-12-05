"use client";

import {
  memo,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type RefObject,
} from "react";
import {
  applyBoardResize,
  cursorForResizeEdge,
  getResizeEdge,
  type ResizeEdge,
} from "@/components/reference-prototype/boardResize";
import { IDEAVE_DEFAULT_CURSOR } from "@/components/reference-prototype/ideaveCursor";
import {
  boardTextFontFamily,
  normalizeBoardTextStyle,
  type BoardTextStyle,
} from "@/components/reference-prototype/boardTextSize";

export type BoardCanvasItem = {
  id: string;
  refId: string;
  type: "image" | "text";
  shade?: string;
  imageUrl?: string;
  text?: string;
  textCategory?: "keyword" | "movement" | "style" | "artist";
  lockAspectRatio?: boolean;
  baseWidth?: number;
  baseHeight?: number;
  initialFontSize?: number;
  /** 텍스트 설정 창에서 고른 글꼴·크기·두께·색(없으면 기본 프리텐다드 18px 보통 검정) */
  textStyle?: BoardTextStyle;
  x: number;
  y: number;
  width: number;
  height: number;
};

type BoardCanvasCardProps = {
  item: BoardCanvasItem;
  canvasRef: RefObject<HTMLDivElement | null>;
  viewScaleRef: RefObject<number>;
  viewPanRef: RefObject<{ x: number; y: number }>;
  selected: boolean;
  onSelect: (id: string, options?: { keepGroup?: boolean }) => void;
  onMove: (id: string, x: number, y: number, options?: { moveGroup?: boolean }) => void;
  onResize: (
    id: string,
    patch: Pick<BoardCanvasItem, "x" | "y" | "width" | "height">,
    origin: Pick<BoardCanvasItem, "x" | "y" | "width" | "height">,
    edge: ResizeEdge,
    deltaX: number,
    deltaY: number,
  ) => void;
  onGestureEnd?: () => void;
  onTextChange: (id: string, text: string) => void;
  onOpenImage?: (item: BoardCanvasItem) => void;
  /** 텍스트 도구로 막 놓은 상자: 바로 입력할 수 있게 편집 상태로 연다 */
  autoEdit?: boolean;
  /** 입력을 마쳤을 때(포커스가 빠질 때). 빈 상자를 치우는 데 쓴다 */
  onEditEnd?: (id: string, text: string) => void;
};

const DRAG_THRESHOLD_PX = 4;

function BoardCanvasCardInner({
  item,
  canvasRef,
  viewScaleRef,
  viewPanRef,
  selected,
  onSelect,
  onMove,
  onResize,
  onGestureEnd,
  onTextChange,
  onOpenImage,
  autoEdit = false,
  onEditEnd,
}: BoardCanvasCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const hoverEdgeRef = useRef<ResizeEdge | null>(null);
  const [hoverEdge, setHoverEdge] = useState<ResizeEdge | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [isEditing, setIsEditing] = useState(autoEdit);
  const suppressClickRef = useRef(false);
  const lockAspect = item.lockAspectRatio ?? true;

  const showActiveOutline = isHovered || selected;
  const textBaseFontSize = item.initialFontSize ?? 18;
  const scaleFontSize = textBaseFontSize;
  const textStyle = item.textStyle ? normalizeBoardTextStyle(item.textStyle) : null;
  const textLook = {
    fontSize: `${textStyle?.size ?? scaleFontSize}px`,
    fontFamily: textStyle ? boardTextFontFamily(textStyle.font) : undefined,
    fontWeight: textStyle?.weight,
    // 기본 검정은 글자 클래스(text-[#222222])에 맡겨 다크 모드에서 밝게 바뀌게 한다.
    color: textStyle && textStyle.color.toUpperCase() !== "#222222" ? textStyle.color : undefined,
  };

  // 막 놓은 글 상자(autoEdit이 켜지는 순간)면 바로 편집 상태로 연다.
  const [prevAutoEdit, setPrevAutoEdit] = useState(autoEdit);
  if (autoEdit !== prevAutoEdit) {
    setPrevAutoEdit(autoEdit);
    if (autoEdit) {
      setIsEditing(true);
    }
  }

  useEffect(() => {
    if (!selected && isEditing) {
      setIsEditing(false);
    }
  }, [selected, isEditing]);

  // 편집이 끝나면(포커스가 빠지거나, 다른 곳을 눌러 선택이 풀리거나) 알린다. 빈 글 상자를 치우는 데 쓴다.
  const wasEditingRef = useRef(isEditing);
  const itemText = item.text ?? "";
  useEffect(() => {
    if (wasEditingRef.current && !isEditing) {
      onEditEnd?.(item.id, itemText);
    }
    wasEditingRef.current = isEditing;
  }, [isEditing, item.id, itemText, onEditEnd]);

  useEffect(() => {
    if (isEditing) {
      textareaRef.current?.focus();
      textareaRef.current?.select();
    }
  }, [isEditing]);

  const updateHoverEdge = (event: MouseEvent<HTMLDivElement>) => {
    if (isResizing || isEditing || !cardRef.current) {
      if (hoverEdgeRef.current !== null) {
        hoverEdgeRef.current = null;
        setHoverEdge(null);
      }
      return;
    }

    const rect = cardRef.current.getBoundingClientRect();
    const localX = event.clientX - rect.left;
    const localY = event.clientY - rect.top;
    const next = getResizeEdge(localX, localY, rect.width, rect.height);
    if (next === hoverEdgeRef.current) {
      return;
    }
    hoverEdgeRef.current = next;
    setHoverEdge(next);
  };

  const startResize = (event: MouseEvent<HTMLDivElement>, edge: ResizeEdge) => {
    event.preventDefault();
    event.stopPropagation();
    suppressClickRef.current = true;

    const startX = event.clientX;
    const startY = event.clientY;
    const startItem = {
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.height,
    };

    setIsResizing(true);
    hoverEdgeRef.current = edge;
    setHoverEdge(edge);
    onSelect(item.id, { keepGroup: true });

    const onMouseMove = (moveEvent: globalThis.MouseEvent) => {
      const scale = viewScaleRef.current || 1;
      const deltaX = (moveEvent.clientX - startX) / scale;
      const deltaY = (moveEvent.clientY - startY) / scale;
      const next = applyBoardResize(startItem, edge, deltaX, deltaY, lockAspect);
      onResize(item.id, next, startItem, edge, deltaX, deltaY);
    };

    const onMouseUp = () => {
      setIsResizing(false);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      onGestureEnd?.();
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  };

  const startDrag = (event: MouseEvent<HTMLDivElement>) => {
    if (hoverEdgeRef.current || isResizing || isEditing || event.button !== 0) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const canvasRect = canvas.getBoundingClientRect();
    const startClientX = event.clientX;
    const startClientY = event.clientY;
    const pan = viewPanRef.current;
    const scale = viewScaleRef.current || 1;
    const offsetX = (event.clientX - canvasRect.left - pan.x) / scale - item.x;
    const offsetY = (event.clientY - canvasRect.top - pan.y) / scale - item.y;
    const moveWithGroup = selected;
    let dragging = false;

    const onMouseMove = (moveEvent: globalThis.MouseEvent) => {
      const dx = moveEvent.clientX - startClientX;
      const dy = moveEvent.clientY - startClientY;

      if (!dragging) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) {
          return;
        }
        dragging = true;
        suppressClickRef.current = true;
        onSelect(item.id, { keepGroup: moveWithGroup });
      }

      const currentPan = viewPanRef.current;
      const currentScale = viewScaleRef.current || 1;
      onMove(
        item.id,
        (moveEvent.clientX - canvasRect.left - currentPan.x) / currentScale - offsetX,
        (moveEvent.clientY - canvasRect.top - currentPan.y) / currentScale - offsetY,
        { moveGroup: moveWithGroup },
      );
    };

    const onMouseUp = () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      if (dragging) {
        onGestureEnd?.();
      }
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  };

  const handleMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (!cardRef.current || isEditing) {
      return;
    }

    const rect = cardRef.current.getBoundingClientRect();
    const edge = getResizeEdge(
      event.clientX - rect.left,
      event.clientY - rect.top,
      rect.width,
      rect.height,
    );

    if (edge) {
      startResize(event, edge);
      return;
    }

    startDrag(event);
  };

  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    event.stopPropagation();

    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }

    if (isEditing) {
      return;
    }

    onSelect(item.id);
  };

  const handleDoubleClick = (event: MouseEvent<HTMLDivElement>) => {
    event.stopPropagation();
    event.preventDefault();

    if (item.type === "image") {
      onOpenImage?.(item);
      return;
    }

    onSelect(item.id);
    setIsEditing(true);
  };

  // 텍스트 도구로 쓴 글: 바탕·테두리·그림자 없이 글자만 보인다(마우스를 올리거나 고르면 라임 테두리).
  const plainText = item.type === "text" && Boolean(item.textStyle);
  // 쓰는 중에는 테두리도 없이 글자와 커서만 보인다.
  const borderClass = plainText && isEditing
    ? "border-2 border-transparent"
    : showActiveOutline
    ? "border-2 border-[var(--lime-green,#F5F53D)]"
    : plainText
      ? "border-2 border-transparent"
      : item.type === "text"
        ? "border-2 border-[var(--silver,#E5E5E5)]"
        : "border-0";

  const cardClass =
    item.type === "image"
      ? `absolute overflow-hidden rounded-none bg-white shadow ${borderClass}`
      : plainText
        ? `absolute overflow-hidden rounded-none bg-transparent ${borderClass}`
        : `absolute overflow-hidden rounded-none bg-[var(--white-text,#FFF)] shadow ${borderClass}`;

  return (
    <div
      ref={cardRef}
      data-board-card
      data-board-item-id={item.id}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onMouseMove={updateHoverEdge}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        if (!isResizing) {
          hoverEdgeRef.current = null;
          setHoverEdge(null);
        }
      }}
      className={`pointer-events-auto ${cardClass}`}
      style={{
        left: item.x,
        top: item.y,
        width: item.width,
        height: item.height,
        zIndex: selected || isEditing ? 20 : 10,
        cursor: hoverEdge ? cursorForResizeEdge(hoverEdge) : isEditing ? "text" : IDEAVE_DEFAULT_CURSOR,
        boxSizing: "border-box",
        contain: "layout style paint",
        willChange: selected || isResizing ? "left, top, width, height" : undefined,
      }}
    >
      {item.type === "image" ? (
        item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.imageUrl}
            alt=""
            draggable={false}
            className="pointer-events-none h-full w-full rounded-none object-cover"
          />
        ) : (
          <div
            className="h-full w-full rounded-none"
            style={{ backgroundColor: item.shade ?? "#d3d3d0" }}
          />
        )
      ) : isEditing ? (
        <textarea
          ref={textareaRef}
          value={item.text ?? ""}
          onChange={(event) => onTextChange(item.id, event.target.value)}
          onBlur={() => setIsEditing(false)}
          onMouseDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
          onDoubleClick={(event) => event.stopPropagation()}
          className="box-border block h-full w-full resize-none overflow-hidden rounded-none border-0 bg-transparent p-2 font-[family-name:var(--font-pretendard)] font-medium leading-normal text-[#222222] outline-none"
          style={{
            ...textLook,
            whiteSpace: "pre-wrap",
            wordBreak: "keep-all",
            overflowWrap: "break-word",
            writingMode: "horizontal-tb",
          }}
        />
      ) : (
        <div
          className={`flex h-full w-full whitespace-pre-wrap p-2 ${
            plainText ? "items-start justify-start text-left" : "items-center justify-center text-center"
          } font-[family-name:var(--font-pretendard)] font-medium leading-normal text-[#222222]`}
          style={{
            ...textLook,
            wordBreak: "keep-all",
            overflowWrap: "break-word",
            writingMode: "horizontal-tb",
          }}
        >
          {item.text ?? ""}
        </div>
      )}
    </div>
  );
}

export const BoardCanvasCard = memo(BoardCanvasCardInner);
