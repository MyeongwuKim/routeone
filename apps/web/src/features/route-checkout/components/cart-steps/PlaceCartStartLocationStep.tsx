/** 추천 일정의 출발지가 어디에서 정해졌는지 표시하고, 지도나 담은 장소 근처로 변경할 수 있게 한다. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LuLocateFixed, LuMapPin } from "react-icons/lu";
import {
  type NaverMapInstance,
  type NaverMapReadyContext,
  type NaverMarkerInstance,
} from "@/components/map/NaverMapView";
import NaverMapView from "@/components/map/NaverMapView";
import { calculateDistanceMeters } from "@/lib/gangwonBoundaryUtils";
import { useUiText } from "@/lib/uiText";
import type { SavedPlaceItem } from "@/stores/placeCartStore";
import { useRouteCheckout } from "../../hooks/useRouteCheckout";
import type { RouteStartLocationSource } from "../../models/routeCheckoutState";
import type { RouteStartLocation } from "../../models/routePlanTypes";

type PlaceCartStartLocationStepProps = {

  savedPlaces: SavedPlaceItem[];
};

const FAR_START_DISTANCE_METERS = 30_000;

function formatDistance(meters: number) {
  if (meters < 1000) {
    return `${Math.round(meters)}m`;
  }

  return `${(meters / 1000).toFixed(1)}km`;
}

function getSavedPlaceCenter(savedPlaces: SavedPlaceItem[]) {
  if (savedPlaces.length === 0) {
    return null;
  }

  const total = savedPlaces.reduce(
    (acc, item) => ({
      lat: acc.lat + item.place.lat,
      lng: acc.lng + item.place.lng,
    }),
    { lat: 0, lng: 0 }
  );

  return {
    lat: total.lat / savedPlaces.length,
    lng: total.lng / savedPlaces.length,
  };
}

function createStartMarkerIconHtml() {
  return `
    <div style="
      position:relative;
      width:44px;
      height:58px;
      transform:translate(-22px,-58px);
      font-family:Pretendard,system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
      pointer-events:auto;
      user-select:none;
    ">
      <div style="
        width:44px;
        height:44px;
        border:3px solid #ffffff;
        border-radius:9999px;
        background:#123f34;
        box-shadow:0 10px 22px rgba(18,63,52,0.28);
        color:#ffffff;
        display:flex;
        align-items:center;
        justify-content:center;
        font-size:17px;
        font-weight:700;
        line-height:1;
      ">
        S
      </div>
      <div style="
        position:absolute;
        left:50%;
        top:39px;
        width:0;
        height:0;
        transform:translateX(-50%);
        border-left:8px solid transparent;
        border-right:8px solid transparent;
        border-top:12px solid #123f34;
        filter:drop-shadow(0 8px 8px rgba(18,63,52,0.18));
      "></div>
    </div>
  `;
}

function createPlaceMarkerIconHtml(index: number) {
  return `
    <div style="
      width:30px;
      height:30px;
      border:2px solid #ffffff;
      border-radius:9999px;
      background:#27634d;
      color:#ffffff;
      display:flex;
      align-items:center;
      justify-content:center;
      box-shadow:0 8px 18px rgba(18,63,52,0.22);
      font-size:12px;
      font-weight:700;
      font-family:Pretendard,system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
    ">${index}</div>
  `;
}

function PlaceCartStartLocationStep({
  savedPlaces,
}: PlaceCartStartLocationStepProps) {
  const text = useUiText();
  const { startLocation, startLocationSource, setStartLocation } =
    useRouteCheckout();
  const mapInstanceRef = useRef<NaverMapInstance | null>(null);
  const startMarkerRef = useRef<NaverMarkerInstance | null>(null);
  const savedPlaceCenter = useMemo(
    () => getSavedPlaceCenter(savedPlaces),
    [savedPlaces]
  );
  const displayedLocation = startLocation ?? savedPlaceCenter;
  const displayedSource =
    startLocationSource ?? (savedPlaceCenter ? "saved-places" : null);
  const [mapInitialLocation, setMapInitialLocation] =
    useState(displayedLocation);
  const mapResetKey = useMemo(
    () =>
      mapInitialLocation
        ? [
            mapInitialLocation.lat,
            mapInitialLocation.lng,
            ...savedPlaces
              .slice(0, 40)
              .map(
                (item) =>
                  `${item.place.id}:${item.place.lat}:${item.place.lng}`
              ),
          ].join("|")
        : "empty",
    [mapInitialLocation, savedPlaces]
  );
  const distanceFromPlaces =
    displayedLocation && savedPlaceCenter
      ? calculateDistanceMeters(displayedLocation, savedPlaceCenter)
      : null;
  const isFarFromPlaces =
    distanceFromPlaces != null &&
    distanceFromPlaces >= FAR_START_DISTANCE_METERS;

  const updateStartLocation = useCallback(
    (
      nextLocation: RouteStartLocation,
      source: RouteStartLocationSource,
      options: { pan?: boolean } = {}
    ) => {
      setStartLocation(nextLocation, source);

      if (!window.naver?.maps) {
        return;
      }

      const nextPosition = new window.naver.maps.LatLng(
        nextLocation.lat,
        nextLocation.lng
      );
      startMarkerRef.current?.setPosition?.(nextPosition);

      if (options.pan) {
        mapInstanceRef.current?.panTo?.(nextPosition);
      }
    },
    [setStartLocation]
  );

  useEffect(() => {
    if (mapInitialLocation && startLocation) {
      return;
    }

    const frameId = window.requestAnimationFrame(() => {
      if (!mapInitialLocation && displayedLocation) {
        setMapInitialLocation(displayedLocation);
      }

      if (!startLocation && savedPlaceCenter) {
        updateStartLocation(savedPlaceCenter, "saved-places");
      }
    });

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [
    displayedLocation,
    mapInitialLocation,
    savedPlaceCenter,
    startLocation,
    updateStartLocation,
  ]);

  const handleMapReady = useCallback(
    ({ map, naverMaps, center }: NaverMapReadyContext) => {
      mapInstanceRef.current = map;

      const overlays: NaverMarkerInstance[] = [];
      const bounds = new naverMaps.LatLngBounds();
      bounds.extend(center);

      const startMarker = new naverMaps.Marker({
        map,
        position: center,
        draggable: true,
        zIndex: 2600,
        icon: {
          content: createStartMarkerIconHtml(),
          anchor: new naverMaps.Point(0, 0),
        },
      }) as NaverMarkerInstance & {
        getPosition: () => { lat: () => number; lng: () => number };
      };
      startMarkerRef.current = startMarker;
      overlays.push(startMarker);

      const dragListener = naverMaps.Event.addListener(
        startMarker,
        "dragend",
        () => {
          const position = startMarker.getPosition();
          updateStartLocation(
            { lat: position.lat(), lng: position.lng() },
            "map"
          );
        }
      );
      const clickListener = naverMaps.Event.addListener(
        map,
        "click",
        (event: { coord: { lat: () => number; lng: () => number } }) => {
          updateStartLocation(
            {
              lat: event.coord.lat(),
              lng: event.coord.lng(),
            },
            "map",
            { pan: true }
          );
        }
      );

      savedPlaces.slice(0, 40).forEach((item, index) => {
        const position = new naverMaps.LatLng(item.place.lat, item.place.lng);
        bounds.extend(position);

        const marker = new naverMaps.Marker({
          map,
          position,
          title: item.place.title,
          zIndex: 1200 + index,
          icon: {
            content: createPlaceMarkerIconHtml(index + 1),
            anchor: new naverMaps.Point(15, 15),
          },
        }) as NaverMarkerInstance;
        overlays.push(marker);
      });

      const fitVisibleBounds = () => {
        naverMaps.Event.trigger(map, "resize");

        if (savedPlaces.length > 0) {
          try {
            map.fitBounds?.(bounds, {
              top: 88,
              right: 28,
              bottom: 28,
              left: 28,
            });
          } catch {
            map.fitBounds?.(bounds);
          }
          return;
        }

        map.setCenter?.(center);
      };
      const frameId = window.requestAnimationFrame(fitVisibleBounds);
      const firstTimerId = window.setTimeout(fitVisibleBounds, 120);
      const secondTimerId = window.setTimeout(fitVisibleBounds, 360);

      return () => {
        window.cancelAnimationFrame(frameId);
        window.clearTimeout(firstTimerId);
        window.clearTimeout(secondTimerId);
        naverMaps.Event.removeListener(dragListener);
        naverMaps.Event.removeListener(clickListener);
        overlays.forEach((overlay) => overlay.setMap(null));
        startMarkerRef.current = null;
        mapInstanceRef.current = null;
      };
    },
    [savedPlaces, updateStartLocation]
  );

  return (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-3xl border border-brand-100 bg-white shadow-sm">
        {mapInitialLocation ? (
          <NaverMapView
            center={mapInitialLocation}
            className="relative h-[clamp(280px,52dvh,510px)] bg-brand-50"
            resetKey={mapResetKey}
            onReady={handleMapReady}
          >
            <div className="pointer-events-none absolute inset-x-3 top-3 mx-auto w-fit max-w-full rounded-2xl bg-white/95 px-4 py-2 text-center text-xs font-semibold leading-5 text-brand-800 shadow-sm">
              {text.cart.startLocationGuide}
            </div>
          </NaverMapView>
        ) : (
          <div className="flex h-[clamp(280px,52dvh,510px)] items-center justify-center bg-brand-50 px-4 text-center text-xs font-bold text-brand-700">
            {text.cart.startLocationPreparing}
          </div>
        )}

        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p aria-live="polite" className="flex items-center gap-1 text-[15px] font-bold text-brand-800">
                <LuMapPin aria-hidden className="shrink-0 text-base" />
                {displayedSource ? text.cart.startLocationSource[displayedSource] : text.cart.selectedStartLocation}
              </p>
              <p className="mt-1 text-xs tabular-nums text-slate-500">
                {displayedLocation
                  ? `${displayedLocation.lat.toFixed(5)}, ${displayedLocation.lng.toFixed(5)}`
                  : text.cart.startLocationUnavailable}
              </p>
            </div>

            {savedPlaceCenter ? (
              <button
                type="button"
                onClick={() =>
                  updateStartLocation(savedPlaceCenter, "saved-places", {
                    pan: true,
                  })
                }
                className="flex shrink-0 items-center gap-1 min-h-11 rounded-2xl bg-brand-100 px-3 py-2 text-[13px] dark:bg-slate-800 font-bold text-brand-700"
              >
                <LuLocateFixed aria-hidden className="shrink-0 text-base" />
                {text.cart.nearSavedPlaces}
              </button>
            ) : null}
          </div>

          {distanceFromPlaces != null ? (
            <div
              className={`rounded-2xl px-3 py-2 text-[13px] font-semibold leading-5 ${
                isFarFromPlaces
                  ? "border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
                  : "bg-brand-50 text-brand-700"
              }`}
            >
              {isFarFromPlaces
                ? text.cart.startDistanceFar(formatDistance(distanceFromPlaces))
                : text.cart.startDistanceOk(formatDistance(distanceFromPlaces))}
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}

export default PlaceCartStartLocationStep;
