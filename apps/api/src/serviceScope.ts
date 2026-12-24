/**
 * 웹과 API가 함께 사용하는 서비스 범위. "all"로 바꾸고 두 앱을 다시 빌드하면 등록된 모든 시도를 연다.
 * 과거 여행·찜의 장소를 읽을 때는 이 설정으로 원본 지역 정보를 지우지 않는다.
 */
export type ServiceScope = "gangwon" | "all";
export const SERVICE_SCOPE: ServiceScope = "gangwon";
export const GANGWON_ONLY: boolean = (SERVICE_SCOPE as ServiceScope) === "gangwon";
