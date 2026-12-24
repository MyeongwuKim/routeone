import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

let server;
let buildRoutePlan;
let recalculateRoutePlanDays;
let buildCreateRouteInput;

const origin = { lat: 37.76, lng: 128.89 };

before(async () => {
  server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL("..", import.meta.url)),
    envDir: fileURLToPath(new URL(".", import.meta.url)),
    resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  ({ buildRoutePlan, recalculateRoutePlanDays } = await server.ssrLoadModule(
    "/src/features/route-checkout/utils/routePlanBuilder.ts"
  ));
  ({ buildCreateRouteInput } = await server.ssrLoadModule("/src/api/routeCheckoutApi.ts"));
});

after(async () => { await server?.close(); });

function nearbyPlaces(count) {
  return Array.from({ length: count }, (_, index) => ({
    id: `place-${index}`,
    savedAt: index,
    thumbnailUrl: "",
    place: {
      id: `place-${index}`,
      contentId: `place-${index}`,
      contentTypeId: "12",
      contentTypeLabel: "관광지",
      categoryName: "자연관광",
      title: `테스트 장소 ${index}`,
      address: "테스트 주소",
      images: [],
      icon: "📍",
      lat: origin.lat,
      lng: origin.lng + index * 0.001,
    },
  }));
}

function plan(savedPlaces, overrides = {}) {
  return buildRoutePlan({
    savedPlaces,
    travelStartDate: "2026-11-30",
    tripDays: 2,
    dailyStartMinutes: 540,
    dailyEndMinutes: 1080,
    tempo: "balanced",
    stayOverrides: {},
    currentLocation: origin,
    ...overrides,
  });
}

function assertPlacesPreserved(routePlan, savedPlaces) {
  assert.deepEqual(
    routePlan.flatMap((day) => day.items.map((item) => item.id)).sort(),
    savedPlaces.map((item) => item.place.id).sort()
  );
}

test("하루에 모두 들어가도 선택한 2일에 장소를 나누고 저장 일수를 유지한다", () => {
  const places = nearbyPlaces(4);
  const routePlan = plan(places);
  assert.deepEqual(routePlan.map((day) => day.items.length), [2, 2]);
  assert.deepEqual(routePlan.map((day) => day.date), ["2026-11-30", "2026-12-01"]);
  assertPlacesPreserved(routePlan, places);
  const input = buildCreateRouteInput({
    routePlan,
    tripDays: 2,
    travelStartDate: "2026-11-30",
    dailyStartMinutes: 540,
    scheduleEndMinutes: 1080,
    startLocation: origin,
  });
  assert.equal(input.tripDays, 2);
  assert.deepEqual(input.stops.map((stop) => stop.dayIndex), [1, 1, 2, 2]);
});

test("템포별로 충분한 장소를 선택 일수에 고르게 배치하고 원본을 변경하지 않는다", () => {
  for (const tempo of ["relaxed", "balanced", "packed"]) {
    for (const [count, tripDays] of [[2, 2], [6, 3], [8, 2]]) {
      const places = nearbyPlaces(count);
      const original = structuredClone(places);
      const routePlan = plan(places, { tempo, tripDays });
      assert.deepEqual(routePlan.map((day) => day.items.length), Array(tripDays).fill(count / tripDays));
      assertPlacesPreserved(routePlan, places);
      assert.deepEqual(places, original);
      for (const day of routePlan) {
        assert.deepEqual(day.startLocation, origin);
        assert.ok(day.items.every((item) => !item.isOverSchedule));
      }
    }
  }
});

test("장소보다 일수가 많으면 앞 날짜부터 중복 없이 한 곳씩 배치한다", () => {
  const places = nearbyPlaces(2);
  const routePlan = plan(places, { tripDays: 5 });
  assert.deepEqual(routePlan.map((day) => day.items.length), [1, 1, 0, 0, 0]);
  assertPlacesPreserved(routePlan, places);
  assert.deepEqual(plan([], { tripDays: 3 }).map((day) => day.items), [[], [], []]);
});

test("담은 순서가 섞여도 가까운 장소끼리 같은 DAY에 묶고 출발지 없는 첫 이동을 만들지 않는다", () => {
  const places = nearbyPlaces(4);
  for (const index of [1, 3]) {
    places[index].place.lat = 37.87 + index * 0.001;
    places[index].place.lng = 127.73 + index * 0.001;
  }
  const routePlan = plan(places, { currentLocation: null });
  assertPlacesPreserved(routePlan, places);
  const groups = routePlan.map((day) => day.items.map((item) => item.id).sort());
  assert.deepEqual(groups.sort((left, right) => left[0].localeCompare(right[0])), [
    ["place-0", "place-2"],
    ["place-1", "place-3"],
  ]);
  assert.ok(routePlan.every((day) => day.items[0].travelMinutesFromPrevious === 0));
});

