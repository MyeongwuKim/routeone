import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

let server, drawTravelVideo, mapPoints, travelVideoPlaybackDuration, mapDuration;
before(async () => {
  server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL("..", import.meta.url)),
    envDir: fileURLToPath(new URL(".", import.meta.url)),
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  ({ mapPoints } = await server.ssrLoadModule("/src/features/my-route/services/video/atlas.ts"));
  ({ mapDuration } = await server.ssrLoadModule("/src/features/my-route/services/video/mapTiming.ts"));
  ({ drawTravelVideo, travelVideoPlaybackDuration } = await server.ssrLoadModule(
    "/src/features/my-route/services/travelVideoRenderer.ts",
  ));
});
after(async () => {
  await server?.close();
});

const styles = ["replay", "magazine", "cinematic", "diary"];
const first = {
  id: "a",
  title: "첫 방문지",
  region: "춘천",
  date: "2026-02-01",
  lat: 37.86,
  lng: 127.72,
  routeId: "r",
  stayMinutes: 15,
};
const second = {
  ...first,
  id: "b",
  title: "둘째 방문지",
  date: "2026-02-02",
  region: "강릉",
  lat: 37.75,
  lng: 128.9,
  stayMinutes: 138,
};

function photo(stop) {
  return {
    id: "photo-" + stop.id,
    stopId: stop.id,
    label: stop.title,
    date: stop.date,
    region: stop.region,
    src: "",
  };
}

function draft(style, changes = {}) {
  return {
    style,
    title: "겨울 여행",
    subtitle: "2026-02-01 – 2026-02-02",
    caption: "",
    photos: [photo(first), photo(second)],
    candidates: [],
    stops: [first, second],
    tripCount: 1,
    scope: "trip",
    english: false,
    showMap: true,
    showPlaces: true,
    showStats: true,
    ...changes,
  };
}

/** 각 프레임의 문구, 실제 지정한 글꼴과 이미지 ID를 기록하고 좌표와 상태 복원을 확인한다. */
function render(d, seconds, duration = 25, loaded = d.photos) {
  const positions = new Map();
  const texts = [],
    fonts = [],
    ids = [],
    stack = [];
  const images = new Map(loaded.map(({ id }) => [id, { id, width: 800, height: 600 }]));
  const check = (...args) => {
    for (const n of args) assert.ok(Number.isFinite(n));
  };
  const gradient = () => ({
    addColorStop(offset) {
      check(offset);
    },
  });
  const canvas = duration === 15 ? { width: 360, height: 640 } : { width: 1080, height: 1920 };
  const ctx = {
    canvas,
    globalAlpha: 1,
    setLineDash(pattern) { check(...pattern); },
    save() {
      stack.push(this.globalAlpha);
    },
    restore() {
      this.globalAlpha = stack.pop();
    },
    setTransform(x, a, b, y) {
      assert.equal(x, canvas.width / 540);
      assert.equal(y, canvas.height / 960);
    },
    measureText(s) {
      return { width: Array.from(s).length * parseFloat(this.font.match(/[\d.]+px/)[0]) * 0.75 };
    },
    fillText(s, x, y, width) {
      check(x, y, width);
      assert.doesNotMatch(s, /\n/);
      assert.ok(this.measureText(s).width <= width, s);
      positions.set(s, [x, y]);
      texts.push(s);
      fonts.push(this.font);
    },
    drawImage(image, ...args) {
      check(...args);
      ids.push(image.id);
    },
    createLinearGradient: gradient,
    createRadialGradient: gradient,
    arc(x, y, r) {
      check(x, y, r);
      assert.ok(r >= 0);
    },
  };
  for (const name of "fillRect translate rotate clip beginPath lineTo moveTo closePath fill stroke scale rect roundRect".split(
    " ",
  ))
    ctx[name] = check;
  drawTravelVideo(ctx, d, images, seconds, duration);
  assert.equal(stack.length, 0);
  assert.equal(ctx.globalAlpha, 1);
  return { texts, fonts, ids, positions };
}

