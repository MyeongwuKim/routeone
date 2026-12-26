import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

let server, video, loadHistory, api, auth, authApi;
const storage = new Map();
const tokenKey = "routeone.authToken";
const originalWindow = globalThis.window;

before(async () => {
  server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL("..", import.meta.url)),
    envDir: fileURLToPath(new URL(".", import.meta.url)),
    resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  globalThis.window = Object.assign(new EventTarget(), {
    location: { href: "http://localhost/" },
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key),
    },
  });
  storage.set(tokenKey, "test-a");
  video = await server.ssrLoadModule("/src/features/my-route/models/travelVideo.ts");
  ({ loadTravelVideoHistory: loadHistory } = await server.ssrLoadModule("/src/features/my-route/services/travelVideoHistory.ts"));
  ({ authApi } = await server.ssrLoadModule("/src/api/authApi.ts"));
  ({ routeApi: api } = await server.ssrLoadModule("/src/api/routeApi.ts"));
  ({ useAuthUserStore: auth } = await server.ssrLoadModule("/src/stores/authUserStore.ts"));
});

test("내 음악은 오디오 형식과 20MiB·5분 한도를 지킨다", async () => {
  const { localAudioError, validLocalAudioDuration } = await server.ssrLoadModule("/src/features/my-route/utils/travelLocalMedia.ts");
  const track = { type: "audio/mp4", name: "track.m4a", size: 20 * 1024 * 1024 };
  assert.equal(localAudioError(track), null);
  assert.equal(localAudioError({ ...track, type: "" }), null);
  assert.equal(localAudioError({ ...track, type: "text/plain" }), "format");
  assert.equal(localAudioError({ ...track, size: 0 }), "format");
  assert.equal(localAudioError({ ...track, size: track.size + 1 }), "size");
  assert.equal(validLocalAudioDuration(300), true);
  for (const seconds of [NaN, 0, -1, 300.1, Infinity]) assert.equal(validLocalAudioDuration(seconds), false);
});

after(async () => {
  if (originalWindow === undefined) delete globalThis.window;
  else globalThis.window = originalWindow;
  await server?.close();
});

function stop(id, order = 1, visitStatus = "VISITED", actualStayMinutes = 20) {
  return {
    id, order, visitStatus, actualStayMinutes, stayMinutes: 30,
    visitedAt: visitStatus === "VISITED" ? "2026-01-01" : null,
    verificationPhotoUrl: `/test/${id}`, place: { title: id, lat: 37, lng: 128 },
  };
}

function trip(id = "trip") {
  const days = [
    { dayIndex: 2, date: "2026-01-01", stops: [stop("b", 2), stop("a"), stop("skip", 3, "SKIPPED")] },
    { dayIndex: 1, date: "2025-12-31", stops: [stop("dec")] },
    { dayIndex: 3, date: "2026-02-01", stops: [stop("pending", 2, "PENDING"), stop("c")] },
    { dayIndex: 4, date: "2026-03-01", stops: [stop("skip", 1, "SKIPPED")] },
  ];
  return { id, days, isMine: true, travelStartDate: "2025-12-31", stops: days.flatMap(day => day.stops) };
}

test("완료 일차의 실제 방문만 DAY 날짜와 방문 순서로 나누며 연도 경계를 보존한다", () => {
  const route = trip();
  const original = structuredClone(route);
  assert.deepEqual(video.getTravelVideoDays(route), [1, 2]);
  assert.deepEqual(video.getTravelVideoPeriods([route]), ["2026-01", "2026", "2025-12", "2025"]);
  const month = video.createTravelVideoDraft([route], { type: "month", period: "2026-01" }, false);
  assert.equal(month.title, "2026년 1월 여행 결산");
  assert.equal(month.tripCount, 1);
  assert.deepEqual(month.photos.map(p => p.id), ["a", "b"]);
  assert.deepEqual(month.stops[0], { id: "a", title: "a", lat: 37, lng: 128, date: "2026-01-01", routeId: "trip", region: "", stayMinutes: 20 });
  const day = video.createTravelVideoDraft([route, trip("other")], { type: "day", route, dayIndex: 1 }, true);
  assert.match(day.title, /DAY 1/);
  assert.deepEqual(day.photos.map(p => p.id), ["dec"]);
  assert.throws(() => video.createTravelVideoDraft([route], { type: "day", route, dayIndex: 3 }, false));
  assert.deepEqual(route, original);
});

