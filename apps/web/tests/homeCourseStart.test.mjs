import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const storage = new Map();
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
let server;
let cart;
let drafts;
let auth;
let courseStartMode;
let prepareCourseStart;
let getCourseSelection;
let getHomeRecommendationText;

before(async () => {
  // 첫 모듈 로드에서 세 스토어가 같은 기기 저장소를 사용하도록 한다.
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: key => storage.delete(key),
    },
  });
  server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL("..", import.meta.url)),
    envDir: fileURLToPath(new URL(".", import.meta.url)),
    resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  ({ courseStartMode, prepareCourseStart, getCourseSelection } = await server.ssrLoadModule("/src/features/home/recommendations/homeCourseStart.ts"));
  ({ getHomeRecommendationText } = await server.ssrLoadModule("/src/features/home/recommendations/homeRecommendationText.ts"));
  ({ usePlaceCartStore: cart } = await server.ssrLoadModule("/src/stores/placeCartStore.ts"));
  ({ useRouteCheckoutDraftStore: drafts } = await server.ssrLoadModule("/src/stores/routeCheckoutDraftStore.ts"));
  ({ useAuthUserStore: auth } = await server.ssrLoadModule("/src/stores/authUserStore.ts"));
});

after(async () => {
  if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage);
  else delete globalThis.localStorage;
  await server?.close();
});

beforeEach(() => {
  storage.clear();
  drafts.getState().clearDraft();
  auth.getState().setUser({ id: "owner" });
  cart.getState().clearSavedPlaces();
  cart.getState().addSavedPlaces([place("original")], "ko");
});

function place(id) {
  return {
    id, contentId: id, contentTypeId: "12", areaCode: "32", signguCode: "1",
    title: id, touristTrendName: id, topRank: null, address: "테스트 주소",
    lat: 37.8, lng: 128.9, contentTypeLabel: "관광지", categoryName: "자연관광", icon: "위치", images: [],
  };
}

const course = [place("first"), place("second")];
const savedIds = () => cart.getState().savedPlaceIds;
const mode = () => courseStartMode(drafts.getState().draft, auth.getState().user?.id ?? null, savedIds().length);
const choice = (action, draft = drafts.getState().draft) => ({ action, draft, savedPlaceIds: savedIds() });

function saveDraft({ date = "2099-06-20", ownerUserId = "owner", context = { mode: "new" }, editor = null } = {}) {
  drafts.getState().saveDraft({
    id: "draft", ownerUserId, context, savedPlaces: cart.getState().savedPlaces,
    initialStep: "cart", initialRoutePlan: null, updatedAt: 1, editor,
    createAttempt: { requestId: "retry", inputKey: "prior" },
    form: {
      step: editor ? "result" : "schedule", travelStartDate: date, tripDays: 1,
      dailyStartTime: "09:00", scheduleEndTime: "18:00", tempo: "balanced", startLocationSelection: null,
    },
  });
  const draft = drafts.getState().draft;
  assert.ok(draft);
  return draft;
}

function assertIgnored(choice, places = course) {
  const before = new Map(storage);
  const draft = drafts.getState().draft;
  const items = cart.getState().savedPlaces;
  assert.equal(prepareCourseStart(places, "ko", choice), undefined);
  assert.equal(drafts.getState().draft, draft);
  assert.equal(cart.getState().savedPlaces, items);
  assert.deepEqual(storage, before);
}

test("상세에서 위치를 확인한 곳만 순서대로 담고 중복은 누락 안내에 포함하지 않는다", () => {
  const stops = [
    { place: course[0] }, { place: null, unavailable: "details" },
    { place: course[0] }, { place: null, unavailable: "location" }, { place: course[1] },
  ];
  const selection = getCourseSelection(stops, getHomeRecommendationText("ko"));
  assert.equal(selection.label, "방문지 2곳 담기");
  assert.equal(selection.notice, "위치 정보가 없는 2곳은 제외했어요.");
  assertIgnored(undefined, selection.places);
  assert.equal(prepareCourseStart(selection.places, "ko", choice("add")), "cart");
  assert.deepEqual(savedIds(), ["first", "second", "original"]);
  assert.equal(stops.length, 5);
});

test("서비스 지역을 확인하지 못한 장소와 위치 정보 누락을 구분한다", () => {
  const stops = [{ place: course[0] }, { place: null, unavailable: "region" }];
  assert.equal(getCourseSelection(stops, getHomeRecommendationText("ko")).notice, "담을 수 없는 1곳을 제외했어요.");
  const english = getCourseSelection(stops, getHomeRecommendationText("en"));
  assert.equal(english.label, "Add 1 stop");
  assert.equal(english.notice, "Skipped 1 unavailable stop.");
});

test("전체 담기와 담을 수 있는 장소가 없는 코스에는 부분 담기 안내를 보내지 않는다", () => {
  const text = getHomeRecommendationText("ko");
  const complete = getCourseSelection(course.map(place => ({ place })), text);
  assert.equal(complete.label, "코스 전체 담기");
  assert.equal(complete.notice, null);
  const draft = saveDraft();
  for (const stops of [[], [{ place: null, unavailable: "details" }]]) {
    const selection = getCourseSelection(stops, text);
    assert.equal(selection.notice, null);
    assertIgnored(choice("replace", draft), selection.places);
  }
});

