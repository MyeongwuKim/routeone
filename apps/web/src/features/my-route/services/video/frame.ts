import type { TravelVideoDraft, TravelVideoPhoto } from "../../models/travelVideo";

export type Stop = TravelVideoDraft["stops"][number];
export type Shot = { photo?: TravelVideoPhoto; name: string; date: string; region: string };
export const ink = "#103e33",
  cream = "#fff9e9",
  gold = "#ffd089",
  white = "#fffef8";
export const stock = "#f4e7ca",
  coffee = "#432b20",
  red = "#af4625",
  film = "#241b18";
export const clamp = (t: number) => Math.min(1, Math.max(0, t));
export const ease = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));
export const out = (t: number) => 1 - (1 - clamp(t)) ** 3;
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const serial = (i: number) => String(i + 1).padStart(2, "0");
export const shortDate = (s: string) => s.replace(/^\d{4}-/, "").replaceAll("-", ". ");

/** 한 프레임에서 공유할 날짜와 선택 사진을 정리한다. 후보 사진은 출력에 사용하지 않는다. */
export class Frame {
  c: CanvasRenderingContext2D;
  d: TravelVideoDraft;
  images: ReadonlyMap<string, HTMLImageElement>;
  shots: Shot[];
  range: string;
  stamp: string;
  title: string;
  /** 월·연 결산 표지에만 쓰는 자동 집계 문구. 여행과 DAY의 날짜는 range로 한 번만 그린다. */
  coverStats: string;
  summary: string;
  longest?: Stop;
  constructor(
    ctx: CanvasRenderingContext2D,
    d: TravelVideoDraft,
    images: ReadonlyMap<string, HTMLImageElement>,
  ) {
    this.c = ctx;
    this.d = d;
    this.images = images;
    const photos = d.photos.slice(0, 8);
    let first = "",
      last = "";
    for (const s of d.stops) {
      if (s.date && (!first || s.date < first)) first = s.date;
      if (s.date > last) last = s.date;
      if (s.stayMinutes && s.stayMinutes > (this.longest?.stayMinutes ?? 0)) this.longest = s;
    }
    first ||= photos[0]?.date || "";
    last ||= photos.at(-1)?.date || first;
    this.range =
      first.replaceAll("-", ". ") +
      (first && last && last !== first
        ? "  —  " + (first.slice(0, 4) === last.slice(0, 4) ? shortDate(last) : last.replaceAll("-", ". "))
        : "");
    this.stamp = (d.scope === "month" ? first.slice(0, 7).replace("-", ".") : first.slice(0, 4)) || "Masil";
    const fallback = d.english
      ? { trip: "My trip", day: "A day away", month: "Month in review", year: "Year in review" }
      : { trip: "나의 여행", day: "여행의 하루", month: "이달의 여행", year: "올해의 여행" };
    this.title = d.title.trim() || fallback[d.scope];
    this.shots = photos.map((photo) => ({
      photo,
      name: photo.label,
      region: photo.region,
      date: photo.date,
    }));
    if (!photos.length) {
      const count = d.showPlaces ? Math.min(4, d.stops.length) : 0;
      for (let i = 0; i < count; i++) {
        const stop = d.stops[Math.round((i * (d.stops.length - 1)) / Math.max(1, count - 1))];
        this.shots.push({ name: stop.title, date: stop.date, region: stop.region });
      }
      if (!count) this.shots.push({ name: this.title, date: first, region: "" });
    }
    const n = d.stops.length,
      m = photos.length,
      r = d.tripCount;
    const period = d.scope === "month" || d.scope === "year";
    this.coverStats = period && d.showStats ? d.subtitle : "";
    this.summary = d.showStats
      ? (d.english
          ? [
              r + " trip" + (r === 1 ? "" : "s"),
              n + " stop" + (n === 1 ? "" : "s"),
              m + " photo" + (m === 1 ? "" : "s"),
            ]
          : ["여행 " + r + "번", "방문 " + n + "곳", "사진 " + m + "장"]
        )
          .slice(period ? 0 : 1)
          .join("    ·    ")
      : this.range;
  }

  /** 같은 날 같은 장소를 재방문해도 해당 방문에 연결된 선택 사진만 사용한다. */
  shotFor(stop: Stop) {
    if (!stop.id) return undefined;
    return this.shots.find(({ photo }) => photo?.stopId === stop.id);
  }

