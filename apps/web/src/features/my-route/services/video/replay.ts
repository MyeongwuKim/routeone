import { Frame, out, serial, shortDate, stayTime, type Shot } from "./frame";

const night = "#1c103b",
  lime = "#deff50",
  pink = "#ff789f",
  violet = "#6636f7",
  paper = "#fff9e8";

/** 꽃잎의 회전과 크기를 장면 시간에서 계산해 탐색해도 같은 모양을 유지한다. */
function flower(f: Frame, x: number, y: number, r: number, angle: number, color: string) {
  f.layer(() => {
    f.c.translate(x, y);
    f.c.rotate(angle);
    for (let i = 0; i < 10; i++) {
      f.c.rotate(Math.PI / 5);
      f.dot(0, r * 0.68, r * 0.33, color);
    }
    f.dot(0, 0, r * 0.65, color);
  });
}

/** 사진 위 번호를 둘러싸는 별과 동심원은 중심을 고정한 채 회전하거나 퍼진다. */
function star(f: Frame, x: number, y: number, r: number, angle: number, color: string) {
  const c = f.c;
  c.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = angle + (i * Math.PI) / 12;
    const radius = i % 2 ? r * 0.73 : r;
    c.lineTo(x + radius * Math.cos(a), y + radius * Math.sin(a));
  }
  c.closePath();
  c.fillStyle = color;
  c.fill();
}

function rings(f: Frame, x: number, y: number, r: number, t: number, color: string) {
  f.layer(() => {
    const c = f.c;
    c.strokeStyle = color;
    c.lineWidth = 5;
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.arc(x, y, r + i * 14 + 5 * Math.sin(t * 6 - i), 0, 2 * Math.PI);
      c.stroke();
    }
  });
}

function arrows(f: Frame, x: number, y: number, t: number, color: string) {
  f.layer(() => {
    const c = f.c;
    c.translate(x + 9 * Math.sin(t * Math.PI * 2), y);
    c.strokeStyle = color;
    c.lineWidth = 19;
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.moveTo(i * 46, -35);
      c.lineTo(i * 46 + 34, 0);
      c.lineTo(i * 46, 35);
      c.stroke();
    }
  });
}

/** 모서리를 둥글게 자른 사진과 스티커를 같은 중심축에 배치한다. */
function card(f: Frame, shot: Shot, w: number, h: number, zoom: number) {
  f.layer(() => {
    f.c.beginPath();
    f.c.roundRect(-w / 2, -h / 2, w, h, 26);
    f.c.clip();
    f.picture(shot, -w / 2, -h / 2, w, h, zoom);
  });
}

function badge(f: Frame, x: number, y: number, angle: number, label: string, color: string) {
  f.layer(() => {
    f.c.translate(x, y);
    f.c.rotate(angle);
    f.c.beginPath();
    f.c.roundRect(-106, -28, 212, 56, 28);
    f.c.fillStyle = color;
    f.c.fill();
    f.text(label, 0, 9, 24, night, 185, "900");
  });
}

/** 표지에서 펼친 사진을 마지막 장면에 다시 모아 한 줄 기록으로 마무리한다. */
export function replayCover(f: Frame, t: number, end = false) {
  const { c, shots, d } = f;
  const bg = end ? lime : violet,
    fg = end ? night : paper;
  f.rect(0, 0, 540, 960, bg);
  flower(f, 510, 205, 194, t * 1.4, end ? pink : night);
  flower(f, 27, 732, 260, -t * 1.6, end ? pink : night);
  const stamp = end ? "MASIL" : f.stamp;
  f.layer(() => {
    c.translate(270, 234);
    c.rotate(-0.075 + Math.sin(t * 6) * 0.025);
    const k = 0.6 + 0.4 * out(t * 5);
    c.scale(k, k);
    f.text(stamp, 0, 0, 187, fg, 487, "900");
  });
  const count = Math.min(3, shots.length);
  if (count) {
    for (let i = count - 1; i >= 0; i--) {
      const p = out((t - (count - 1 - i) * 0.075) * 5);
      f.layer(() => {
        c.translate(270 + (1 - p) * (i % 2 ? -600 : 600), 478);
        c.rotate([-0.075, 0.14, -0.24][i] + 0.045 * Math.sin(5 * t + i));
        card(f, shots[end ? shots.length - 1 - i : i], 355, 406, 1.1 + 0.09 * t);
      });
    }
  } else {
    rings(f, 270, 462, 151, t, end ? violet : lime);
    star(f, 270, 462, 140, t * 0.9, end ? violet : pink);
    arrows(f, 207, 462, t, end ? paper : night);
  }
  badge(f, 376, 667, -0.14, end ? "PLAY AGAIN" : "TRIP REPLAY", end ? pink : lime);
  f.rise(t * 4, () => {
    f.text(end && d.caption.trim() ? d.caption : f.title, 270, 798, 57, fg, 465, "900");
    f.text(end ? f.summary : f.coverStats || f.range, 270, 858, 23, fg, 467);
  });
}

