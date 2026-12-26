const TRUTHY_ENV_VALUES = new Set(["1", "true", "yes", "on"]);

export const DEV_VERIFICATION_BYPASS_ENV = "ROUTEONE_DEV_VERIFICATION_BYPASS";

export function isDevVerificationBypassEnabled() {
  // 운영 환경에 개발 설정이 함께 배포돼도 방문 인증 검사를 유지한다.
  if ([process.env.NODE_ENV, process.env.ROUTEONE_ENV, process.env.APP_ENV]
    .some(value => /^(prod|production)$/i.test(value?.trim() ?? ""))) return false;
  return TRUTHY_ENV_VALUES.has(
    process.env[DEV_VERIFICATION_BYPASS_ENV]?.trim().toLowerCase() ?? ""
  );
}
