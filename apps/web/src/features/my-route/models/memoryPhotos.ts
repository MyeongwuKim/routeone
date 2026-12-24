import { getTourPhoto } from "@/features/shared-route/sharedRouteCardModel";

/** 개발 기록의 가상 인증 사진을 제외하고 자동으로 읽는 외부 대표 사진은 관광공사로 제한한다. */
export function getMemoryPhotos(verificationPhotoUrl?: string | null, imageUrl?: string | null) {
  const url = verificationPhotoUrl?.trim();
  const cover = imageUrl?.trim();
  return {
    personal: url?.startsWith("routeone-test://history-seed/") ? undefined : url,
    representative: cover?.startsWith("data:image/") ? cover : getTourPhoto(cover ?? null),
  };
}
