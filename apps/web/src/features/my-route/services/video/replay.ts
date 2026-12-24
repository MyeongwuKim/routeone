import { Frame, out, serial, shortDate } from "./frame";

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

/** 모서리를 둥글게 자른 사진과 스티커를 같은 중심축에 배치한다. */
function card(f: Frame, i: number, w: number, h: number, zoom: number) {
  f.layer(() => {
    f.c.beginPath();
    f.c.roundRect(-w / 2, -h / 2, w, h, 26);
    f.c.clip();
    f.picture(f.shots[i], -w / 2, -h / 2, w, h, zoom);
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
        card(f, end ? shots.length - 1 - i : i, 355, 406, 1.1 + 0.09 * t);
      });
    }
  } else {
    flower(f, 270, 474, 183 + 18 * Math.sin(8 * t), t * 2, end ? violet : pink);
    f.text(f.stamp, 270, 502, 78, end ? paper : night, 275, "900");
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
    if (minutes) f.text(d.english ? minutes + " min" : "체류 " + minutes + "분", 270, 870, 30, night);
  });
}

/** 사진을 한 장씩 화면 가득 채우고 다음 장면 직전까지 확대한다. */
export function replayShot(f: Frame, t: number, i: number) {
  const shot = f.shots[i];
  f.picture(shot, 0, 0, 540, 960, 1.18 - 0.18 * out(t * 3) + 0.09 * t, 0.43 + t * 0.14);
  const color = i % 2 ? pink : lime;
  flower(f, 94, 138, 64, t * 1.25, color);
  f.text(serial(i), 94, 153, 43, night, 88, "900");
  if (f.d.showPlaces && shot.name) {
    f.layer(() => {
      f.c.translate(270, 774 + 124 * (1 - out(t * 4)));
      f.c.rotate(i % 2 ? 0.061 : -0.061);
      f.rect(-288, -48, 576, 96, color);
      f.text(shot.name, 0, 17, 51, night, 465, "900");
    });
  }
  if (shot.date) badge(f, 386, 138, -0.09, shortDate(shot.date), paper);
}

/** 머문 시간이 있는 경우에만 최장 방문을 공개한다. */
export function replayPlace(f: Frame, t: number) {
  const { d } = f;
  const stop = f.shots.length && d.showStats && f.longest;
  f.rect(0, 0, 540, 960, night);
  flower(f, 466, 58, 222, -t, violet);
  flower(f, 35, 895, 240, t, violet);
  if (stop) {
    f.text(d.english ? "Longest stay" : "가장 오래 머문 곳", 270, 291, 45, paper, 465, "900");
    f.rise((t - 0.12) * 4, () => f.text(stop.title, 270, 518, 84, lime, 477, "900"));
    f.rise((t - 0.3) * 4, () =>
      badge(f, 270, 647, -0.1, stop.stayMinutes + (d.english ? " min" : "분"), pink),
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
