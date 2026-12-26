/**
 * 방문 완료에 사용할 GPS를 측정 시각·정확도·장소 반경 기준으로 검증하고 네이티브 사진 선택과 업로드를 연결한다.
 * 네이티브와 웹의 전송 주소를 검사하고, 웹 재전송 시 앱에서 변환한 JPEG를 확인한다.
 */
import {
  nativeBridge,
  type NativePhotoUploadTarget,
  type NativePosition,
  type NativeVisitPhoto,
  type NativeVisitPhotoSource,
} from "@/native-bridge";
import {
  resolvePlaceVerificationPolicy,
  type PlaceVerificationPolicySource,
} from "@/lib/placeVerificationPolicy";

export type VisitPhotoSource = NativeVisitPhotoSource;

type VisitPlaceCoordinates = PlaceVerificationPolicySource & {
  lat: number;
  lng: number;
};

type CloudflareImageUploadResponse = {
  success?: boolean;
  result?: { id?: string };
};

const JPEG_DATA_PREFIX = "data:image/jpeg;base64,";
const MAX_VISIT_PHOTO_BYTES = 10_000_000;
const MAX_VISIT_PHOTO_DIMENSION = 1280;
const VISIT_GPS_VERIFICATION_MAX_ACCURACY_METERS = 100;
const VISIT_GPS_VERIFICATION_MAX_POSITION_AGE_MS = 15_000;
const VISIT_GPS_VERIFICATION_FUTURE_TOLERANCE_MS = 5_000;
const EARTH_RADIUS_METERS = 6_371_000;
const TRUTHY_ENV_VALUES = new Set(["1", "true", "yes", "on"]);

function isTruthyEnv(value: unknown) {
  return (
    typeof value === "string" &&
    TRUTHY_ENV_VALUES.has(value.trim().toLowerCase())
  );
}

export function isVisitVerificationBypassEnabled() {
  return (
    window.RouteOneRuntimeConfig?.reviewerVerificationBypass === true ||
    window.RouteOneRuntimeConfig?.devVerificationBypass === true ||
    isTruthyEnv(import.meta.env.VITE_ROUTEONE_DEV_VERIFICATION_BYPASS) ||
    isTruthyEnv(import.meta.env.VITE_DEV_VERIFICATION_BYPASS)
  );
}

export function isTestAccountModeEnabled() {
  return window.RouteOneRuntimeConfig?.testAccountMode === true;
}

function isArrivalLocationTestEnabled() {
  return (
    (isTestAccountModeEnabled() ||
      window.RouteOneRuntimeConfig?.arrivalNotificationTestMode === true) &&
    nativeBridge.runtime.isAvailable()
  );
}

function toRadians(degree: number) {
  return (degree * Math.PI) / 180;
}

