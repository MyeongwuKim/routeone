import { Buffer } from "node:buffer";
import { UserFacingError } from "../../graphql/userFacingError.js";

const MAX_POSTER_IMAGE_PROXY_BYTES = 8 * 1024 * 1024;

/** 인증 사진 CDN과 관광공사의 공개 이미지 경로만 서버에서 읽는다. */
function assertPosterImageProxyUrl(imageUrl: string) {
  const url = new URL(imageUrl);
  const tourPhoto = url.hostname === "tong.visitkorea.or.kr" &&
    !url.search && !url.hash &&
    /^\/cms\/resource(?:_photo)?\/\d+\/\d+_image\d+_\d+\.(?:jpe?g|png|webp)$/i.test(url.pathname);

  if (url.protocol !== "https:" || url.port || url.username || url.password ||
      (url.hostname !== "imagedelivery.net" && !tourPhoto)) {
    throw new UserFacingError("포토카드에 사용할 수 없는 이미지 URL입니다.");
  }

  return url;
}

/** 브라우저에서 직접 읽을 수 없는 사진을 읽되 리디렉션과 크기 제한을 넘는 응답은 거부한다. */
export async function fetchPosterImageDataUrl(imageUrl: string) {
  const url = assertPosterImageProxyUrl(imageUrl.trim());
  const response = await fetch(url, {
    headers: {
      Accept: "image/avif,image/webp,image/png,image/jpeg,image/*,*/*",
    },
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });

  const contentType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (!response.ok || !response.body || !contentType || !/^image\/(?:avif|webp|png|jpe?g|gif)$/.test(contentType)) {
    await response.body?.cancel();
    return null;
  }

  const oversized = new UserFacingError("포토카드 이미지가 너무 큽니다.");
  if (Number(response.headers.get("content-length")) > MAX_POSTER_IMAGE_PROXY_BYTES) {
    await response.body.cancel();
    throw oversized;
  }

  // 길이가 누락되거나 압축된 응답도 실제로 읽은 바이트 수로 제한한다.
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > MAX_POSTER_IMAGE_PROXY_BYTES) {
      await reader.cancel();
      throw oversized;
    }
    chunks.push(value);
  }
  if (!bytes) return null;
  const mime = contentType === "image/jpg" ? "image/jpeg" : contentType;
  return `data:${mime};base64,${Buffer.concat(chunks, bytes).toString("base64")}`;
}