test("지도 핀 수에 맞춰 영상만 연장하고 좌표가 없거나 지도를 끄면 기본 길이를 쓴다", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(mapDuration), [0, 3, 5, 5.45, 5.9, 6.35, 6.8, 6.8]);
  const stops = Array.from({ length: 6 }, (_, i) => ({ ...first, id: String(i), title: "여행지 " + i }));
  const photos = stops.map(photo);
  for (const style of styles) {
    const d = draft(style, { scope: "year", stops, photos });
    assert.equal(travelVideoPlaybackDuration({ ...d, showMap: false }), 25);
    assert.equal(travelVideoPlaybackDuration({ ...d, stops: [{ ...first, lat: NaN }] }), 25);
    const duration = travelVideoPlaybackDuration(d);
    assert.equal(duration, { replay: 29, magazine: 26, cinematic: 28, diary: 28 }[style]);
    // 네 스타일에서 지도 첫 프레임을 찾고 0.96초 간격으로 모든 방문지와 마지막 전체 경로를 확인한다.
    const start = Array.from({ length: duration * 10 }, (_, i) => i / 10)
      .find(t => render(d, t, duration).texts.includes("여행의 발자취"));
    assert.ok(start > 0);
    for (const [i, stop] of stops.entries()) {
      assert.ok(render(d, start + 0.6 + i * (5.8 / 6), duration).texts.includes(stop.title), style);
    }
    assert.ok(render(d, start + 6.6, duration).texts.includes("여행의 발자취"));
  }
});

test("월·연 결산의 지도, 방문 장소, 통계는 네 스타일에서 서로 독립적으로 숨긴다", () => {
  for (const style of styles)
    for (const scope of ["year", "month"])
      for (const english of [false, true]) {
        for (let mask = 0; mask < 8; mask++) {
          const d = draft(style, {
            scope,
            english,
            subtitle: english ? "1 trip · 2 places" : "여행 1회 · 방문 2곳",
            showMap: !!(mask & 1),
            showPlaces: !!(mask & 2),
            showStats: !!(mask & 4),
          });
          for (const duration of [15, 25]) {
            const texts = Array.from(
              { length: 101 },
              (_, i) => render(d, (i * duration) / 100, duration).texts,
            ).flat();
            const scenario = JSON.stringify({ style, scope, english, mask, duration });
            assert.equal(texts.includes(english ? "On the map" : "여행의 발자취"), d.showMap, scenario);
            assert.equal(
              texts.some((s) => [first.title, second.title, first.region, second.region].includes(s)),
              d.showPlaces,
              scenario,
            );
            assert.equal(texts.includes(d.subtitle), d.showStats, scenario);
            assert.equal(
              texts.some((s) => /방문 2곳|2 stops/.test(s)),
              d.showStats,
              scenario,
            );
            if (!d.showStats)
              assert.ok(
                !texts.some((s) => /Longest stay|가장 오래|시간|\d+ h|번의 여행|곳의 방문지/.test(s)),
                scenario,
              );
          }
        }
      }
});

test("여행과 DAY의 날짜는 표지에 한 번만 쓰고 장면과 엔딩에 자동 부제를 덧붙이지 않는다", () => {
  for (const style of styles)
    for (const showStats of [true, false])
      for (const scope of ["trip", "day"]) {
        const d = draft(style, {
          scope,
          showStats,
          ...(scope === "day" ? { subtitle: first.date, stops: [first], photos: [photo(first)] } : {}),
        });
        const duration = travelVideoPlaybackDuration(d);
        const frames = Array.from({ length: duration * 4 + 1 }, (_, i) => render(d, i / 4, duration).texts);
        assert.equal(frames[4].filter((s) => /2026[.-]/.test(s)).length, 1, style);
        assert.ok(!frames.flat().includes(d.subtitle), style);
        assert.equal(frames.at(-1).filter((s) => s.startsWith("2026. 02")).length, showStats ? 0 : 1);
      }
});

