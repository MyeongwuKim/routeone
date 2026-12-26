import assert from "node:assert/strict";
import test from "node:test";
import { filterWebBreadcrumb, filterWebError } from "../src/monitoring/webMonitoringPrivacy.ts";

test("사진 전송 이력에는 서버 출처, 메서드, 상태만 남긴다", () => {
  const crumb = filterWebBreadcrumb({
    category: "xhr",
    message: "fixture",
    data: {
      url: "https://upload.example.test/fixture?query=fixture#part",
      status_code: 201, method: "POST", headers: { anything: "fixture" },
      photo: { dataUrl: "fixture" }, variables: { account: "fixture" },
    },
  });
  assert.deepEqual(crumb.data, { url: "https://upload.example.test", method: "POST", status_code: 201 });
  assert.equal(crumb.message, undefined);
  assert.equal(filterWebBreadcrumb({ category: "console" }), null);
  assert.equal(filterWebBreadcrumb({ category: "ui.input" }), null);
});

test("기기 주소, 인라인 파일, 해석할 수 없는 URL은 원문으로 기록하지 않는다", () => {
  const crumb = filterWebBreadcrumb({
    category: "navigation",
    data: { from: "file:///fixture", to: "data:image/png;base64,AA==", url: "https://[" },
  });
  assert.deepEqual(crumb.data, {});
});

test("오류에서 요청 본문·헤더와 파일 원문은 제외하고 태그·호출 위치·일반 오류는 유지한다", () => {
  const event = filterWebError({
    request: {
      url: "https://web.example.test/fixture?key=fixture",
      headers: { "x-custom": "fixture" }, data: "fixture", cookies: "fixture", method: "GET",
    },
    user: { id: "test-id", email: "fixture" },
    tags: { "graphql.operation.name": "Route" },
    extra: { details: "fixture" },
    message: "failed to fetch https://example.test/fixture",
    logentry: { message: "fixture" },
    exception: { values: [
      { value: "data:image/png;base64,fixture", stacktrace: { frames: [
        { filename: "data:text/javascript;base64,fixture", lineno: 20 },
        { filename: "https://web.example.test/assets/client.js?key=fixture", lineno: 10 },
      ] } },
      { value: "password=fixture" }, { value: "Timed out" },
    ] },
  });
  assert.doesNotMatch(JSON.stringify(event), /fixture/);
  assert.deepEqual(event.user, { id: "test-id" });
  assert.deepEqual(event.request, { method: "GET", url: "https://web.example.test" });
  assert.equal(event.tags["graphql.operation.name"], "Route");
  assert.equal(event.exception.values[2].value, "Timed out");
  assert.equal(event.exception.values[0].stacktrace.frames[1].lineno, 10);
  assert.equal(event.exception.values[0].stacktrace.frames[1].filename, "https://web.example.test/assets/client.js");
});
