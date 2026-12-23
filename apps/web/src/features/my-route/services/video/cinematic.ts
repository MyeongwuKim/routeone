import { Frame, ease, mix, white, type Shot } from "./frame";
const black = "#090c0d";

/** 장면마다 반대 방향으로 사진을 천천히 이동하고 가장자리의 명도를 낮춘다. */
function picture(f: Frame, shot: Shot, t: number, side: number) {
  f.picture(shot, 0, 0, 540, 960, 1.015 + 0.102 * t, 0.5 + side * (t - 0.5) * 0.21);
  f.rect(0, 0, 540, 960, "#0619222c");
  const g = f.c.createRadialGradient(270, 425, 92, 270, 455, 550);
  g.addColorStop(0, "#0000");
  g.addColorStop(1, "#060c0fa4");
  f.rect(0, 0, 540, 960, g);
}

export function opening(f: Frame, t: number) {
  picture(f, f.shots[0], t, -1);
  f.rect(0, 0, 540, 960, "#0016244d");
  const matte = mix(337, 58, ease(t / 0.7));
  f.rect(0, 0, 540, matte, black);
  f.rect(0, 960 - matte, 540, matte, black);
  f.layer(
    () => {
      f.text(f.title, 270, 485, 94, white, 460, "italic");
      f.text(f.coverStats, 270, 554, 24, white, 454, "500");
    },
    ease(t / 0.25),
  );
  f.layer(() => f.text(f.range, 270, 765, 17, white, 450, "mono"), ease((t - 0.28) / 0.2));
}

/** 두 번째 사진이 있으면 홀수 장은 교차 전환하고 짝수 장은 화면을 둘로 나눈다. */
export function chapter(f: Frame, t: number, i: number, shot: Shot, extra?: Shot) {
  const { d, c } = f;
  picture(f, shot, t, i % 2 ? 1 : -1);
  const cut = ease((t - 0.39) / 0.23);
  const part = i % 2 && extra ? cut : 0;
  if (extra && part) {
    const y = 960 - 476 * part;
    f.picture(extra, 0, y - 18, 540, 498, 1.13 - 0.09 * t, 0.55);
    f.rect(0, y - 18, 540, 498, "#13202340");
    f.rect(0, y - 18, 540, 6, black);
  } else if (extra) f.layer(() => picture(f, extra, t, -1), cut);
  const border = 50 + 15 * ease(t);
  f.rect(0, 0, 540, border, black);
  f.rect(0, 960 - border, 540, border, black);
  const current = extra && cut > 0.5 ? extra : shot;
  f.layer(
    () => {
      c.shadowColor = "#001827be";
      c.shadowBlur = 10;
      f.text(
        [["I", "II", "III", "IV"][i], current.date.replaceAll("-", ". ")].filter(Boolean).join("    /    "),
        270,
        145,
        17,
        white,
        428,
        "mono",
      );
      const yy = 421 - 139 * part;
      f.text(d.showPlaces ? current.region || current.name : f.title, 270, yy, 67, white, 452, "italic");
      if (d.showPlaces && current.region !== current.name && current.region)
        f.text(current.name, 270, yy + 55, 26, white);
    },
    ease(t / 0.18) * (1 - (extra ? Math.sin(cut * Math.PI) : 0)),
  );
  if (!d.caption) return;
  f.layer(
    () => {
      const g = c.createLinearGradient(0, 690, 0, 900);
      g.addColorStop(0, "#0000");
      g.addColorStop(1, "#02050ac2");
      f.rect(0, 690, 540, 270 - border, g);
      f.text(d.caption, 270, 804, 24, white, 445, "500");
    },
    ease((t - 0.26) / 0.125) * (1 - ease((t - 0.89) / 0.1)),
  );
}

/** 엔딩의 집계 문구는 통계 설정에 따라 날짜로 대체한다. */
export function credits(f: Frame, t: number) {
  picture(f, f.shots[f.shots.length - 1], t, 1);
  f.rect(0, 0, 540, 960, "rgba(6,12,15," + (0.56 + 0.44 * ease((t - 0.59) / 0.4)) + ")");
  f.layer(
    () => {
      f.text(f.stamp, 270, 401, 91, white, 452, "italic");
      f.text(f.d.caption || f.title, 270, 480, 25, white, 440, "500");
      f.rect(246, 519, 48, 1, "#ece9db90");
      f.text(f.summary, 270, 576, 21, white, 444, "400");
      f.text("Masil", 270, 812, 27, white, 140, "italic bold");
    },
    ease(t / 0.24),
  );
}
