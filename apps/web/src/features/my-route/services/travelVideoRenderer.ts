import type { TravelVideoDraft } from "../models/travelVideo";
import { atlas, mapPoints } from "./video/atlas";
import { chapter, credits, opening } from "./video/cinematic";
import { album, cover, filmFrame, grain, leak } from "./video/diary";
import { Frame, clamp, ease, cream, ink, film, stock, gold, serial } from "./video/frame";
import { ending, highlight, intro, numbers } from "./video/magazine";

import { replayCover, replayCount, replayPlace, replayShot } from "./video/replay";

type Scene = { weight: number; draw: (progress: number) => void; reveal?: boolean };

/** 사진이 없을 때는 빈 액자 대신 날짜와 방문 순서를 보여 준다. */
function journal(f: Frame, t: number, page: "cover" | "visits" | "end") {
  const { d } = f;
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
  const minutes = d.stops.reduce((total, stop) => total + (stop.stayMinutes ?? 0), 0);
  const stats = d.english
    ? [d.stops.length + (d.stops.length === 1 ? " stop" : " stops"), minutes && minutes + " min"]
    : ["방문 " + d.stops.length + "곳", minutes && "체류 " + minutes + "분"];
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
function storyboard(f: Frame) {
  const { d, shots } = f;
  const scenes: Scene[] = [];
  const add = (weight: number, draw: Scene["draw"]) => scenes.push({ weight, draw });
  const map = d.showMap ? mapPoints(d.stops) : null;
  if (d.style === "replay") {
    add(3.6, (t) => replayCover(f, t));
    if (d.showStats) add(3, (t) => replayCount(f, t));
    // 사진 사이에 지도와 방문 하이라이트를 끼워 넣어 긴 결산에서도 사진 순서를 유지한다.
    const split = Math.ceil(shots.length / 2);
    const weight = 9 / Math.max(3, shots.length);
    for (let i = 0; i < split; i++) add(weight, (t) => replayShot(f, t, i));
    if (map?.points.length) add(3.6, (t) => atlas(f, t, map));
    if (d.showPlaces && d.stops.length) add(3, (t) => replayPlace(f, t));
    for (let i = split; i < shots.length; i++) add(weight, (t) => replayShot(f, t, i));
    add(3.2, (t) => replayCover(f, t, true));
    return scenes;
  }
  if (!shots.length) {
    add(2, (t) => journal(f, t, "cover"));
    if (map?.points.length) add(3.3, (t) => atlas(f, t, map));
    if (d.showPlaces && d.stops.length) add(2.1, (t) => journal(f, t, "visits"));
    add(2, (t) => journal(f, t, "end"));
  } else if (d.style === "magazine") {
    add(3.35, (t) => intro(f, t));
    if (d.showStats) add(3.1, (t) => numbers(f, t));
    if (map?.points.length)
      scenes.push({
        weight: map.points.length === 1 ? 3 : 5.84,
        draw: (t) => atlas(f, t, map),
        reveal: true,
      });
    if (d.showPlaces && d.stops.length) add(3.65, (t) => highlight(f, t));
    add(9.06, (t) => ending(f, t));
  } else {
    const diary = d.style === "diary";
    add(diary ? 3.35 : 3.6, (t) => (diary ? cover(f, t) : opening(f, t)));
    if (map?.points.length) add(3.8, (t) => atlas(f, t, map));
    // 최대 네 장면에 선택 순서대로 한두 장씩 나눠 담는다.
    const count = Math.min(4, shots.length);
    for (let i = 0; i < count; i++) {
      const start = Math.floor((i * shots.length) / count);
      const end = Math.floor(((i + 1) * shots.length) / count);
      const extra = end - start === 2 ? shots[start + 1] : undefined;
      const draw = diary ? filmFrame : chapter;
      add(((diary ? 17 : 17.6) - (map?.points.length ? 3.8 : 0)) / count, (t) =>
        draw(f, t, i, shots[start], extra),
      );
    }
    add(diary ? 4.65 : 3.8, (t) => (diary ? album(f, t) : credits(f, t)));
  }
  return scenes;
}

// 캔버스별로 현재 편집본 한 건만 유지한다. 프레임마다 방문 기록과 지도 좌표를 다시 계산하지 않는다.
const timelines = new WeakMap<CanvasRenderingContext2D, { frame: Frame; scenes: Scene[]; total: number }>();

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
    const scenes = storyboard(frame);
    timeline = { frame, scenes, total: scenes.reduce((sum, s) => sum + s.weight, 0) };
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
  const transition = diary ? 0.47 : draft.style === "magazine" ? 0.42 : 0.72;
  const k = ease(elapsed / transition);
  f.layer(() => {
    ctx.setTransform(ctx.canvas.width / 540, 0, 0, ctx.canvas.height / 960, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.textBaseline = "alphabetic";
    if (draft.style === "replay" && previous && elapsed < 0.26) {
      // 대각선으로 다음 장면을 밀어 넣는다. 사진과 자막이 겹치지 않게 잘라 그린다.
      previous.draw(1);
      const edge = ease(elapsed / 0.26) * 720;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(edge, 0);
      ctx.lineTo(edge - 180, 960);
      ctx.lineTo(0, 960);
      ctx.clip();
      scene.draw(progress);
    } else if (diary && previous && k < 1 && index !== scenes.length - 1) {
      // 두 칸을 각각 잘라 필름 아래쪽의 여분 사진이 다음 장을 덮지 않게 한다.
      const slide = (s: Scene, y: number, t: number) =>
        f.layer(() => {
          ctx.translate(0, y);
          ctx.beginPath();
          ctx.rect(0, 0, 540, 960);
          ctx.clip();
          s.draw(t);
        });
      f.rect(0, 0, 540, 960, "#241b18");
      slide(previous, -960 * k, 1);
      slide(scene, 960 * (1 - k), progress);
    } else if (previous && scene.reveal && k < 1) {
      previous.draw(1);
      f.layer(() => {
        ctx.beginPath();
        ctx.arc(132, 528, 680 * k, 0, Math.PI * 2);
        ctx.clip();
        scene.draw(progress);
      });
    } else {
      scene.draw(progress);
      if (draft.style !== "replay" && previous && k < 1) f.layer(() => previous.draw(1), 1 - k);
    }
    if (diary) {
      grain(f, progressTime * 25);
      if (previous) leak(f, elapsed / 0.72);
    }
  });
}
