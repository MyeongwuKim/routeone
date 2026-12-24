import { useId, useState } from "react";
import { LuChevronDown, LuPawPrint, LuBaby, LuClock } from "react-icons/lu";
import type { UiText } from "@/lib/uiText";
import type { PlaceSheetData } from "../hooks/usePlaceSheetData";
import { getVisitTiles } from "../placeSheetModel";

const icons = { hours: LuClock, pets: LuPawPrint, family: LuBaby };

/** 긴 안내는 선택한 항목 아래에만 표시한다. 값이 없는 칸은 버튼으로 만들지 않는다. */
export default function PlaceVisitInfo({ data, text }: { data: PlaceSheetData; text: UiText }) {
  const [selected, setSelected] = useState<keyof typeof icons | null>();
  const panelId = useId();
  const labels = text.placeSheet.visit;
  const tiles = getVisitTiles(data, text);
  const active =
    selected === undefined
      ? tiles.find((tile) => tile.details.length > 0)
      : tiles.find((tile) => tile.key === selected && tile.details.length > 0);
  const failed = Object.values(data.visitStatus).includes("failed");

  return (
    <section aria-label={labels.title}>
      <h2 className="mb-3 text-lg font-bold text-brand-900 dark:text-brand-100">
        {labels.title}
      </h2>
      <div className="grid grid-cols-3 gap-1.5 min-[375px]:gap-2">
        {tiles.map(({ key, summary, details, unavailable }) => {
          const Icon = icons[key];
          const expanded = active?.key === key;
          const style = `flex min-h-24 min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl border px-1 py-3 text-center motion-safe:transition-colors ${
            expanded
              ? "border-brand-700 bg-brand-50 text-brand-900 dark:border-brand-300 dark:bg-brand-800 dark:text-brand-50"
              : unavailable && !details.length
                ? "border-transparent bg-slate-100 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400"
                : "border-brand-100 bg-white text-brand-800 dark:border-brand-400/25 dark:bg-slate-800 dark:text-brand-100"
          }`;
          const content = (
            <>
              <Icon aria-hidden className="text-xl" />
              <span className="flex items-center gap-0.5 text-xs font-medium">
                {labels[key]}
                {details.length > 0 && (
                  <LuChevronDown aria-hidden className={expanded ? "rotate-180" : ""} />
                )}
              </span>
              <span
                className={`max-w-full break-keep text-[13px] leading-5 [overflow-wrap:anywhere] min-[375px]:text-sm ${unavailable ? "text-slate-600 dark:text-slate-300" : "font-bold"}`}
              >
                {summary}
              </span>
            </>
          );
          return details.length ? (
            <button
              key={key}
              type="button"
              className={style}
              aria-expanded={expanded}
              aria-controls={panelId}
              onClick={() => setSelected(expanded ? null : key)}
            >
              {content}
            </button>
          ) : (
            <div key={key} className={style}>
              {content}
            </div>
          );
        })}
      </div>
      <div id={panelId} aria-live="polite">
        {active && (
          <div className="mt-3 space-y-2 border-l-2 border-brand-200 pl-3 text-sm leading-6 dark:border-brand-400/50 text-slate-700 dark:text-slate-200">
            {active.details.map((item) => (
              <p key={item} className="whitespace-pre-line break-words">
                {item}
              </p>
            ))}
          </div>
        )}
      </div>
      {failed && (
        <div
          role="status"
          className="mt-2 flex items-center justify-between gap-2 text-[13px] leading-5 text-amber-900 dark:text-amber-200"
        >
          {labels.partial}
          {data.retryVisitInfo && (
            <button
              type="button"
              className="min-h-11 shrink-0 px-2 font-bold underline"
              disabled={data.retryingVisitInfo}
              onClick={data.retryVisitInfo}
            >
              {data.retryingVisitInfo ? labels.pending : text.common.retry}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
