export type WebBundleChannel = "dev" | "prod";

export type WebBundleManifest = {
  version: string;
  minimumNativeVersion: string | null;
  channel: WebBundleChannel | null;
  appVariant: WebBundleChannel | null;
  bundleUrl: string;
  entryUrl: string | null;
  entryPath: string;
  sha256: string;
  createdAt: string | null;
  readySignalRequired: boolean;
};

export type InstalledWebBundle = {
  version: string;
  minimumNativeVersion: string | null;
  entryPath: string;
  entryUrl: string | null;
  entryUri: string;
  directoryUri: string;
  sha256: string;
  pending: boolean;
  readySignalRequired: boolean;
};

export type ResolvedWebBundleKind = "embedded" | "installed" | "remote";

export type WebBundleSource =
  | {
      html: string;
      baseUrl: string;
    }
  | {
      uri: string;
    };

export type ResolvedWebBundle = {
  key: string;
  kind: ResolvedWebBundleKind;
  version: string | null;
  source: WebBundleSource;
  allowingReadAccessToUrl?: string;
  pending: boolean;
  readySignalRequired: boolean;
};

export type WebBundleProgressStage =
  | "preparing"
  | "checking"
  | "downloading"
  | "verifying"
  | "extracting"
  | "applying"
  | "loading"
  | "language"
  | "ready"
  | "rollback";

export type WebBundleProgress = {
  stage: WebBundleProgressStage;
  progress: number;
  message: string;
  /** 전체 설치 단계의 진행률과 구분한 실제 파일 전송 비율. */
  downloadRatio?: number;
  /** 파일 길이를 알 수 없을 때 퍼센트를 숨긴다. */
  indeterminate?: boolean;
};

export type WebBundleProgressReporter = (
  update: WebBundleProgress
) => void;
