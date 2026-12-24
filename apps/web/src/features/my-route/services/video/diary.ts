import { Frame, coffee, ease, film, out, red, serial, shortDate, stock, type Shot } from "./frame";
const dateInk = "#ffd082";

/** 필름을 넘길 때 주황색 빛이 왼쪽에서 오른쪽으로 지나간다. */
export function leak(f: Frame, t: number) {
  if (t <= 0 || t >= 1) return;
  f.layer(
    () => {
      const x = 680 * t - 100,
        g = f.c.createLinearGradient(x - 310, 440, x + 150, 350);
      ["#ec341200", "#e5421460", "#ff8a28cc", "#ffe4b475", "#f24c0d00"].forEach((v, i) =>
        g.addColorStop(i / 4, v),
      );
      f.c.globalCompositeOperation = "screen";
      f.rect(0, 0, 540, 960, g);
    },
    Math.sin(Math.PI * t) * 0.62,
  );
}

/** 표지, 필름 위 덧사진, 마지막 앨범이 같은 인화지 비율을 쓴다. */
function print(f: Frame, shot: Shot, x: number, y: number, w: number, rotation: number, showDate: boolean) {
  f.layer(() => {
    f.c.translate(x, y);
    f.c.rotate(rotation);
    f.rect(-w / 2 + 3, -w * 0.57 + 6, w, w * 1.14, "#241b182b");
    f.rect(-w / 2, -w * 0.57, w, w * 1.14, "#fff8e8");
    f.picture(shot, -w * 0.46, -w * 0.53, w * 0.92, w * 0.85);
    f.rect(-w * 0.46, -w * 0.53, w * 0.92, w * 0.85, "#e894352b");
    f.text(
      f.d.showPlaces ? shot.name : "Masil",
      -w * 0.43,
      w * 0.474,
      w * 0.078,
      coffee,
      w * 0.54,
      "600",
      "left",
    );
    if (showDate)
      f.text(shortDate(shot.date), w * 0.434, w * 0.474, w * 0.069, red, w * 0.29, "italic", "right");
  });
}

export function cover(f: Frame, t: number) {
  f.rect(0, 0, 540, 960, stock);
  f.text("VOL. 01", 39, 103, 17, red, 102, "mono", "left");
  f.text(f.range, 500, 103, 17, red, 340, "mono", "right");
  f.rect(40, 122, 460, 1, red);
  f.text("Film Diary", 267, 238, 86, coffee, 464, "italic bold");
  f.text(f.title, 270, 298, 25, coffee);
  f.shots.slice(0, 3).forEach((shot, i) => {
    const k = i ? out((t - 0.17 * i) / 0.19) : 1;
    if (k)
      print(
        f,
        shot,
        f.shots.length === 1 ? 270 : [225, 309, 259][i] + (1 - k) * (i === 1 ? 500 : -500),
        568 + 22 * i - 420 * (1 - k),
        336,
        [-0.17, 0.135, -0.055][i],
        false,
      );
  });
  f.text(f.coverStats, 270, 880, 20, red, 448, "mono");
}

