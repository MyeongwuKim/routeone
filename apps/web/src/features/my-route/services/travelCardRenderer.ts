import { drawCardArtwork, drawCardMount } from "./travelCardArtwork";
import { drawTravelRecord } from "./travelCardRecord";
import { fetchImageAsDataUrl } from "../routeCompletionPoster";
import { loadAlbumPhoto } from "../utils/travelLocalMedia";
import type { TravelCardBackground, TravelCardDraft, TravelCardPhoto, TravelCardStyle } from "../models/travelCard";
import { getTravelCardPhotoFrames, getTravelCardPhotoLayout, getTravelCardRecordOptions, type TravelCardFrame, TRAVEL_CARD_PHOTO_BACKGROUND } from "../utils/travelCardPhotoLayout";

export { getTravelCardPhotoFrames, getTravelCardRecordOptions, type TravelCardFrame } from "../utils/travelCardPhotoLayout";
export type TravelCardErrors = { title?: "empty" | "long"; caption?: "long"; photos?: "empty" | "failed" };
export type TravelCardImage = {
  dataUrl: string | null;
  fileName: string;
  mimeType: "image/png";
  errors: TravelCardErrors;
  missingPhotoIds: string[];
  photoIds: string[];
};

const FONT = '"Pretendard", "Apple SD Gothic Neo", sans-serif';
const META_FONT = `500 32px ${FONT}`;
const PALETTES = {
  paper: { paper: "#fffefa", ink: "#123f34", accent: "#ce7341", tint: "#e6e7da" },
  sea: { paper: "#e2f1f5", ink: "#10475a", accent: "#217f99", tint: "#b9dce7" },
  forest: { paper: "#e3ecdf", ink: "#123f34", accent: "#608449", tint: "#b9cfb4" },
  sunset: { paper: "#ffeadc", ink: "#682f29", accent: "#dc663d", tint: "#f4c5ae" },
  lavender: { paper: "#f1ebfc", ink: "#443463", accent: "#8954af", tint: "#dacdf0" },
  dawn: { paper: "#f8eef0", ink: "#353655", accent: "#c15c70", tint: "#d2d8ed" },
  custom: { paper: "#fffefa", ink: "#123f34", accent: "#ce7341", tint: "#e6e7da" },
} satisfies Record<TravelCardBackground, Record<string, string>>;
type Palette = typeof PALETTES[TravelCardBackground];

/** 글꼴을 불러온 후 실제 출력 폭 안에서만 크기를 줄인다. 최소 크기에서도 넘치면 편집기에 오류를 알린다. */
function fitFont(ctx: CanvasRenderingContext2D, text: string, width: number, weight: number, max: number, min: number) {
  for (let size = max; size >= min; size -= 2) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    if (ctx.measureText(text).width <= width) return ctx.font;
  }
}

/** 사진 안쪽에는 장식을 겹치지 않고, 인화지와 필름 가장자리 또는 엽서 소인을 먼저 그린다. */
function drawPaper(ctx: CanvasRenderingContext2D, style: TravelCardStyle, palette: Palette, background?: HTMLImageElement) {
  const { paper, ink, accent, tint } = palette;
  ctx.save();
  if (background) {
    const scale = Math.max(1080 / background.naturalWidth, 1350 / background.naturalHeight);
    const width = background.naturalWidth * scale;
    const height = background.naturalHeight * scale;
    ctx.drawImage(background, (1080 - width) / 2, (1350 - height) / 2, width, height);
    ctx.globalAlpha = 0.68;
  }
  ctx.fillStyle = style === "polaroid" ? tint : paper;
  ctx.fillRect(0, 0, 1080, 1350);
  ctx.globalAlpha = 1;
  if (style === "film") {
    ctx.fillStyle = "#192522";
    ctx.fillRect(24, 32, 1032, 944);
    ctx.fillStyle = paper;
    for (let i = 0; i < 18; i++) {
      for (const x of [44, 1006]) {
        ctx.fillRect(x, 68 + i * 50, 30, 22);
      }
    }
    ctx.fillStyle = "#f7bd70";
    ctx.font = "bold 22px monospace";
    ctx.fillText("MASIL   35 mm", 94, 65);
    ctx.textAlign = "right";
    ctx.fillText("01  ▶", 986, 961);
  } else if (style === "polaroid") {
    ctx.shadowColor = "#19252238";
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 14;
    ctx.fillStyle = "#fffefa";
    ctx.fillRect(64, 86, 952, 1180);
    ctx.shadowColor = "transparent";
    ctx.translate(540, 82);
    ctx.rotate(-0.045);
    ctx.globalAlpha = 0.34;
    ctx.fillStyle = accent;
    ctx.fillRect(-142, -28, 284, 56);
  } else if (style === "postcard") {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 8]);
    ctx.strokeRect(28, 28, 1024, 1294);
    ctx.setLineDash([]);
    ctx.fillStyle = ink;
    ctx.font = "italic bold 64px Georgia, serif";
    ctx.fillText("Masil", 60, 126);
    // 세 줄의 물결과 둥근 소인 안에 해와 산을 넣는다.
    ctx.beginPath();
    ctx.arc(954, 102, 48, 0, 2 * Math.PI);
    for (const y of [86, 102, 118]) {
      ctx.moveTo(732, y);
      ctx.bezierCurveTo(792, y - 26, 842, y + 26, 914, y);
    }
    ctx.stroke();
    ctx.translate(954, 100);
    drawLandscape(ctx, palette);
  }
  ctx.restore();
}