function calculateDistanceMeters(
  from: VisitPlaceCoordinates,
  to: VisitPlaceCoordinates
) {
  const latDelta = toRadians(to.lat - from.lat);
  const lngDelta = toRadians(to.lng - from.lng);
  const fromLat = toRadians(from.lat);
  const toLat = toRadians(to.lat);
  const a =
    Math.sin(latDelta / 2) ** 2 +
    Math.cos(fromLat) * Math.cos(toLat) * Math.sin(lngDelta / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return EARTH_RADIUS_METERS * c;
}

export function assertVisitPositionNearPlace(
  position: VisitPlaceCoordinates,
  place: VisitPlaceCoordinates
) {
  if (
    !Number.isFinite(position.lat) ||
    !Number.isFinite(position.lng) ||
    Math.abs(position.lat) > 90 ||
    Math.abs(position.lng) > 180
  ) {
    throw new Error("현재 위치를 확인하지 못했어요. 위치 권한과 GPS 상태를 확인해 주세요.");
  }

  if (
    !Number.isFinite(place.lat) ||
    !Number.isFinite(place.lng) ||
    Math.abs(place.lat) > 90 ||
    Math.abs(place.lng) > 180
  ) {
    throw new Error("장소 좌표가 없어 위치 인증을 진행할 수 없어요.");
  }

  const distanceMeters = calculateDistanceMeters(position, place);
  const verificationPolicy = resolvePlaceVerificationPolicy(place);

  if (distanceMeters > verificationPolicy.verificationRadiusMeters) {
    throw new Error(
      `장소 근처에서만 인증할 수 있어요. 현재 위치가 약 ${Math.round(
        distanceMeters
      )}m 떨어져 있고, 이 장소의 인증 범위는 ${verificationPolicy.verificationRadiusMeters}m예요.`
    );
  }

  return distanceMeters;
}

export function assertVisitPositionAccuracy(position: NativePosition) {
  const accuracyMeters = position.accuracyMeters;

  if (
    typeof accuracyMeters !== "number" ||
    !Number.isFinite(accuracyMeters) ||
    accuracyMeters < 0
  ) {
    throw new Error(
      "현재 위치의 정확도를 확인하지 못했어요. GPS 상태를 확인한 뒤 다시 시도해 주세요."
    );
  }

  if (accuracyMeters > VISIT_GPS_VERIFICATION_MAX_ACCURACY_METERS) {
    throw new Error(
      `위치 정확도가 낮아요. GPS 신호가 안정된 후 다시 시도해 주세요. 현재 정확도는 약 ${Math.round(
        accuracyMeters
      )}m예요.`
    );
  }
}

export function assertVisitPositionFreshness(position: NativePosition) {
  const ageMs = Date.now() - position.timestamp;

  if (
    !Number.isFinite(position.timestamp) ||
    ageMs > VISIT_GPS_VERIFICATION_MAX_POSITION_AGE_MS ||
    ageMs < -VISIT_GPS_VERIFICATION_FUTURE_TOLERANCE_MS
  ) {
    throw new Error("현재 위치가 갱신되지 않았어요. 잠시 후 다시 시도하고, 계속되면 앱을 업데이트해 주세요.");
  }
}

/**
 * 방문 인증에 사용할 최신 위치를 네이티브 브리지에 강제 조회한다.
 * 웹처럼 위치 브리지가 연결되지 않은 환경에서는 인증을 진행하지 않고 안내 오류를 던진다.
 */
export async function requestCurrentPosition() {
  const positionRequest = nativeBridge.location.getCurrentPosition({
    forceRefresh: true,
  });

  if (!positionRequest) {
    throw new Error("앱에서만 위치 인증을 사용할 수 있어요.");
  }

  return positionRequest;
}

/**
 * 방문 인증용 위치를 가져와 측정 시각, GPS 정확도, 장소와의 거리를 차례로 검증한다.
 * 검토·개발 우회 설정이 켜져 있고 도착 위치 테스트가 아니면 장소 좌표를 현재 위치로 대신 반환한다.
 */
export async function requestVisitVerificationPosition(
  place: VisitPlaceCoordinates
) {
  if (
    isVisitVerificationBypassEnabled() &&
    !isArrivalLocationTestEnabled()
  ) {
    return {
      lat: place.lat,
      lng: place.lng,
      accuracyMeters: 1,
      timestamp: Date.now(),
    } satisfies NativePosition;
  }

  const position = await requestCurrentPosition();

  assertVisitPositionFreshness(position);
  assertVisitPositionAccuracy(position);
  assertVisitPositionNearPlace(position, place);

  return position;
}

/**
 * source에 지정된 카메라 또는 앨범 경로로 네이티브 방문 인증 사진을 요청한다.
 * 미지원 환경에서는 사진 선택을 시작하지 않고 안내 오류를 던진다.
 */
export async function requestVisitPhoto(source: VisitPhotoSource) {
  const photoRequest = nativeBridge.media.takeVisitPhoto(source);

  if (!photoRequest) {
    throw new Error("앱에서만 사진 인증을 사용할 수 있어요.");
  }

  return photoRequest;
}

async function requestVisitPhotoUpload(
  photoUri: string,
  uploadTarget: NativePhotoUploadTarget
) {
  return nativeBridge.media.uploadVisitPhoto(photoUri, uploadTarget);
}

function assertCloudflareUploadUrl(uploadUrl: string) {
  let url: URL;
  try {
    url = new URL(uploadUrl);
  } catch {
    throw new Error("사진 업로드 URL이 올바르지 않아요.");
  }

  if (
    url.protocol !== "https:" ||
    url.host !== "upload.imagedelivery.net" ||
    url.username || url.password || url.hash || url.pathname === "/"
  ) {
    throw new Error("사진 업로드 URL이 올바르지 않아요.");
  }
}

/** 앱에서 만든 JPEG만 웹으로 재전송한다. 디코딩 전에 인코딩된 길이부터 제한한다. */
async function createVisitPhotoBlob(dataUrl: string) {
  if (!dataUrl.startsWith(JPEG_DATA_PREFIX)) {
    throw new Error("사진 데이터 형식이 올바르지 않아요.");
  }
  if (dataUrl.length - JPEG_DATA_PREFIX.length > Math.ceil(MAX_VISIT_PHOTO_BYTES / 3) * 4) {
    throw new Error("사진 파일이 너무 커요.");
  }

  let binary: string;
  try {
    binary = window.atob(dataUrl.slice(JPEG_DATA_PREFIX.length));
  } catch {
    throw new Error("사진 데이터 형식이 올바르지 않아요.");
  }
  if (binary.length > MAX_VISIT_PHOTO_BYTES) {
    throw new Error("사진 파일이 너무 커요.");
  }
  if (!binary.startsWith("\xff\xd8\xff") || !binary.endsWith("\xff\xd9")) {
    throw new Error("사진 데이터 형식이 올바르지 않아요.");
  }

  const image = new Image();
  image.src = dataUrl;
  try {
    await image.decode();
  } catch {
    throw new Error("사진 데이터를 읽지 못했어요.");
  }
  if (
    !image.naturalWidth || !image.naturalHeight ||
    Math.max(image.naturalWidth, image.naturalHeight) > MAX_VISIT_PHOTO_DIMENSION
  ) {
    throw new Error("사진 크기가 올바르지 않아요.");
  }

  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes], { type: "image/jpeg" });
}

