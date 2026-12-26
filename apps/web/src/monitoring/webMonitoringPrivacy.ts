import type { Breadcrumb, ErrorEvent } from "@sentry/react";

const NETWORK_CATEGORIES = new Set(["fetch", "xhr", "navigation"]);
const HTTP_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);

// 업로드 권한이나 사진 식별자는 경로에도 포함될 수 있어 쿼리뿐 아니라 경로도 버린다.
function httpOrigin(value: unknown) {
  if (typeof value !== "string" || !value || /^(?:data|blob|file):/i.test(value)) return;
  try {
    const url = new URL(value, globalThis.location?.href);
    if (url.protocol === "https:" || url.protocol === "http:") return url.origin;
  } catch {
    // 해석하지 못한 주소는 원문으로 대체하지 않는다.
  }
}

/** 오류 직전의 요청 메서드·응답 상태와 이동 출처만 남기고 메시지, UI 입력과 임의 객체는 제외한다. */
export function filterWebBreadcrumb(crumb: Breadcrumb): Breadcrumb | null {
  const { category, timestamp, level, data } = crumb;
  if (!category || !NETWORK_CATEGORIES.has(category)) return null;

  const safe: Record<string, unknown> = {};
  for (const key of ["url", "from", "to"]) {
    const origin = httpOrigin(data?.[key]);
    if (origin) safe[key] = origin;
  }
  if (data && HTTP_METHODS.has(data.method)) safe.method = data.method;
  if (data && Number.isInteger(data.status_code)) safe.status_code = data.status_code;

  return { category, timestamp, level, data: safe };
}

// 브라우저가 오류 메시지에 요청 주소나 인증값을 덧붙이면 메시지 전체를 숨긴다.
function filterErrorText(text: string | undefined) {
  return text && /(?:https?:\/\/|data:|blob:|file:|bearer\s|(?:token|password|authorization|cookie|api[-_]?key|servicekey)["']?\s*[:=])/i.test(text)
    ? "[Filtered]"
    : text;
}

/** 웹 오류에 사용자 ID, 진단 태그와 호출 위치를 유지하고 요청 원문과 보조 데이터를 제거한다. */
export function filterWebError(event: ErrorEvent) {
  if (event.request) {
    const { method, url } = event.request;
    event.request = {
      method: method && HTTP_METHODS.has(method) ? method : undefined,
      url: httpOrigin(url),
    };
  }
  event.user = event.user?.id ? { id: String(event.user.id) } : undefined;
  event.extra = undefined;
  event.logentry = undefined;
  event.message = filterErrorText(event.message);
  for (const exception of event.exception?.values ?? []) {
    exception.value = filterErrorText(exception.value);
    for (const frame of exception.stacktrace?.frames ?? []) {
      for (const key of ["filename", "abs_path"] as const) {
        const path = frame[key];
        if (!path) continue;
        // WebView의 인라인 번들 원문은 기록하지 않고 일반 스크립트의 줄 번호와 파일명은 유지한다.
        frame[key] = /^(?:data|blob|file):/i.test(path) ? undefined : path.split(/[?#]/, 1)[0];
      }
    }
  }
  return event;
}
