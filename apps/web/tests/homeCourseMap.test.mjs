import assert from "node:assert/strict";
import { test } from "node:test";
import {
  approximatePoints, courseBounds, courseCoordinates, layoutCourse,
} from "../src/features/home/recommendations/homeCourseMapLayout.ts";

const east = { lat: 37.5, lng: 128.8 };
const west = { lat: 38, lng: 128.1 };

test("좌표 누락과 범위 오류를 건너뛰고 원래 번호와 경로 단절을 유지한다", () => {
  const coords = courseCoordinates([
    east, west, null, { lat: NaN, lng: 128 }, { lat: 128, lng: 37 },
    { lat: 37, lng: 181 }, east,
  ].map(place => ({ place })));
  assert.deepEqual(coords.map(stop => stop.number), [1, 2, 7]);
  assert.deepEqual(courseBounds(coords), { south: 37.5, north: 38, west: 128.1, east: 128.8 });
  const points = approximatePoints(coords, 320, 252);
  assert.ok(points[0].x > points[1].x && points[0].y > points[1].y);
  assert.deepEqual(points[0], points[2]);
  assert.deepEqual(layoutCourse(coords, points, 320, 252).path.match(/[ML]/g), ["M", "L", "M"]);
});

test("동일 지점 재방문과 밀집한 방문지의 버튼은 좁은 화면에서도 각각 선택할 수 있다", () => {
  const coords = courseCoordinates(Array.from({ length: 20 }, () => ({ place: east })));
  const points = approximatePoints(coords, 264, 252);
  points[1].x += 2;
  const { markers } = layoutCourse(coords, points, 264, 252);
  assert.equal(markers.length, 20);
  markers.forEach(({ button, x, y }, i) => {
    assert.deepEqual({ x, y }, points[i]);
    assert.ok(button.x >= 22 && button.x <= 242 && button.y >= 22 && button.y <= 198);
    for (const other of markers.slice(0, i)) {
      assert.ok(Math.abs(button.x - other.button.x) >= 44 || Math.abs(button.y - other.button.y) >= 44);
    }
  });
});

test("떨어진 지점은 지도에서 변환한 픽셀 위치 그대로 선택한다", () => {
  const coords = courseCoordinates([{ place: west }, { place: east }]);
  const points = [{ x: 48, y: 62 }, { x: 264, y: 147 }];
  assert.deepEqual(layoutCourse(coords, points, 320, 252).markers.map(m => m.button), points);
});
