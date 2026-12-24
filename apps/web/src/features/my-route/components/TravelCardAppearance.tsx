import { useLayoutEffect, useRef, useState } from "react";
import { LuImages, LuLoader } from "react-icons/lu";
import { nativeBridge } from "@/native-bridge";
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import { useUiToastStore } from "@/stores/uiToastStore";
import CardSelectionCheck from "./CardSelectionCheck";
import TravelCardStylePreview from "./TravelCardStylePreview";
import type { useTravelCardEditor } from "../hooks/useTravelCardEditor";
import type { TravelCardBackground, TravelCardStyle } from "../models/travelCard";
import { prepareRouteCompletionPosterBackgroundImage } from "../routeCompletionPoster";

type Props = {
  mode: "style" | "background";
  controller: ReturnType<typeof useTravelCardEditor>;
};

const styles = ["magazine", "film", "polaroid", "postcard", "journal", "blocks", "pixel", "fantasy"] as const;
const backgrounds = ["custom", "paper", "sea", "forest", "sunset", "lavender", "dawn"] as const;
const colors = {
  paper: "#fffefa", sea: "#e2f1f5", forest: "#e3ecdf", sunset: "#ffeadc",
  lavender: "#f1ebfc", dawn: "#f8eef0",
};

/** 사진 편집 탭의 파일 입력과 분리해 앨범을 열 때만 웹 선택기를 만든다. */
function chooseWebBackground() {
  return new Promise<File | null>(resolve => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

/** 앨범 사진은 업로드 대상 없이 받아 기기에서 카드 비율로 자른다. */
async function readBackground(beginProcessing: () => boolean) {
  const request = nativeBridge.media.takeVisitPhoto("library");
  if (request) {
    const { dataUrl } = await request;
    if (!beginProcessing()) return null;
    if (!dataUrl?.startsWith("data:image/")) throw new Error("Missing local image");
    return prepareRouteCompletionPosterBackgroundImage(dataUrl);
  }

  const file = await chooseWebBackground();
  if (!file || !beginProcessing()) return null;
  if (!file.type.startsWith("image/")) throw new Error("Invalid image");
  const url = URL.createObjectURL(file);
  try {
    return await prepareRouteCompletionPosterBackgroundImage(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 여행 전체와 DAY의 스타일·배경을 현재 편집본에 적용한다. */
export default function TravelCardAppearance(props: Props) {
  const { session, draft, exporting } = props.controller;
  if (!draft) return null;
  const key = [session?.id, draft.dayIndex, draft.pageIndex, props.mode, exporting].join("/");
  return <AppearanceOptions key={key} {...props} />;
}

function AppearanceOptions({ mode, controller }: Props) {
  const { draft, text, edit, exporting, isPicking } = controller;
  const english = useAppLanguageStore(state => state.language === "en");
  const showToast = useUiToastStore(state => state.showToast);
  const request = useRef(0);
  const [loading, setLoading] = useState(false);

  // 탭을 닫거나 다른 카드로 이동한 뒤에는 이전 앨범의 결과와 실패 안내를 버린다.
  useLayoutEffect(() => {
    return () => { request.current += 1; };
  }, []);

  if (!draft) return null;
  const { dayIndex, pageIndex, customBackgroundDataUrl } = draft;
  const style = draft.style ?? (dayIndex === undefined ? "magazine" : "journal");
  const background = draft.background ?? "paper";
  const labels = {
    ...text,
    journal: english ? "Journal" : "여행 일지",
    blocks: english ? "Blocks" : "블록",
    pixel: english ? "Pixel" : "픽셀",
    fantasy: english ? "Fantasy" : "판타지",
    custom: english ? "Album" : "앨범",
    lavender: english ? "Lavender" : "라벤더",
    dawn: english ? "Dawn" : "새벽",
  };

  async function chooseAlbum() {
    const id = ++request.current;
    try {
      // 파일 선택을 취소해도 cancel 이벤트가 없는 웹뷰에서 버튼이 잠기지 않도록 한다.
      const dataUrl = await readBackground(() => {
        if (id !== request.current) return false;
        setLoading(true);
        return true;
      });
      if (!dataUrl || id !== request.current) return;
      edit(current => current.dayIndex === dayIndex && current.pageIndex === pageIndex
        ? { ...current, background: "custom", customBackgroundDataUrl: dataUrl }
        : current);
    } catch (error) {
      if (id === request.current && !/취소|cancel/i.test(error instanceof Error ? error.message : "")) {
        showToast(english ? "Could not change the background." : "배경을 바꾸지 못했어요.");
      }
    } finally {
      if (id === request.current) setLoading(false);
    }
  }

  function selectBackground(choice: TravelCardBackground) {
    if (choice === "custom") return void chooseAlbum();
    request.current += 1;
    setLoading(false);
    if (choice !== background) edit(current => ({ ...current, background: choice }));
  }

  function selectStyle(choice: TravelCardStyle) {
    if (choice !== style) edit(current => ({ ...current, style: choice }));
  }

  return (
    <div role="group" aria-label={text[mode]} className="grid grid-cols-4 gap-x-1.5 gap-y-2">
      {(mode === "style" ? styles : backgrounds).map(choice => {
        const selected = (mode === "style" ? style : background) === choice;
        const preview = styles.find(item => item === choice);
        const swatch = backgrounds.find(item => item === choice);
        return (
          <button
            type="button"
            key={choice}
            aria-pressed={selected}
            aria-busy={choice === "custom" && loading}
            disabled={Boolean(exporting) || (choice === "custom" && (isPicking || loading))}
            onClick={() => {
              if (preview) selectStyle(preview);
              if (swatch) selectBackground(swatch);
            }}
            className="group flex min-w-0 flex-col items-center gap-1 rounded-xl text-xs font-semibold text-slate-600 aria-pressed:text-brand-800 dark:text-slate-300 dark:aria-pressed:text-brand-100"
          >
            <span aria-hidden className="relative grid w-full place-items-center rounded-xl bg-brand-50 py-1.5 group-aria-pressed:bg-brand-200/65 motion-safe:transition-colors dark:bg-white/5 dark:group-aria-pressed:bg-brand-400/25">
              {preview && (
                <TravelCardStylePreview draft={draft} style={preview}
                  color={colors[background === "custom" ? "paper" : background]} />
              )}
              {swatch && (
                <span className="grid aspect-square w-[60%] max-w-14 place-items-center overflow-hidden rounded-full bg-white text-brand-800 shadow-sm dark:bg-brand-900 dark:text-brand-100"
                  style={{ backgroundColor: swatch === "custom" ? undefined : colors[swatch] }}>
                  {swatch === "custom" && (loading ? <LuLoader className="motion-safe:animate-spin" /> :
                    customBackgroundDataUrl ? <img alt="" className="size-full object-cover" src={customBackgroundDataUrl} /> : <LuImages size={20} />)}
                </span>
              )}
              {selected && <CardSelectionCheck />}
            </span>
            <span className="max-w-full break-keep [overflow-wrap:anywhere] max-[360px]:text-[11px]">{labels[choice]}</span>
          </button>
        );
      })}
    </div>
  );
}
