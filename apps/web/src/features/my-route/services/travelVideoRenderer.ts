import type { TravelVideoDraft } from "../models/travelVideo";
import { atlas, mapPoints } from "./video/atlas";
import { chapter, credits, opening } from "./video/cinematic";
import { album, cover, filmFrame, grain, leak } from "./video/diary";
import { Frame, clamp, ease, cream, ink, film, stock, gold, serial, stayTime } from "./video/frame";
import { ending, highlight, intro, numbers, textIssue } from "./video/magazine";
import { mapDuration, travelVideoDuration } from "./video/mapTiming";
import { replayCover, replayCount, replayPlace, replayShot } from "./video/replay";

type Scene = { weight: number; draw: (frame: Frame, progress: number) => void };

/** 사진이 없을 때는 빈 액자 대신 날짜와 방문 순서를 보여 준다. */
function journal(f: Frame, t: number, page: "cover" | "visits" | "end", pageNumber: number) {
  const { d } = f;
  const minutes = d.stops.reduce((total, stop) => total + (stop.stayMinutes ?? 0), 0);
  const stats = d.english
    ? [d.stops.length + (d.stops.length === 1 ? " stop" : " stops"), minutes && stayTime(minutes, true)]
    : ["방문 " + d.stops.length + "곳", minutes && "체류 " + stayTime(minutes, false)];
  if (d.style === "magazine") {
    textIssue(f, t, page, pageNumber, stats.filter(Boolean).join("   ·   "));
    return;
  }
  const diary = d.style === "diary";
  const dark = d.style === "cinematic";
  const fg = diary ? film : cream;
  const accent = diary ? ink : gold;
  f.rect(0, 0, 540, 960, diary ? stock : dark ? "#0a191b" : ink);
  if (page === "visits") {
    const count = Math.min(5, d.stops.length);
    for (let i = 0; i < count; i++) {
      const index = Math.round((i * (d.stops.length - 1)) / Math.max(1, count - 1));
      const y = 494 + (i - (count - 1) / 2) * 99;
      f.rise((t - i * 0.12) / 0.24, () => {
        f.text(serial(index), 46, y, 22, accent, 62, "mono", "left");
        f.text(d.stops[index].title, 116, y, 36, fg, 385, "700", "left");
      });
    }
    return;
  }
  const end = page === "end";
  f.rise(t / 0.28, () => f.text(end ? f.range : f.stamp, 270, 380, 26, accent, 452, "mono"));
  f.rise((t - 0.1) / 0.3, () =>
    f.text(end && d.caption.trim() ? d.caption : f.title, 270, 490, 52, fg, 452, dark ? "italic" : "700"),
  );
  f.rise((t - 0.2) / 0.3, () =>
    f.text(
      end ? (d.showStats ? stats.filter(Boolean).join("   ·   ") : "") : f.coverStats || f.range,
      270,
      574,
      24,
      accent,
    ),
  );
}

