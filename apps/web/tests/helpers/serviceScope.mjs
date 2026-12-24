/** 실제 배포 설정은 건드리지 않고 같은 웹 모듈을 두 지역 범위로 검증한다. */
export function serviceScope(scope) {
  return {
    name: "test-service-scope",
    enforce: "pre",
    transform(source, id) {
      if (!id.endsWith("/api/src/serviceScope.ts")) return;
      const code = source.replace(/SERVICE_SCOPE: ServiceScope = "(gangwon|all)"/, `SERVICE_SCOPE: ServiceScope = "${scope}"`);
      if (!code.includes(`SERVICE_SCOPE: ServiceScope = "${scope}"`)) throw new Error("서비스 범위 설정을 확인하세요.");
      return { code, map: null };
    },
  };
}
