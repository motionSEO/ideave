"use client";

import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

/** 열 하나의 최소 너비. 열 수를 정한 뒤 남는 너비는 열들이 나눠 가져 그리드가 좌우 끝까지 꽉 찬다(G-1). */
const COLUMN_PX = 240;
const GAP_PX = 40;
const MAX_COLUMNS = 5;

/** 그리드가 실제로 차지하는 너비에 들어가는 만큼(2~5열). 오른쪽 패널이 열려 좁아지면 열이 줄어 다시 정렬된다. */
function getColumnCount(width: number): number {
  return Math.max(2, Math.min(MAX_COLUMNS, Math.floor((width + GAP_PX) / (COLUMN_PX + GAP_PX))));
}

export function distributeToColumns<T>(items: T[], columnCount: number): T[][] {
  const columns = Array.from({ length: columnCount }, () => [] as T[]);
  items.forEach((item, index) => {
    columns[index % columnCount]!.push(item);
  });
  return columns;
}

type ExploreReferenceGridProps<T> = {
  items: T[];
  getItemKey: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  /** 캔버스 패널 등 좁은 영역에서 열 수를 고정할 때 사용 */
  columnCountOverride?: number;
};

function ExploreReferenceGridInner<T>({
  items,
  getItemKey,
  renderItem,
  columnCountOverride,
}: ExploreReferenceGridProps<T>) {
  const [columnCount, setColumnCount] = useState(2);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (columnCountOverride !== undefined || !el) {
      return;
    }
    const update = () => setColumnCount(getColumnCount(el.clientWidth));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [columnCountOverride]);

  const resolvedColumnCount = columnCountOverride ?? columnCount;

  const columns = useMemo(
    () => distributeToColumns(items, resolvedColumnCount),
    [items, resolvedColumnCount],
  );

  return (
    <div ref={rootRef} className="flex gap-[40px]">
      {/* 빈 열도 자리를 지켜, 카드가 적을 때도 열 너비가 다른 화면과 같게 유지된다. */}
      {columns.map((columnItems, columnIndex) => (
          <div
            key={columnIndex}
            className="flex min-w-0 flex-1 flex-col gap-[40px]"
          >
            {columnItems.map((item) => (
              <div key={getItemKey(item)} className="overflow-visible">
                {renderItem(item)}
              </div>
            ))}
          </div>
        ),
      )}
    </div>
  );
}

/**
 * 카드 목록·그리는 함수·열 수가 그대로면 다시 그리지 않는다.
 * (캔버스에서 카드를 끌거나 펜으로 그릴 때마다 탐색 카드 수백 장이 다시 계산돼 버벅이던 문제)
 */
export const ExploreReferenceGrid = memo(ExploreReferenceGridInner) as typeof ExploreReferenceGridInner;
