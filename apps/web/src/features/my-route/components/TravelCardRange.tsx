import { useLayoutEffect, useRef } from "react";
import { LuChevronLeft, LuChevronRight } from "react-icons/lu";
import SettingsSwitch from "@/components/settings/SettingsSwitch";
import type { useTravelCardEditor } from "../hooks/useTravelCardEditor";

type Props = { controller: ReturnType<typeof useTravelCardEditor> };

/** 긴 일정에서 상세 화면으로 진입해도 선택한 날짜가 보이게 한다. */
export function TravelCardRange({ controller }: Props) {
  const { days, session, text, selectDay, exporting, isPicking } = controller;
  const selected = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    selected.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [session?.dayIndex, days.length]);

  if (!days.length) return null;
  return (
    <div role="group" aria-label={text.scope} className="mx-auto flex max-w-full shrink-0 gap-1 overflow-x-auto px-4 pb-2">
      {[undefined, ...days].map(day => (
        <button type="button" key={day ?? "trip"} ref={session?.dayIndex === day ? selected : null}
          aria-pressed={session?.dayIndex === day} disabled={Boolean(exporting || isPicking)}
          onClick={() => selectDay(day)}
          className="min-h-10 shrink-0 rounded-full bg-brand-50 px-4 text-sm font-semibold motion-safe:transition-colors aria-pressed:bg-brand-800 aria-pressed:text-white dark:bg-white/10 dark:aria-pressed:bg-brand-600">
          {day === undefined ? text.whole : `DAY ${day}`}
        </button>
      ))}
    </div>
  );
}

export function TravelCardPages({ controller }: Props) {
  const { draft, text, pageCount, selectPage, exporting, isPicking } = controller;
  const index = draft?.pageIndex ?? 0;
  if (pageCount <= 1) return null;
  const disabled = Boolean(exporting || isPicking);
  return (
    <div className="flex items-center gap-1 text-sm font-semibold tabular-nums">
      <button type="button" aria-label={text.prevPage} disabled={disabled || !index} onClick={() => selectPage(index - 1)}
        className="grid size-11 place-items-center disabled:opacity-30"><LuChevronLeft /></button>
      <span aria-live="polite">{index + 1} / {pageCount}</span>
      <button type="button" aria-label={text.nextPage} disabled={disabled || index >= pageCount - 1} onClick={() => selectPage(index + 1)}
        className="grid size-11 place-items-center disabled:opacity-30"><LuChevronRight /></button>
    </div>
  );
}

export function TravelCardRecords({ controller }: Props) {
  const { draft, text, exporting, edit } = controller;
  return (
    <>
      {(["showPlaces", "showRoute"] as const).map(key => (
        <button key={key} type="button" role="switch" aria-checked={Boolean(draft?.[key])} aria-label={text[key]}
          disabled={Boolean(exporting || !draft?.stops?.length)}
          onClick={() => edit(current => ({ ...current, [key]: !current[key] }))}
          className="flex min-h-14 w-full items-center justify-between gap-4 py-2 text-left text-sm font-bold disabled:opacity-50">
          <span>{text[key]}
            {key === "showRoute" && <span className="mt-1 block text-xs font-normal text-slate-500 dark:text-slate-300">{text.routeHint}</span>}
          </span>
          <SettingsSwitch checked={Boolean(draft?.[key])} />
        </button>
      ))}
    </>
  );
}