test("일정이 부족해도 장소를 버리지 않고 초과 상태를 표시한다", () => {
  const places = nearbyPlaces(5);
  const routePlan = plan(places, { dailyEndMinutes: 600 });
  assertPlacesPreserved(routePlan, places);
  assert.ok(routePlan.every((day) => day.items.length > 0));
  assert.ok(routePlan.flatMap((day) => day.items).some((item) => item.isOverSchedule));
});

test("편집 재계산은 사용자가 정한 날짜별 순서·출발지·체류시간을 보존한다", () => {
  const routePlan = plan(nearbyPlaces(4));
  const edited = routePlan.map((day) => ({
    ...day,
    startLocation: { lat: origin.lat + day.day * 0.01, lng: origin.lng },
    items: [...day.items].reverse().map((item) => ({ ...item, stayMinutes: 45 })),
  }));
  const original = structuredClone(edited);
  const recalculated = recalculateRoutePlanDays({
    routePlan: edited,
    dailyStartMinutes: 600,
    dailyEndMinutes: 1080,
    tempo: "relaxed",
    stayOverrides: {},
    currentLocation: origin,
  });
  assert.deepEqual(recalculated.map((day) => day.items.map((item) => item.id)), edited.map((day) => day.items.map((item) => item.id)));
  assert.deepEqual(recalculated.map((day) => day.startLocation), edited.map((day) => day.startLocation));
  assert.ok(recalculated.flatMap((day) => day.items).every((item) => item.stayMinutes === 45));
  assert.deepEqual(edited, original);
});

function placesWithFood(tourists, restaurants) {
  const places = nearbyPlaces(tourists + restaurants);
  for (const { place } of places.slice(tourists)) {
    Object.assign(place, {
      contentTypeId: "39",
      contentTypeLabel: "음식점",
      categoryName: "한식",
    });
  }
  return places;
}

function foodStarts(day) {
  return day.items.filter((item) => item.place.contentTypeId === "39")
    .map((item) => item.startMinutes);
}

test("09~18시 관광지 3곳과 식당 2곳은 점심 후 관광지를 거쳐 마지막에 두 번째 식당을 방문한다", () => {
  const places = placesWithFood(3, 2);
  const [day] = plan(places, { tripDays: 1 });
  assertPlacesPreserved([day], places);
  assert.deepEqual(foodStarts(day), [744, 920]);
  let minutes = 540;
  for (const item of day.items) {
    assert.equal(item.startMinutes, minutes + 8);
    assert.equal(item.stayMinutes, item.place.contentTypeId === "39" ? 70 : 90);
    minutes = item.startMinutes + item.stayMinutes;
    assert.equal(item.endMinutes, minutes);
  }
});

test("시간이 충분하면 두 식당을 점심과 저녁에 나눈다", () => {
  const places = placesWithFood(5, 2);
  const [day] = plan(places, { tripDays: 1, dailyEndMinutes: 1200 });
  assertPlacesPreserved([day], places);
  const [lunch, dinner] = foodStarts(day);
  assert.ok(lunch >= 690 && lunch <= 800);
  assert.ok(dinner >= 1050 && dinner <= 1150);
  assert.ok(day.items.every((item) => !item.isOverSchedule));
});

test("짧은 체류로 관광지를 사이에 두어도 같은 점심에 두 번 배치하지 않는다", () => {
  const places = placesWithFood(2, 2);
  const [day] = plan(places, {
    tripDays: 1,
    dailyStartMinutes: 690,
    stayOverrides: Object.fromEntries(places.map(({ id }) => [id, 30])),
  });
  assert.deepEqual(foodStarts(day), [698, 812]);
  assert.ok(day.items.every((item) => item.stayMinutes === 30));
});

test("식당은 날짜별로 나누고 식당만 남아 연속 방문이 불가피해도 모두 유지한다", () => {
  for (const [tourists, restaurants] of [[3, 2], [6, 2], [0, 3], [0, 4]]) {
    const places = placesWithFood(tourists, restaurants);
    const days = plan(places);
    assertPlacesPreserved(days, places);
    assert.deepEqual(days.map((day) => foodStarts(day).length).sort(),
      [Math.floor(restaurants / 2), Math.ceil(restaurants / 2)]);
  }
});

test("장소가 많아도 식당 사이에 필요한 관광지를 남겨 둔다", () => {
  const places = placesWithFood(4, 5);
  const [day] = plan(places, { tripDays: 1, tempo: "packed", dailyEndMinutes: 1200 });
  assertPlacesPreserved([day], places);
  assert.deepEqual(day.items.map((item) => item.place.contentTypeId),
    ["39", "12", "39", "12", "39", "12", "39", "12", "39"]);
});

