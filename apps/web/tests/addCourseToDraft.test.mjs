import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

let server;
let addCourseToDraft;
let isRouteCheckoutDraft;
let editor;

before(async () => {
  server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL("..", import.meta.url)),
    envDir: fileURLToPath(new URL(".", import.meta.url)),
    resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  const models = "/src/features/route-checkout/models/";
  ({ addCourseToDraft } = await server.ssrLoadModule(models + "addCourseToDraft.ts"));
  ({ isRouteCheckoutDraft } = await server.ssrLoadModule(models + "routeCheckoutDraft.ts"));
  editor = await server.ssrLoadModule(models + "routeResultEditorState.ts");
});

after(async () => { await server?.close(); });

const point = { lat: 37.8, lng: 128.9 };
function item(id, contentId = id) {
  return {
    id, savedAt: 123, thumbnailUrl: "",
    place: {
      id, contentId, title: id, address: "테스트 주소", ...point, contentTypeId: "12", areaCode: "32",
      signguCode: "1", touristTrendName: id, topRank: null, contentTypeLabel: "관광지",
      categoryName: "자연관광", icon: "위치", images: [],
    },
  };
}

function draft(overrides = {}) {
  return {
    id: "draft-id", ownerUserId: "owner", context: { mode: "new" }, savedPlaces: [item("a"), item("b")],
    initialStep: "cart", initialRoutePlan: null, editor: null, updatedAt: 100,
    form: {
      step: "result", travelStartDate: "2099-12-29", tripDays: 1, dailyStartTime: "09:00",
      scheduleEndTime: "18:00", tempo: "balanced", startLocationSelection: { location: point, source: "map" },
    },
    createAttempt: { requestId: "retry", inputKey: "original" },
    ...overrides,
  };
}

function plan(...ids) {
  return [{
    day: 1, date: "2099-12-29", startsFromCurrentLocation: true, startLocation: { lat: 37.81, lng: 128.91 },
    items: ids.map(id => ({
      id: "visit-" + id, place: item(id).place, recommendedStayMinutes: 90, stayMinutes: 60,
      startMinutes: 0, endMinutes: 0, travelMinutesFromPrevious: 0, isOverSchedule: false,
    })),
  }];
}

const ids = places => places.map(entry => entry.place.id);
const visitIds = days => days.map(day => ids(day.items));

test("장소가 모두 겹치면 저장 재시도 ID와 기존 초안을 그대로 사용한다", () => {
  const original = draft();
  assert.equal(addCourseToDraft(original, []), original);
  assert.equal(addCourseToDraft(original, [item("alias", "a"), item("b")]), original);
  const merged = addCourseToDraft(original, [item("c"), item("alias", "a"), item("d"), item("c")]);
  assert.deepEqual(ids(merged.savedPlaces), ["a", "b", "c", "d"]);
  assert.equal(merged.form, original.form);
  assert.equal(merged.editor, null);
  assert.equal(merged.createAttempt, null);
  assert.equal(addCourseToDraft(merged, [item("d")]), merged);
  assert.equal(isRouteCheckoutDraft(merged), true);
});

test("수동 순서와 체류시간을 보존하고 편집 취소와 실행 취소에서도 추가한 코스가 남는다", () => {
  const applied = editor.createRouteEditorState(plan("b", "a", "manual")).applied;
  const previous = editor.createRouteEditorState(plan("a", "b", "c")).applied;
  const editing = { ...applied, stayOverrides: { b: 75 }, routePlanOverride: plan("b", "manual") };
  const original = draft({ editor: { previous, applied, draft: editing } });
  const copy = structuredClone(original);
  const merged = addCourseToDraft(original, [item("c"), item("manual"), item("a"), item("d")]);
  assert.deepEqual(original, copy);
  assert.deepEqual(ids(merged.savedPlaces), ["a", "b", "c", "d"]);
  assert.equal(isRouteCheckoutDraft(merged), true);
  const day = merged.editor.draft.routePlanOverride[0];
  assert.deepEqual(day.startLocation, editing.routePlanOverride[0].startLocation);
  assert.deepEqual(ids(day.items), ["b", "manual", "c", "d"]);
  assert.equal(day.items[0].id, "visit-b");
  assert.equal(day.items[0].stayMinutes, 75);
  assert.equal(day.items[1].stayMinutes, 60);
  assert.ok(day.items[2].startMinutes >= day.items[1].endMinutes);
  const cancelled = editor.routeEditorReducer(merged.editor, { type: "cancel-draft" });
  assert.deepEqual(visitIds(cancelled.draft.routePlanOverride), [["b", "a", "manual", "c", "d"]]);
  const undone = editor.routeEditorReducer(merged.editor, { type: "undo-apply" });
  assert.deepEqual(visitIds(undone.draft.routePlanOverride), [["a", "b", "c", "d"]]);
});

test("공유 복사 일정의 출발지와 방문 ID를 보존하고 늘어난 마지막 날에 코스를 붙인다", () => {
  const original = draft({
    context: { mode: "shared-copy", sourceRouteId: "shared-id" },
    initialRoutePlan: plan("a", "b"), initialStep: "schedule",
    form: { ...draft().form, step: "schedule", tripDays: 2, tempo: null },
  });
  const merged = addCourseToDraft(original, [item("c"), item("d")]);
  assert.equal(isRouteCheckoutDraft(merged), true);
  assert.deepEqual(merged.context, original.context);
  assert.deepEqual(visitIds(merged.initialRoutePlan), [["a", "b"], ["c", "d"]]);
  assert.equal(merged.initialRoutePlan[0].items[0].id, "visit-a");
  assert.equal(merged.initialRoutePlan[1].date, "2099-12-30");
  assert.equal(merged.editor, null);
});

test("DAY 추가 초안의 자동 배치에서 삭제한 장소와 직접 삽입한 장소를 중복으로 담지 않는다", () => {
  const location = { ...point, title: "위치", subtitle: "주소" };
  const snapshot = {
    stayOverrides: { a: 70 }, removedPlaceIds: ["b"], routePlanOverride: null,
    manualInsertions: [{ place: item("manual").place, request: { day: 1, insertIndex: 0, from: location, to: location } }],
  };
  const original = draft({
    context: { mode: "append", target: { routeId: "mine", routeTitle: "테스트", nextDayIndex: 2, suggestedStartDate: null } },
    editor: { applied: snapshot, draft: snapshot },
  });
  const merged = addCourseToDraft(original, [item("c"), item("b"), item("manual")]);
  assert.equal(isRouteCheckoutDraft(merged), true);
  assert.equal(merged.context, original.context);
  assert.deepEqual(ids(merged.savedPlaces), ["a", "b", "c"]);
  const [day] = editor.resolveRouteEditorSnapshot(merged.editor.draft, {
    ...merged.form, savedPlaces: merged.savedPlaces, isScheduleValid: true, currentLocation: point,
    dailyStartMinutes: 540, dailyEndMinutes: 1080,
  });
  assert.equal(day.items[0].place.id, "manual");
  assert.deepEqual(ids(day.items).sort(), ["a", "c", "manual"]);
  assert.equal(day.items.find(entry => entry.place.id === "a").stayMinutes, 70);
});