test("같은 날 같은 지역의 동명 방문지도 각 방문 ID로 인증 사진을 구분한다", () => {
  const route = trip();
  for (const visit of route.days[0].stops) {
    visit.place.title = "전망대";
    visit.place.regionCode = "강릉";
  }
  const draft = video.createTravelVideoDraft([route], { type: "day", route, dayIndex: 2 }, false);
  assert.deepEqual(draft.stops.map(s => s.id), ["a", "b"]);
  for (const photos of [draft.candidates, draft.photos]) {
    assert.deepEqual(photos.map(p => [p.stopId, p.src]), [["a", "/test/a"], ["b", "/test/b"]]);
  }
});

test("사진 후보는 중복을 제거하고 여행별 대표 사진을 포함해 최대 여덟 장을 시간순으로 추천한다", () => {
  const route = trip();
  route.days[0].stops = Array.from({ length: 15 }, (_, i) => stop(String(i), i));
  const next = trip("second");
  next.days = [{ dayIndex: 1, date: "2026-06-01", stops: [stop("later"), stop("0", 2)] }];
  const draft = video.createTravelVideoDraft([next, route], { type: "year", period: "2026" }, true);
  assert.equal(draft.tripCount, 2);
  assert.equal(draft.subtitle, "2 trips · 17 places");
  assert.equal(draft.candidates.length, 16);
  assert.equal(draft.photos.length, 8);
  assert.deepEqual(draft.photos, draft.candidates.filter(photo => draft.photos.includes(photo)));
  assert.equal(draft.photos[0].id, "0");
  assert.equal(draft.photos.at(-1).id, "later");
});

test("이전 기록은 시작일을 사용하고 사진과 유효한 체류시간이 없어도 방문을 유지한다", () => {
  const route = trip();
  route.days = [];
  route.stops = [null, 0, -1, 481, 480].map((minutes, i) => ({
    ...stop(String(i), i, "VISITED", minutes), verificationPhotoUrl: null,
  }));
  const draft = video.createTravelVideoDraft([route], { type: "trip", route }, false);
  assert.deepEqual(draft.photos, []);
  assert.deepEqual(draft.stops.map(s => s.stayMinutes), [null, null, null, null, 480]);
  assert.deepEqual(video.getTravelVideoPeriods([route]), ["2025-12", "2025"]);
  route.isMine = false;
  assert.deepEqual(video.getTravelVideoDays(route), []);
  assert.deepEqual(video.getTravelVideoPeriods([route]), []);
  assert.throws(() => video.createTravelVideoDraft([route], { type: "trip", route }, false));
});

const page = (nodes, endCursor) => ({ myRouteHistoryConnection: { nodes, pageInfo: { hasNextPage: true, endCursor } } });
const signal = () => new AbortController().signal;

test("기간 선택과 결산은 마지막 페이지까지 읽고 중복 여행을 제외하며 잘못된 커서는 거절한다", async t => {
  auth.setState({ user: { id: "owner" } });
  t.mock.method(authApi, "me", async () => ({ me: { id: "owner" } }));
  const request = t.mock.method(api, "myRouteHistoryConnection", async ({ cursor }) => {
    if (!cursor) return page([trip("a")], "a");
    assert.equal(cursor, "a");
    return { myRouteHistoryConnection: { nodes: [trip("a"), trip("b")], pageInfo: { hasNextPage: false } } };
  });
  for (const scope of [null, { type: "year", period: "2025" }]) {
    assert.deepEqual((await loadHistory(scope, signal())).map(r => r.id), ["a", "b"]);
  }
  request.mock.mockImplementation(async () => page([], "same"));
  await assert.rejects(loadHistory(null, signal()), /Incomplete/);
  request.mock.mockImplementation(async () => page([{ ...trip(), isMine: false }], null));
  await assert.rejects(loadHistory(null, signal()), /available/);
});