/** 오른쪽 아래 서명과 엽서 소인에 같은 산 능선과 해를 사용한다. */
function drawLandscape(ctx: CanvasRenderingContext2D, { accent, ink }: Palette) {
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(12, -10, 10, 0, 2 * Math.PI);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-32, 16);
  ctx.lineTo(-10, -10);
  ctx.lineTo(6, 8);
  ctx.lineTo(17, 0);
  ctx.lineTo(32, 16);
  ctx.closePath();
  ctx.fillStyle = ink;
  ctx.fill();
}

function drawLettering(ctx: CanvasRenderingContext2D, draft: TravelCardDraft, palette: Palette, titleFont: string, bodyFont: string) {
  const { style = "magazine" } = draft;
  const centered = style === "polaroid" || style === "postcard";
  const x = centered ? 540 : 54;
  const caption = draft.caption.trim();
  const labels = [draft.locationLabel, draft.dateLabel].filter(Boolean);
  const metadata = draft.title.trim() === labels.join(" · ") ? "" : labels.join("  ·  ");
  ctx.save();
  ctx.fillStyle = palette.ink;
  ctx.textAlign = centered ? "center" : "left";
  ctx.font = titleFont;
  const titleY = style === "polaroid" ? 1044 : 1082;
  ctx.fillText(draft.title.trim(), x, titleY + (caption ? 0 : 34));
  if (caption) {
    ctx.font = bodyFont;
    ctx.fillText(caption, x, titleY + 72);
  }
  ctx.font = META_FONT;
  if (centered) {
    const y = style === "polaroid" ? 1210 : 1260;
    if (metadata) {
      ctx.fillStyle = palette.accent;
      ctx.fillRect(500, y - 60, 80, 4);
      ctx.fillStyle = palette.ink;
      ctx.fillText(metadata, x, y, 880);
    }
    if (style === "polaroid") {
      ctx.font = "italic bold 36px Georgia, serif";
      ctx.fillText("Masil", x, 1322);
    }
  } else {
    ctx.fillStyle = palette.tint;
    ctx.fillRect(54, 1204, 972, 3);
    ctx.fillStyle = palette.accent;
    ctx.fillRect(54, 1204, 90, 3);
    ctx.fillStyle = palette.ink;
    ctx.fillText(metadata, x, 1284, 740);
    ctx.textAlign = "right";
    ctx.font = "italic bold 48px Georgia, serif";
    ctx.fillText("Masil", 1026, 1286);
    ctx.translate(842, 1268);
    drawLandscape(ctx, palette);
  }
  ctx.restore();
}

async function loadPhoto(photo: TravelCardPhoto) {
  const source = await fetchImageAsDataUrl(photo.url);
  if (!source) throw new Error("Photo could not be loaded.");
  const image = new Image();
  image.src = source;
  await image.decode();
  if (!image.naturalWidth || !image.naturalHeight) throw new Error("Photo is empty.");
  return { photo, image };
}

/**
 * 초안의 인증 사진 후보를 기록 순서대로 읽어 사용 가능한 사진을 최대 네 장 선택한다.
 * 실패 후보는 ID로 반환하고, 세션이 끝났으면 다음 후보 묶음을 더 읽지 않는다.
 */
export async function prepareTravelCardDraft(draft: TravelCardDraft, isCurrent = () => true) {
  const photos: TravelCardPhoto[] = [];
  const missingPhotoIds: string[] = [];
  // 페이지 관리자가 이미 읽은 후보를 제외해 전달하므로 매번 첫 후보부터 확인한다.
  let cursor = 0;
  while (cursor < draft.candidates.length && photos.length < 4 && isCurrent()) {
    const batch = draft.candidates.slice(cursor, cursor + 4 - photos.length);
    const results = await Promise.allSettled(batch.map(loadPhoto));
    results.forEach((result, index) => {
      if (result.status === "fulfilled") photos.push(result.value.photo);
      else missingPhotoIds.push(batch[index].id);
    });
    cursor += batch.length;
  }
  return { draft: { ...draft, photos }, missingPhotoIds };
}