/** 시안의 초 단위를 비중으로 사용한다. 숨긴 장면과 좌표가 없는 지도는 시간 배분에서 제외한다. */
function storyboard(d: TravelVideoDraft) {
  const count = Math.min(8, d.photos.length);
  const scenes: Scene[] = [];
  const add = (weight: number, draw: Scene["draw"]) => scenes.push({ weight, draw });
  const map = d.showMap ? mapPoints(d.stops) : null;
  const replayPhotos: Scene[] = [];
  let mapScene: Scene | undefined;
  function addMap(weight: number) {
    if (!map?.points.length) return;
    mapScene = { weight, draw: (f, t) => atlas(f, t, map) };
    scenes.push(mapScene);
  }
  if (d.style === "replay") {
    add(3.6, (f, t) => replayCover(f, t));
    if (d.showStats) add(3, (f, t) => replayCount(f, t));
    // 사진 사이에 지도와 방문 하이라이트를 끼워 넣어 긴 결산에서도 사진 순서를 유지한다.
    const split = Math.ceil(count / 2);
    const weight = 9 / Math.max(3, count);
    function addShot(i: number) {
      const scene: Scene = { weight, draw: (f, t) => replayShot(f, t, i) };
      replayPhotos.push(scene);
      scenes.push(scene);
    }
    for (let i = 0; i < split; i++) addShot(i);
    addMap(3.6);
    if (d.showPlaces && d.stops.length) add(3, (f, t) => replayPlace(f, t));
    for (let i = split; i < count; i++) addShot(i);
    add(3.2, (f, t) => replayCover(f, t, true));
  } else if (!count) {
    add(2, (f, t) => journal(f, t, "cover", 1));
    addMap(3.3);
    const page = scenes.length + 1;
    if (d.showPlaces && d.stops.length) add(2.1, (f, t) => journal(f, t, "visits", page));
    add(2, (f, t) => journal(f, t, "end", scenes.length));
  } else if (d.style === "magazine") {
    add(3.35, (f, t) => intro(f, t));
    if (d.showStats) add(3.1, (f, t) => numbers(f, t));
    addMap(map?.points.length === 1 ? 3 : 5.84);
    const page = scenes.length + 1;
    if (d.showPlaces && d.stops.length) add(3.65, (f, t) => highlight(f, t, page));
    const last = scenes.length + 1;
    add(9.06, (f, t) => ending(f, t, last));
  } else {
    const diary = d.style === "diary";
    add(diary ? 3.35 : 3.6, (f, t) => (diary ? cover(f, t) : opening(f, t)));
    addMap(3.8);
    // 최대 네 장면에 선택 순서대로 한두 장씩 나눠 담는다.
    const groups = Math.min(4, count);
    for (let i = 0; i < groups; i++) {
      const start = Math.floor((i * count) / groups);
      const end = Math.floor(((i + 1) * count) / groups);
      const draw = diary ? filmFrame : chapter;
      add(((diary ? 17 : 17.6) - (map?.points.length ? 3.8 : 0)) / groups, (f, t) =>
        draw(f, t, i, f.shots[start], end - start === 2 ? f.shots[start + 1] : undefined),
      );
    }
    add(diary ? 4.65 : 3.8, (f, t) => (diary ? album(f, t) : credits(f, t)));
  }
  const base = travelVideoDuration(d.scope, count);
  const total = scenes.reduce((sum, s) => sum + s.weight, 0);
  // 기존 장면 길이를 기준으로 Replay 사진은 전환을 포함해 최소 1.4초를 확보한다.
  const unit = base / total;
  let exact = base;
  for (const scene of replayPhotos) {
    const extra = Math.max(0, 1.4 - scene.weight * unit);
    exact += extra;
    scene.weight += extra / unit;
  }
  if (mapScene && map) {
    const seconds = mapDuration(map.points.length);
    exact += seconds - mapScene.weight * unit;
    mapScene.weight = seconds / unit;
  }
  // 초 단위 올림으로 남은 시간은 마지막 카드에 준다.
  const duration = Math.max(base, Math.ceil(exact));
  scenes[scenes.length - 1].weight += (duration - exact) / unit;
  return { scenes, total: duration / unit, duration, mapScene };
}

/** 편집기, 음악 재생 구간, 파일 출력이 같은 장면 구성의 길이를 사용한다. */
export function travelVideoPlaybackDuration(draft: TravelVideoDraft) {
  return storyboard(draft).duration;
}

// 캔버스별로 현재 편집본 한 건만 유지한다. 프레임마다 방문 기록과 지도 좌표를 다시 계산하지 않는다.
const timelines = new WeakMap<
  CanvasRenderingContext2D,
  { frame: Frame; scenes: Scene[]; total: number; mapScene?: Scene }
>();

/**
 * 여행 기록의 미리보기와 MP4에 같은 프레임을 그린다. 이전 프레임에 의존하지 않으므로
 * 사진 수와 길이가 달라도 임의 시점에서 재생하거나 탐색할 수 있다.
 */
