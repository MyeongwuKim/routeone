// Playwright에서 통합 편집기의 날짜·뒤로가기·사진 순서와 네이티브 전달 직전 이미지를 확인한다.
async page => {
  const context = await page.context().browser().newContext({ viewport: { width: 375, height: 667 } });
  const p = await context.newPage();
  const checks = [];
  const errors = [];
  const check = (label, ok) => {
    if (!ok) throw new Error(label);
    checks.push(label);
  };
  const button = name => p.getByRole("button", { name, exact: true });
  const editor = p.getByRole("dialog", { name: "카드 만들기", exact: true });
  const card = editor.getByRole("img", { name: "완성될 여행 카드", exact: true });
  const selected = name => editor.getByRole("button", { name, exact: true, pressed: true });
  const selectScope = async name => {
    await editor.getByRole("button", { name, exact: true }).click();
    await selected(name).waitFor();
    await card.waitFor();
  };
  const open = () => p.goto("http://127.0.0.1:5173/tests/fixtures/travelCardEditor.html");
  p.setDefaultTimeout(6000);
  p.on("pageerror", error => errors.push(error.message));
  try {
    for (const [photo, day] of [["DAY 1 · 바다 산책", 2], ["DAY 2 · 작은 공원", 1]]) {
      await open();
      await button("여행 기록 · " + photo).click();
      await p.getByText(new RegExp("^DAY " + day)).last().click();
      await p.getByRole("button", { name: new RegExp("DAY " + day + " 추억 만들기$") }).click();
      await p.getByRole("button", { name: "여행 카드", exact: true }).click();
      await card.waitFor();
      check("상세에서 전환한 DAY " + day + " 카드 열기", await selected("DAY " + day).isVisible());
      check("작은 화면에서 카드 전체 표시", await card.evaluate(img => {
        const r = img.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= img.closest("dialog").querySelector("footer").getBoundingClientRect().top;
      }));
    }

    await button("기록").click();
    const places = editor.getByRole("switch", { name: "방문 장소", exact: true });
    const route = editor.getByRole("switch", { name: "이동 경로", exact: true });
    check("DAY 기본 기록 두 항목 표시", await places.getAttribute("aria-checked") === "true" && await route.getAttribute("aria-checked") === "true");
    await route.click();
    await button("스타일").click();
    await button("필름").click();
    await selected("필름").waitFor();
    await card.waitFor();
    const filmPng = await card.getAttribute("src");
    await selectScope("DAY 2");
    await button("기록").click();
    check("DAY 2는 DAY 1의 기록 설정과 독립", await route.getAttribute("aria-checked") === "true");
    await selectScope("여행 전체");
    await button("기록").click();
    check("여행 전체 기본 기록 두 항목 숨김", await places.getAttribute("aria-checked") === "false" && await route.getAttribute("aria-checked") === "false");
    await selectScope("DAY 1");
    await button("기록").click();
    check("DAY 1로 돌아오면 기록 설정 유지", await places.getAttribute("aria-checked") === "true" && await route.getAttribute("aria-checked") === "false");
    await button("스타일").click();
    check("DAY 1의 필름 스타일과 편집 이미지 유지", await selected("필름").isVisible() && await card.getAttribute("src") === filmPng);
    await p.evaluate(() => {
      window.savedCards = [];
      window.RouteOneNative = { saveImage: async options => { window.savedCards.push(options); return { shared: false }; } };
    });
    await button("이미지 저장").click();
    await p.waitForFunction(() => window.savedCards.length === 1);
    check("선택한 날짜와 스타일의 PNG 저장", await card.evaluate(img =>
      window.savedCards[0].fileName.endsWith("-day-01.png") &&
      window.savedCards[0].dataUrl === img.src));
    await p.evaluate(async () => {
      const { useAuthUserStore } = await import("/src/stores/authUserStore.ts");
      useAuthUserStore.setState({ user: { id: "another-user" } });
    });
    await editor.waitFor({ state: "detached" });
    check("계정 전환 시 DAY 편집기 제거", !(await editor.count()));

    await open();
    await p.evaluate(() => {
      history.replaceState({ idx: 0 }, "");
      history.pushState({ idx: 1 }, "");
    });
    await button("추억 만들기").click();
    await p.getByRole("button", { name: "여행 카드", exact: true }).click();
    await selected("여행 전체").waitFor();
    await button("사진 편집").click();
    await card.waitFor();
    const from = button("대표 사진: 바다 산책");
    const to = button("사진 2: 오후의 카페");
    // 미리보기와 웹폰트가 배치된 뒤 실제 버튼 중앙에서 드래그한다.
    await p.evaluate(() => document.fonts.ready.then(() => true));
    await from.hover();
    const target = await to.boundingBox();
    await p.mouse.down();
    await p.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 10 });
    await p.mouse.up();
    await button("대표 사진: 오후의 카페").waitFor();
    await selectScope("DAY 2");
    await selectScope("여행 전체");
    await button("사진 편집").click();
    check("DAY에서 여행 전체로 복귀하면 드래그 순서 유지", await button("대표 사진: 오후의 카페").isVisible());
    await p.evaluate(() => history.back());
    await button("계속 편집").click();
    check("뒤로가기 취소 후 드래그 순서 유지", await button("대표 사진: 오후의 카페").isVisible());
    await p.waitForFunction(() => history.state?.idx === 1);
    await p.evaluate(() => history.back());
    await button("편집 종료").click();
    await editor.waitFor({ state: "detached" });
    check("편집을 종료하면 기록 목록 유지", await button("추억 만들기").isVisible());
    check("브라우저 실행 오류 없음", !errors.length);
    return { passed: true, checked: checks.length, checks };
  } finally {
    await context.close();
  }
}
