import type {
  WebBundleProgress,
  WebBundleProgressReporter
} from "./webBundleTypes";

export const INITIAL_WEB_BUNDLE_PROGRESS: WebBundleProgress = {
  stage: "preparing",
  progress: 0.06,
  message: "앱을 준비하고 있어요."
};

export function emitWebBundleProgress(
  reporter: WebBundleProgressReporter | undefined,
  update: WebBundleProgress
) {
  reporter?.({
    ...update,
    progress: Math.max(0, Math.min(1, update.progress))
  });
}

/** 다운로드가 있는 실행에서만 전체 진행률을 유지한다. 원본 progress는 WebView 로딩 계산에 사용한다. */
export type LaunchProgress = WebBundleProgress & {
  launchRatio?: number;
  bundleDownload?: boolean;
};

export function nextLaunchProgress(previous: LaunchProgress, update: WebBundleProgress): LaunchProgress {
  const { stage, progress } = update;
  const continuing = previous.stage !== "ready" && previous.launchRatio !== undefined;
  const bundleDownload = stage === "downloading" || (continuing && previous.bundleDownload);
  if (!bundleDownload && stage !== "language" && !continuing) return update;

  // 다운로드가 확정될 때 앞선 버전 확인을 10%로 반영한다. 100%는 준비 신호에만 할당한다.
  const ratio = (value: number) => Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  const targets = {
    preparing: 0,
    checking: 0.1,
    downloading: 0.1 + 0.6 * ratio(update.downloadRatio ?? 0),
    verifying: 0.7,
    extracting: 0.8,
    applying: 0.86,
    rollback: 0.9,
    loading: 0.9 + 0.08 * ratio((progress - 0.93) / 0.05),
    language: bundleDownload ? 0.98 + 0.01 * ratio(progress) : Math.min(0.99, ratio(progress)),
    ready: 1
  };
  // 재시도와 이전 버전 복구 중에는 이미 표시한 위치를 유지한다.
  const floor = continuing ? previous.launchRatio ?? 0 : 0;
  return { ...update, bundleDownload, launchRatio: Math.max(floor, targets[stage]) };
}
