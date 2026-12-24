import type { TravelCardDraft } from "../models/travelCard";
import { getTravelCardContentFrame, TRAVEL_CARD_RECORD_HEIGHT, type TravelCardFrame } from "../utils/travelCardPhotoLayout";
import type { CardPalette } from "./travelCardArtwork";

type Stops = NonNullable<TravelCardDraft["stops"]>;
type Point = { x: number; y: number };
type Context = CanvasRenderingContext2D;
const FONT = '"Pretendard", "Apple SD Gothic Neo", sans-serif';

/** 평균 위도에서 경도 한 도의 길이를 보정한 뒤 가로·세로에 같은 축척을 적용한다. */
export function projectTravelStops(stops: Stops, frame: TravelCardFrame) {
  const valid = stops.flatMap(({ lat, lng, dayIndex }, index) =>
    Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
      ? [{ lat, lng, dayIndex, index }] : []);
  if (!valid.length) return [];
  const latitudes = valid.map(stop => stop.lat);
  const longitudes = valid.map(stop => stop.lng);
  const south = Math.min(...latitudes), north = Math.max(...latitudes);
  const west = Math.min(...longitudes), east = Math.max(...longitudes);
  const latitude = (south + north) / 2;
  const correction = Math.cos(latitude * Math.PI / 180);
  const scale = Math.min(frame.width / ((east - west) * correction || 1e-10), frame.height / (north - south || 1e-10));
  return valid.map(({ lat, lng, dayIndex, index }) => ({
    index, dayIndex,
    x: frame.x + frame.width / 2 + (lng - (west + east) / 2) * correction * scale,
    y: frame.y + frame.height / 2 - (lat - latitude) * scale,
  }));
}

/** 실제 경로의 꼭짓점은 유지하고 겹친 번호만 가장 가까운 빈 자리로 옮긴다. */
function placeNumbers(points: Point[], frame: TravelCardFrame) {
  const placed: Point[] = [];
  for (const point of points) {
    const free = (p: Point) => placed.every(other => Math.hypot(other.x - p.x, other.y - p.y) >= 48);
    let nearest = point;
    if (!free(point)) {
      let distance = Infinity;
      for (let y = frame.y; y <= frame.y + frame.height; y += 12) {
        for (let x = frame.x; x <= frame.x + frame.width; x += 12) {
          const d = Math.hypot(x - point.x, y - point.y);
          if (d < distance && free({ x, y })) {
            nearest = { x, y };
            distance = d;
          }
        }
      }
    }
    placed.push(nearest);
  }
  return placed;
}

function number(ctx: Context, p: Point, value: number, colors: CardPalette) {
  ctx.fillStyle = colors.ink;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = colors.paper;
  ctx.textAlign = "center";
  ctx.font = `700 25px ${FONT}`;
  ctx.fillText(String(value), p.x, p.y + 9, 34);
}

function line(ctx: Context, from: Point, to: Point) {
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
}

function drawMap(ctx: Context, stops: Stops, box: TravelCardFrame, colors: CardPalette, offset: number) {
  ctx.fillStyle = colors.tint;
  ctx.fillRect(box.x, box.y, box.width, box.height);
  ctx.fillStyle = colors.paper;
  for (let y = 16; y < box.height; y += 26) {
    for (let x = 16; x < box.width; x += 26) ctx.fillRect(box.x + x, box.y + y, 4, 4);
  }
  const frame = { x: box.x + 38, y: box.y + 38, width: box.width - 76, height: box.height - 76 };
  const points = projectTravelStops(stops, frame);
  const labels = placeNumbers(points, frame);
  ctx.strokeStyle = colors.accent;
  ctx.lineWidth = 7;
  points.forEach((point, i) => {
    const prev = points[i - 1];
    if (prev && prev.dayIndex === point.dayIndex && prev.index + 1 === point.index) line(ctx, prev, point);
  });
  ctx.strokeStyle = colors.ink;
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  points.forEach((point, i) => {
    if (labels[i] !== point) line(ctx, point, labels[i]);
  });
  points.forEach((point, i) => number(ctx, labels[i], offset + point.index + 1, colors));
}

/** 사진이 없으면 방문 기록이 전체 지면을 쓴다. 목록과 지도는 같은 페이지의 방문 번호를 공유한다. */
export function drawTravelRecord(ctx: Context, stops: Stops, style: NonNullable<TravelCardDraft["style"]>,
  colors: CardPalette, showPlaces: boolean, showRoute: boolean, hasPhotos: boolean, page: number) {
  const frame = getTravelCardContentFrame(style);
  const height = hasPhotos ? TRAVEL_CARD_RECORD_HEIGHT : frame.height;
  const y = frame.y + frame.height - height;
  const offset = page * 6;
  ctx.save();
  ctx.fillStyle = colors.paper;
  ctx.fillRect(frame.x, y, frame.width, height);
  const both = showRoute && showPlaces;
  const mapWidth = both ? Math.floor(frame.width * 0.4) : frame.width;
  if (showRoute) drawMap(ctx, stops, { x: frame.x, y, width: mapWidth, height }, colors, offset);
  if (showPlaces) {
    const left = frame.x + (both ? mapWidth : 0);
    const width = frame.width - (left - frame.x);
    const row = (height - 28) / stops.length;
    stops.forEach((stop, i) => {
      const center = y + 14 + row * (i + 0.5);
      const size = both ? 29 : hasPhotos ? 32 : 40;
      number(ctx, { x: left + 44, y: center }, offset + i + 1, colors);
      ctx.fillStyle = colors.ink;
      ctx.textAlign = "left";
      ctx.font = `500 ${size}px ${FONT}`;
      const chars = Array.from(stop.title);
      let title = stop.title;
      while (chars.length && ctx.measureText(title).width > width - 104) {
        chars.pop();
        title = chars.join("") + "…";
      }
      ctx.fillText(title, left + 82, center + size * 0.34, width - 104);
      if (i > 0) {
        ctx.fillStyle = colors.tint;
        ctx.fillRect(left + 82, center - row / 2, width - 104, 2);
      }
    });
  }
  ctx.restore();
}
