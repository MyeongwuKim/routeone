/** 일정에 담은 장소를 저장 순서대로 표시하고 장소 상세 열기와 개별 제거를 호출부에 전달한다. 스와이프는 삭제 버튼만 펼친다. 목록이 비면 안내 상태를 보여준다. */
import { RouteStopImage } from "./RouteStopImage";
import { useRef, useState } from "react";
import { LuShoppingBag, LuTrash2 } from "react-icons/lu";
import { AppLoadingCard } from "@/components/feedback/AppLoadingOverlay";
import { localizePlaceCategoryLabel, useUiText } from "@/lib/uiText";
import type { SavedPlaceItem } from "@/stores/placeCartStore";
import type { MapSheetPlace } from "@/types/place";

type PlaceCartItemsStepProps = {

  savedPlaces: SavedPlaceItem[];

  onSelectPlace: (place: MapSheetPlace) => void;

  onRemovePlace: (placeId: string) => void;
};

function PlaceCartItemsStep({
  savedPlaces,
  onSelectPlace,
  onRemovePlace,
}: PlaceCartItemsStepProps) {
  const text = useUiText();

  const [openId, setOpenId] = useState<string | null>(null);
  const gesture = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const suppressClick = useRef(false);

  if (savedPlaces.length === 0) {
    return (
      <div className="mt-12">
        <AppLoadingCard
          title={text.cart.emptyTitle}
          description={text.cart.emptyFooter}
          animation="empty"
          emptyIcon={LuShoppingBag}
          compact
        />
      </div>
    );
  }

  return (
    <div className="divide-y divide-brand-800/10 dark:divide-white/10">
      {savedPlaces.map((item) => {
        const expanded = openId === item.id;
        const contentTypeLabel = localizePlaceCategoryLabel(
          item.place.contentTypeLabel,
          text
        );
        const categoryName = localizePlaceCategoryLabel(
          item.place.categoryName,
          text
        );

        return (
          <div
            key={item.id}
            className="flex touch-pan-y select-none items-stretch overflow-hidden"
            onPointerDown={(event) => {
              if (!event.isPrimary || event.button !== 0) return;
              suppressClick.current = false;
              gesture.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
              // 손가락이 다른 버튼 위에서 떨어져도 처음 누른 버튼에서 제스처를 마친다.
              const button = (event.target as Element).closest("button");
              button?.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              const start = gesture.current;
              if (start?.pointerId !== event.pointerId) return;
              const dx = event.clientX - start.x;
              const dy = event.clientY - start.y;
              if (Math.max(Math.abs(dx), Math.abs(dy)) > 10) suppressClick.current = true;
            }}
            onPointerCancel={() => {
              gesture.current = null;
              suppressClick.current = true;
            }}
            onPointerUp={(event) => {
              const start = gesture.current;
              if (start?.pointerId !== event.pointerId) return;
              gesture.current = null;
              const dx = event.clientX - start.x;
              const dy = event.clientY - start.y;
              if (Math.max(Math.abs(dx), Math.abs(dy)) <= 10) return;
              suppressClick.current = true;
              if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.5) {
                setOpenId(dx < 0 ? item.id : null);
              }
            }}
            onClickCapture={(event) => {
              // 스와이프 직후 합성 클릭만 막고 키보드와 보조 기술의 버튼 실행은 유지한다.
              if (suppressClick.current && event.detail !== 0) {
                event.preventDefault();
                event.stopPropagation();
              }
            }}
            onKeyDown={(event) => {
              if (expanded && event.key === "Escape") {
                event.stopPropagation();
                setOpenId(null);
              }
            }}
          >
            <button
              type="button"
              onClick={() => {
                setOpenId(null);
                if (!expanded) onSelectPlace(item.place);
              }}
              className="flex min-w-0 flex-1 items-center py-3 text-left focus-visible:-outline-offset-2"
            >
              <RouteStopImage place={item.place} thumbnail={item.thumbnailUrl || undefined} />
              <div className="ml-3 min-w-0">
                <p className="truncate text-[15px] font-bold text-brand-900 dark:text-brand-100">
                  {item.place.title}
                </p>
                <p className="mt-1 truncate text-[13px] text-slate-500">
                  {[...new Set([contentTypeLabel, categoryName].filter(Boolean))].join(" · ")}
                </p>
              </div>
            </button>
            <button
              type="button"
              aria-label={text.cart.removeAria(item.place.title)}
              onClick={() => {
                setOpenId(null);
                onRemovePlace(item.id);
              }}
              className={`flex shrink-0 flex-col items-center justify-center gap-1 overflow-hidden text-[13px] font-semibold focus-visible:-outline-offset-2 motion-safe:transition-[width,background-color] motion-safe:duration-200 ${
                expanded ? "w-20 bg-rose-700 text-white" : "w-12 text-slate-500 active:bg-rose-50"
              }`}
            >
              <LuTrash2 aria-hidden size={18} />
              {expanded && text.myRoute.delete}
            </button>
          </div>
        );
      })}
    </div>
  );
}

export default PlaceCartItemsStep;