/** 방문 횟수와 체류 시간을 실제 기록에서만 집계한다. */
export function replayCount(f: Frame, t: number) {
  const { d } = f;
  const minutes = d.stops.reduce((sum, s) => sum + (s.stayMinutes ?? 0), 0);
  f.rect(0, 0, 540, 960, pink);
  flower(f, 270, 476, 289 + 13 * Math.sin(13 * t), t * 1.75, night);
  f.text(d.english ? "How many stops?" : "몇 곳을 갔을까?", 270, 141, 49, night, 456, "900");
  const value = Math.round(d.stops.length * out(t / 0.58));
  f.text(String(value), 270, 547, 312, lime, 383, "900");
  f.text(d.english ? (d.stops.length === 1 ? "STOP" : "STOPS") : "곳", 270, 628, 52, paper, 320, "900");
  f.rise((t - 0.32) * 4, () => {
    f.text(f.summary, 270, 819, 25, night, 463, "800");
    if (minutes) f.text((d.english ? "" : "체류 ") + stayTime(minutes, d.english), 270, 870, 30, night);
  });
}

/** 전체 사진, 기울인 인화지, 가로 분할 사진을 순서대로 교차한다. */
export function replayShot(f: Frame, t: number, i: number) {
  const { c, d } = f;
  const shot = f.shots[i];
  const name = d.showPlaces ? shot.name : "";
  const color = i % 2 ? pink : lime;
  const zoom = 1.1 - 0.1 * out(t * 3) + 0.07 * t;
  const layout = i % 3;
  if (layout === 0) {
    f.picture(shot, 0, 0, 540, 960, zoom, 0.43 + t * 0.14);
    star(f, 94, 138, 74, t * 1.25, color);
    f.text(serial(i), 94, 153, 43, night, 88, "900");
    if (name)
      f.layer(() => {
        c.translate(270, 774 + 98 * (1 - out(t * 4)));
        c.rotate(i % 2 ? 0.061 : -0.061);
        f.rect(-288, -48, 576, 96, color);
        f.text(name, 0, 17, 51, night, 465, "900");
      });
  } else if (layout === 1) {
    f.rect(0, 0, 540, 960, violet);
    rings(f, 510, 380, 165, t, color);
    star(f, 12, 727, 210, -0.65 * t, night);
    f.text(serial(i), 36, 176, 119, color, 195, "900", "left");
    f.layer(() => {
      c.translate(270, 470 + 72 * (1 - out(t * 4)));
      c.rotate(-0.075 + 0.052 * t);
      f.rect(-233, -255, 466, 510, paper);
      f.picture(shot, -224, -246, 448, 492, zoom);
    });
    arrows(f, 357, 716, t, color);
    f.text(name, 270, 845, 48, paper, 465, "900");
  } else {
    f.rect(0, 0, 540, 960, night);
    // 세 개의 띠가 한 사진으로 맞물리도록 같은 구도로 잘라 낸다.
    for (let j = 0; j < 3; j++) {
      f.layer(() => {
        const offset = (j % 2 ? -1 : 1) * 110 * (1 - out((t - j * 0.055) * 4));
        c.translate(offset, 0);
        c.beginPath();
        c.rect(0, 211 + j * 179, 540, 172);
        c.clip();
        f.picture(shot, 0, 211, 540, 530, zoom);
      });
    }
    rings(f, 93, 129, 49, t, color);
    f.text(serial(i), 93, 144, 41, color, 80, "900");
    if (name) f.text(name, 270, 839, 52, color, 466, "900");
    else arrows(f, 207, 824, t, color);
  }
  if (shot.date) badge(f, 386, 138, -0.09, shortDate(shot.date), paper);
}

/** 최장 체류 방문에 직접 연결한 사진이 있을 때만 강조 카드에 넣는다. */
export function replayPlace(f: Frame, t: number) {
  const { d } = f;
  const stop = f.shots.length && d.showStats && f.longest;
  f.rect(0, 0, 540, 960, night);
  rings(f, 499, 73, 156, t, violet);
  star(f, 30, 922, 257, -0.58 * t, violet);
  if (stop) {
    const shot = f.shotFor(stop);
    f.text(d.english ? "Longest stay" : "가장 오래 머문 곳", 270, shot ? 147 : 291, 42, paper, 465, "900");
    if (shot)
      f.layer(() => {
        f.c.translate(270, 413);
        f.c.rotate(0.075 - 0.04 * t);
        const k = 0.75 + 0.25 * out(t * 4);
        f.c.scale(k, k);
        card(f, shot, 432, 384, 1 + 0.08 * t);
        star(f, -191, -166, 61, t * 1.4, lime);
      });
    f.rise((t - 0.12) * 4, () => f.text(stop.title, 270, shot ? 724 : 518, 72, lime, 477, "900"));
    f.rise((t - 0.3) * 4, () =>
      badge(f, 270, shot ? 813 : 647, -0.09, stayTime(stop.stayMinutes ?? 0, d.english), pink),
    );
  } else {
    const n = Math.min(5, d.stops.length);
    for (let i = 0; i < n; i++) {
      f.rise((t - i * 0.09) * 4, () =>
        f.text(d.stops[i].title, 270, 502 + (i - (n - 1) / 2) * 109, 58, i % 2 ? pink : lime, 463, "900"),
      );
    }
  }
}