  /** 회전·클리핑·투명도를 현재 그리기 블록에만 적용한다. */
  layer(draw: () => void, alpha = 1) {
    if (alpha <= 0) return;
    this.c.save();
    try {
      this.c.globalAlpha *= clamp(alpha);
      draw();
    } finally {
      this.c.restore();
    }
  }
  rise(t: number, draw: () => void) {
    this.layer(() => {
      this.c.translate(0, 40 * (1 - out(t)));
      draw();
    }, out(t));
  }
  rect(x: number, y: number, w: number, h: number, color: string | CanvasGradient) {
    this.c.fillStyle = color;
    this.c.fillRect(x, y, w, h);
  }
  dot(x: number, y: number, r: number, color: string) {
    const c = this.c;
    c.beginPath();
    c.arc(x, y, r, 0, 2 * Math.PI);
    c.fillStyle = color;
    c.fill();
  }
  /** 사용자 문구는 줄바꿈을 접고 실제 글꼴 폭에 맞춰 줄인다. 최소 크기에서도 넘치면 끝을 생략한다. */
  text(
    value: string,
    x: number,
    y: number,
    size: number,
    color = cream,
    width = 454,
    font = "700",
    align: CanvasTextAlign = "center",
  ) {
    const c = this.c;
    let s = value.replace(/\s+/g, " ").trim();
    if (!s) return;
    // 한글이 섞인 제목과 지명은 합성 기울임을 피하고 영문 제목만 세리프 이탤릭을 유지한다.
    if (this.d.style === "cinematic" && font.includes("italic") && /\p{Script=Hangul}/u.test(s)) {
      font = "600";
    }
    const family =
      font === "mono"
        ? "monospace"
        : font.includes("italic")
          ? 'Georgia,"Nanum Myeongjo",serif'
          : 'Pretendard,"Apple SD Gothic Neo",system-ui,sans-serif';
    const setSize = (px: number) => {
      c.font = (font === "mono" ? "bold" : font) + " " + px + "px " + family;
    };
    setSize(size);
    const measured = c.measureText(s).width;
    if (measured > width) {
      setSize(Math.max(Math.min(18, size), Math.floor((size * width) / measured)));
      if (c.measureText(s).width > width) {
        const chars = Array.from(s);
        let low = 0,
          high = chars.length;
        while (low + 1 < high) {
          const mid = (low + high) >> 1;
          if (c.measureText(chars.slice(0, mid).join("") + "…").width <= width) low = mid;
          else high = mid;
        }
        s = chars.slice(0, low).join("") + "…";
      }
    }
    c.textAlign = align;
    c.fillStyle = color;
    c.fillText(s, x, y, width);
  }
  /** 원본 비율을 유지해 프레임을 채운다. 로드되지 않은 사진은 같은 구도의 산과 해로 대체한다. */
  picture(shot: Shot, x = 0, y = 0, w = 540, h = 960, zoom = 1, focus = 0.5) {
    const c = this.c,
      img = shot.photo && this.images.get(shot.photo.id);
    const iw = img?.naturalWidth ?? img?.width,
      ih = img?.naturalHeight ?? img?.height;
    if (img && iw && ih && img.complete !== false) {
      const scale = Math.max(w / iw, h / ih) * zoom;
      c.drawImage(img, (iw - w / scale) * focus, (ih - h / scale) / 2, w / scale, h / scale, x, y, w, h);
      return;
    }
    this.layer(() => {
      c.translate(x, y);
      c.beginPath();
      c.rect(0, 0, w, h);
      c.clip();
      const sky = c.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#709d9e");
      sky.addColorStop(0.68, "#ffe1b1");
      this.rect(0, 0, w, h, sky);
      this.dot(w * (0.62 + focus * 0.2), h * (0.35 - (zoom - 1) * 0.5), Math.min(w, h) * 0.105, "#fff4ce");
      ["#88a69a", "#507d75", "#224d47"].forEach((color, i) => {
        c.beginPath();
        c.moveTo(0, h);
        for (let j = 0; j <= 36; j++) {
          const a = j * 0.21 + i * 2 + zoom * 3;
          c.lineTo((j * w) / 36, h * (0.54 + i * 0.12 + 0.07 * Math.sin(a) + 0.015 * Math.cos(a * 3)));
        }
        c.lineTo(w, h);
        c.fillStyle = color;
        c.fill();
      });
    });
  }
}
