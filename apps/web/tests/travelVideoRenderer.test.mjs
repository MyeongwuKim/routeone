import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

let server, drawTravelVideo, mapPoints;
before(async () => {
  server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL("..", import.meta.url)),
    envDir: fileURLToPath(new URL(".", import.meta.url)),
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  ({ mapPoints } = await server.ssrLoadModule("/src/features/my-route/services/video/atlas.ts"));
  ({ drawTravelVideo } = await server.ssrLoadModule(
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
  return { texts, fonts, ids };
}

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
        const frames = Array.from({ length: 101 }, (_, i) => render(d, i / 4).texts);
        assert.equal(frames[12].filter((s) => /2026[.-]/.test(s)).length, 1, style);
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
    // 25초 기본 구성에서 지도는 6.45~12.29초, 체류 장소는 12.29~15.94초다.
    assert.deepEqual(render(d, 7.5).ids, photos.includes(a) ? [a.id] : []);
    for (const t of [10.9, 14]) {
      assert.deepEqual(render(d, t).ids, photos.includes(b) ? [b.id] : []);
      assert.deepEqual(render(d, t, 25, [a]).ids, []);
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
    assert.ok(texts.some(s => s.includes(english ? "153 min" : "체류 153분")));
    assert.ok(texts.includes("Next time"));
    assert.deepEqual(frames.flatMap(frame => frame.ids), []);
  }
});
