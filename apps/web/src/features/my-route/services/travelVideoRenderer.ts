import type { TravelVideoDraft } from "../models/travelVideo";
import { atlas, mapPoints } from "./video/atlas";
import { chapter, credits, opening } from "./video/cinematic";
import { album, cover, filmFrame, grain, leak } from "./video/diary";
import { Frame, clamp, ease } from "./video/frame";
import { ending, highlight, intro, numbers } from "./video/magazine";

type Scene = { weight: number; draw: (progress: number) => void; reveal?: boolean };

/** 시안의 초 단위를 비중으로 사용한다. 숨긴 장면과 좌표가 없는 지도는 시간 배분에서 제외한다. */
function storyboard(f: Frame) {
  const { d, shots } = f;
  const scenes: Scene[] = [];
  const add = (weight: number, draw: Scene["draw"]) => scenes.push({ weight, draw });
  const map = d.showMap ? mapPoints(d.stops) : null;
  if (d.style === "magazine") {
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

/**
 * 여행 기록의 미리보기와 MP4에 같은 프레임을 그린다. 이전 프레임에 의존하지 않으므로
 * 15초와 25초 모두 임의 시점에서 재생하거나 탐색할 수 있다.
 */
export function drawTravelVideo(
  ctx: CanvasRenderingContext2D,
  draft: TravelVideoDraft,
  images: ReadonlyMap<string, HTMLImageElement>,
  seconds: number,
  duration: number,
): void {
  const f = new Frame(ctx, draft, images);
  const scenes = storyboard(f);
  const total = scenes.reduce((sum, s) => sum + s.weight, 0);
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
    if (diary && previous && k < 1 && index !== scenes.length - 1) {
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
      if (previous && k < 1) f.layer(() => previous.draw(1), 1 - k);
    }
    if (diary) {
      grain(f, progressTime * 25);
      if (previous) leak(f, elapsed / 0.72);
    }
  });
}
