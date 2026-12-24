/**
 * 일정 결과의 펼친 DAY에만 표시하는 직선 동선 미리보기.
 * 지도 타일을 기다리는 동안과 SDK를 사용할 수 없을 때는 방문 순서도를 보여준다.
 */
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { IoExpandOutline } from "react-icons/io5";
import { loadNaverMapSdk } from "@/lib/naverMapSdk";
import {
  applyNaverMapTheme,
  getNaverMapThemeOptions,
} from "@/lib/naverMapTheme";
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import { useUiThemeStore } from "@/stores/uiThemeStore";
import type {
  PlannedRouteDay,
  PlannedRouteItem,
} from "../../models/routePlanTypes";

const keyId = import.meta.env.VITE_NCP_MAPS_KEY_ID?.trim();
type Props = {
  day: PlannedRouteDay;
  onSelect: (item: PlannedRouteItem) => void;
  onExpand: () => void;
  comparison: boolean;
};

type Maps = NonNullable<Window["naver"]>["maps"];
type NaverMapInstance = InstanceType<Maps["Map"]>;
type NaverMapOverlay = InstanceType<Maps["Marker"]>;
type Stop = { lat: number; lng: number; label: string; title: string };

function getStops(day: PlannedRouteDay, english: boolean): Stop[] {
  const stops = day.items.map(({ place }, index) => ({
    lat: place.lat,
    lng: place.lng,
    label: String(index + 1),
    title: place.title,
  }));
  if (day.startLocation) {
    stops.unshift({
      ...day.startLocation,
      label: "S",
      title: english ? "Start" : "출발",
    });
  }
  return stops;
}

// 시간 재계산이나 부모의 콜백 변경은 지도 오버레이를 다시 만들지 않는다.
function drawRoute(
  maps: Maps,
  map: NaverMapInstance,
  stops: Stop[],
  dark: boolean,
  select: (index: number) => void,
) {
  const overlays: NaverMapOverlay[] = [];
  const listeners: unknown[] = [];
  const clear = () => {
    listeners.forEach((listener) => maps.Event.removeListener(listener));
    overlays.forEach((overlay) => overlay.setMap(null));
  };

  try {
    const path = stops.map(({ lat, lng }) => new maps.LatLng(lat, lng));
    if (path.length > 1) {
      overlays.push(
        new maps.Polyline({
          map,
          path,
          strokeColor: dark ? "#4adeae" : "#27634d",
          strokeWeight: 4,
          strokeOpacity: 0.9,
        }),
      );
    }
    stops.forEach(({ label, title }, index) => {
      const start = label === "S";
      const marker = new maps.Marker({
        map,
        position: path[index],
        title,
        clickable: !start,
        zIndex: start ? 1 : 10,
        icon: {
          anchor: new maps.Point(18, 18),
          content: `<div style="display:grid;place-items:center;width:36px;height:36px;border:2px solid white;border-radius:50%;box-shadow:0 2px 6px #0004;background:${start ? "#334155" : "#27634d"};color:white;font:bold 14px sans-serif">${label}</div>`,
        },
      });
      overlays.push(marker);
      if (!start) {
        listeners.push(
          maps.Event.addListener(marker, "click", () =>
            select(Number(label) - 1),
          ),
        );
      }
    });
    return clear;
  } catch (error) {
    clear();
    throw error;
  }
}