test("빈 장바구니에는 바로 담고 다음 코스부터는 선택 전까지 기존 장소를 유지한다", () => {
  cart.getState().clearSavedPlaces();
  assert.equal(mode(), "direct");
  assert.equal(prepareCourseStart(course, "ko"), "cart");
  assert.deepEqual(savedIds(), ["first", "second"]);
  assert.equal(mode(), "cart");
  assertIgnored(undefined, [place("third")]);
  assert.deepEqual(savedIds(), ["first", "second"]);
});

test("날짜 선택 전에도 추가를 선택해야 기존 장바구니 앞에 중복 없이 담고 초안을 유지한다", async () => {
  const draft = saveDraft({ date: "" });
  assert.equal(mode(), "cart");
  assertIgnored();
  assert.equal(prepareCourseStart([...course, place("original")], "ko", choice("add")), "cart");
  assert.equal(prepareCourseStart(course, "ko", choice("add")), "cart");
  await cart.persist.rehydrate();
  assert.deepEqual(savedIds(), ["first", "second", "original"]);
  assert.equal(drafts.getState().draft, draft);
});

test("새 코스만 담으면 날짜 없는 초안을 지우고 새 코스의 고유 장소만 복원한다", async () => {
  saveDraft({ date: "" });
  assertIgnored(choice("replace"), []);
  assert.equal(prepareCourseStart([...course, course[0]], "ko", choice("replace")), "cart");
  await cart.persist.rehydrate();
  await drafts.persist.rehydrate();
  assert.deepEqual(savedIds(), ["first", "second"]);
  assert.equal(drafts.getState().draft, null);
});

test("선택 도중 장소나 초안이 바뀌면 이전 팝업의 선택을 무시한다", () => {
  const oldCart = choice("replace");
  cart.getState().clearSavedPlaces();
  cart.getState().addSavedPlaces([place("another")], "ko");
  assertIgnored(oldCart);
  const oldDraft = choice("add");
  saveDraft({ date: "" });
  assertIgnored(oldDraft);
  assert.deepEqual(savedIds(), ["another"]);
});

test("날짜가 있는 초안은 선택 전이나 방문지가 없는 상태에서 변경하지 않는다", () => {
  const draft = saveDraft();
  assert.equal(mode(), "draft");
  assertIgnored();
  assertIgnored(choice("replace", draft), []);
  cart.getState().clearSavedPlaces();
  assert.equal(mode(), "draft");
  assertIgnored();
});

test("기존 일정에 추가하면 수동 편집과 카트가 함께 복원되고 이전 선택은 다시 적용되지 않는다", async () => {
  const applied = { stayOverrides: {}, removedPlaceIds: [], manualInsertions: [], routePlanOverride: null };
  const draft = saveDraft({ editor: { applied, draft: { ...applied, stayOverrides: { original: 75 } } } });
  assert.equal(prepareCourseStart(course, "ko", choice("add", draft)), "cart");
  assertIgnored(choice("replace", draft));
  await drafts.persist.rehydrate();
  await cart.persist.rehydrate();
  const restored = drafts.getState().draft;
  assert.deepEqual(savedIds(), ["original", "first", "second"]);
  assert.deepEqual(restored.savedPlaces, cart.getState().savedPlaces);
  assert.deepEqual(restored.form, draft.form);
  assert.deepEqual(restored.editor, draft.editor);
  assert.equal(restored.createAttempt, null);
  assert.ok(restored.updatedAt > draft.updatedAt);
  assert.equal(prepareCourseStart(course, "ko", choice("add", restored)), "cart");
  assert.equal(drafts.getState().draft, restored);
});

test("초안을 만든 뒤 별도로 담은 장바구니는 변경하지 않는다", async () => {
  const draft = saveDraft();
  cart.getState().addSavedPlaces([place("separate")], "ko");
  assert.equal(prepareCourseStart(course, "ko", choice("add", draft)), "resume");
  await cart.persist.rehydrate();
  await drafts.persist.rehydrate();
  assert.deepEqual(savedIds(), ["separate", "original"]);
  assert.deepEqual(drafts.getState().draft.savedPlaces.map(item => item.id), ["original", "first", "second"]);
});

test("공유 복사 초안은 장바구니와 장소가 같아도 초안에만 추가한다", () => {
  const shared = saveDraft({ context: { mode: "shared-copy", sourceRouteId: "shared" } });
  assert.equal(prepareCourseStart(course, "ko", choice("add", shared)), "resume");
  assert.deepEqual(savedIds(), ["original"]);
  assert.deepEqual(drafts.getState().draft.savedPlaces.map(item => item.id), ["original", "first", "second"]);
});

test("명시적으로 교체하면 초안을 지우고 새 코스만 저장한다", async () => {
  const draft = saveDraft();
  assert.equal(prepareCourseStart(course, "ko", choice("replace", draft)), "cart");
  assertIgnored(choice("add", draft));
  await drafts.persist.rehydrate();
  await cart.persist.rehydrate();
  assert.equal(drafts.getState().draft, null);
  assert.deepEqual(savedIds(), ["first", "second"]);
});

test("다른 계정이나 만료된 세션은 현재 초안을 추가·교체할 수 없다", () => {
  const draft = saveDraft({ ownerUserId: "other" });
  assert.equal(mode(), "locked");
  assertIgnored(choice("replace", draft));
  auth.getState().clearUser();
  assert.equal(mode(), "locked");
  assertIgnored(choice("add", draft));
  assertIgnored();
});
