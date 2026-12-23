/** 여행 제목·전체 방문 진행률·공유 상태를 표시하고 편집 가능할 때 순서 편집 시작 버튼을 제공한다. */
import { LuX, LuPencil } from "react-icons/lu";
import type { DayRoutePopupController } from "../../hooks/useDayRoutePopupController";

type DayRoutePopupHeaderProps = {

  controller: DayRoutePopupController["header"];
};

function DayRoutePopupHeader({ controller }: DayRoutePopupHeaderProps) {
  const {
    text,
    route,
    headerBadge,
    headerIdentity,
    headerMeta,
    isRouteShared,
    shouldShowSharedStatusText,
    routeCompletedStopCount,
    routeSkippedStopCount = 0,
    routeStopCount,
    routeTitle,
    isReadOnly,
    isOrderEditing,
    isSavingOrder,
    isFinishingDay = false,
    handleStartOrderEditing,
    onClose,
    isCloseDisabled = false,
  } = controller;

  return (
    <header className="app-safe-area-header flex bg-paper dark:bg-[#061b19] shrink-0 items-start justify-between gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2 empty:hidden">
          {headerBadge ? (
            <span className="text-[13px] font-semibold text-brand-800 dark:text-brand-200">
              {headerBadge}
            </span>
          ) : null}
          {isRouteShared && shouldShowSharedStatusText ? (
            <span className="inline-flex items-center text-[13px] font-semibold text-brand-800 dark:text-brand-200">
              {text.dayRoute.routeShared}
            </span>
          ) : null}
        </div>
        {headerIdentity ? <div className="mt-2">{headerIdentity}</div> : null}
        <h2 title={routeTitle} className={`truncate text-[22px] tracking-[-0.035em] font-bold leading-snug text-brand-900 dark:text-brand-100 ${headerIdentity ? "mt-1" : ""}`}>
          {routeTitle}
        </h2>
        <p className="mt-1 break-keep text-[14px] font-medium leading-5 text-slate-600 dark:text-slate-300">
          {text.dayRoute.daySchedule(route.tripDays)} ·{" "}
          {routeSkippedStopCount > 0 ? text.dayRoute.visitSkippedSummary(routeCompletedStopCount, routeSkippedStopCount) : text.dayRoute.fullRouteProgress(
            routeCompletedStopCount,
            routeStopCount
          )}
        </p>
        {headerMeta ? <div className="mt-2">{headerMeta}</div> : null}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {!isReadOnly ? (
          <button
            type="button"
            aria-label={isOrderEditing ? text.dayRoute.editingRoute : text.dayRoute.editRoute}
            title={isOrderEditing ? text.dayRoute.editingRoute : text.dayRoute.editRoute}
            aria-pressed={isOrderEditing}
            onClick={handleStartOrderEditing}
            disabled={isOrderEditing || isSavingOrder || isFinishingDay}
            className={`inline-flex size-11 items-center justify-center rounded-full text-lg motion-safe:transition-colors disabled:cursor-default ${
              isOrderEditing
                ? "bg-brand-800 text-white disabled:opacity-100"
                : "bg-brand-100/60 text-brand-800 hover:bg-brand-100 dark:bg-brand-400/15 dark:text-brand-100 disabled:opacity-40"
            }`}
          >
            <LuPencil />
          </button>
        ) : null}
        <button
          type="button"
          aria-label={text.dayRoute.closeAria}
          onClick={onClose}
          disabled={isCloseDisabled}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-xl text-brand-700 hover:bg-brand-50 disabled:opacity-40 dark:text-brand-200 dark:hover:bg-white/10"
        >
          <LuX />
        </button>
      </div>
    </header>
  );
}

export default DayRoutePopupHeader;
