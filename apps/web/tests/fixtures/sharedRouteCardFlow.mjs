async (page) => {
  const origin = "http://127.0.0.1:4187";
  const context = await page.context().browser().newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "no-preference",
  });
  const date = "2026-12-20";
  const stops = ["경포대", "오죽헌"].map((title, index) => ({
    id: String(index), order: index + 1, visitStatus: "VISITED",
    place: { title, address: "강원특별자치도 강릉시", regionLabelKey: "32:1", imageUrl: `https://tong.visitkorea.or.kr/test-${index}.jpg` },
  }));
  const trip = {
    id: "trip", owner: { id: "author", displayName: "산책자" }, isMine: false, countryCode: "KR",
    status: "COMPLETED", visibility: "PUBLIC", primaryRegionCode: "1", primaryRegionLabelKey: "32:1",
    totalStopCount: 2, completedStopCount: 2, tripDays: 1, likeCount: 1, likedByMe: false, shareTags: ["바다"],
    travelStartDate: date, travelEndDate: date, sharedAt: date, stops, days: [{ id: "day", dayIndex: 1, date, stops }],
  };
  const sharedRouteConnection = {
    nodes: Array.from({ length: 5 }, (_, index) => ({ ...trip, id: String(index) })),
    pageInfo: { endCursor: null, hasNextPage: false },
  };
  try {
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.pathname.endsWith("/graphql")) {
        return route.fulfill({ json: { data: { sharedRouteConnection, route: sharedRouteConnection.nodes[0], me: null } } });
      }
      if (url.hostname === "tong.visitkorea.or.kr") {
        return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="150"/>' });
      }
      return url.origin === origin ? route.continue() : route.abort();
    });
    const browserPage = await context.newPage();
    browserPage.setDefaultTimeout(4000);
    await browserPage.goto(origin + "/shared-route");
    const card = browserPage.getByRole("article").first();
    const detail = browserPage.locator(".shared-route-overview");
    const photo = card.getByRole("img", { name: "경포대" });
    await photo.waitFor();
    await card.evaluate(element => Promise.all(element.getAnimations().map(animation => animation.finished)));

    // 제목 버튼이 덮고 있는 지점을 실제로 눌러 터치 중에 클릭 영역이 줄어드는 회귀를 확인한다.
    for (const target of [photo, card.getByText("산책자"), card.locator("h2")]) {
      const box = await target.boundingBox();
      await browserPage.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      await detail.waitFor();
      await detail.locator("header button").first().tap();
      await detail.waitFor({ state: "hidden" });
    }
    await card.getByRole("button", { name: /다음 사진/ }).tap();
    await card.getByRole("img", { name: "오죽헌" }).waitFor();
    await card.getByRole("button", { name: "장소와 태그 모두 보기" }).tap();
    await card.getByRole("button", { name: "#바다" }).waitFor();
    if (await detail.isVisible()) throw new Error("사진 넘기기나 태그 펼치기에서 상세가 열렸습니다.");

    // 카드 위에서 시작한 스크롤이 목록까지 전달돼야 한다.
    const top = (await card.boundingBox()).y;
    const cover = await card.getByRole("img", { name: "오죽헌" }).boundingBox();
    await browserPage.mouse.move(cover.x + cover.width / 2, cover.y + cover.height / 2);
    await browserPage.mouse.wheel(0, 250);
    await browserPage.waitForFunction(start =>
      document.querySelector("article").getBoundingClientRect().top < start - 100, top);
  } finally {
    await context.close();
  }
}