/** 필름 한 칸에 주 사진을 놓고 다음 사진을 인화지로 겹친다. */
export function filmFrame(f: Frame, t: number, i: number, shot: Shot, extra?: Shot) {
  f.rect(0, 0, 540, 960, film);
  for (let y = 12; y < 960; y += 52) {
    for (const x of [9, 510]) {
      f.c.beginPath();
      f.c.roundRect(x, y, 21, 31, 4);
      f.c.fillStyle = "#ede2cb";
      f.c.fill();
    }
  }
  f.text("MASIL   400                  " + (4 * i + 1) + " A", 56, 71, 15, dateInk, 424, "mono", "left");
  f.picture(shot, 44, 92, 452, 631, 1.04 + 0.04 * t);
  f.rect(44, 92, 452, 631, "#e894352b");
  const g = f.c.createLinearGradient(0, 590, 0, 725);
  g.addColorStop(0, "#0000");
  g.addColorStop(1, "#2b180eaa");
  f.rect(44, 590, 452, 133, g);
  f.text(shot.date.replaceAll("-", "  "), 472, 694, 23, dateInk, 410, "mono", "right");
  f.text(f.d.showPlaces ? shot.name : f.title, 52, 786, 32, stock, 318, "700", "left");
  f.text("No. " + serial(i), 482, 785, 25, stock, 101, "italic", "right");
  f.text(
    f.d.caption || (f.d.showPlaces && shot.region !== shot.name ? shot.region : ""),
    52,
    832,
    20,
    stock,
    430,
    "500",
    "left",
  );
  f.picture(extra ?? shot, 44, 873, 452, 260, 1.2);
  if (t > 0.52) {
    const k = out((t - 0.52) / 0.14) * (1 - ease((t - 0.91) / 0.09));
    print(
      f,
      extra ?? shot,
      285 + (i % 2 ? 1 : -1) * (1 - k) * 530,
      442 - 410 * (1 - k),
      323,
      i % 2 ? 0.127 : -0.133,
      !!extra && extra.date !== shot.date,
    );
    leak(f, (t - 0.49) / 0.17);
  }
}

/** 끝 장은 사진 수에 따라 열과 인화지 크기를 조절해 전체 선택을 담는다. */
export function album(f: Frame, t: number) {
  f.rect(0, 0, 540, 960, stock);
  f.text(f.title, 270, 147, 56, coffee, 460, "italic");
  f.text(f.summary, 270, 200, 23, coffee, 450, "500");
  const n = f.shots.length;
  const cols = n === 1 ? 1 : n > 4 ? 3 : 2,
    rows = Math.ceil(n / cols);
  const width = n === 1 ? 340 : cols === 2 ? 213 : 146;
  const showDate = f.d.showStats || f.shots.some((s) => s.date !== f.shots[0].date);
  f.shots.forEach((shot, i) => {
    const k = out((t - (0.33 * i) / n) / 0.147),
      row = Math.floor(i / cols);
    const count = Math.min(cols, n - row * cols);
    const x = 270 + ((i % cols) - (count - 1) / 2) * width * 1.05;
    const y = 505 + (row - (rows - 1) / 2) * width * 1.18;
    print(
      f,
      shot,
      x,
      y + 790 * (1 - k),
      width,
      [-0.06, 0.063, 0.04, -0.041][i % 4] + (1 - k) * 0.21,
      showDate,
    );
  });
  f.layer(
    () => {
      f.rect(46, 793, 448, 1, "#b09478");
      f.text(f.d.caption, 270, 843, 22, coffee);
      f.text("Masil", 270, 901, 27, red, 160, "italic bold");
    },
    ease((t - 0.28) / 0.14),
  );
}

const patterns = new WeakMap<CanvasRenderingContext2D, CanvasPattern>();

/** 작은 고정 입자 패턴을 재사용하고 재생 시점에 따라 시작 위치만 옮긴다. */
export function grain(f: Frame, seconds: number) {
  const { c } = f;
  let pattern = patterns.get(c);
  if (!pattern) {
    const tile = c.canvas.ownerDocument?.createElement("canvas");
    if (!tile) return;
    tile.width = tile.height = 128;
    const g = tile.getContext("2d");
    if (!g) return;
    const pixels = g.createImageData(128, 128);
    let seed = 1947;
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (seed * 16807) % 2147483647;
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = seed % 256;
      pixels.data[i + 3] = 255;
    }
    g.putImageData(pixels, 0, 0);
    pattern = c.createPattern(tile, "repeat") ?? undefined;
    if (!pattern) return;
    patterns.set(c, pattern);
  }
  const frame = Math.floor(seconds * 12);
  f.layer(() => {
    c.translate(-((frame * 67) % 128), -((frame * 43) % 128));
    c.fillStyle = pattern;
    c.fillRect(0, 0, 668, 1088);
  }, 0.068);
}