export function drawTravelVideo(
  ctx: CanvasRenderingContext2D,
  draft: TravelVideoDraft,
  images: ReadonlyMap<string, HTMLImageElement>,
  seconds: number,
  duration: number,
): void {
  let timeline = timelines.get(ctx);
  if (!timeline || timeline.frame.d !== draft || timeline.frame.images !== images) {
    const frame = new Frame(ctx, draft, images);
    timeline = { frame, ...storyboard(draft) };
    timelines.set(ctx, timeline);
  }
  const { frame: f, scenes, total } = timeline;
  const progressTime = duration > 0 ? clamp(seconds / duration) : 0;
  let elapsed = total * progressTime;
  let index = 0;
  while (index < scenes.length - 1 && elapsed >= scenes[index].weight) elapsed -= scenes[index++].weight;
  const scene = scenes[index],
    previous = scenes[index - 1];
  const progress = clamp(elapsed / scene.weight);
  const diary = draft.style === "diary";
  const transition = diary
    ? 0.47
    : draft.style === "magazine"
      ? 0.42
      : draft.style === "cinematic" && scene === timeline.mapScene
        ? 0.28
        : 0.72;
  const k = ease(elapsed / transition);
  f.layer(() => {
    ctx.setTransform(ctx.canvas.width / 540, 0, 0, ctx.canvas.height / 960, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.textBaseline = "alphabetic";
    if (draft.style === "replay" && previous && elapsed < 0.26) {
      // 대각선으로 다음 장면을 밀어 넣는다. 사진과 자막이 겹치지 않게 잘라 그린다.
      previous.draw(f, 1);
      const edge = ease(elapsed / 0.26) * 720;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(edge, 0);
      ctx.lineTo(edge - 180, 960);
      ctx.lineTo(0, 960);
      ctx.clip();
      scene.draw(f, progress);
    } else if (draft.style === "cinematic" && previous && k < 1) {
      // 지도·크레딧 전환은 암전으로 자막이 겹치지 않게 하고, 사진 사이에는 수평 이동과 교차 전환을 교대로 쓴다.
      if (scene === scenes.at(-1) || index === 1 || previous === timeline.mapScene) {
        f.rect(0, 0, 540, 960, "#071318");
        if (k < 0.5) f.layer(() => previous.draw(f, 1), 1 - 2 * k);
        else f.layer(() => scene.draw(f, progress), 2 * k - 1);
      } else if (index % 2) {
        previous.draw(f, 1);
        ctx.beginPath();
        ctx.rect(0, 0, 540 * k, 960);
        ctx.clip();
        scene.draw(f, progress);
      } else {
        scene.draw(f, progress);
        f.layer(() => previous.draw(f, 1), 1 - k);
      }
    } else if (diary && previous && k < 1 && index !== scenes.length - 1) {
      // 두 칸을 각각 잘라 필름 아래쪽의 여분 사진이 다음 장을 덮지 않게 한다.
      const slide = (s: Scene, y: number, t: number) =>
        f.layer(() => {
          ctx.translate(0, y);
          ctx.beginPath();
          ctx.rect(0, 0, 540, 960);
          ctx.clip();
          s.draw(f, t);
        });
      f.rect(0, 0, 540, 960, "#241b18");
      slide(previous, -960 * k, 1);
      slide(scene, 960 * (1 - k), progress);
    } else if (draft.style === "magazine" && previous && k < 1) {
      // 다음 장이 오른쪽에서 들어오며 접히는 가장자리에만 그림자를 남긴다.
      previous.draw(f, 1);
      const edge = 540 * (1 - k);
      const shadow = ctx.createLinearGradient(edge - 56, 0, edge, 0);
      shadow.addColorStop(0, "#00000000");
      shadow.addColorStop(1, "#00000050");
      f.rect(edge - 56, 0, 56, 960, shadow);
      f.layer(() => {
        ctx.translate(edge, 0);
        ctx.beginPath();
        ctx.rect(0, 0, 540, 960);
        ctx.clip();
        scene.draw(f, progress);
      });
    } else {
      scene.draw(f, progress);
      if (draft.style !== "replay" && previous && k < 1) f.layer(() => previous.draw(f, 1), 1 - k);
    }
    if (diary) {
      grain(f, progressTime * 25);
      if (previous) leak(f, elapsed / 0.72);
    }
  });
}
