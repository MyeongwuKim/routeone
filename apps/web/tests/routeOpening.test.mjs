import assert from "node:assert/strict";
import { test } from "node:test";
import { routeOpening } from "../src/features/route-checkout/utils/routeOpening.ts";

const monday = "2026-11-30";
const place = { operatingHours: "매일 9:00 ~ 18:00" };

test("방문 전체가 영업 구간 안에 있어야 한다", () => {
  assert.equal(routeOpening(place, monday, 540, 1080), "open");
  assert.equal(routeOpening(place, monday, 539, 600), "closed");
  assert.equal(routeOpening(place, monday, 900, 1081), "closed");
  for (const operatingHours of ["24시간 영업", "00:00-24:00"]) {
    assert.equal(routeOpening({ operatingHours, restDate: "연중무휴" }, monday, 0, 1440), "open");
  }
});

test("명시한 휴무일은 영업시간보다 우선하며 다른 요일의 영업은 별도로 판단한다", () => {
  for (const restDate of ["매주 월요일 휴무", "월, 화", "월요일·수요일 정기휴관", monday]) {
    assert.equal(routeOpening({ restDate }, monday, 600, 660), "closed");
    assert.equal(routeOpening({ ...place, restDate }, monday, 600, 660), "closed");
    assert.equal(routeOpening({ ...place, restDate }, "2026-12-03", 600, 660), "open");
  }
  assert.equal(routeOpening({ restDate: "연중무휴" }, monday, 600, 660), "unknown");
});

test("휴게시간에 맞닿는 방문은 허용하고 일부라도 겹치면 닫힘으로 판단한다", () => {
  for (const operatingHours of [
    "영업시간 09:00~18:00 (브레이크 타임 12:00~13:00)",
    "09:00-18:00 휴게시간: 12:00 - 13:00",
    "09:00~18:00 / Break Time 12:00~13:00",
  ]) {
    const shop = { operatingHours };
    assert.equal(routeOpening(shop, monday, 600, 720), "open");
    assert.equal(routeOpening(shop, monday, 780, 800), "open");
    assert.equal(routeOpening(shop, monday, 600, 721), "closed");
    assert.equal(routeOpening(shop, monday, 779, 800), "closed");
    assert.equal(routeOpening(shop, monday, 600, 800), "closed");
  }
});

test("비어 있거나 조건과 해석이 불분명한 원문은 추측하지 않는다", () => {
  for (const operatingHours of [
    undefined, 42, "", "09:00~18:00 (휴게시간 12:00~13:00", "문의", "동절기 09:00~18:00", "22:00~02:00",
    "09:60~18:00", "09:00~24:01", "09:00~12:00 13:00~18:00",
    "09:00~18:00 휴게시간 변동", "09:00~18:00 (휴게시간 18:00~19:00)",
  ]) {
    assert.equal(routeOpening({ operatingHours }, monday, 600, 660), "unknown");
  }
  for (const restDate of ["첫째 월요일", "월요일(공휴일 제외)", "명절 휴무", "비정기"]) {
    assert.equal(routeOpening({ ...place, restDate }, monday, 600, 660), "unknown");
  }
});

test("잘못된 날짜나 당일 범위를 벗어난 방문은 판단하지 않는다", () => {
  assert.equal(routeOpening(place, "2026-02-29", 600, 660), "unknown");
  for (const [start, end] of [[-1, 600], [600, 600], [660, 600], [600, 1441], [NaN, 660]]) {
    assert.equal(routeOpening(place, monday, start, end), "unknown");
  }
});
