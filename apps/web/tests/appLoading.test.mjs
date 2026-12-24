import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LuInbox, LuSearchX } from "react-icons/lu";
import { createServer } from "vite";

let server, AppLoadingCard, AppLoadingOverlay, LanguageDownloadProgress, store, getUiText;

before(async () => {
  server = await createServer({
    configFile: false, root: fileURLToPath(new URL("..", import.meta.url)),
    envDir: fileURLToPath(new URL(".", import.meta.url)),
    resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  ({ AppLoadingCard, default: AppLoadingOverlay } = await server.ssrLoadModule("/src/components/feedback/AppLoadingOverlay.tsx"));
  ({ LanguageDownloadProgress } = await server.ssrLoadModule("/src/components/feedback/LanguagePackDownloadOverlay.tsx"));
  ({ useUiLoadingStore: store } = await server.ssrLoadModule("/src/stores/uiLoadingStore.ts"));
  ({ getUiText } = await server.ssrLoadModule("/src/lib/uiText.ts"));
});
after(async () => { await server?.close(); });

function iconContents(Icon) {
  const svg = renderToStaticMarkup(createElement(Icon));
  return svg.slice(svg.indexOf(">") + 1, svg.indexOf("</svg>"));
}

test("기존 작업 단계들을 라우터 없이 같은 진행 아이콘으로 렌더링한다", () => {
  for (const animation of ["generic", "running", "searching", "pondering", "map-thinking", "ranking", "map-rendering"]) {
    const html = renderToStaticMarkup(createElement(AppLoadingCard, { title: "경로 <확인>", description: "준비 중", animation, compact: true }));
    assert.match(html, /경로 &lt;확인&gt;/);
    assert.equal((html.match(/<circle\b/g) ?? []).length, 3);
    assert.doesNotMatch(html, /<path|<image/);
    assert.match(html, /aria-hidden="true"/);
    assert.match(html, /masil-status-dots/);
    assert.equal((html.match(/<svg/g) ?? []).length, 1);
    assert.doesNotMatch(html, /potato|🥔|감자/i);
  }
});

test("빈 화면에는 정지 아이콘을 쓰고 제공하지 않은 설명·상태 문구를 추가하지 않는다", () => {
  const html = renderToStaticMarkup(createElement(AppLoadingCard, { title: "아직 담은 장소가 없어요", animation: "empty", layout: "stacked" }));
  assert.ok(html.includes(iconContents(LuInbox)));
  assert.doesNotMatch(html, /masil-status-dots/);
  assert.equal((html.match(/<p\b/g) ?? []).length, 1);
  assert.doesNotMatch(html, /aria-busy="true"/);
});

test("검색 빈 화면은 기본 아이콘을 검색 아이콘으로 대체한다", () => {
  const html = renderToStaticMarkup(createElement(AppLoadingCard, {
    title: "No results", animation: "empty", emptyIcon: LuSearchX, compact: true,
  }));
  assert.match(html, /No results/);
  assert.match(html, /aria-hidden="true"/);
  assert.ok(html.includes(iconContents(LuSearchX)));
  assert.equal((html.match(/<svg/g) ?? []).length, 1);
  assert.doesNotMatch(html, /masil-status-dots|font-magazine/);
});

test("언어팩 크기를 모르면 숫자 없이 점을 표시하고 0%부터 실제 진행률을 알린다", () => {
  const render = progress => renderToStaticMarkup(createElement(LanguageDownloadProgress, { progress }));
  const pending = render(null);
  assert.match(pending, /role="progressbar"/);
  assert.match(pending, /masil-status-dots/);
  assert.doesNotMatch(pending, /aria-valuenow|%/);
  for (const [progress, percent] of [[0, 0], [0.456, 46], [1, 100]]) {
    const html = render(progress);
    assert.match(html, /role="progressbar" aria-label="영어 언어팩 준비 진행률"/);
    assert.ok(html.includes(`aria-valuenow="${percent}"`));
    assert.ok(html.includes(`width:${percent}%`));
    assert.ok(html.includes(`>${percent}%<`));
    assert.doesNotMatch(html, /masil-status-dots/);
  }
});

test("전역 오버레이는 기존 배경 가림·화면 조작 차단 설정을 유지한다", t => {
  const snapshot = store.getInitialState();
  const previous = { ...snapshot };
  t.after(() => Object.assign(snapshot, previous));
  Object.assign(snapshot, { isOpen: true, title: "화면 준비 중", blocking: true, dimmed: true });
  let html = renderToStaticMarkup(createElement(AppLoadingOverlay));
  assert.match(html, /aria-busy="true"/);
  assert.match(html, /pointer-events-auto touch-none/);
  assert.match(html, /bg-slate-900\/5/);
  Object.assign(snapshot, { blocking: false, dimmed: false });
  html = renderToStaticMarkup(createElement(AppLoadingOverlay));
  assert.match(html, /pointer-events-none/);
  assert.doesNotMatch(html, /bg-slate-900\/5/);
  snapshot.isOpen = false;
  assert.equal(renderToStaticMarkup(createElement(AppLoadingOverlay)), "");
});

test("로딩을 다시 열 때 이전 작업의 하단 문구가 남지 않으며 캐릭터 문구를 표시하지 않는다", t => {
  const previous = store.getState();
  t.after(() => store.setState(previous));
  store.getState().showLoading({ title: "첫 작업", footerText: "처리 중" });
  store.getState().hideLoading();
  store.getState().showLoading({ title: "다음 작업" });
  assert.equal(store.getState().footerText, "");
  assert.equal(store.getState().animation, "generic");
  for (const language of ["ko", "en"]) {
    assert.doesNotMatch(JSON.stringify(getUiText(language)), /potato|🥔|감자/i);
  }
});
