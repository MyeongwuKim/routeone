import assert from "node:assert/strict";
import { test } from "node:test";
import { getPhotoDragPosition, moveTravelCardPhoto } from "../src/features/my-route/utils/travelCardPhotoOrder.ts";

test("가로 이동이 칸 간격의 절반에 도달하면 양방향으로 목적지가 바뀐다", () => {
  for (const direction of [-1, 1]) {
    assert.equal(getPhotoDragPosition(1, 4, 80, direction * 39).to, 1);
    assert.equal(getPhotoDragPosition(1, 4, 80, direction * 40).to, 1 + direction);
  }
});

test("첫 칸 이전이나 사진 추가 버튼으로 드래그해도 사진 칸 안에서 멈춘다", () => {
  assert.deepEqual(getPhotoDragPosition(1, 3, 75, -220), { from: 1, to: 0, offset: -75, stride: 75 });
  assert.deepEqual(getPhotoDragPosition(0, 3, 75, 320), { from: 0, to: 2, offset: 150, stride: 75 });
});

test("여러 칸을 건너면 나머지 순서와 사진별 구도를 보존하고 원본 배열은 변경하지 않는다", () => {
  const photos = Object.freeze(["a", "b", "c", "d"].map((id, i) => ({ id, zoom: i + 1, focal: { x: i / 4, y: 0.5 } })));
  const moved = moveTravelCardPhoto(photos, "a", 3);
  assert.deepEqual(moved.map(photo => photo.id), ["b", "c", "d", "a"]);
  assert.equal(moved[3], photos[0]);
  assert.deepEqual(moveTravelCardPhoto(moved, "a", 0), photos);
});

test("삭제된 사진, 제자리, 범위 밖 이동은 무시한다", () => {
  const photos = [{ id: "a" }, { id: "b" }];
  for (const [id, to] of [["c", 0], ["a", 0], ["a", -1], ["b", 2]]) {
    assert.equal(moveTravelCardPhoto(photos, id, to), photos);
  }
});
