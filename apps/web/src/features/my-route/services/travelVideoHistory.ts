import { authApi } from "@/api/authApi";
import { routeApi } from "@/api/routeApi";
import { createAuthSessionRequest, getAuthToken } from "@/lib/authToken";
import { useAuthUserStore } from "@/stores/authUserStore";
import type { TravelVideoScope } from "../models/travelVideo";
import { getTodayDateKey } from "../routeDisplay";
import type { MyRoute } from "../types";

/**
 * 여행·DAY는 최신 상세 한 건을 읽고, 기간 선택과 결산은 내 기록을 끝까지 조회한다.
 * 기록 목록은 여행 종료일 기준이므로 기간 경계에 걸친 DAY의 선별은 초안을 만들 때 한다.
 */
export async function loadTravelVideoHistory(scope: TravelVideoScope | null, signal: AbortSignal): Promise<MyRoute[]> {
  const owner = useAuthUserStore.getState().user?.id;
  const session = createAuthSessionRequest();
  if (!owner || !getAuthToken()) throw new Error("Sign in required.");

  // 기존 조회 API는 신호를 받지 않으므로 응답을 쓰거나 다음 페이지를 요청하기 전에 취소를 확인한다.
  let changed = false;
  const unsubscribe = useAuthUserStore.subscribe(state => {
    if (state.user?.id !== owner) changed = true;
  });
  function checkSession() {
    if (signal.aborted || changed || !session.isCurrent()) {
      throw new DOMException("Video history cancelled", "AbortError");
    }
  }

  try {
    checkSession();
    if (scope && "route" in scope) {
      if (!scope.route.isMine) throw new Error("Route is not available.");
      const { route } = await routeApi.routeById(scope.route.id);
      checkSession();
      if (!route?.isMine || route.owner?.id !== owner || route.id !== scope.route.id) {
        throw new Error("Route is not available.");
      }
      return [route];
    }

    // 목록에는 소유자 ID가 없다. 조회 전에 다른 탭에서 이미 바뀐 토큰도 구분하도록 서버 계정을 대조한다.
    const { me } = await authApi.me();
    checkSession();
    if (me?.id !== owner) throw new DOMException("Video history cancelled", "AbortError");

    const today = getTodayDateKey();
    const routes = new Map<string, MyRoute>();
    const cursors = new Set<string>();
    let cursor: string | null = null;
    while (true) {
      const result = await routeApi.myRouteHistoryConnection({ limit: 12, today, cursor });
      checkSession();
      const { nodes, pageInfo } = result.myRouteHistoryConnection;
      for (const route of nodes) {
        if (!route.isMine) throw new Error("Route is not available.");
        routes.set(route.id, route);
      }
      if (!pageInfo.hasNextPage) return [...routes.values()];
      cursor = pageInfo.endCursor ?? null;
      if (!cursor || cursors.has(cursor)) throw new Error("Incomplete travel history.");
      cursors.add(cursor);
    }
  } finally {
    unsubscribe();
  }
}
