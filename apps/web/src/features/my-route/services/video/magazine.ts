import { Frame, cream, ease, gold, ink, mix, out, serial, shortDate, white } from "./frame";

let mask: HTMLCanvasElement | undefined;
let maskText = "";

/** 연도나 월을 도려낸 표지는 글자가 바뀔 때만 다시 만든다. */
function stampMask(f: Frame) {
  if (!f.c.canvas.ownerDocument) return;
  if (mask && maskText === f.stamp) return mask;
  const paper = f.c.canvas.ownerDocument.createElement("canvas");
  paper.width = 1080;
  paper.height = 1920;
  const c = paper.getContext("2d");
  if (!c) return;
  c.fillStyle = ink;
  c.fillRect(0, 0, 1080, 1920);
  c.globalCompositeOperation = "destination-out";
  c.font = "italic bold 350px Georgia, serif";
  c.textAlign = "center";
  c.fillText(f.stamp, 540, 990, 930);
  maskText = f.stamp;
  mask = paper;
  return mask;
}

/** 25초 시안의 첫 세 사진을 겹친 뒤 연도 안에 마지막 사진을 남긴다. */
export function intro(f: Frame, t: number) {
  const { c } = f;
  f.rect(0, 0, 540, 960, ink);
  f.shots.slice(0, 3).forEach((shot, i) => {
    const p = i ? out((t - 0.11 * i) / 0.18) : 1;
    if (p)
      f.layer(() => {
        c.translate(270 + (1 - p) * (i === 1 ? -610 : 610), 480 - (1 - p) * 235);
        c.rotate((1 - p) * (i === 1 ? -0.24 : 0.24));
        f.rect(-280, -490, 560, 980, cream);
        f.picture(shot, -270, -480, 540, 960, 1 + 0.13 * t);
      });
  });
  const k = ease((t - 0.33) / 0.21);
  f.layer(() => {
    const paper = stampMask(f);
    if (paper) {
      const z = 1 + 3 * (1 - k) ** 3;
      c.translate(270, 480);
      c.scale(z, z);
      c.drawImage(paper, -270, -480, 540, 960);
    } else {
      f.rect(0, 0, 540, 960, "#103e33ce");
      f.text(f.stamp, 270, 495, 172, gold, 466, "italic bold");
    }
  }, k);
  f.rise((t - 0.43) / 0.18, () => f.text(f.title, 270, 632, 44));
  f.rise((t - 0.52) / 0.16, () => f.text(f.coverStats || f.range, 270, 701, 22, gold, 460, "500"));
}

/** 선택한 사진 띠 아래 기간별 여행 횟수 또는 선택 사진 수와 실제 방문 수를 올린다. */
export function numbers(f: Frame, t: number) {
  const { c, d, shots } = f;
  f.rect(0, 0, 540, 960, ink);
  f.layer(() => {
    c.translate(270, 270);
    c.rotate(-0.112);
    shots.forEach((shot, i) =>
      f.rise((t - i * 0.025) / 0.2, () => {
        const x =
          (i - (shots.length - 1) / 2) * 164 - 79 + (0.5 - t) * Math.max(96, shots.length * 164 - 410);
        if (x < -480 || x > 320) return;
        f.rect(x, -104, 158, 208, cream);
        f.picture(shot, x + 6, -98, 146, 167);
        f.text(serial(i), x + 12, 94, 15, ink, 130, "italic", "left");
      }),
    );
  });
  const period = d.scope === "month" || d.scope === "year";
  const first = period ? d.tripCount : d.photos.length;
  const rows = [
    [
      first,
      d.english ? (period ? "trip" : "photo") + (first === 1 ? "" : "s") : period ? "번의 여행" : "장의 사진",
    ],
    [d.stops.length, d.english ? (d.stops.length === 1 ? "stop" : "stops") : "곳의 방문지"],
  ] as const;
  rows.forEach(([n, label], i) =>
    f.rise((t - 0.13 - i * 0.15) / 0.2, () => {
      const y = 585 + i * 184;
      f.text(String(Math.round(n * out((t - 0.13 - i * 0.15) / 0.43))), 132, y, 150, gold, 185, "italic");
      f.text(label, 246, y - 12, 41, cream, 255, "700", "left");
    }),
  );
}

