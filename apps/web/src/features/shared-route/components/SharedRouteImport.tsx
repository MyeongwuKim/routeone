/** 공유 상세에서 지도를 거치지 않고 방문한 날짜를 선택해 새 일정을 만든다. */
import { useState } from "react";
import { LuMap } from "react-icons/lu";
import { createPlannedRouteDay } from "@/features/my-route/adapters/dayRouteAdapters";
import { getSortedRouteDays, isVisitedStop } from "@/features/my-route/routeDisplay";
import type { MyRoute } from "@/features/my-route/types";
import PlaceCartRouteCheckoutScopeDialog from "@/features/route-checkout/components/cart-steps/PlaceCartRouteCheckoutScopeDialog";
import type { PlannedRouteDay } from "@/features/route-checkout/models/routePlanTypes";
import { useUiText } from "@/lib/uiText";

type Props = {
  route: MyRoute;
  onCheckout: (plan: PlannedRouteDay[]) => void;
};

function countPlaces(options: { day: PlannedRouteDay }[]) {
  return new Set(options.flatMap(({ day }) => day.items.map(item => item.place.id))).size;
}

export default function SharedRouteImport({ route, onCheckout }: Props) {
  const text = useUiText();
  const [selection, setSelection] = useState<Set<string> | null>(null);
  const options = getSortedRouteDays(route).flatMap(day => {
    const stops = day.stops.filter(isVisitedStop).sort((a, b) => a.order - b.order);
    if (!stops.length) return [];
    return [{
      id: day.id,
      label: text.dayRoute.importDay(day.dayIndex),
      summary: text.dayRoute.placeCount(stops.length),
      day: createPlannedRouteDay(day, stops, route.startLocation),
    }];
  });
  const selected = options.filter(option => selection?.has(option.id));
  const allSelected = selected.length === options.length;
  const selectAll = () => setSelection(new Set(options.map(option => option.id)));

  if (!options.length) return null;
  return (
    <footer className="app-safe-area-footer shrink-0 border-t border-brand-800/10 px-5 py-3 dark:border-white/10">
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={selectAll}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-800 text-base font-semibold text-white dark:bg-brand-200 dark:text-brand-900"
      >
        <LuMap aria-hidden className="text-xl" />
        {text.dayRoute.checkoutScope}
      </button>
      {selection && (
        <PlaceCartRouteCheckoutScopeDialog
          text={text}
          dayOptions={options}
          routePlanLength={options.length}
          placeCount={countPlaces(options)}
          selectedDayIdSet={selection}
          selectedRoutePlanLength={selected.length}
          selectedPlaceCount={countPlaces(selected)}
          isAllSelected={allSelected}
          currentDayOptionId={null}
          onClose={() => setSelection(null)}
          onToggleDay={id => {
            const next = new Set(selection);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            setSelection(next);
          }}
          onToggleAll={allSelected ? () => setSelection(new Set()) : selectAll}
          onConfirm={() => {
            setSelection(null);
            onCheckout(selected.map(option => option.day));
          }}
        />
      )}
    </footer>
  );
}
