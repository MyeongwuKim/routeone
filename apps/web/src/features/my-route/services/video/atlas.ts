import { mapDuration } from "./mapTiming";
import { blue, folio, orange, paper } from "./magazine";
import { districts } from "./districts";
import { Frame, ease, mix, serial, coffee, film, stock, red, white, shortDate, type Stop } from "./frame";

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
  f.layer(() => {
    f.c.textBaseline = "middle";
    drawMap(f, t, map);
  });
}

function drawMap(f: Frame, t: number, map: ReturnType<typeof mapPoints>) {
  const { c, d } = f,
    { points, regional } = map;
  const dark = d.style === "cinematic",
    diary = d.style === "diary";
  const replay = d.style === "replay";
  const bg = replay ? "#1c103b" : dark ? "#0a191b" : diary ? stock : paper,
    fg = dark || replay ? white : diary ? film : blue,
    accent = replay ? "#deff50" : dark ? "#ffd089" : diary ? red : orange;
  f.rect(0, 0, 540, 960, bg);
  // 마지막 1초는 경로 전체를 고정하고, 각 방문 구간 후반에만 다음 장소로 이동한다.
  const duration = mapDuration(points.length);
  const steps = (duration - 1) / points.length;
  const elapsed = t * duration;
  const index = Math.min(points.length - 1, Math.floor(elapsed / steps));
  const current = points[index],
    next = points[index + 1] ?? current;
  const phase = Math.min(1, elapsed / steps - index);
  const k = ease((phase - (dark ? 0.42 : 0.62)) / (dark ? 0.58 : 0.38));
  const cx = mix(current.x, next.x, k),
    cy = mix(current.y, next.y, k);
  const overview = ease((elapsed - duration + 1.42) / 0.42);
  // 근거리 동선은 마지막에도 모든 핀이 들어오는 범위까지 확대해 둔다.
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  const left = Math.min(...xs),
    right = Math.max(...xs);
  const top = Math.min(...ys),
    bottom = Math.max(...ys);
  const fit =
    left === right && top === bottom
      ? 1
      : Math.min(32, 380 / Math.max(1, right - left), 350 / Math.max(1, bottom - top));
  const focus = ease(elapsed / 0.6);
  const follow = (dark ? 0.62 : replay ? 0.16 : 0) * (1 - overview);
  // 중심 이동과 확대를 마친 좌표까지 직선으로 보간해 첫 핀이 도중에 화면 밖으로 벗어나지 않게 한다.
  const zoom = fit * (1 + follow * 0.28);
  const centerX = mix((left + right) / 2, cx, follow);
  const centerY = mix((top + bottom) / 2, cy, follow);
  const X = (x: number) => mix(x, 270 + (x - centerX) * zoom, focus);
  const Y = (y: number) => mix(y, 475 + (y - centerY) * zoom, focus);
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
                : "#6e96ff"
          : replay
            ? "#6636f7"
            : dark
              ? "#203739"
              : diary
                ? "#e6cfac"
                : "#cad8ff";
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
    // 이동 선과 방문 표시는 지도와 같은 변환을 사용한다. 사진은 경로를 가리지 않게 지도 밖에 둔다.
    c.beginPath();
    c.moveTo(X(points[0].x), Y(points[0].y));
    for (let i = 1; i <= index; i++) c.lineTo(X(points[i].x), Y(points[i].y));
    c.lineTo(X(cx), Y(cy));
    c.lineCap = c.lineJoin = "round";
    if (diary) c.setLineDash([6, 9]);
    if (dark || replay) {
      c.strokeStyle = dark ? "#ffd08944" : bg;
      c.lineWidth = dark ? 9 : 10;
      c.stroke();
    }
    c.strokeStyle = replay || dark || diary ? accent : fg;
    c.lineWidth = replay ? 5 : dark ? 2 : 3;
    c.stroke();
    if (k > 0 && k < 1) f.dot(X(cx), Y(cy), 6, dark ? white : accent);
    // 번호가 겹치면 실제 경로는 유지하고 번호만 옆으로 빼서 연결한다.
    const badges: { x: number; y: number }[] = [];
    for (let i = 0; i <= index; i++) {
      const x = X(points[i].x),
        y = Y(points[i].y);
      const active = i === index;
      if (dark) {
        const radius = active ? 30 : 14;
        const glow = c.createRadialGradient(x, y, 0, x, y, radius);
        glow.addColorStop(0, "#ffd089bb");
        glow.addColorStop(1, "#ffd08900");
        f.rect(x - radius, y - radius, 2 * radius, 2 * radius, glow);
        f.dot(x, y, active ? 6 : 4, white);
      } else if (replay) {
        const pop = active ? Math.sin(Math.PI * Math.min(1, phase * 3)) : 0;
        const radius = active ? 20 + 7 * pop : 10;
        f.dot(x, y, radius + 4, bg);
        f.dot(x, y, radius, accent);
        if (active) f.text(String(i + 1), x, y + 1, 24, bg, 34, "900");
      } else if (diary) {
        f.dot(x, y, 12, red);
        f.dot(x, y, 9, stock);
        f.dot(x, y, 5, red);
      } else {
        let bx = x,
          by = y;
        for (let j = 0; j < 12 && badges.some((b) => Math.hypot(bx - b.x, by - b.y) < 36); j++) {
          const angle = ((j % 6) * Math.PI) / 3;
          const radius = j < 6 ? 40 : 80;
          bx = Math.max(19, Math.min(521, x + Math.cos(angle) * radius));
          by = Math.max(233, Math.min(704, y + Math.sin(angle) * radius));
        }
        badges.push({ x: bx, y: by });
        if (bx !== x || by !== y) {
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(bx, by);
          c.lineWidth = 1;
          c.stroke();
          f.dot(x, y, 3, blue);
        }
        f.dot(bx, by, 18, paper);
        f.dot(bx, by, 16, active ? orange : blue);
        f.text(String(i + 1), bx, by + 1, 19, white, 28, "mono");
      }
    }
  });

  const { stop } = current;
  const shot = f.shotFor(stop);
  const title = d.english ? "On the map" : "여행의 발자취";
  const name = d.showPlaces ? stop.title || stop.region : "";
  const date = stop.date ? shortDate(stop.date) : "";
  const counter = serial(index) + " / " + serial(points.length - 1);
  if (replay) {
    f.layer(() => {
      c.translate(270, 134);
      c.rotate(-0.065);
      f.rect(-230, -47, 460, 94, accent);
      f.text(title, 0, 3, 55, bg, 410, "900");
    });
    f.rect(0, 725, 540, 235, "#6636f7");
    f.text(counter, 35, 785, 23, accent, 172, "mono", "left");
    if (name) f.text(date, 315, 785, 18, white, 132, "mono", "right");
    f.text(name || date, 34, 844, 39, white, shot ? 288 : 470, "900", "left");
    if (shot)
      f.layer(() => {
        c.translate(427, 814);
        c.rotate(0.13);
        c.scale(1 - 0.12 * (1 - ease(phase * 4)), 1 - 0.12 * (1 - ease(phase * 4)));
        f.rect(-87, -76, 174, 152, white);
        f.picture(shot, -80, -69, 160, 138);
        f.rect(-42, -85, 84, 19, accent);
      });
  } else if (dark) {
    if (shot) {
      f.picture(shot, 0, 0, 540, 212, 1 + phase * 0.06);
      const shade = c.createLinearGradient(0, 0, 0, 212);
      shade.addColorStop(0, "#0a191b22");
      shade.addColorStop(1, bg);
      f.rect(0, 0, 540, 212, shade);
    }
    f.text(title, 270, 162, 32, white, 450, "italic");
    f.rect(234, 751, 72, 2, accent);
    f.text(date, 270, 794, 20, accent, 434, "mono");
    f.text(name, 270, 849, 39, white, 450, "italic");
  } else if (diary) {
    f.rect(32, 185, 476, 2, coffee);
    f.text(title, 35, 138, 40, film, 338, "700", "left");
    f.layer(() => {
      c.translate(444, 129);
      c.rotate(-0.16);
      f.rect(-59, -21, 118, 42, red);
      f.text(counter, 0, 1, 20, stock, 110, "mono");
    });
    for (const y of [801, 858]) f.rect(32, y, 476, 1, "#bca786");
    if (shot)
      f.layer(() => {
        c.translate(132, 798 + 16 * (1 - ease(phase * 4)));
        c.rotate(index % 2 ? 0.08 : -0.08);
        f.rect(-95, -92, 198, 208, "#432b2026");
        f.rect(-99, -96, 198, 208, white);
        f.picture(shot, -89, -86, 178, 165);
        f.rect(-47, -107, 94, 25, "#d8ae70cc");
      });
    const x = shot ? 258 : 35;
    f.text(date, x, 777, 22, red, 238, "mono", "left");
    f.text(name, x, 832, 31, film, 506 - x, "700", "left");
  } else {
    c.textBaseline = "alphabetic";
    folio(f, 2 + Number(d.showStats && f.shots.length > 0));
    f.text(title, 28, 172, 61, blue, 480, "900", "left");
    f.rect(30, 748, 480, 2, blue);
    if (shot) f.picture(shot, 347, 770, 163, 151);
    f.text(serial(index), 26, 871, 102, orange, 139, "italic bold", "left");
    f.text(date, 176, 810, 18, blue, 146, "mono", "left");
    f.text(name, 176, 868, 42, blue, shot ? 158 : 328, "800", "left");
  }
}
