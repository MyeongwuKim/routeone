// 원본은 기기에서만 처리한다. 디코딩 전에 파일 크기를 제한하고 출력은 별도로 축소한다.
const MAX_FILE_BYTES = 20 * 1024 * 1024;

/** 브라우저에서 사진을 열기 전에 파일 앞부분과 표시된 형식이 일치하는지 확인한다. */
function matchesPhotoType(type: string, header: string) {
  switch (type) {
    case "image/jpg":
    case "image/jpeg": return header.startsWith("\xff\xd8\xff");
    case "image/png": return header.startsWith("\x89PNG\r\n\x1a\n");
    case "image/gif": return /^GIF8[79]a/.test(header);
    case "image/webp": return header.startsWith("RIFF") && header.slice(8, 12) === "WEBP";
    case "image/bmp": return header.startsWith("BM");
    case "image/tiff": return header.startsWith("II\x2a\x00") || header.startsWith("MM\x00\x2a");
    case "image/avif":
    case "image/heic":
    case "image/heif": return /^ftyp(avif|avis|heic|heix|hevc|hevx|mif1|msf1)/.test(header.slice(4));
    default: return false;
  }
}

/** 웹 파일은 앞부분만 읽고 통과한 경우에만 임시 URL을 만든다. 네이티브 사진은 전달된 data URL을 재사용한다. */
async function albumPhotoSource(photo: File | string) {
  if (typeof photo === "string") {
    const prefix = /^data:(image\/[a-z]{3,5});base64,/i.exec(photo);
    if (prefix) {
      const length = photo.length - prefix[0].length;
      const padding = photo.endsWith("==") ? 2 : photo.endsWith("=") ? 1 : 0;
      if (length % 4 === 0 && length / 4 * 3 - padding <= MAX_FILE_BYTES) {
        const header = atob(photo.slice(prefix[0].length, prefix[0].length + 24));
        if (matchesPhotoType(prefix[1].toLowerCase(), header)) return photo;
      }
    }
  } else if (photo.size > 0 && photo.size <= MAX_FILE_BYTES) {
    const bytes = new Uint8Array(await photo.slice(0, 18).arrayBuffer());
    if (matchesPhotoType(photo.type, String.fromCharCode(...bytes))) return URL.createObjectURL(photo);
  }
  throw new Error("Unsupported album photo.");
}

/** 카드·영상·배경에서 공통으로 앨범 사진의 해상도를 제한하고 디코딩한 뒤 파일 임시 주소를 해제한다. */
export async function loadAlbumPhoto(photo: File | string) {
  const source = await albumPhotoSource(photo);
  try {
    const image = new Image();
    // 압축 크기가 작은 고해상도 원본도 명시적 디코딩·캔버스 처리 전에 픽셀 수를 확인한다.
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Album photo unavailable."));
      image.src = source;
    });
    const { naturalWidth: width, naturalHeight: height } = image;
    if (!width || !height || width * height > 50_000_000) throw new Error("Invalid photo dimensions.");
    await image.decode();
    return image;
  } finally {
    if (typeof photo !== "string") URL.revokeObjectURL(source);
  }
}

/** 내 음악은 로컬 오디오 파일만 열고, 파일 형식이 없는 경우 선택기에 명시한 확장자만 허용한다. */
export function localAudioError(file: File) {
  if (file.size > MAX_FILE_BYTES) return "size";
  if (!file.size) return "format";
  const supported = file.type
    ? /^audio\/(?:mpeg|mp3|x-mp3|mp4|m4a|x-m4a|aac|x-aac|wav|x-wav|wave|vnd\.wave|ogg|opus|flac|x-flac|webm|aiff|x-aiff|caf|x-caf|3gpp|amr)$/.test(file.type)
    : /\.(?:m4a|mp3|wav)$/i.test(file.name);
  return supported ? null : "format";
}

/** 헤더에서 읽은 길이와 실제로 디코딩한 길이에 동일한 5분 한도를 적용한다. */
export function validLocalAudioDuration(seconds: number) {
  return Number.isFinite(seconds) && seconds > 0 && seconds <= 300;
}