test("단건은 최신 소유 기록만 반환하고 계정 전환과 요청 취소 후 응답은 버린다", async t => {
  const scope = { type: "trip", route: trip() };
  auth.setState({ user: null });
  await assert.rejects(loadHistory(scope, signal()), /Sign in/);
  auth.setState({ user: { id: "owner" } });
  const fresh = { ...trip(), owner: { id: "owner" } };
  const request = t.mock.method(api, "routeById", async () => ({ route: fresh }));
  assert.equal((await loadHistory(scope, signal()))[0], fresh);
  fresh.owner.id = "other";
  await assert.rejects(loadHistory(scope, signal()), /available/);
  fresh.owner.id = "owner";
  fresh.isMine = false;
  await assert.rejects(loadHistory(scope, signal()), /available/);
  request.mock.mockImplementation(async () => {
    auth.setState({ user: { id: "other" } });
    auth.setState({ user: { id: "owner" } });
    return { route: trip() };
  });
  await assert.rejects(loadHistory(scope, signal()), { name: "AbortError" });
  t.mock.method(authApi, "me", async () => ({ me: { id: "owner" } }));
  const controller = new AbortController();
  const pages = t.mock.method(api, "myRouteHistoryConnection", async () => {
    controller.abort();
    return page([trip()], "next");
  });
  await assert.rejects(loadHistory(null, controller.signal), { name: "AbortError" });
  assert.equal(pages.mock.callCount(), 1);
});

test("Store가 이전 계정이면 조회 전에 교체된 토큰의 기록을 요청하지 않는다", async t => {
  auth.setState({ user: { id: "owner" } });
  storage.set(tokenKey, "test-b");
  t.after(() => storage.set(tokenKey, "test-a"));
  const me = t.mock.method(authApi, "me", async () => ({ me: { id: "other" } }));
  const pages = t.mock.method(api, "myRouteHistoryConnection", async () => page([trip()], "next"));
  await assert.rejects(loadHistory(null, signal()), { name: "AbortError" });
  assert.equal(pages.mock.callCount(), 0);
  storage.delete(tokenKey);
  await assert.rejects(loadHistory(null, signal()), /Sign in/);
  assert.equal(me.mock.callCount(), 1);
});

test("Store가 그대로여도 페이지 조회 중 토큰이 바뀌면 isMine 응답과 다음 페이지를 폐기한다", async t => {
  auth.setState({ user: { id: "owner" } });
  t.after(() => storage.set(tokenKey, "test-a"));
  t.mock.method(authApi, "me", async () => ({ me: { id: "owner" } }));
  const pages = t.mock.method(api, "myRouteHistoryConnection", async () => {
    storage.set(tokenKey, "test-b");
    return page([trip()], "next");
  });
  await assert.rejects(loadHistory({ type: "year", period: "2026" }, signal()), { name: "AbortError" });
  assert.equal(pages.mock.callCount(), 1);
});

test("다른 탭에서 세션이 바뀌고 같은 토큰으로 돌아와도 이전 단건 응답은 폐기한다", async t => {
  auth.setState({ user: { id: "owner" } });
  t.mock.method(api, "routeById", async () => {
    window.dispatchEvent(Object.assign(new Event("storage"), { key: tokenKey }));
    return { route: { ...trip(), owner: { id: "owner" } } };
  });
  await assert.rejects(loadHistory({ type: "day", route: trip(), dayIndex: 1 }, signal()), { name: "AbortError" });
});