test("시네마틱은 한글이 포함된 제목과 지명에 정자체를 쓰고 영문 제목에는 이탤릭을 유지한다", () => {
  for (const title of ["강원 DAY 1", "Winter"]) {
    const d = draft("cinematic", { title, showMap: false });
    const { texts, fonts } = render(d, 2.5);
    const font = fonts[texts.indexOf(title)];
    if (title === "Winter") assert.match(font, /italic/);
    else {
      assert.doesNotMatch(font, /italic/);
      assert.match(font, /Apple SD Gothic Neo/);
    }
    const chapter = render(d, 7);
    assert.doesNotMatch(chapter.fonts[chapter.texts.indexOf(first.region)], /italic/);
  }
});

test("같은 날 같은 장소의 재방문은 지도와 최장 체류 장면에서 방문 ID가 일치하는 사진만 쓴다", () => {
  const revisit = { ...first, id: "b", stayMinutes: 138 };
  const a = photo(first),
    b = photo(revisit),
    local = { ...a, id: "local", stopId: undefined };
  for (const photos of [[a], [b], [a, b], [b, a], [local], []]) {
    const d = draft("magazine", { stops: [first, revisit], photos, subtitle: first.date });
    const duration = travelVideoPlaybackDuration(d);
    // 매거진은 표지와 통계 다음에, 사진 없는 기록은 표지 다음에 지도를 보여 준다.
    const start = photos.length ? (photos.length === 1 ? 10 : 12) * (6.45 / 25) : 8 * (2 / 9.4);
    assert.deepEqual(render(d, start + 1, duration).ids, photos.includes(a) ? [a.id] : []);
    for (const t of [start + 3, start + 5.5]) {
      assert.deepEqual(render(d, t, duration).ids, photos.includes(b) ? [b.id] : []);
      assert.deepEqual(render(d, t, duration, [a]).ids, []);
    }
  }
});

test("사진과 좌표가 없어도 긴 문구를 한 줄로 맞추고 선택한 사진만 최대 여덟 장 그린다", () => {
  for (const style of styles)
    for (const duration of [15, 25])
      for (const n of [0, 1, 4, 8]) {
        const photos = Array.from({ length: n }, (_, i) => ({ ...photo(first), id: String(i) }));
        const d = draft(style, {
          title: "여행\n제목",
          caption: "긴 기록 ".repeat(50),
          photos,
          candidates: [photo(second)],
          stops: [{ ...first, lat: NaN }],
        });
        const frames = Array.from({ length: 101 }, (_, i) =>
          render(d, (i * duration) / 100, duration, [...photos, ...d.candidates]),
        );
        const texts = frames.flatMap((f) => f.texts);
        assert.ok(texts.includes("여행 제목"));
        assert.ok(texts.some((s) => s.endsWith("…")));
        assert.ok(!texts.includes("여행의 발자취"));
        assert.deepEqual(new Set(frames.flatMap((f) => f.ids)), new Set(photos.map((p) => p.id)));
      }
});

test("매거진 엔딩 카드로 전환할 때 한 줄 기록을 동시에 두 번 표시하지 않는다", () => {
  const d = draft("magazine", { caption: "다시 가고 싶은 곳" });
  for (let frame = 18 * 24; frame <= 25 * 24; frame++) {
    const { texts } = render(d, frame / 24);
    assert.ok(texts.filter((s) => s === d.caption).length <= 1);
  }
  assert.ok(render(d, 25).texts.includes(d.caption));
});

test("가까운 방문지를 확대하는 중에도 첫 번호가 지도 안에 남는다", () => {
  const stops = [
    { ...first, lat: 37.7796, lng: 128.8785 },
    { ...second, lat: 37.8056, lng: 128.9098 },
  ];
  const d = draft("magazine", { stops, photos: stops.map(photo), scope: "year" });
  const duration = travelVideoPlaybackDuration(d);
  const start = Array.from({ length: duration * 10 }, (_, i) => i / 10)
    .find(t => render(d, t, duration).texts.includes("여행의 발자취"));
  for (let i = 0; i < 18; i++) {
    const [x, y] = render(d, start + i / 30, duration).positions.get("1");
    assert.ok(x > 0 && x < 540 && y > 212 && y < 725);
  }
});

