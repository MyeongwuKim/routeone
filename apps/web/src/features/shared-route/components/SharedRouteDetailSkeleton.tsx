/** 목록의 제목과 사진은 유지하고, 상세 응답이 필요한 일차별 방문지만 로딩 상태로 표시한다. */
import { createPortal } from "react-dom";
import { LuArrowLeft } from "react-icons/lu";
import { useUiText } from "@/lib/uiText";
import { getSharedTripName, type SharedRoute } from "../sharedRouteCardModel";
import SharedRouteAuthor from "./SharedRouteAuthor";
import SharedRouteCover from "./SharedRouteCover";

export default function SharedRouteDetailSkeleton({ route, onClose }: {
  route?: SharedRoute;
  onClose: () => void;
}) {
  const text = useUiText();
  return createPortal(
    <div role="dialog" aria-modal="true" aria-busy="true" aria-label={text.sharedRoute.loadingDetail}
      className="fixed inset-0 z-[2300] bg-paper text-brand-900 dark:bg-[#061b19] dark:text-brand-100">
      <div className="mx-auto flex h-full max-w-3xl flex-col">
        <header className="app-safe-area-header flex shrink-0 items-center gap-2 px-5 py-2">
          <button type="button" aria-label={text.common.back} onClick={onClose}
            className="-ml-2 grid size-11 shrink-0 place-items-center text-xl">
            <LuArrowLeft aria-hidden />
          </button>
          <h2 className="truncate text-xl font-bold tracking-tight">
            {route ? getSharedTripName(route, text) : text.sharedRoute.loadingDetail}
          </h2>
        </header>
        <div className="overflow-hidden px-5" inert>
          {route && <SharedRouteCover route={route} />}
          {route && <div className="flex h-11 items-center"><SharedRouteAuthor owner={route.owner} /></div>}
          <div className="skeleton-shimmer mt-2 h-4 w-28 rounded bg-brand-100 dark:bg-white/10" />
          <div className="skeleton-shimmer mt-8 h-5 w-14 rounded bg-brand-100 dark:bg-white/10" />
          {[1, 2, 3].map(n => (
            <div className="mt-5 flex items-center gap-3" key={n}>
              <div className="size-6 rounded-full bg-brand-100 dark:bg-white/10" />
              <div className="skeleton-shimmer h-14 w-[72px] rounded-xl bg-brand-100 dark:bg-white/10" />
              <div className="skeleton-shimmer h-4 w-28 rounded bg-brand-100 dark:bg-white/10" />
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
}
