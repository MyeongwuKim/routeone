import { Frame, ease, mix, out, serial, shortDate, white, type Shot } from "./frame";

const night = "#071318",
  amber = "#ffdb9e";

/** 가로로 훑는 장면과 원경으로 물러나는 장면을 번갈아 놓고 자막 뒤만 어둡게 한다. */
function vista(f: Frame, shot: Shot, t: number, index: number, y = 0, height = 960) {
  const mode = index % 4;
  const zoom = mode === 2 ? 1.16 - 0.15 * t : mode === 0 ? 1.01 + 0.1 * t : 1.06;
  const focus = mode === 1 ? 0.27 + t * 0.46 : mode === 3 ? 0.73 - t * 0.46 : 0.5;
  f.picture(shot, 0, y, 540, height, zoom, focus);
  const g = f.c.createLinearGradient(0, y, 0, y + height);
  g.addColorStop(0, "#07131840");
  g.addColorStop(0.38, "#07131800");
  g.addColorStop(0.65, "#07131822");
  g.addColorStop(1, "#020d14ef");
  f.rect(0, y, 540, height, g);
}

export function opening(f: Frame, t: number) {
  vista(f, f.shots[0], t, 2);
  const matte = mix(290, 34, ease(t / 0.54));
  f.rect(0, 0, 540, matte, night);
  f.rect(0, 960 - matte, 540, matte, night);
  f.layer(
    () => {
      f.text("M A S I L    /    F I L M S", 270, 873, 16, white, 440, "mono");
      const y = 766 + 32 * (1 - out((t - 0.16) / 0.4));
      f.rect(36, y - 131, 58 * out(t * 2), 3, amber);
      f.text(f.range, 36, y - 87, 20, amber, 460, "mono", "left");
      f.text(f.title, 34, y, 63, white, 472, "italic", "left");
      f.text(f.coverStats, 36, y + 55, 22, white, 462, "500", "left");
    },
    ease((t - 0.16) / 0.26),
  );
}

/** 지명은 해당 사진 하단에 고정하고, 같은 지역이 이어지면 첫 사진에만 지역을 쓴다. */
function location(f: Frame, shot: Shot, bottom: number, index: number) {
  const previous = f.shots[index - 1];
  const region =
    f.d.showPlaces && shot.region !== shot.name && shot.region !== previous?.region ? shot.region : "";
  const meta = [serial(index), shortDate(shot.date)].filter(Boolean).join("   /   ");
  const name = f.d.showPlaces ? shot.name || shot.region : "";
  const y = bottom - (name ? 101 : 49) - 32 * ease((bottom - 476) / 484);
  f.rect(36, y - 15, 22, 2, amber);
  f.text(meta, 72, y - 7, 18, amber, 206, "mono", "left");
  f.text(region, 502, y - 7, 20, white, 214, "600", "right");
  f.text(name, 34, y + 55, 37, white, 470, "italic", "left");
}

/** 두 장을 함께 보여 줄 때는 위 사진의 구도를 좁히면서 아래 사진을 펼친다. */
export function chapter(f: Frame, t: number, i: number, shot: Shot, extra?: Shot) {
  const index = f.shots.indexOf(shot);
  const reveal = extra ? ease((t - 0.26) / 0.28) : 0;
  const split = i % 2 === 1;
  const bottom = split ? 960 - 484 * reveal : 960;
  vista(f, shot, t, index, 0, bottom);
  f.layer(() => location(f, shot, bottom, index), ease(t / 0.17) * (split ? 1 : 1 - reveal));
  if (extra && reveal > 0) {
    if (split) {
      f.rect(0, bottom, 540, 8, night);
      vista(f, extra, t, index + 1, bottom + 8, 476);
      f.layer(() => location(f, extra, 960, index + 1), ease((reveal - 0.65) / 0.35));
    } else {
      f.layer(() => vista(f, extra, t, index + 1), reveal);
      f.layer(() => location(f, extra, 960, index + 1), ease((reveal - 0.55) / 0.45));
    }
  }
}

/** 마지막 사진을 서서히 닫고 한 줄 기록과 여행 정보를 크레딧으로 남긴다. */
export function credits(f: Frame, t: number) {
  vista(f, f.shots[f.shots.length - 1], t, 2);
  f.layer(() => f.rect(0, 0, 540, 960, night), 0.38 + 0.62 * ease(t / 0.86));
  const y = 542 - 154 * ease(t);
  f.layer(
    () => {
      f.text(f.stamp, 270, y - 88, 26, amber, 440, "mono");
      f.text(f.d.caption.trim() || f.title, 270, y, 44, white, 462, "italic");
      f.rect(240, y + 51, 60, 2, amber);
      f.text(f.summary, 270, y + 109, 22, white, 456, "500");
    },
    ease(t / 0.24),
  );
  f.layer(() => f.text("Masil", 270, 838, 40, white, 160, "italic bold"), ease((t - 0.35) / 0.32));
}
