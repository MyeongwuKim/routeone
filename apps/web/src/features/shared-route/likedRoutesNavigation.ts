export const LIKED_ROUTES_PATH = "/liked-routes";
export const PROFILE_LIKED_ROUTES_PATH = LIKED_ROUTES_PATH + "?from=me";

/** 직접 열거나 로그인 후 다시 진입해도 활성 탭과 뒤로가기 목적지를 동일하게 유지한다. */
export function getLikedRoutesOrigin(search: string) {
  return new URLSearchParams(search).get("from") === "me" ? "/me" : "/shared-route";
}