test("대표 사진은 기본 제외하고 인증 사진이 없는 방문에만 추가한다", () => {
  const route = trip();
  const [b, a] = route.days[0].stops;
  b.verificationPhotoUrl = null;
  b.place.imageUrl = "http://tong.visitkorea.or.kr/example.jpg";
  a.place.imageUrl = "https://example.org/a.jpg";
  const draft = video.createTravelVideoDraft([route], { type: "trip", route }, false);
  assert.deepEqual(draft.photos.map(p => p.id), ["dec", "a"]);
  assert.deepEqual(draft.placePhotos.map(p => p.stopId), ["b"]);
  const photos = video.togglePlacePhotos(draft);
  assert.equal(photos[2].src, "https://tong.visitkorea.or.kr/example.jpg");
  assert.deepEqual(video.togglePlacePhotos({ ...draft, photos }), draft.photos);
  const replacement = { ...photos[2], id: "album", representative: false, src: "album" };
  assert.deepEqual(video.togglePlacePhotos({ ...draft, photos: [replacement] }), [replacement]);
  assert.equal(video.togglePlacePhotos({ ...draft, photos: Array(8).fill(replacement) }).length, 8);
});

test("사진이 없을 때 8초부터 시작하고 네 장부터 기간별 길이를 유지한다", () => {
  for (const [scope, max] of Object.entries({ trip: 15, day: 15, month: 20, year: 25 })) {
    assert.deepEqual([0, 1, 2, 3, 4, 8].map(n => video.travelVideoDuration(scope, n)), [8, 10, 12, 14, max, max]);
  }
});

test("인증 사진이 없는 여행은 중복 없는 대표 사진으로 시작하며 선택을 해제할 수 있다", () => {
  const route = trip();
  for (const stop of route.stops) {
    stop.verificationPhotoUrl = stop.id === "a" ? "routeone-test://history-seed/trip/1/1" : null;
    stop.place.imageUrl = "http://tong.visitkorea.or.kr/cms/resource/01/" + stop.id + "_image2_1.jpg";
  }
  const draft = video.createTravelVideoDraft([route], { type: "trip", route }, false);
  assert.deepEqual(draft.photos.map(p => p.stopId), ["dec", "a", "b"]);
  assert.ok(draft.photos.every(p => p.representative && p.src.startsWith("https://")));
  assert.deepEqual(video.togglePlacePhotos(draft), []);
  const day = video.createTravelVideoDraft([route], { type: "day", route, dayIndex: 2 }, false);
  assert.deepEqual(day.photos.map(p => p.stopId), ["a", "b"]);
  route.days[0].stops[0].place.imageUrl = route.days[0].stops[1].place.imageUrl;
  const monthly = video.createTravelVideoDraft([route], { type: "month", period: "2026-01" }, false);
  assert.equal(monthly.photos.length, 1);
});

test("관광공사 원본은 브라우저에서 직접 읽지 않고 API 변환 결과를 재사용한다", async t => {
  const poster = await server.ssrLoadModule("/src/features/my-route/routeCompletionPoster.ts");
  const proxy = t.mock.method(api, "posterImageDataUrl", async () => ({ posterImageDataUrl: "data:image/jpeg;base64,cGhvdG8=" }));
  const browserFetch = t.mock.method(globalThis, "fetch", async () => { throw new Error("CORS"); });
  const url = "https://tong.visitkorea.or.kr/cms/resource/16/4143316_image2_1.JPG";
  for (let i = 0; i < 2; i++) assert.equal(await poster.fetchImageAsDataUrl(url), "data:image/jpeg;base64,cGhvdG8=");
  assert.equal(proxy.mock.callCount(), 1);
  assert.equal(browserFetch.mock.callCount(), 0);
});

