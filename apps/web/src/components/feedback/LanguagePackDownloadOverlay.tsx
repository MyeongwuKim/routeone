/** 영어팩 준비 중 전역 모달과 진행률을 표시하고 탭·키보드·앱 내부 뒤로가기를 막는다. */
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import AppStatusIcon from "./AppStatusIcon";

/** 전체 크기를 모를 때는 점으로 대기 상태를 알리고, 비율을 받으면 진행바와 백분율을 표시한다. */
export function LanguageDownloadProgress({ progress }: { progress: number | null }) {
  const percentage = progress === null ? null : Math.round(progress * 100);

  return (
    <div className="mt-4 flex w-full items-center justify-center gap-3">
      <div
        role="progressbar"
        aria-label="영어 언어팩 준비 진행률"
        aria-valuenow={percentage ?? undefined}
        className={percentage === null ? undefined : "h-1.5 flex-1 overflow-hidden rounded-full bg-[#dce9e1] dark:bg-white/20"}
      >
        {percentage === null ? (
          <AppStatusIcon />
        ) : (
          <span
            className="block h-full rounded-full bg-[#215a45] motion-safe:transition-[width] dark:bg-[#a9d7bc]"
            style={{ width: `${percentage}%` }}
          />
        )}
      </div>
      {percentage !== null && (
        <span className="min-w-10 text-right text-[13px] font-medium tabular-nums text-brand-700 dark:text-brand-300">
          {percentage}%
        </span>
      )}
    </div>
  );
}

function DownloadDialog({ progress }: { progress: number | null }) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    const historyIndex = window.history.state?.idx;

    // BrowserRouter와 HashRouter가 기록한 위치로 돌아가 화면 이탈을 취소한다.
    const preventHistoryNavigation = (event: PopStateEvent) => {
      const nextIndex = window.history.state?.idx;
      if (typeof historyIndex !== "number" || typeof nextIndex !== "number" || nextIndex === historyIndex) return;
      event.stopImmediatePropagation();
      window.history.go(historyIndex - nextIndex);
    };

    dialog?.showModal();
    document.body.style.overflow = "hidden";
    window.addEventListener("popstate", preventHistoryNavigation, true);

    return () => {
      window.removeEventListener("popstate", preventHistoryNavigation, true);
      document.body.style.overflow = previousOverflow;
      dialog?.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, []);

  return createPortal(
    <dialog
      ref={dialogRef}
      aria-labelledby="language-download-title"
      aria-describedby="language-download-description"
      aria-modal="true"
      aria-busy="true"
      tabIndex={-1}
      onCancel={(event) => event.preventDefault()}
      className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-sm rounded-2xl bg-paper p-6 text-slate-900 shadow-md outline-none backdrop:bg-slate-950/45 dark:bg-[#0b211f] dark:text-white"
    >
      <div className="flex flex-col items-center text-center">
        <h2 id="language-download-title" className="text-lg font-semibold">영어 언어팩을 준비하고 있어요</h2>
        <p id="language-download-description" role="status" className="mt-1 text-[13px] leading-5 text-slate-500 dark:text-slate-300">다운로드가 끝나면 영어로 바뀌어요.</p>
        <LanguageDownloadProgress progress={progress} />
      </div>
    </dialog>,
    document.body,
  );
}

export default function LanguagePackDownloadOverlay() {
  const download = useAppLanguageStore((state) => state.languageDownload);
  return download ? <DownloadDialog progress={download.progress} /> : null;
}