function DayMap({
  day,
  onSelect,
  stops,
  valid,
  language,
}: Pick<Props, "day" | "onSelect"> & {
  stops: Stop[];
  valid: boolean;
  language: "ko" | "en";
}) {
  const dark = useUiThemeStore((state) => state.mode === "dark");
  const container = useRef<HTMLDivElement>(null);
  const redraw = useRef<(() => void) | null>(null);
  const [ready, setReady] = useState(false);
  const route = JSON.stringify(stops);
  // 방문 순서와 독립적인 경계만 추적해 드래그 중 타일 재요청을 막는다.
  const latitudes = stops.map((stop) => stop.lat);
  const longitudes = stops.map((stop) => stop.lng);
  const south = Math.min(...latitudes);
  const north = Math.max(...latitudes);
  const west = Math.min(...longitudes);
  const east = Math.max(...longitudes);

  const currentView = useEffectEvent(() => ({
    stops,
    dark,
    south,
    north,
    west,
    east,
    route,
  }));
  const select = useEffectEvent((index: number) => {
    if (day.items[index]) onSelect(day.items[index]);
  });

  useEffect(() => {
    const node = container.current;
    if (!node || !keyId || !valid) return;
    let disposed = false;
    let map: NaverMapInstance | undefined;
    let observer: ResizeObserver | undefined;
    let removeListener: (() => void) | undefined;
    let clearRoute: (() => void) | undefined;

    // 진행 중인 SDK 로드는 다른 지도와 공유하고 이 카드의 리소스만 해제한다.
    function dispose() {
      if (disposed) return;
      disposed = true;
      redraw.current = null;
      observer?.disconnect();
      removeListener?.();
      clearRoute?.();
      map?.destroy();
      node?.replaceChildren();
    }

    function fallback() {
      if (disposed) return;
      setReady(false);
      dispose();
    }

    void loadNaverMapSdk(keyId, language)
      .then(() => {
        const maps = window.naver?.maps;
        if (!maps || disposed) return;
        const initial = currentView();
        const instance = new maps.Map(node, {
          center: new maps.LatLng(
            (initial.south + initial.north) / 2,
            (initial.west + initial.east) / 2,
          ),
          zoom: 14,
          maxZoom: 16,
          draggable: false,
          pinchZoom: false,
          scrollWheel: false,
          disableDoubleClickZoom: true,
          keyboardShortcuts: false,
          scaleControl: false,
          mapDataControl: false,
          ...getNaverMapThemeOptions(initial.dark),
        });
        map = instance;
        const listener = maps.Event.once(instance, "tilesloaded", () => {
          if (!disposed) setReady(true);
        });
        removeListener = () => maps.Event.removeListener(listener);
        let bounds = "";
        let previousRoute = "";
        let previousDark = initial.dark;
        const update = () => {
          if (disposed) return;
          try {
            const view = currentView();
            const nextBounds = [
              view.south,
              view.west,
              view.north,
              view.east,
              node.clientWidth,
            ].join(",");
            if (nextBounds !== bounds) {
              const corner = new maps.LatLng(view.south, view.west);
              if (view.south === view.north && view.west === view.east) {
                instance.setCenter?.(corner);
                instance.setZoom?.(14);
              } else {
                instance.fitBounds(
                  new maps.LatLngBounds(
                    corner,
                    new maps.LatLng(view.north, view.east),
                  ),
                  { top: 28, left: 28, right: 28, bottom: 42 },
                );
              }
              bounds = nextBounds;
            }
            if (previousDark !== view.dark)
              applyNaverMapTheme(instance, view.dark);
            if (previousRoute !== view.route || previousDark !== view.dark) {
              clearRoute?.();
              clearRoute = undefined;
              clearRoute = drawRoute(
                maps,
                instance,
                view.stops,
                view.dark,
                select,
              );
              previousDark = view.dark;
              previousRoute = view.route;
            }
          } catch {
            fallback();
          }
        };
        redraw.current = update;
        let width = node.clientWidth;
        observer = new ResizeObserver(() => {
          if (disposed || !node.clientWidth || width === node.clientWidth)
            return;
          width = node.clientWidth;
          maps.Event.trigger(instance, "resize");
          update();
        });
        observer.observe(node);
        update();
      })
      .catch(fallback);

    return dispose;
  }, [language, valid]);

  useEffect(() => {
    redraw.current?.();
  }, [route, dark]);

  const visible = valid && ready;
  return (
    <div className="relative h-48 overflow-hidden bg-brand-50 dark:bg-slate-900">
      {/* 지도 SDK가 컨테이너를 relative로 바꿔도 타일 영역의 높이를 유지한다. */}
      <div
        ref={container}
        className={`absolute inset-0 size-full ${visible ? "" : "invisible"}`}
      />
      {!visible && (
        <div className="absolute inset-0 overflow-x-auto">
          <div
            className="relative flex h-full items-center justify-evenly"
            style={{ minWidth: stops.length * 88 }}
          >
            <svg
              aria-hidden="true"
              className="absolute inset-0 h-full w-full text-brand-600 dark:text-brand-300"
            >
              {stops.map(
                ({ label }, i) =>
                  i > 0 && (
                    <line
                      key={label}
                      x1={`${((i - 0.5) * 100) / stops.length}%`}
                      x2={`${((i + 0.5) * 100) / stops.length}%`}
                      y1={i % 2 ? 52 : 106}
                      y2={i % 2 ? 106 : 52}
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeDasharray="6 4"
                    />
                  ),
              )}
            </svg>
            {stops.map(({ title, label }, i) => (
              <button
                key={label}
                type="button"
                disabled={label === "S"}
                aria-label={`${label} ${title}`}
                onClick={() => onSelect(day.items[Number(label) - 1])}
                className="absolute flex w-20 -translate-x-1/2 flex-col items-center gap-1 text-xs font-semibold text-slate-800 dark:text-slate-100"
                style={{
                  left: `${((i + 0.5) * 100) / stops.length}%`,
                  top: i % 2 ? 88 : 34,
                }}
              >
                <span className="grid size-9 place-items-center rounded-full border-2 border-white bg-brand-600 text-white shadow">
                  {label}
                </span>
                <span className="max-w-full truncate rounded bg-brand-50 px-1 dark:bg-slate-900">
                  {title}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** 장소 선택과 전체 지도 또는 비교 팝업 열기는 DAY 카드에 위임한다. */
export function RouteInlineMap({ day, onSelect, onExpand, comparison }: Props) {
  const language = useAppLanguageStore((state) => state.language);
  const english = language === "en";
  if (!day.items.length) return null;
  const stops = getStops(day, language === "en");
  const valid =
    stops.length > 0 &&
    stops.every(
      ({ lat, lng }) =>
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        Math.abs(lat) <= 85 &&
        Math.abs(lng) <= 180,
    );

  return (
    <section className="overflow-hidden rounded-2xl border border-brand-100 bg-white dark:border-brand-400/25 dark:bg-slate-950">
      <DayMap
        key={`${language}-${valid}`}
        day={day}
        stops={stops}
        valid={valid}
        language={language}
        onSelect={onSelect}
      />
      <div className="flex items-center justify-between gap-2 px-3 py-1">
        <span className="text-xs text-slate-600 dark:text-slate-300">
          {english ? "Stops connected by straight lines" : "방문 순서를 직선으로 연결했어요"}
        </span>
        <button
          type="button"
          onClick={onExpand}
          className="inline-flex min-h-10 shrink-0 items-center gap-1 text-xs font-bold text-brand-700 dark:text-brand-200"
        >
          <IoExpandOutline aria-hidden />
          {comparison
            ? english
              ? "Compare"
              : "비교"
            : english
              ? "Full map"
              : "전체보기"}
        </button>
      </div>
    </section>
  );
}
