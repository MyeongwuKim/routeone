import { useAppLanguageStore, type AppLanguage } from "@/stores/appLanguageStore";
import { useUiThemeStore } from "@/stores/uiThemeStore";
import { approximatePoints, courseCoordinates, layoutCourse, type CourseCoordinate } from "./homeCourseMapLayout";
import { useHomeCourseMap } from "./useHomeCourseMap";
import type { MapSheetPlace } from "@/types/place";
import type { MapSheetCourseStopDescription } from "@/stores/mapSheetStore";

import type { CourseVisit } from "./useHomeRecommendations";

type Props = {
  stops: CourseVisit[];
  label: string;
  placeDetails: string;
  onPlaceSelect: (place: MapSheetPlace, description: MapSheetCourseStopDescription, trigger: HTMLButtonElement) => void;
};

/** 번역이나 상세 열기로 부모가 갱신돼도 같은 동선의 지도와 포커스 복귀용 버튼을 유지한다. */
export default function HomeCourseRouteMap(props: Props) {
  const language = useAppLanguageStore(state => state.language);
  const dark = useUiThemeStore(state => state.mode === "dark");
  const coords = courseCoordinates(props.stops);
  if (!coords.length) return null;
  const route = JSON.stringify(coords);
  return <CoursePreview key={`${language}-${dark}-${route}`} {...props} coords={coords} language={language} dark={dark} />;
}

function CoursePreview({ stops, label, placeDetails, onPlaceSelect, coords, language, dark }: Props & {
  coords: CourseCoordinate[];
  language: AppLanguage;
  dark: boolean;
}) {
  const { container, width, points } = useHomeCourseMap(coords, language, dark);
  const columns = Math.max(1, Math.floor(width / 44));
  const height = Math.max(252, 32 + Math.ceil(coords.length / columns) * 44);
  const { markers, path } = layoutCourse(coords, points ?? approximatePoints(coords, width, height), width, height);
  const english = language === "en";

  return (
    <figure className="mt-7">
      <figcaption className="mb-3 text-sm font-semibold">
        {points ? (english ? "Course route" : "여행 동선") : label}
        <span className="mt-1 block text-xs font-normal text-[#576861] dark:text-slate-400">
          {english ? "Straight lines show visit order, not road directions." : "방문 순서를 직선으로 이어 표시했어요. 실제 이동 경로와 다를 수 있어요."}
        </span>
      </figcaption>
      <div style={{ height }} className="relative isolate overflow-hidden rounded-xl bg-[#e5ecdf] text-[#123f34] dark:bg-[#1b3932] dark:text-[#cee8d6]">
        <div ref={container} className={`pointer-events-none relative z-0 size-full ${points ? "" : "invisible"}`} />
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" fill="none" stroke="currentColor">
          <path d={path} stroke={dark ? "#123f34" : "white"} strokeWidth="5" strokeOpacity=".85" />
          <path d={path} strokeWidth="3" strokeDasharray="6 4" />
          {markers.map(({ number, x, y, button }) => (
            <g key={number}>
              <line x1={x} y1={y} x2={button.x} y2={button.y} strokeWidth="1.5" />
              <circle cx={x} cy={y} r="4" stroke="white" fill="currentColor" />
            </g>
          ))}
        </svg>
        {markers.map(({ number, button }) => {
          const { title, place, description } = stops[number - 1];
          return place && (
            <button
              key={number}
              type="button"
              aria-label={`${number}. ${title} · ${placeDetails}`}
              style={{ left: button.x, top: button.y }}
              className="absolute grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full focus-visible:outline-2"
              onClick={event => onPlaceSelect(place, description, event.currentTarget)}
            >
              <span className="grid size-8 place-items-center rounded-full border-2 border-[#faf8f0] bg-[#123f34] text-sm font-bold text-white shadow-sm">{number}</span>
            </button>
          );
        })}
      </div>
    </figure>
  );
}
