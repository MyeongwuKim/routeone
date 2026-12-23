import { LuArrowLeft, LuChevronRight, LuMap } from "react-icons/lu";
import type { DayRoutePopupController } from "@/features/my-route/hooks/useDayRoutePopupController";
import type { MyRouteDay } from "@/features/my-route/types";
import { isSkippedStop } from "@/features/my-route/routeDisplay";
import type { PlannedRouteDay } from "@/features/route-checkout/models/routePlanTypes";
import type { toSharedDayPopupRoute } from "../sharedRouteLocalization";
import { getTourPhoto, getSharedTripName, getDisplayShareTags } from "../sharedRouteCardModel";
import SharedRouteImport from "./SharedRouteImport";
import SharedRouteCover from "./SharedRouteCover";

type Props = {
  route: ReturnType<typeof toSharedDayPopupRoute>;
  controller: DayRoutePopupController;
  openDay: (day: MyRouteDay) => void;
  onCheckout: (plan: PlannedRouteDay[]) => void;
};

/** 공개 코스의 전체 동선을 먼저 보여주고 상세 기록과 지도는 선택한 날로 연결한다. */
export default function SharedRouteOverview({ route, controller, openDay, onCheckout }: Props) {
  const { header, schedule, footer } = controller;
  const { text } = header;
  const like = footer.readOnlyFooterAction;
  const title = getSharedTripName(route, text);
  const duration = route.tripDays <= 1 ? text.sharedRouteCard.dayTrip : text.sharedRouteCard.nightTrip(route.tripDays - 1, route.tripDays);
  const tags = getDisplayShareTags(route, text).filter(tag => tag !== duration);

  return (
    <div className="shared-route-overview flex min-h-0 flex-1 flex-col">
      <header className="app-safe-area-header flex shrink-0 items-center gap-2 px-5 py-2 text-brand-900 dark:text-brand-100">
        <button type="button" onClick={header.onClose} aria-label={text.common.back}
          className="-ml-2 grid size-11 shrink-0 place-items-center text-xl">
          <LuArrowLeft aria-hidden />
        </button>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold tracking-tight">{title}</h2>
        {like && (
          <button type="button" onClick={like.onClick} disabled={like.disabled}
            aria-label={like.ariaLabel} aria-pressed={like.isActive}
            className="like-action inline-flex min-h-11 min-w-11 items-center justify-end gap-1.5 text-sm font-semibold aria-pressed:text-rose-600 dark:aria-pressed:text-rose-300">
            {like.icon}{like.label}
          </button>
        )}
      </header>
      <div className="scrollbar-hide min-h-0 flex-1 overflow-y-auto px-5 pb-6 text-brand-900 dark:text-brand-100">
        <SharedRouteCover route={route} />
        <div className="text-sm">{header.headerIdentity}</div>
        <p className="mt-2 text-[13px] text-slate-600 dark:text-slate-300">
          {header.headerBadge && <>{header.headerBadge} · </>}{duration} · {text.dayRoute.placeCount(route.stops.filter(stop => !isSkippedStop(stop)).length)}
        </p>
        {schedule.sortedDays.map(day => {
          const stops = (schedule.stopsByDayId[day.id] ?? []).filter(stop => !isSkippedStop(stop));
          return (
            <section key={day.id} className="mt-4">
              <div className="flex items-center justify-between">
                <button type="button" className="flex min-h-11 items-center gap-1 font-bold" onClick={() => openDay(day)}>
                  {text.dayRoute.importDay(day.dayIndex)} <LuChevronRight aria-hidden />
                </button>
                {stops.length > 0 && (
                  <button type="button" className="flex min-h-11 items-center gap-1 text-sm font-medium"
                    onClick={() => schedule.handleOpenMapForDay(day)}>
                    <LuMap aria-hidden />{text.nav.map}
                  </button>
                )}
              </div>
              <ol>
                {stops.map((stop, index) => {
                  const photo = getTourPhoto(stop.place.imageUrl);
                  return (
                    <li key={stop.id} className="relative not-last:before:absolute not-last:before:left-3 not-last:before:top-1/2 not-last:before:h-full not-last:before:border-l not-last:before:border-brand-200">
                      <button type="button" onClick={() => schedule.handleOpenPlaceDetail(stop)}
                        className="relative flex min-h-16 w-full items-center gap-3 py-2 text-left font-semibold">
                        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-800 text-xs text-white dark:bg-brand-200 dark:text-brand-900">{index + 1}</span>
                        {photo && <img alt="" src={photo} loading="lazy" decoding="async" referrerPolicy="no-referrer"
                          onError={event => { event.currentTarget.hidden = true; }}
                          className="h-14 w-[72px] shrink-0 rounded-xl object-cover" />}
                        <span className="line-clamp-2 break-words">{stop.place.title}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
        {tags.length > 0 && <p className="mt-6 text-sm text-slate-500 dark:text-slate-300">{tags.map(tag => `#${tag}`).join("  ")}</p>}
      </div>
      <SharedRouteImport route={route} onCheckout={onCheckout} />
    </div>
  );
}
