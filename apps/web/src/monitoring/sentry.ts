/**
 * 용도:
 * 웹 화면과 처리 중 발생한 예외를 Sentry에 기록한다.
 *
 * 동작 방식:
 * 앱 렌더링 전에 SDK를 초기화하고 사용자 ID와 배포 정보를 태그로 연결한다.
 * 네트워크·이동 기록은 출처와 상태 위주로 남기고 요청 본문, 인증 정보와 업로드 주소는 제외한다.
 */
import * as Sentry from "@sentry/react";
import { useAuthUserStore } from "@/stores/authUserStore";
import { filterWebBreadcrumb, filterWebError } from "./webMonitoringPrivacy";

type WebErrorLevel = "error" | "warning";

type WebErrorContext = {
  source: string;
  level?: WebErrorLevel;
  tags?: Record<string, boolean | number | string | undefined>;
};

let isInitialized = false;

function getSentryDsn() {
  return import.meta.env.VITE_SENTRY_DSN?.trim() ?? "";
}

function getSentryEnvironment() {
  return (
    import.meta.env.VITE_SENTRY_ENVIRONMENT?.trim() ||
    (import.meta.env.PROD ? "prod" : "local")
  );
}

function getSentryRelease() {
  return (
    import.meta.env.VITE_SENTRY_RELEASE?.trim() ||
    import.meta.env.VITE_APP_VERSION?.trim() ||
    undefined
  );
}

function syncSentryUser() {
  const userId = useAuthUserStore.getState().user?.id;

  Sentry.setUser(userId ? { id: userId } : null);
}

/**
 * 브라우저에서 DSN이 설정된 경우에만 Sentry를 한 번 초기화하고 현재 로그인 사용자를 연결한다.
 * 콘솔 breadcrumb와 민감한 요청 헤더는 전송하지 않으며, 초기화 후 인증 Store 변경도 사용자 정보에 반영한다.
 */
export function initializeWebMonitoring() {
  if (isInitialized || typeof window === "undefined") {
    return;
  }

  const dsn = getSentryDsn();

  if (!dsn) {
    return;
  }

  Sentry.init({
    dsn,
    environment: getSentryEnvironment(),
    release: getSentryRelease(),
    sendDefaultPii: false,
    beforeBreadcrumb: filterWebBreadcrumb,
    beforeSend: filterWebError,
  });

  isInitialized = true;
  syncSentryUser();
  useAuthUserStore.subscribe(syncSentryUser);
}

export function getReactRootMonitoringOptions() {
  if (!isInitialized) {
    return undefined;
  }

  return {
    onCaughtError: Sentry.reactErrorHandler(),
    onUncaughtError: Sentry.reactErrorHandler((error, errorInfo) => {
      console.error("[routeone-web] uncaught render error", error, errorInfo);
    }),
    onRecoverableError: Sentry.reactErrorHandler((error, errorInfo) => {
      console.error("[routeone-web] recoverable render error", error, errorInfo);
    }),
  };
}

export function reportHandledWebError(
  error: unknown,
  { source, level = "error", tags = {} }: WebErrorContext
) {
  if (!isInitialized) {
    return null;
  }

  return Sentry.withScope((scope) => {
    scope.setLevel(level);
    scope.setTag("routeone.source", source);

    Object.entries(tags).forEach(([key, value]) => {
      if (value !== undefined) {
        scope.setTag(key, value);
      }
    });

    return Sentry.captureException(error);
  });
}
