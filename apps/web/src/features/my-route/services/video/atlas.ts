import { districts } from "./districts";
import { Frame, ease, mix, ink, cream, film, stock, red, white, shortDate, type Stop } from "./frame";

const projectX = (lng: number) => 45 + (lng - 127.09) * 197;
const projectY = (lat: number) => 276 + (38.62 - lat) * 245;

/** 강원 시안의 평면에 맞춘 근사 투영이다. 강원 안의 짧은 동선도 시군 경계와 같은 좌표계를 쓴다. */
export function mapPoints(stops: Stop[]) {
  const valid = stops.filter(
    (s) =>
      Number.isFinite(s.lat) &&
      Number.isFinite(s.lng) &&
      Math.abs(s.lat) <= 90 &&
      Math.abs(s.lng) <= 180 &&
      (s.lat !== 0 || s.lng !== 0),
  );
  let west = 180,
    east = -180,
    south = 90,
    north = -90;
  for (const s of valid) {
    west = Math.min(west, s.lng);
    east = Math.max(east, s.lng);
    south = Math.min(south, s.lat);
    north = Math.max(north, s.lat);
  }
  const local = Math.max(east - west, north - south) <= 0.12;
  const regional =
    valid.length > 0 &&
    west >= 127.08 &&
    east <= 129.39 &&
    north <= 38.64 &&
    south >= 37 &&
    (!local ||
      valid.every(
        (s) =>
          Object.hasOwn(districts, s.region) ||
          Object.values(districts).some((p) => contains(p, projectX(s.lng), projectY(s.lat))),
      ));
  const ratio = Math.max(0.01, Math.cos(((north + south) * Math.PI) / 360));
  const scale = Math.min(356 / Math.max(0.001, (east - west) * ratio), 354 / Math.max(0.001, north - south));
  const points = [];
  // 긴 결산도 첫 방문과 마지막 방문을 포함해 최대 여섯 곳을 따라간다.
  const count = Math.min(6, valid.length);
  for (let i = 0; i < count; i++) {
    const stop = valid[Math.round((i * (valid.length - 1)) / Math.max(1, count - 1))];
    const x = regional ? projectX(stop.lng) : 270 + (stop.lng - (west + east) / 2) * ratio * scale;
    const y = regional ? projectY(stop.lat) : 475 - (stop.lat - (north + south) / 2) * scale;
    points.push({ x, y, stop });
  }
  return { points, regional, closeUp: regional && local && points.length > 1 };
}

/** 영문 지역명이나 도 단위 이름도 같은 경계를 칠하도록 수평선과 다각형의 교차 횟수를 센다. */
function contains(polygon: number[][], x: number, y: number) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, ay] = polygon[i],
      [bx, by] = polygon[j];
    if (ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay)) inside = !inside;
  }
  return inside;
}

/** 실제 좌표가 있는 방문지만 잇고, 한 곳이면 핀과 사진만 표시한다. */
export function atlas(f: Frame, t: number, map: ReturnType<typeof mapPoints>) {
  const { c, d } = f,
    { points, regional } = map;
  const dark = d.style === "cinematic",
    diary = d.style === "diary";
  const replay = d.style === "replay";
  const bg = replay ? "#1c103b" : dark ? "#0a191b" : diary ? stock : cream,
    fg = dark || replay ? white : diary ? film : ink,
    accent = replay ? "#deff50" : dark ? "#ffd089" : red;
  f.rect(0, 0, 540, 960, bg);
  const progress = Math.min(points.length - 1, t * points.length * 1.08);
  const index = Math.floor(progress),
    current = points[index],
    next = points[index + 1] ?? current;
  const k = ease((progress - index - 0.22) / 0.78);
  const cx = mix(current.x, next.x, k),
    cy = mix(current.y, next.y, k);
  const pan = ease(t * 4);
  // 먼저 도 전체를 보여 주고 가까운 방문지는 경계와 핀을 함께 확대한다.
  const focus = map.closeUp ? ease((t - 0.21) / 0.35) * ease((1 - t) / 0.24) : 0;
  const baseZoom = 1 + 0.16 * pan;
  const extraZoom = 4 * focus;
  const zoom = baseZoom + extraZoom;
  const followX = mix(0.38 * pan, baseZoom, focus) + extraZoom;
  const followY = mix(0.45 * pan, baseZoom, focus) + extraZoom;
  const X = (x: number) => 270 + (x - 270) * zoom + (270 - cx) * followX;
  const Y = (y: number) => 475 + (y - 475) * zoom + (475 - cy) * followY;
  f.layer(() => {
    c.beginPath();
    c.rect(0, 212, 540, 513);
    c.clip();
    if (regional) {
      const visited = points.slice(0, index + 1);
      for (const p of Object.values(districts)) {
        c.beginPath();
        for (const [x, y] of p) c.lineTo(X(x), Y(y));
        c.closePath();
        c.fillStyle = visited.some(({ x, y }) => contains(p, x, y))
          ? replay
            ? "#fe789f"
            : dark
              ? "#436e66"
              : diary
                ? "#dba779"
                : "#90b49b"
          : replay
            ? "#6636f7"
            : dark
              ? "#203739"
              : diary
                ? "#e6cfac"
                : "#d8e5d7";
        c.fill();
        c.strokeStyle = bg;
        c.lineWidth = 1.5;
        c.stroke();
      }
    } else {
      for (let i = 0; i < 12; i++) {
        f.rect(X(54 * i - 27), 212, 1, 513, fg + "20");
        f.rect(0, Y(54 * i + 178), 540, 1, fg + "20");
      }
    }
    c.beginPath();
    c.moveTo(X(points[0].x), Y(points[0].y));
    for (let i = 1; i <= index; i++) c.lineTo(X(points[i].x), Y(points[i].y));
    c.lineTo(X(cx), Y(cy));
    c.strokeStyle = fg;
    c.lineWidth = 2.5;
    c.stroke();
    for (let i = 0; i <= index; i++) {
      const { x, y } = points[i];
      f.dot(X(x), Y(y), 11, bg);
      f.dot(X(x), Y(y), 7, accent);
    }
    f.dot(X(cx), Y(cy), 6, accent);
  });
  const { stop, x, y } = current;
  const shot = f.shotFor(stop);
  if (shot) {
    const r = 56 * (1 - k) * ease((t * points.length * 1.08 - index) * 4);
    const px = X(x),
      py = Y(y) - r * 1.5;
    if (r > 1)
      f.layer(() => {
        f.dot(px, py, r + 5, white);
        c.beginPath();
        c.arc(px, py, r, 0, Math.PI * 2);
        c.clip();
        f.picture(shot, px - r, py - r, 2 * r, 2 * r);
      });
  }
  f.text(d.english ? "On the map" : "여행의 발자취", 270, 151, 42, fg, 450, dark ? "italic" : "700");
  f.text(stop.date ? shortDate(stop.date) : "", 270, 776, 22, accent, 436, "mono");
  f.text(d.showPlaces ? stop.title || stop.region : "", 270, 827, 32, fg);
}