/** 체류 시간이 있는 경우에만 최장 방문을 강조한다. 일치하는 사진이 없으면 풍경을 그린다. */
export function highlight(f: Frame, t: number) {
  const { d, c } = f;
  const place = (d.showStats && f.longest) || d.stops[0];
  const shot = f.shotFor(place) ?? {
    name: place.title,
    date: place.date,
    region: place.region,
  };
  f.picture(shot, 0, 0, 540, 960, 1 + 0.095 * t);
  const g = c.createLinearGradient(0, 0, 0, 960);
  g.addColorStop(0, "#052b3710");
  g.addColorStop(0.58, "#02242198");
  g.addColorStop(1, "#022421fa");
  f.rect(0, 0, 540, 960, g);
  const minutes = d.showStats && place.stayMinutes;
  const label = minutes
    ? d.english
      ? "Longest stay"
      : "가장 오래 머문 곳"
    : d.english
      ? "First stop"
      : "첫 번째 방문지";
  f.rise(t / 0.22, () => f.text(label, 39, 504, 25, gold, 460, "700", "left"));
  f.rise((t - 0.08) / 0.21, () => f.text(place.title, 36, 578, 56, cream, 468, "700", "left"));
  const hours = minutes ? Math.floor(minutes / 60) : 0;
  const time = minutes
    ? [
        hours ? hours + (d.english ? " h" : "시간") : "",
        minutes % 60 ? (minutes % 60) + (d.english ? " min" : "분") : "",
      ]
        .join(" ")
        .trim()
    : place.region === place.title
      ? ""
      : place.region;
  f.rise((t - 0.16) / 0.23, () => f.text(time, 36, 704, minutes ? 76 : 43, cream, 465, "italic", "left"));
  f.rise((t - 0.27) / 0.22, () => {
    f.rect(40, 750, 457, 1, "#ffffff90");
    f.text(shortDate(place.date), 40, 797, 22, gold, 96, "500", "left");
    f.text(d.caption, 148, 797, 21, cream, 350, "500", "left");
  });
}

/** 인화 사진을 선택 순서대로 쌓고 같은 사진을 한 장의 결산 카드로 모은다. */
export function ending(f: Frame, t: number) {
  const { c, d, shots } = f;
  const p = ease((t - 0.45) / 0.195),
    n = shots.length;
  f.rect(0, 0, 540, 960, "#e6e4d7");
  f.layer(() => {
    f.rect(0, 0, 540, 960, ink);
    f.rect(41, 182, 458, 596, cream);
  }, p);
  f.layer(
    () =>
      f.text(
        d.photos.length ? (d.english ? "In photographs" : "사진으로 남은 순간들") : f.title,
        270,
        158,
        37,
        ink,
      ),
    1 - p,
  );
  const cols = n === 1 ? 1 : n > 6 ? 4 : n > 4 ? 3 : 2,
    rows = Math.ceil(n / cols);
  const active = Math.min(n - 1, Math.floor((t * n) / 0.44));
  shots.forEach((shot, i) => {
    const k = out((t - (i * 0.44) / n) / Math.min(0.095, 0.44 / n));
    if (!k) return;
    const side = i % 2 ? 1 : -1;
    const row = Math.floor(i / cols),
      count = Math.min(n - row * cols, cols);
    const gx = 270 + (((i % cols) - (count - 1) / 2) * 420) / cols;
    const gy = 480 + ((row - (rows - 1) / 2) * 310) / rows;
    const w = mix(344, 420 / cols - 8, p),
      h = mix(339, 310 / rows - 8, p);
    const pad = 15 * (1 - p),
      footer = 75 * (1 - p);
    f.layer(() => {
      c.translate(mix(270 + side * (550 * (1 - k) + 9), gx, p), mix(480 - 430 * (1 - k) + i * 4, gy, p));
      c.rotate(side * (0.08 + 0.045 * Math.cos(i) + 0.25 * (1 - k)) * (1 - p));
      f.rect(-w / 2 - pad + 3, -h / 2 - pad - footer / 2 + 6, w + 2 * pad, h + 2 * pad + footer, "#10292522");
      f.rect(-w / 2 - pad, -h / 2 - pad - footer / 2, w + 2 * pad, h + 2 * pad + footer, white);
      f.picture(shot, -w / 2, -h / 2 - footer / 2, w, h);
      f.layer(
        () => {
          f.text(d.showPlaces ? shot.name : serial(i), -w / 2 + 8, h / 2 + 16, 27, ink, 222, "700", "left");
          f.text(shortDate(shot.date), w / 2 - 8, h / 2 + 16, 23, ink, 90, "italic", "right");
        },
        (1 - p) ** 3,
      );
    });
  });
  // 카드 하단으로 기록이 옮겨가기 전에 인화 사진 아래 문구를 지운다.
  const region = d.showPlaces && shots[active].region !== shots[active].name ? shots[active].region : "";
  f.layer(() => f.text(d.caption || region, 270, 828, 24, ink), 1 - ease((t - 0.45) / 0.13));
  f.layer(
    () => {
      f.text(f.stamp, 60, 287, 80, ink, 189, "italic bold", "left");
      f.text(f.title, 476, 282, 27, ink, 212, "700", "right");
      f.text(f.summary, 270, 680, 22, ink, 412);
      f.rect(64, 710, 412, 1, "#c3cebc");
      f.text(d.caption, 65, 750, 19, ink, 309, "500", "left");
      f.text("Masil", 435, 752, 27, ink, 82, "italic bold");
    },
    ease((t - 0.58) / 0.085),
  );
  if (t > 0.67 && t < 0.86) {
    const x = mix(-390, 670, (t - 0.67) / 0.19),
      g = c.createLinearGradient(x, 450, x + 240, 350);
    ["#fff9d000", "#fff8c344", "#fffff85a", "#ffd18a22", "#fff9d000"].forEach((v, i) =>
      g.addColorStop(i / 4, v),
    );
    f.rect(41, 182, 458, 596, g);
  }
}