test("자동 배치는 저녁 중복을 피하고 수동 재계산은 연속 식당을 그대로 둔다", () => {
  const places = placesWithFood(2, 2);
  const options = {
    tripDays: 1,
    dailyStartMinutes: 1050,
    dailyEndMinutes: 1260,
    tempo: "balanced",
    currentLocation: origin,
    stayOverrides: Object.fromEntries(places.map(({ id }) => [id, 30])),
  };
  const [day] = plan(places, options);
  assert.deepEqual(foodStarts(day), [1058, 1172]);
  const items = [...day.items].sort((a, b) => b.place.contentTypeId.localeCompare(a.place.contentTypeId));
  const [edited] = recalculateRoutePlanDays({ ...options, routePlan: [{ ...day, items }] });
  assert.deepEqual(foodStarts(edited), [1058, 1096]);
  assert.deepEqual(edited.items.map((item) => item.id), items.map((item) => item.id));
});

// 좌표와 영업시간은 실제 업체 정보가 아닌 강원 여행 테스트용 값이다.
test("강릉 당일 여행에서 점심·오후 카페·저녁을 각 영업 구간 안에 배치한다", () => {
  const places = placesWithFood(4, 3);
  Object.assign(places[4].place, { title: "강릉 저녁 식당", operatingHours: "17:30~21:00" });
  Object.assign(places[5].place, { title: "초당 점심 식당", operatingHours: "11:30~14:00" });
  Object.assign(places[6].place, {
    title: "안목 커피",
    contentTypeLabel: "카페",
    categoryName: "카페",
    operatingHours: "14:00~18:00",
  });
  const [day] = plan(places, { tripDays: 1, dailyEndMinutes: 1200 });
  assertPlacesPreserved([day], places);
  const visits = day.items.filter((item) => item.place.contentTypeId === "39");
  assert.deepEqual(visits.map((item) => item.place.title), ["초당 점심 식당", "안목 커피", "강릉 저녁 식당"]);
  const [lunch, cafe, dinner] = visits;
  assert.ok(lunch.startMinutes >= 690 && lunch.startMinutes <= 800 && lunch.endMinutes <= 840);
  assert.ok(cafe.startMinutes >= 840 && cafe.startMinutes <= 1020 && cafe.endMinutes <= 1080);
  assert.equal(cafe.stayMinutes, 50);
  assert.ok(dinner.startMinutes >= 1050 && dinner.startMinutes <= 1150 && dinner.endMinutes <= 1200);
});

test("강릉·속초 1박 2일은 월요일 휴관을 피해 도시별로 묶고 장거리 이동을 한 번만 계산한다", () => {
  const places = nearbyPlaces(4);
  for (const [index, { place }] of places.entries()) {
    if (index % 2 === 0) {
      Object.assign(place, { title: "강릉 전시관", restDate: "매주 월요일" });
    } else {
      Object.assign(place, { title: "속초 해변", lat: 38.2, lng: 128.6 + index * 0.001 });
    }
  }
  const days = plan(places);
  assertPlacesPreserved(days, places);
  assert.deepEqual(days.map((day) => day.items.map((item) => item.place.title)), [
    ["속초 해변", "속초 해변"],
    ["강릉 전시관", "강릉 전시관"],
  ]);
  const [longTrip, ...localTrips] = days.flatMap((day) => day.items.map((item) => item.travelMinutesFromPrevious));
  assert.ok(longTrip >= 90 && longTrip <= 100);
  assert.deepEqual(localTrips, [8, 8, 8]);
});

test("월요일에 두 곳이 휴관하면 첫날 한 곳만 방문하고 나머지는 화요일로 넘긴다", () => {
  const places = nearbyPlaces(3);
  places[0].place.restDate = "매주 월요일";
  places[1].place.restDate = "2026-11-30";
  places[2].place.operatingHours = "계절별 상이";
  const days = plan(places);
  assertPlacesPreserved(days, places);
  assert.deepEqual(days[0].items.map((item) => item.id), [places[2].place.id]);
  assert.equal(days[1].items.length, 2);
});

test("휴무를 피할 수 없어도 담은 장소를 유지하고 불명확한 영업시간은 순위에 반영하지 않는다", () => {
  const places = nearbyPlaces(3);
  const options = { tripDays: 1 };
  const order = () => plan(places, options)[0].items.map((item) => item.id);
  const before = order();
  places[0].place.operatingHours = "계절별 상이";
  assert.deepEqual(order(), before);
  places[1].place.restDate = "매주 월요일";
  assertPlacesPreserved(plan(places, options), places);
});
