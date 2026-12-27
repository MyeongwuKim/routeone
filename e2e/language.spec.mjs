import { test, expect } from "@playwright/test";

test("홈 언어 설정 · 로그인 없이 영어로 바꾸면 새로고침 후에도 선택이 유지된다", async ({ page, baseURL }) => {
  // Vite 로컬 파일과 언어팩만 허용하고 외부 요청과 API 프록시를 차단한다.
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== baseURL) return route.abort();
    if (url.pathname.startsWith("/graphql")) return route.fulfill({ json: { data: { localizeTourPlaces: [] } } });
    if (/^\/(tour-api|map-direction)/.test(url.pathname)) return route.abort();
    return route.continue();
  });
  await page.goto("/home/language");
  await expect(page.getByRole("button", { name: /한국어/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /English/ }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.reload();
  await expect(page.getByRole("button", { name: /English/ })).toHaveAttribute("aria-pressed", "true");
});