test("강릉 근거리 동선은 시군 지도에서 확대하고 단일 핀과 타 지역은 구분한다", () => {
  const a = { ...second, lat: 37.7796, lng: 128.8785 };
  const b = { ...second, lat: 37.8056, lng: 128.9098 };
  const local = mapPoints([a, b]);
  assert.ok(local.regional && local.closeUp);
  assert.deepEqual(local.points[0], mapPoints([a]).points[0]);
  assert.equal(mapPoints([a]).closeUp, false);
  assert.equal(mapPoints([first, second]).closeUp, false);
  assert.equal(mapPoints([{ ...a, region: "서울", lng: 126.98 }]).regional, false);
  assert.equal(mapPoints([]).regional, false);
});

test("사진 없는 영상도 한영 네 스타일에서 지도, 장소, 체류 시간과 한 줄 기록을 그린다", () => {
  for (const style of styles) for (const english of [false, true]) {
    const d = draft(style, { english, photos: [], caption: "Next time" });
    const frames = Array.from({ length: 81 }, (_, i) => render(d, i / 10, 8));
    const texts = frames.flatMap(frame => frame.texts);
    assert.ok(texts.includes(english ? "On the map" : "여행의 발자취"));
    assert.ok(texts.includes(first.title) && texts.includes(second.title));
    const stay = english ? "2 h 33 min" : "체류 2시간 33분";
    assert.ok(texts.some(s => s.includes(stay)));
    assert.ok(texts.includes("Next time"));
    assert.deepEqual(frames.flatMap(frame => frame.ids), []);
  }
});

test("Cinematic 분할 화면은 사진별 하단에 장소명을 두고 같은 지역을 두 번 쓰지 않는다", () => {
  const photos = Array.from({ length: 6 }, (_, i) => ({
    ...photo(first), id: String(i), label: "장소 " + i,
  }));
  const d = draft("cinematic", { photos, scope: "year", showMap: false });
  const frame = render(d, 11.4);
  assert.deepEqual(frame.ids, ["1", "2"]);
  assert.ok(frame.positions.get("장소 1")[1] < 476);
  assert.ok(frame.positions.get("장소 2")[1] > 484);
  assert.ok(!frame.texts.includes(first.region));
});

test("Replay는 지도 없이도 사진 8장에 각각 1.4초 이상을 배정하고 최장 체류 사진을 연결한다", () => {
  const photos = Array.from({ length: 8 }, (_, i) => ({
    ...photo(i === 7 ? second : first), id: String(i), label: "사진 " + i,
  }));
  const d = draft("replay", { photos, showMap: false });
  const duration = travelVideoPlaybackDuration(d);
  assert.equal(duration, 21);
  const frames = Array.from({ length: duration * 30 }, (_, i) => render(d, i / 30, duration));
  const highlight = frames.find(frame => frame.texts.includes("2시간 18분"));
  assert.deepEqual(highlight.ids, ["7"]);
  for (const shot of photos) {
    const begin = frames.findIndex(frame => frame.texts.includes(shot.label));
    assert.ok(begin >= 0);
    assert.ok(frames[begin + 40].texts.includes(shot.label));
  }
});

test("사진이 없는 Magazine도 여섯 방문지와 연속된 쪽수를 표시한다", () => {
  const stops = Array.from({ length: 6 }, (_, i) => ({ ...first, id: String(i), title: "여행지 " + i }));
  const d = draft("magazine", { photos: [], stops });
  const duration = travelVideoPlaybackDuration(d);
  const frames = Array.from({ length: duration * 30 }, (_, i) => render(d, i / 30, duration));
  const list = frames.find(frame => frame.texts.includes("방문한 곳") && !frame.texts.includes("여행의 발자취") && frame.texts.includes("여행지 5"));
  assert.ok(stops.every(stop => list.texts.includes(stop.title)));
  assert.ok(list.texts.includes("Masil"));
  assert.ok(frames.at(-1).texts.includes("04"));
});
