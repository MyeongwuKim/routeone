
import { nativeBridge } from "@/native-bridge";

const AUTH_TOKEN_STORAGE_KEY = "routeone.authToken";
const AUTH_SESSION_EXPIRES_AT_STORAGE_KEY =
  "routeone.authSessionExpiresAt";
const AUTH_SESSION_EXPIRED_STORAGE_KEY = "routeone.authSessionExpired";
const AUTH_SESSION_DURATION_MS = 1000 * 60 * 60 * 24 * 7;

export const AUTH_SESSION_CHANGE_EVENT = "routeone:auth-session-change";

type AuthSessionEndReason = "logout" | "expired";

let authSessionRevision = 0;

/** 비동기 요청을 시작한 세션을 기억하며 토큰을 같게 재발급한 재로그인도 구분한다. */
export function createAuthSessionRequest() {
  const token = getAuthToken();
  const revision = authSessionRevision;
  const isCurrent = () => getAuthToken() === token && authSessionRevision === revision;
  return {
    isCurrent,
    assertCurrent() {
      if (!isCurrent()) throw new Error("Auth session changed during request");
    },
  };
}

export type AuthSessionRequest = ReturnType<typeof createAuthSessionRequest>;

/** 네이티브 토큰 주입과 다른 탭의 로그아웃도 같은 세션 변경으로 전달한다. */
export function subscribeAuthSessionChange(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === AUTH_TOKEN_STORAGE_KEY || event.key === null) onChange();
  };
  window.addEventListener(AUTH_SESSION_CHANGE_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(AUTH_SESSION_CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

if (typeof window !== "undefined" && "addEventListener" in window) {
  subscribeAuthSessionChange(() => { authSessionRevision += 1; });
}

function postNativeAuthToken(
  token: string | null,
  expiresAt: number | null,
  reason?: AuthSessionEndReason
) {
  nativeBridge.auth.updateSession({
    token,
    expiresAt,
    reason,
  });
}

function createAuthSessionExpiresAt() {
  return Date.now() + AUTH_SESSION_DURATION_MS;
}

function notifyAuthSessionChange() {
  authSessionRevision += 1;
  if (typeof window !== "undefined" && "dispatchEvent" in window) {
    window.dispatchEvent(new Event(AUTH_SESSION_CHANGE_EVENT));
  }
}

export function getAuthToken() {
  if (typeof window === "undefined") {
    return null;
  }

  const token = window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);

  if (!token) {
    return null;
  }

  const storedExpiresAt = Number(
    window.localStorage.getItem(AUTH_SESSION_EXPIRES_AT_STORAGE_KEY)
  );
  const expiresAt =
    Number.isFinite(storedExpiresAt) && storedExpiresAt > 0
      ? storedExpiresAt
      : createAuthSessionExpiresAt();

  if (expiresAt <= Date.now()) {
    clearAuthToken("expired");
    return null;
  }

  if (expiresAt !== storedExpiresAt) {
    window.localStorage.setItem(
      AUTH_SESSION_EXPIRES_AT_STORAGE_KEY,
      String(expiresAt)
    );
  }

  return token;
}

export function hasStoredAuthToken() {
  return (
    typeof window !== "undefined" &&
    Boolean(window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY))
  );
}

export function isStoredAuthTokenCurrent(token: string) {
  return (
    typeof window !== "undefined" &&
    window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY) === token
  );
}

export function setAuthToken(token: string) {
  const expiresAt = createAuthSessionExpiresAt();

  window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
  window.localStorage.setItem(
    AUTH_SESSION_EXPIRES_AT_STORAGE_KEY,
    String(expiresAt)
  );
  window.localStorage.removeItem(AUTH_SESSION_EXPIRED_STORAGE_KEY);
  notifyAuthSessionChange();
  postNativeAuthToken(token, expiresAt);
}

export function clearAuthToken(reason: AuthSessionEndReason = "logout") {
  window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
  window.localStorage.removeItem(AUTH_SESSION_EXPIRES_AT_STORAGE_KEY);

  if (reason === "expired") {
    window.localStorage.setItem(AUTH_SESSION_EXPIRED_STORAGE_KEY, "true");
  } else {
    window.localStorage.removeItem(AUTH_SESSION_EXPIRED_STORAGE_KEY);
  }

  notifyAuthSessionChange();
  postNativeAuthToken(null, null, reason);
}

/**
 * `consumeAuthSessionExpired`는 저장된 세션 만료 표시를 읽은 뒤 중복 노출되지 않도록 제거한다.
 */
export function consumeAuthSessionExpired() {
  if (typeof window === "undefined") {
    return false;
  }

  const isExpired =
    window.localStorage.getItem(AUTH_SESSION_EXPIRED_STORAGE_KEY) === "true";

  if (isExpired) {
    window.localStorage.removeItem(AUTH_SESSION_EXPIRED_STORAGE_KEY);
  }

  return isExpired;
}
