import sharp from "sharp";
import { UserFacingError } from "../../graphql/userFacingError.js";

// Cloudflare Images의 저장 한도와 앱에서 JPEG로 변환할 때의 긴 변 한도를 함께 적용한다.
const MAX_BYTES = 10_000_000;
const MAX_SIDE = 1280;
const MAX_CONCURRENT_CHECKS = 4;
let activeChecks = 0;

function invalidPhoto() {
  return new UserFacingError("긴 변이 1280px 이하이고 10MB를 넘지 않는 JPEG 사진을 선택해 주세요.");
}

/** 원본을 별도 파일로 남기지 않고, 응답 길이가 없거나 달라도 실제 수신량을 제한한다. */
async function readImage(response: Response) {
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new UserFacingError("사진을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.");
  }
  if (Number(response.headers.get("content-length")) > MAX_BYTES) {
    await response.body.cancel();
    throw invalidPhoto();
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw invalidPhoto();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, size);
}

/** 앱이 올린 단일 JPEG만 허용하며, 헤더를 읽은 뒤 픽셀 디코딩까지 성공해야 한다. */
export async function validateVisitPhotoJpeg(bytes: Buffer) {
  if (bytes.length > MAX_BYTES || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff ||
      bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) throw invalidPhoto();

  try {
    const image = sharp(bytes, { failOn: "warning", limitInputPixels: MAX_SIDE * MAX_SIDE });
    const { format, width, height, pages } = await image.metadata();
    if (format === "jpeg" && width <= MAX_SIDE && height <= MAX_SIDE && (pages ?? 1) === 1) {
      await image.raw().toBuffer();
      return;
    }
  } catch {
    throw invalidPhoto();
  }
  throw invalidPhoto();
}

/** 발급 소유권이 확인된 ID만 Cloudflare 계정 API에서 읽는다. 검사 실패 시 저장과 공개를 중단한다. */
export async function validateUploadedVisitPhoto(
  config: { accountId: string; token: string },
  imageId: string,
  signal = AbortSignal.timeout(8_000)
) {
  if (activeChecks >= MAX_CONCURRENT_CHECKS) {
    throw new UserFacingError("사진을 확인 중이에요. 잠시 후 다시 시도해 주세요.");
  }
  activeChecks++;
  try {
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(config.accountId)}/images/v1/${encodeURIComponent(imageId)}/blob`,
      {
        headers: { Authorization: `Bearer ${config.token}` },
        redirect: "error",
        signal,
      }
    );
    await validateVisitPhotoJpeg(await readImage(response));
    signal.throwIfAborted();
  } finally {
    activeChecks--;
  }
}
