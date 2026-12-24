import { Frame, ease, out, serial, shortDate, stayTime, white, type Shot } from "./frame";

export const blue = "#123ad9",
  orange = "#ff522f",
  paper = "#fffdf5";
const black = "#131419";

/** 지도 등 중간 장면을 숨기면 다음 지면의 쪽수도 당겨진다. */
export function folio(f: Frame, page: number, color = black) {
  f.text("Masil", 30, 62, 43, color, 146, "italic bold", "left");
  f.text("TRAVEL   /   " + f.stamp, 451, 56, 17, color, 269, "mono", "right");
  f.text(serial(page - 1), 510, 56, 20, color, 50, "mono", "right");
  f.rect(30, 80, 480, 2, color);
}

/** 사진은 지면에 고정하고 확대하며, 제목은 인쇄 영역 아래에서 올린다. */
function headline(f: Frame, title: string, y: number, t: number, color = blue, size = 61) {
  f.layer(() => {
    const c = f.c;
    c.beginPath();
    c.rect(0, y - size * 1.16, 540, size * 1.35);
    c.clip();
    f.text(title, 27, y + (1 - out(t)) * size * 1.4, size, color, 486, "900", "left");
  });
}

export function intro(f: Frame, t: number) {
  f.picture(f.shots[0], 0, 0, 540, 960, 1 + t * 0.09);
  const shade = f.c.createLinearGradient(0, 0, 0, 960);
  shade.addColorStop(0, "#071a4199");
  shade.addColorStop(0.45, "#071a4100");
  shade.addColorStop(1, "#001338e6");
  f.rect(0, 0, 540, 960, shade);
  f.rise(t / 0.18, () => {
    f.text("Masil", 270, 201, 228, white, 502, "italic bold");
    f.rect(26, 223, 488, 2, white);
    f.text("THE TRAVEL ISSUE", 28, 255, 21, white, 298, "mono", "left");
    f.text(f.stamp, 510, 255, 21, white, 180, "mono", "right");
  });
  const split = f.title.indexOf(", ");
  if (split > 0 && split < f.title.length - 2) {
    headline(f, f.title.slice(0, split + 1), 742, (t - 0.12) / 0.22, white, 88);
    headline(f, f.title.slice(split + 2), 842, (t - 0.22) / 0.22, white, 88);
  } else headline(f, f.title, 842, (t - 0.12) / 0.23, white, 84);
  f.rise((t - 0.28) / 0.22, () => f.text(f.coverStats || f.range, 32, 906, 22, white, 476, "600", "left"));
}

export function numbers(f: Frame, t: number) {
  const { d, shots } = f;
  f.rect(0, 0, 540, 960, paper);
  folio(f, 2);
  const heading = d.english
    ? "In numbers"
    : d.scope === "year"
      ? "올해의 여행"
      : d.scope === "month"
        ? "이달의 여행"
        : "여행 기록";
  headline(f, heading, 174, t / 0.27);
  f.picture(shots[1] ?? shots[0], 30, 213, shots.length === 1 ? 480 : 303, 326, 1 + t * 0.08);
  if (shots.length > 1) f.picture(shots[2] ?? shots[0], 343, 213, 167, 326, 1.09 - t * 0.08);
  const period = d.scope === "month" || d.scope === "year";
  const first = period ? d.tripCount : shots.length;
  const rows = [
    [
      first,
      d.english ? (period ? "trip" : "photo") + (first === 1 ? "" : "s") : period ? "번의 여행" : "장의 사진",
    ],
    [d.stops.length, d.english ? (d.stops.length === 1 ? "stop" : "stops") : "곳의 방문지"],
  ] as const;
  rows.forEach(([count, label], i) => {
    const x = 32 + i * 250;
    const value = Math.round(count * out((t - 0.08 - i * 0.12) / 0.52));
    f.text(String(value).padStart(2, "0"), x - 9, 728, 171, blue, 225, "italic bold", "left");
    f.text(label, x, 790, 31, black, 226, "700", "left");
  });
  f.rect(30, 858, 480, 2, black);
  f.text(f.range, 30, 910, 22, black, 480, "mono", "left");
}

/** 강조할 방문지에 연결된 사진이 없으면 해당 지면을 장소명과 날짜로 채운다. */
export function highlight(f: Frame, t: number, page: number) {
  const { d } = f;
  const place = (d.showStats && f.longest) || d.stops[0];
  const shot = f.shotFor(place);
  const minutes = d.showStats && place.stayMinutes;
  const label = minutes
    ? d.english
      ? "Longest stay"
      : "가장 오래 머문 곳"
    : d.english
      ? "First stop"
      : "첫 번째 방문지";
  const time = minutes ? stayTime(minutes, d.english) : place.region === place.title ? "" : place.region;
  f.rect(0, 0, 540, 960, blue);
  folio(f, page, white);
  f.text(label, 30, shot ? 155 : 390, 30, white, 480, "600", "left");
  headline(f, place.title, shot ? 248 : 493, t / 0.27, white, 79);
  if (shot) f.picture(shot, 0, 286, 540, 489, 1 + 0.08 * t);
  f.rise((t - 0.12) / 0.23, () => f.text(time, 26, 883, 67, white, 350, "800", "left"));
  f.text(shortDate(place.date), 510, 884, 22, white, 125, "mono", "right");
}