function drawPhoto(context: CanvasRenderingContext2D, image: HTMLImageElement, photo: TravelCardPhoto, frame: TravelCardFrame) {
  const { x, y, width, height } = getTravelCardPhotoLayout({ width: image.naturalWidth, height: image.naturalHeight }, frame, photo);
  context.save();
  context.beginPath();
  context.rect(frame.x, frame.y, frame.width, frame.height);
  // 전체 보기 여백은 배경 테마와 무관하게 크롭 화면의 아이보리색을 유지한다.
  context.fillStyle = TRAVEL_CARD_PHOTO_BACKGROUND;
  context.fill();
  context.clip();
  context.drawImage(image, frame.x + x, frame.y + y, width, height);
  context.restore();
}

/**
 * 현재 선택한 사진·초점 위치·배율·문구를 실제 PNG 한 장으로 만든다. 원본과 방문 기록은 변경하지 않는다.
 * 한 줄을 넘는 입력이나 사진과 표시할 방문 기록이 모두 없는 경우 dataUrl 없이 입력 오류를 돌려준다.
 * 일부 사진만 실패하면 성공한 사진으로 재배치하고 누락 ID를 반환해 재시도·교체 안내에 사용한다.
 */
export async function renderTravelCard(draft: TravelCardDraft): Promise<TravelCardImage> {
  const isDay = draft.dayIndex !== undefined;
  const { style = isDay ? "journal" : "magazine", background = "paper", pageIndex = 0 } = draft;
  const { stops, showPlaces, showRoute } = getTravelCardRecordOptions(draft);
  const hasRecord = showPlaces || showRoute;
  await Promise.allSettled([
    document.fonts.load(`700 76px ${FONT}`, draft.title || "마실"),
    document.fonts.load(`400 40px ${FONT}`, draft.caption || "Masil"),
    document.fonts.load(META_FONT, draft.locationLabel + draft.dateLabel + (showPlaces ? stops.map(stop => stop.title).join("") : "")),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas context is unavailable.");
  const errors: TravelCardErrors = {};
  const width = style === "polaroid" ? 880 : style === "postcard" ? 960 : 972;
  const titleFont = fitFont(context, draft.title.trim(), width, 700, 76, 52);
  const bodyFont = fitFont(context, draft.caption.trim(), width, 400, 40, 30);
  if (!draft.title.trim()) errors.title = "empty";
  else if (/[\r\n]/.test(draft.title) || !titleFont) errors.title = "long";
  if (/[\r\n]/.test(draft.caption) || !bodyFont) errors.caption = "long";
  if (!draft.photos.length && !hasRecord) errors.photos = "empty";
  const daySuffix = isDay ? `-day-${String(draft.dayIndex).padStart(2, "0")}` : "";
  const pageSuffix = pageIndex > 0 ? `-page-${pageIndex + 1}` : "";
  const fileName = `masil-travel-${draft.routeId.slice(0, 12).replace(/[^a-zA-Z0-9-]/g, "")}${daySuffix}${pageSuffix}.png`;
  const base = { dataUrl: null, fileName, mimeType: "image/png" as const, errors, missingPhotoIds: [] as string[], photoIds: [] as string[] };
  if (Object.keys(errors).length || !titleFont || !bodyFont) return base;

  const results = await Promise.allSettled(draft.photos.slice(0, 4).map(loadPhoto));
  const loaded: Awaited<ReturnType<typeof loadPhoto>>[] = [];
  results.forEach((result, index) => {
    if (result.status === "fulfilled") loaded.push(result.value);
    else base.missingPhotoIds.push(draft.photos[index].id);
  });
  if (!loaded.length && !hasRecord) return { ...base, errors: { photos: "failed" } };

  const palette = PALETTES[background];
  let backdrop: HTMLImageElement | undefined;
  if (background === "custom" && draft.customBackgroundDataUrl?.startsWith("data:image/")) {
    backdrop = new Image();
    backdrop.src = draft.customBackgroundDataUrl;
    await backdrop.decode();
  }
  drawPaper(context, style, palette, backdrop);
  drawCardArtwork(context, style, palette, draft);
  const frames = getTravelCardPhotoFrames(loaded.length, style, showPlaces, showRoute);
  loaded.forEach(({ image, photo }, index) => {
    drawCardMount(context, style, frames[index], index);
    drawPhoto(context, image, photo, frames[index]);
  });
  if (hasRecord) drawTravelRecord(context, stops, style, palette, showPlaces, showRoute, loaded.length > 0, pageIndex);
  drawLettering(context, draft, palette, titleFont, bodyFont);
  return { ...base, dataUrl: canvas.toDataURL("image/png"), photoIds: loaded.map(item => item.photo.id) };
}

/** 카드와 영상의 앨범 원본을 검증하고 방향과 비율을 유지한 최대 1920px 로컬 사진으로 줄인다. */
export async function prepareTravelCardAlbumPhoto(photo: File | string) {
  const image = await loadAlbumPhoto(photo);
  const { naturalWidth: width, naturalHeight: height } = image;
  const canvas = document.createElement("canvas");
  try {
    const scale = Math.min(1, 1920 / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas context is unavailable.");
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.9);
  } finally {
    canvas.width = canvas.height = 0;
  }
}
