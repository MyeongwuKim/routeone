import assert from "node:assert/strict";
import { test } from "node:test";
import { courseSwipeAxis, courseSwipeStep } from "../src/features/home/recommendations/homeCourseSwipe.ts";

test("초반 세로 흔들림 뒤 좌우로 밀면 한 장만 넘긴다", () => {
  for (const direction of [-1, 1]) {
    const start = courseSwipeAxis("pending", 4, -30);
    const axis = courseSwipeAxis(start, direction * 100, -50);
    assert.equal(axis, "horizontal");
    assert.equal(courseSwipeStep(axis, direction * 120, -50, 320), -direction);
  }
});

test("세로 스크롤이 확실해진 뒤에는 옆으로 움직여도 넘기지 않는다", () => {
  const scroll = courseSwipeAxis("pending", 3, -55);
  const axis = courseSwipeAxis(scroll, -120, -72);
  assert.equal(axis, "vertical");
  assert.equal(courseSwipeStep(axis, -120, -72, 350), 0);
  assert.equal(courseSwipeStep("horizontal", 35, 40, 150), 0);
});

test("탭과 작은 흔들림을 제외하고 짧은 플릭과 느린 스와이프를 인식한다", () => {
  assert.equal(courseSwipeStep("pending", 0, 0, 100), 0);
  assert.equal(courseSwipeStep("horizontal", 12, 4, 100), 0);
  assert.equal(courseSwipeStep("horizontal", 18, 4, 120), -1);
  assert.equal(courseSwipeStep("horizontal", 18, 4, 320), 0);
  assert.equal(courseSwipeStep("horizontal", -28, -8, 320), 1);
});