function spread(f: Frame, shots: Shot[], t: number) {
  // 마지막 지면은 사진 수에 따라 한 장 또는 두 줄로 나눠 빈 칸을 남기지 않는다.
  const top = shots.length <= 3 ? 1 : Math.floor(shots.length / 2);
  shots.forEach((shot, i) => {
    const upper = i < top;
    const count = upper ? top : shots.length - top;
    const col = upper ? i : i - top;
    const width = 492 / count;
    const y = upper ? 212 : 524;
    const height = shots.length === 1 ? 540 : upper ? 300 : 228;
    const x = 30 + col * width;
    const k = out((t - i * 0.035) / 0.32);
    f.layer(() => {
      f.c.beginPath();
      f.c.rect(x, y, width - 12, height * k);
      f.c.clip();
      f.picture(shot, x, y, width - 12, height, 1.08 - 0.08 * k);
    });
  });
}

/** 2장 이상이면 먼저 한 장씩 크게 넘기고 마지막 지면에는 선택한 사진을 모두 남긴다. */
export function ending(f: Frame, t: number, page: number) {
  const { d, shots } = f;
  f.rect(0, 0, 540, 960, paper);
  folio(f, page);
  headline(f, f.title, 174, t / 0.15);
  const start = shots.length > 1 ? 0.52 : 0;
  if (t < start + 0.13 && start) {
    const position = Math.min(shots.length - 1, (t / start) * shots.length);
    const i = Math.floor(position);
    const phase = position - i;
    f.layer(
      () => {
        f.picture(shots[i], 30, 212, 480, 540, 1 + 0.055 * phase);
        if (i > 0 && phase < 0.23) {
          const edge = 480 * ease(phase / 0.23);
          f.c.beginPath();
          f.c.rect(30 + edge, 212, 480 - edge, 540);
          f.c.clip();
          f.picture(shots[i - 1], 30, 212, 480, 540, 1.055);
        }
      },
      1 - ease((t - start) / 0.13),
    );
  }
  if (t >= start) spread(f, shots, (t - start) / (1 - start));
  f.text(d.caption, 30, 819, 35, black, 480, "700", "left");
  f.rect(30, 852, 480, 2, black);
  f.text("Masil", 30, 917, 48, blue, 186, "italic bold", "left");
  f.text(f.summary, 510, 907, 19, blue, 302, "600", "right");
}

/** 사진이 없는 호에도 표지, 방문 목록, 뒷표지의 제호와 쪽수를 유지한다. */
export function textIssue(
  f: Frame,
  t: number,
  kind: "cover" | "visits" | "end",
  page: number,
  stats: string,
) {
  const cover = kind === "cover";
  const bg = cover ? blue : paper,
    fg = cover ? white : blue;
  f.rect(0, 0, 540, 960, bg);
  if (cover) {
    f.text("Masil", 270, 202, 227, white, 502, "italic bold");
    f.rect(28, 222, 484, 2, white);
    f.text("THE TRAVEL ISSUE", 30, 256, 20, white, 310, "mono", "left");
    f.text(f.stamp, 510, 256, 21, white, 165, "mono", "right");
  } else folio(f, page);
  if (kind === "visits") {
    headline(f, f.d.english ? "The itinerary" : "방문한 곳", 205, t / 0.23);
    const count = Math.min(6, f.d.stops.length);
    for (let i = 0; i < count; i++) {
      const index = Math.round((i * (f.d.stops.length - 1)) / Math.max(1, count - 1));
      const y = 332 + i * 105;
      f.rise((t - i * 0.075) / 0.21, () => {
        f.rect(30, y - 80, 480, 1, blue);
        f.text(serial(index), 30, y, 53, orange, 83, "italic bold", "left");
        f.text(f.d.stops[index].title, 133, y, 35, black, 376, "700", "left");
      });
    }
    return;
  }
  f.rect(30, 578, 75, 6, orange);
  headline(f, cover ? f.title : f.d.caption.trim() || f.title, 701, t / 0.35, fg, 74);
  f.rect(30, 753, 480, 2, fg);
  f.text(
    cover ? f.coverStats || f.range : f.d.showStats ? "" : f.range,
    30,
    805,
    22,
    fg,
    480,
    "mono",
    "left",
  );
  if (!cover && f.d.showStats) f.text(stats, 30, 868, 28, black, 480, "700", "left");
}