/** 업로드 결과에 ID가 있으면 발급 대상과 대조하고, 저장할 주소는 발급 응답에서 가져온다. */
function confirmedPhotoUrl(target: NativePhotoUploadTarget, uploadedId?: string | null) {
  if (uploadedId != null && uploadedId !== target.imageId) {
    throw new Error("사진 업로드에 실패했어요. 잠시 후 다시 시도해 주세요.");
  }
  return target.imageUrl;
}

/** 네이티브 업로드와 웹 재전송 사이에도 요청 세션을 확인하며, 이미 전송한 업로드 자체는 취소하지 않는다. */
export async function uploadVerifiedVisitPhoto(
  uploadTarget: NativePhotoUploadTarget,
  photo: NativeVisitPhoto,
  assertCurrent?: () => void
) {
  assertCurrent?.();
  if (photo.uploadedImageUrl) {
    return confirmedPhotoUrl(uploadTarget, photo.uploadedImageId);
  }

  if (!uploadTarget.uploadUrl) {
    if (photo.dataUrl) {
      return photo.dataUrl;
    }

    return uploadTarget.imageUrl;
  }

  assertCloudflareUploadUrl(uploadTarget.uploadUrl);
  if (photo.uri) {
    const nativeUploadResult = await requestVisitPhotoUpload(
      photo.uri,
      uploadTarget
    );

    assertCurrent?.();
    if (nativeUploadResult) {
      return confirmedPhotoUrl(uploadTarget, nativeUploadResult.uploadedImageId);
    }
  }

  if (!photo.dataUrl) {
    throw new Error("사진 업로드에 사용할 데이터를 찾지 못했어요.");
  }

  const blob = await createVisitPhotoBlob(photo.dataUrl);
  assertCurrent?.();
  const formData = new FormData();
  formData.append("file", blob, uploadTarget.fileName);
  const response = await fetch(uploadTarget.uploadUrl, {
    method: "POST",
    body: formData,
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
  });
  assertCurrent?.();
  const payload: CloudflareImageUploadResponse | null = await response.json().catch(() => null);
  assertCurrent?.();

  if (!response.ok || payload?.success !== true) {
    throw new Error("사진 업로드에 실패했어요. 잠시 후 다시 시도해 주세요.");
  }

  return confirmedPhotoUrl(uploadTarget, payload.result?.id);
}