test("세션을 바꾸면 이전 사진 캐시와 늦게 도착한 이미지 응답을 폐기한다", async t => {
  const poster = await server.ssrLoadModule("/src/features/my-route/routeCompletionPoster.ts");
  const { AUTH_SESSION_CHANGE_EVENT } = await server.ssrLoadModule("/src/lib/authToken.ts");
  const data = "data:image/jpeg;base64,cGhvdG8=";
  const url = "https://tong.visitkorea.or.kr/cms/resource/16/4143316_image2_9.JPG";
  const proxy = t.mock.method(api, "posterImageDataUrl", async () => ({ posterImageDataUrl: data }));
  assert.equal(await poster.fetchImageAsDataUrl(url), data);
  window.dispatchEvent(new Event(AUTH_SESSION_CHANGE_EVENT));
  let finish;
  proxy.mock.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const late = poster.fetchImageAsDataUrl(url);
  window.dispatchEvent(new Event(AUTH_SESSION_CHANGE_EVENT));
  assert.equal(await poster.fetchImageAsDataUrl(url), data);
  finish({ posterImageDataUrl: data });
  assert.equal(await late, null);
  assert.equal(await poster.fetchImageAsDataUrl(url), data);
  assert.equal(proxy.mock.callCount(), 3);
});

test("카드에 외부 SVG 데이터를 삽입하지 않고 앱이 그린 테스트 사진은 유지한다", async () => {
  const poster = await server.ssrLoadModule("/src/features/my-route/routeCompletionPoster.ts");
  assert.equal(await poster.fetchImageAsDataUrl("data:image/svg+xml;base64,PHN2Zy8+"), null);
  assert.match(await poster.fetchImageAsDataUrl("routeone-test://visit-photo/1"), /^data:image\/svg/);
});

test("외부 사진 요청에는 인증 정보를 붙이지 않고 이미지 외 응답과 과도한 크기를 제외한다", async t => {
  const poster = await server.ssrLoadModule("/src/features/my-route/routeCompletionPoster.ts");
  const previous = window.setTimeout;
  window.setTimeout = resolve => resolve();
  t.after(() => { window.setTimeout = previous; });
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    new Response("not a photo", { headers: { "content-type": "text/plain" } }));
  assert.equal(await poster.fetchImageAsDataUrl("https://example.test/photo"), null);
  const options = fetch.mock.calls[0].arguments[1];
  assert.equal(options.credentials, "omit");
  assert.equal(options.redirect, "error");
  assert.equal(options.referrerPolicy, "no-referrer");
  assert.equal(options.cache, "no-store");
  fetch.mock.mockImplementation(async () => new Response(new Uint8Array(2), {
    headers: { "content-type": "image/png", "content-length": String(8 * 1024 * 1024 + 1) },
  }));
  assert.equal(await poster.fetchImageAsDataUrl("https://example.test/large"), null);
});

test("방문 사진은 같은 주소에만 재사용하고 다른 탭에서 로그아웃한 뒤에는 새로 읽는다", async t => {
  const poster = await server.ssrLoadModule("/src/features/my-route/routeCompletionPoster.ts");
  const url = "https://tong.visitkorea.or.kr/cms/resource/16/4143316_image2_8.JPG";
  const jpeg = "data:image/jpeg;base64,cGhvdG8=";
  const proxy = t.mock.method(api, "posterImageDataUrl", async () => ({ posterImageDataUrl: jpeg }));
  poster.cacheRouteStopVerificationPhotoDataUrl({ photoUrl: url, dataUrl: jpeg });
  assert.equal(await poster.fetchImageAsDataUrl(url), jpeg);
  assert.equal(proxy.mock.callCount(), 0);
  window.dispatchEvent(Object.assign(new Event("storage"), { key: "routeone.authToken" }));
  assert.equal(await poster.fetchImageAsDataUrl(url), jpeg);
  assert.equal(proxy.mock.callCount(), 1);
});
