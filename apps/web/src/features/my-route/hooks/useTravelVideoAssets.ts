import { useEffect, useState } from "react";
import type { TravelVideoPhoto } from "../models/travelVideo";
import { fetchImageAsDataUrl } from "../routeCompletionPoster";

/** WebView에 여러 장을 함께 올리므로 초고해상도 원본은 출력용 크기로 줄여 보관한다. */
async function decodeVideoPhoto(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const ratio = 1920 / Math.max(image.naturalWidth, image.naturalHeight);
  if (ratio >= 1) return image;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
  try {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Video photo canvas unavailable");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.src = canvas.toDataURL("image/jpeg", 0.91);
    await image.decode();
    return image;
  } finally {
    canvas.width = canvas.height = 0;
  }
}

/** 선택 사진만 두 장씩 읽고, 편집 대상에서 빠진 원본은 다음 로딩에 보관하지 않는다. */
export function useTravelVideoAssets(photos: TravelVideoPhoto[]) {
  const [attempt, setAttempt] = useState(0);
  const [assets, setAssets] = useState<{
    photos: TravelVideoPhoto[];
    images: Map<string, HTMLImageElement>;
    attempt: number;
  }>();
  const images = assets?.images;
  const ready = assets?.photos === photos && assets.attempt === attempt;
  useEffect(() => {
    if (ready) return;
    let active = true;
    async function load() {
      const next = new Map<string, HTMLImageElement>();
      for (let i = 0; i < photos.length && active; i += 2) {
        await Promise.allSettled(
          photos.slice(i, i + 2).map(async (photo) => {
            const existing = images?.get(photo.id);
            if (existing) return next.set(photo.id, existing);
            const url = await fetchImageAsDataUrl(photo.src);
            if (!active || !url) return;
            const image = await decodeVideoPhoto(url);
            if (active) next.set(photo.id, image);
          }),
        );
      }
      if (active) setAssets({ photos, images: next, attempt });
    }
    void load();
    return () => {
      active = false;
    };
  }, [attempt, photos, images, ready]);
  return { images: ready ? images : undefined, retry: () => setAttempt((v) => v + 1) };
}
