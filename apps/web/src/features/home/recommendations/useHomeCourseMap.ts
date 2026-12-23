import { useEffect, useRef, useState } from "react";
import { loadNaverMapSdk } from "@/lib/naverMapSdk";
import { getNaverMapThemeOptions } from "@/lib/naverMapTheme";
import type { AppLanguage } from "@/stores/appLanguageStore";
import { courseBounds, type CourseCoordinate, type MapPoint } from "./homeCourseMapLayout";

type Maps = NonNullable<Window["naver"]>["maps"];
type CourseMap = InstanceType<Maps["Map"]> & {
  getProjection(): { fromCoordToOffset(coord: object): MapPoint };
};

const keyId = import.meta.env.VITE_NCP_MAPS_KEY_ID?.trim();

/** 화면에 가까워지면 고정 지도를 만든다. 타일과 좌표 변환이 준비되기 전에는 개략도를 유지한다. */
export function useHomeCourseMap(coordinates: CourseCoordinate[], language: AppLanguage, dark: boolean) {
  // 좌표나 순서가 바뀌면 부모가 key를 바꿔 새 지도를 마운트한다.
  const [coords] = useState(coordinates);
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  const [points, setPoints] = useState<MapPoint[] | null>(null);

  useEffect(() => {
    const node = container.current;
    if (!node) return;
    const { south, west, north, east } = courseBounds(coords);
    let disposed = false;
    let map: CourseMap | undefined;
    let intersection: IntersectionObserver | undefined;
    let frame = 0;
    let tilesReady = false;
    const cleanup: Array<() => void> = [];

    function dispose() {
      if (disposed) return;
      disposed = true;
      intersection?.disconnect();
      cancelAnimationFrame(frame);
      cleanup.forEach(remove => remove());
      map?.destroy();
      node?.replaceChildren();
    }

    function fallback() {
      if (disposed) return;
      setPoints(null);
      dispose();
    }

    // 지도 이동이 끝난 뒤 CSS 픽셀로 변환해 SVG와 상세 열기 버튼을 동시에 맞춘다.
    function project() {
      if (disposed || !tilesReady) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!map || disposed || !node?.clientWidth) return;
        try {
          const projection = map.getProjection();
          const projected = positions.map(position => projection.fromCoordToOffset(position));
          if (projected.every(({ x, y }) => x >= 0 && x <= node.clientWidth && y >= 0 && y <= node.clientHeight))
            setPoints(projected);
          else setPoints(null);
        } catch {
          fallback();
        }
      });
    }

    let positions: object[] = [];
    let fit: (() => void) | undefined;
    let size = "";
    const resize = new ResizeObserver(() => {
      if (!node.clientWidth) return;
      const next = `${node.clientWidth}x${node.clientHeight}`;
      if (next === size) return;
      size = next;
      setWidth(node.clientWidth);
      if (disposed) return;
      try {
        fit?.();
      } catch {
        fallback();
      }
    });
    resize.observe(node);

    async function start() {
      if (!keyId || disposed) return;
      intersection?.disconnect();
      await loadNaverMapSdk(keyId, language);
      const maps = window.naver?.maps;
      if (disposed || !maps || !node) return;
      positions = coords.map(({ lat, lng }) => new maps.LatLng(lat, lng));
      const instance = new maps.Map(node, {
        center: new maps.LatLng((south + north) / 2, (west + east) / 2),
        zoom: 14, maxZoom: 16, draggable: false, pinchZoom: false,
        scrollWheel: false, disableDoubleClickZoom: true, keyboardShortcuts: false,
        scaleControl: false, mapDataControl: false,
        ...getNaverMapThemeOptions(dark),
      }) as CourseMap;
      map = instance;
      const tiles = maps.Event.once(instance, "tilesloaded", () => {
        tilesReady = true;
        project();
      });
      cleanup.push(() => maps.Event.removeListener(tiles));
      const idle = maps.Event.addListener(instance, "idle", project);
      cleanup.push(() => maps.Event.removeListener(idle));
      fit = () => {
        maps.Event.trigger(instance, "resize");
        if (south !== north || west !== east) {
          instance.fitBounds(new maps.LatLngBounds(
            new maps.LatLng(south, west), new maps.LatLng(north, east),
          ), { top: 32, bottom: 60, left: 32, right: 32 });
        }
        project();
      };
      fit();
    }

    if (typeof IntersectionObserver === "undefined") void start().catch(fallback);
    else {
      intersection = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) void start().catch(fallback);
      }, { rootMargin: "200px" });
      intersection.observe(node);
    }
    // SDK 실패 뒤에도 화면 회전에 맞춰 개략도와 버튼 간격을 조정한다.
    return () => {
      resize.disconnect();
      dispose();
    };
  }, [coords, language, dark]);

  return { container, width, points };
}
