import { useId, useRef, useState } from "react";
import { MdCheck, MdExpandMore, MdPlace } from "react-icons/md";
import { GANGWON_ONLY } from "@/data/serviceAreas";
import { useUiText } from "@/lib/uiText";
import { gangwonMapPaths } from "./gangwonMapPaths";
import type { HomeRecommendationText } from "./homeRecommendationText";

type Region = { value: string; label: string };

type Props = {
  areaLabel: string;
  regions: Region[];
  regionCodes: string[];
  text: HomeRecommendationText;
  onApply: (codes: string[]) => void;
};

const landColors = [
  "fill-[#c8d5bd] dark:fill-[#39584b]",
  "fill-[#b8ceb5] dark:fill-[#304f43]",
  "fill-[#d4dec5] dark:fill-[#436253]",
  "fill-[#c2d6be] dark:fill-[#355548]",
];

/** 시군 경계와 지명 어느 쪽을 눌러도 해당 관광공사 지역 코드를 토글한다. */
function GangwonMap({ regions, draft, numbered, toggle }: {
  regions: Region[];
  draft: string[];
  numbered: boolean;
  toggle: (code: string) => void;
}) {
  return (
    <svg aria-hidden="true" viewBox="0 0 364 300" className="mx-auto block w-full max-w-[25rem] select-none bg-[#e6ecdf] dark:bg-[#132d26]">
      <path className="fill-[#cce1db] dark:fill-[#174448]" d="M192 0H364V300H327L314 263 293 200 265 155 228 112 211 70Z" />
      <g stroke="#92b9b2" fill="none">
        {[93, 98, 103].map((y) => <path key={y} d={`M285 ${y}q4 4 8 0t8 0t8 0t8 0`} />)}
      </g>
      <g fill="none" stroke="#769b84">
        <circle cx="43" cy="35" r="14" />
        <path d="M43 17v36M25 35h36M37 41l6-19 6 19-6-4Z" fill="currentColor" />
      </g>
      {regions.map(({ value }, index) => (
        <path key={value} d={gangwonMapPaths[value].d} onClick={() => toggle(value)}
          className={`cursor-pointer stroke-[#faf9f2] hover:brightness-95 dark:stroke-[#132d26] ${draft.includes(value) ? "fill-[#164f3d] dark:fill-brand-200" : landColors[index % 4]}`} />
      ))}
      {regions.map(({ value, label }) => {
        const { x, y } = gangwonMapPaths[value];
        const selected = draft.includes(value);
        return (
          <g key={value} transform={`translate(${x} ${y})`} className="cursor-pointer" onClick={() => toggle(value)}>
            <rect x="-16" y="-13" width="32" height="26" rx="10"
              className={selected ? "fill-[#164f3d] dark:fill-brand-200" : "fill-transparent"} />
            <text textAnchor="middle" y="4" fontSize="12" fontWeight="700"
              className={selected ? "fill-white dark:fill-slate-950" : "fill-current"}>{numbered ? value : label}</text>
          </g>
        );
      })}
    </svg>
  );
}

/** 지도와 목록에서 같은 임시 선택을 편집한다. 취소나 Escape로 닫으면 다음 열기 때 적용된 값에서 다시 시작한다. */
export default function GangwonRegionPicker({ areaLabel, regions, regionCodes, text, onApply }: Props) {
  const ui = useUiText();
  const dialog = useRef<HTMLDialogElement>(null);
  const scrollArea = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [draft, setDraft] = useState<string[]>([]);
  const summarize = (codes: string[]) => codes.length > 1
    ? text.selectedDistrictCount(codes.length)
    : regions.find(({ value }) => value === codes[0])?.label ?? ui.search.filters.all;
  const summary = summarize(regionCodes);
  // 긴 지명은 작은 시군 경계를 가리므로 지도와 목록에 같은 번호를 표시한다.
  const numbered = regions.some(({ label }) => label.length > 3);

  const toggle = (code: string) => {
    setDraft((codes) => codes.includes(code) ? codes.filter((item) => item !== code) : [...codes, code]);
  };

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`${ui.serviceArea.selectRegionAria}, ${areaLabel} ${summary}`}
        className="flex min-h-11 min-w-0 items-center gap-1 rounded-full px-2 text-sm font-bold text-[#164f3d] dark:text-brand-100"
        onClick={() => {
          setDraft(regionCodes);
          dialog.current?.showModal();
          scrollArea.current?.scrollTo(0, 0);
        }}
      >
        <MdPlace aria-hidden className="shrink-0 text-lg" />
        <span className="truncate">{GANGWON_ONLY && `${areaLabel} `}{summary}</span>
        <MdExpandMore aria-hidden className="shrink-0 text-lg" />
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="fixed inset-0 m-auto max-h-[90dvh] w-[min(94vw,28rem)] max-w-none overflow-hidden rounded-3xl bg-[#faf9f2] text-[#173e34] shadow-xl backdrop:bg-black/45 open:flex open:flex-col dark:bg-[#0b211f] dark:text-white"
      >
        <header className="flex shrink-0 items-center justify-between gap-2 px-4 py-2">
          <h2 id={titleId} className="font-bold">{areaLabel} · {text.regionTitle}</h2>
          <button type="button" aria-pressed={!draft.length} onClick={() => setDraft([])}
            className="min-h-11 shrink-0 rounded-full border border-current/25 px-3 text-sm font-semibold aria-pressed:bg-[#164f3d] aria-pressed:text-white dark:aria-pressed:bg-brand-200 dark:aria-pressed:text-slate-950">
            {ui.search.filters.all}
          </button>
        </header>
        <div ref={scrollArea} className="min-h-0 overflow-y-auto overscroll-contain">
          {/* 키보드와 스크린 리더에는 동일한 선택을 제공하는 아래 버튼 목록만 노출한다. */}
          <GangwonMap regions={regions} draft={draft} numbered={numbered} toggle={toggle} />
          <div role="group" aria-label={ui.serviceArea.selectRegionAria}
            className={`grid gap-1.5 p-3 ${numbered ? "grid-cols-2" : "grid-cols-4 sm:grid-cols-6"}`}>
            {regions.map(({ value, label }) => (
              <button key={value} type="button" aria-pressed={draft.includes(value)} onClick={() => toggle(value)}
                className="flex min-h-11 items-center justify-center gap-1 rounded-xl border border-current/20 px-1 text-sm font-semibold [overflow-wrap:anywhere] aria-pressed:bg-[#164f3d] aria-pressed:text-white dark:aria-pressed:bg-brand-200 dark:aria-pressed:text-slate-950">
                {draft.includes(value) && <MdCheck aria-hidden className="shrink-0" />}
                {numbered ? `${value}. ${label}` : label}
              </button>
            ))}
          </div>
        </div>
        <footer className="flex shrink-0 items-center gap-3 border-t border-current/10 p-3 text-sm font-bold">
          <button type="button" className="min-h-11 rounded-xl px-4" onClick={() => dialog.current?.close()}>{ui.common.cancel}</button>
          <button type="button" className="min-h-11 flex-1 rounded-xl bg-[#164f3d] px-2 text-white dark:bg-brand-200 dark:text-slate-950"
            onClick={() => {
              dialog.current?.close();
              onApply(draft);
            }}>
            <span aria-live="polite">{summarize(draft)}</span> · {ui.cart.apply}
          </button>
        </footer>
      </dialog>
    </>
  );
}
