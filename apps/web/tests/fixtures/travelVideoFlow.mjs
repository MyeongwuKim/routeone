// 별도 테스트 컨텍스트에서 실제 미리보기·인코딩을 실행하고 파일 전달 직전에만 가로챈다.
async (page) => {
  const context = await page
    .context()
    .browser()
    .newContext({ viewport: { width: 390, height: 844 } });
  const p = await context.newPage();
  const errors = [],
    checks = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(6000);
  const check = (condition, label) => {
    if (!condition) throw new Error(label);
    checks.push(label);
  };
  const button = (name) => p.getByRole("button", { name, exact: true });
  const tap = (name) => button(name).click();
  const open = async () => {
    await p.goto("http://127.0.0.1:5173/tests/fixtures/travelCardEditor.html");
    await button("추억 만들기").waitFor();
  };
  const ready = () =>
    p.waitForFunction(
      () =>
        !!document.querySelector("dialog canvas") &&
        [...document.querySelectorAll("footer button")].some(
          (b) => !b.disabled && b.textContent === "영상 만들기",
        ),
    );
  try {
    await p.addInitScript(() => localStorage.setItem("routeone.authToken", "local-video-fixture"));
    await open();
    await tap("추억 만들기");
    await tap("여행 영상");
    await ready();
    await tap("일시 정지");
    await p.locator('input[type="range"]').fill("8");
    check(await p.getByText("0:08 / 0:18").isVisible(), "지도 포함 18초 미리보기 탐색");
    const panelLayout = () =>
      p.locator(".video-tools").evaluate((panel) => [panel.offsetTop, panel.offsetHeight].join("/"));
    const initialLayout = await panelLayout();
    check(
      await p.locator(".video-tools").evaluate((panel) => panel.offsetHeight === Math.round(innerHeight * 0.27)),
      "390×844에서 기존 미리보기와 편집 영역 비율 유지",
    );
    for (const tab of ["사진", "문구", "음악", "장면", "사진"]) {
      await tap(tab);
      check((await panelLayout()) === initialLayout, tab + " 탭 전환 시 편집 패널 위치와 높이 유지");
    }
    const photoPanel = p.locator(".video-tools > div").last();
    await button("뒤로 이동").waitFor();
    check(
      await photoPanel.evaluate((panel) => panel.scrollHeight === panel.clientHeight),
      "모바일 사진 선택과 순서 변경 영역에 세로 스크롤 없음",
    );
    await p.getByRole("button", { name: /^사진 4 ·/ }).click();
    await tap("사진 빼기");
    await tap("여행 사진");
    check(
      await photoPanel.evaluate((panel) => panel.scrollHeight === panel.clientHeight),
      "여행 사진 목록도 같은 높이에서 표시",
    );
    await p.locator(".video-photo-candidates button:enabled").first().click();
    check(await button("뒤로 이동").isVisible(), "여행 사진 추가 후 순서 편집 복귀");
    await tap("여행 사진");
    await tap("돌아가기");
    const strip = p.locator(".video-selection").first();
    const image = await strip.locator("img").first().screenshot();
    for (let count = 5; count <= 8; count++) {
      const chooser = p.waitForEvent("filechooser");
      await tap("사진 추가");
      await (await chooser).setFiles({ name: "album.png", mimeType: "image/png", buffer: image });
      await strip.locator("button").nth(count - 1).waitFor();
    }
    check(
      await strip.evaluate((row) =>
        [...row.children].every((item) => item.clientWidth === 56 && item.clientHeight === 56) &&
        row.scrollLeft > 0 && row.scrollLeft + row.clientWidth === row.scrollWidth
      ),
      "사진 8장의 크기를 유지하고 마지막에 추가한 사진 표시",
    );
    const bounds = await strip.boundingBox();
    await p.mouse.move(bounds.x + 30, bounds.y + 28);
    await p.mouse.wheel(-500, 0);
    await p.waitForFunction(() => document.querySelector(".video-selection").scrollLeft === 0);
    check(await photoPanel.evaluate((panel) => panel.scrollTop === 0), "가로 스크롤 중 세로 위치 유지");
    for (let count = 8; count >= 5; count--) {
      await tap(`사진 ${count} · 앨범 사진`);
      await tap("사진 빼기");
    }
    await p.getByRole("button", { name: /^사진 1 ·/ }).click();
    await tap("뒤로 이동");
    await tap("문구");
    await p.getByLabel("영상 제목").fill("가을 바다");
    await tap("DAY 2");
    await ready();
    await tap("사진");
    check(await button("사진 1 · 작은 공원").isVisible(), "DAY 2 사진 범위");
    await tap("여행 전체");
    await ready();
    await tap("문구");
    check((await p.getByLabel("영상 제목").inputValue()) === "가을 바다", "여행 제목 유지");
    await tap("사진");
    check(await button("사진 1 · 오후의 카페").isVisible(), "사진 순서 유지");
    await tap("장면");
    const toggle = p.getByRole("switch", { name: "여행 통계" });
    await toggle.click();
    check((await toggle.getAttribute("aria-checked")) === "false", "통계 끄기");
    await tap("스타일");
    await tap("Cinematic");
    await tap("영상 만들기");
    await tap("취소");
    await ready();
    check(await button("영상 만들기").isEnabled(), "인코딩 취소 후 재시도");
    await tap("영상 만들기");
    await button("MP4 저장").waitFor({ timeout: 90000 });
    const result = await p.evaluate(async () => {
      const click = HTMLAnchorElement.prototype.click;
      let source;
      try {
        HTMLAnchorElement.prototype.click = function () {
          source = fetch(this.href).then((r) => r.blob());
        };
        document.querySelector("footer button").click();
      } finally {
        HTMLAnchorElement.prototype.click = click;
      }
      const blob = await source;
      const video = document.createElement("video");
      const url = URL.createObjectURL(blob);
      try {
        video.muted = true;
        video.src = url;
        await video.play();
        video.playbackRate = 3;
        await new Promise((resolve, reject) => {
          video.onended = resolve;
          video.onerror = reject;
        });
        return [
          blob.type,
          video.duration,
          video.videoWidth,
          video.videoHeight,
          video.getVideoPlaybackQuality().totalVideoFrames,
        ];
      } finally {
        URL.revokeObjectURL(url);
      }
    });
    check(
      result[0] === "video/mp4" && result[1] === 19 && result[2] * 16 === result[3] * 9 && result[4] === 570,
      "9:16 MP4 전체 재생",
    );
    await tap("Film Diary");
    check((await button("MP4 저장").count()) === 0, "스타일 변경 후 이전 파일 제거");
    await tap("음악");
    const picker = p.waitForEvent("filechooser");
    await tap("내 음악");
    await picker;
    await p.locator('input[type="file"][accept*="audio"]').dispatchEvent("cancel", {
      bubbles: true,
      cancelable: false,
    });
    check(await button("내 음악").isVisible(), "파일 선택 취소 후 영상 편집기 유지");
    // 잠금 해제 직후 첫 재개가 거절되는 상황을 실제 미리듣기 장치에서 재현한다.
    await p.evaluate(() => {
      const create = AudioContext.prototype.createBufferSource;
      AudioContext.prototype.createBufferSource = function () {
        window.previewContext = this;
        AudioContext.prototype.createBufferSource = create;
        return create.call(this);
      };
    });
    await p.getByRole("button", { name: /피아노/ }).click();
    await button("음악 적용").waitFor();
    check(await button("일시 정지").isVisible(), "곡 선택 후 영상과 함께 재생");
    await p.waitForFunction(() => window.previewContext?.state === "running");
    await p.evaluate(async () => {
      Object.defineProperty(document, "hidden", { configurable: true, value: true });
      document.dispatchEvent(new Event("visibilitychange"));
      const ctx = window.previewContext;
      await ctx.suspend();
      const connect = GainNode.prototype.connect;
      GainNode.prototype.connect = function (target, ...args) {
        if (target === ctx.destination) {
          GainNode.prototype.connect = connect;
          window.previewMeter = ctx.createAnalyser();
          connect.call(this, window.previewMeter);
        }
        return connect.call(this, target, ...args);
      };
      ctx.resume = () => {
        delete ctx.resume;
        return Promise.reject(new Error("audio interrupted"));
      };
    });
    await p.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event("visibilitychange"));
      window.dispatchEvent(new Event("routeone:native-app-active"));
    });
    await p.waitForFunction(() => {
      const meter = window.previewMeter;
      if (!meter || window.previewContext.state !== "running") return false;
      const samples = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(samples);
      return samples.some((sample) => Math.abs(sample) > 0.001);
    });
    check(await button("일시 정지").isVisible(), "잠금 해제 후 음악과 영상 자동 재개");
    await p.getByRole("slider", { name: /음량/ }).fill("55");
    await p.getByRole("slider", { name: /시작점/ }).fill("2");
    await p.getByText("사용 구간 2초 ~ 21초", { exact: true }).waitFor();
    await tap("음악 적용");
    await p.getByRole("button", { name: /보사노바/ }).click();
    await button("음악 적용").waitFor();
    await tap("문구");
    await tap("음악");
    check((await p.getByRole("button", { name: /피아노/ }).getAttribute("aria-pressed")) === "true", "탭 이탈 시 적용곡 복원");
    check((await p.getByRole("slider", { name: /음량/ }).inputValue()) === "55", "적용한 음량 유지");
    check((await p.getByRole("slider", { name: /시작점/ }).inputValue()) === "2", "적용한 시작점 유지");
    await tap("영상 만들기");
    await button("MP4 저장").waitFor({ timeout: 60000 });
    const audio = await p.evaluate(async () => {
      const click = HTMLAnchorElement.prototype.click;
      let source;
      try {
        HTMLAnchorElement.prototype.click = function () {
          source = fetch(this.href).then((response) => response.arrayBuffer());
        };
        document.querySelector("footer button").click();
      } finally {
        HTMLAnchorElement.prototype.click = click;
      }
      const context = new AudioContext();
      try {
        const decoded = await context.decodeAudioData(await source);
        return [decoded.duration, decoded.getChannelData(0).some((sample) => Math.abs(sample) > 0.01)];
      } finally {
        await context.close();
      }
    });
    check(Math.abs(audio[0] - 19) < 0.5 && audio[1], "저장 MP4에 19초 배경음악 포함");
    await tap("무음");
    await tap("취소");
    check(await button("MP4 저장").isVisible(), "미리듣기 취소 후 생성 파일 유지");
    await tap("무음");
    await tap("음악 적용");
    check((await button("MP4 저장").count()) === 0, "음악 제거 후 이전 파일 폐기");
    await tap("닫기");
    await tap("편집 종료");
    await tap("여행 결산");
    await tap("월간");
    await tap("2026년 9월");
    await ready();
    check(await p.getByText("24초").isVisible(), "월간 결산 24초");
    await tap("뒤로");
    check((await button("월간").getAttribute("aria-pressed")) === "true", "결산 월간 탭 복귀");
    await tap("연간");
    await tap("2026년");
    await ready();
    check(await p.getByText("28초").isVisible(), "연간 결산 28초");
    check(
      await p.evaluate(() => {
        const test = window.travelCardTest;
        return (
          test.original === JSON.stringify(test.route) && test.requests.every((q) => !q.includes("mutation"))
        );
      }),
      "방문·사진 원본과 서버 데이터 보존",
    );
    await p.evaluate(() => window.dispatchEvent(new StorageEvent("storage", { key: "routeone.authToken" })));
    await p.locator("dialog[open]").waitFor({ state: "detached" });
    check(!(await p.locator("canvas").count()), "세션 변경 시 편집기 제거");
    check(!errors.length, "런타임 오류 없음");
    return { passed: true, checked: checks.length, checks, result };
  } finally {
    await context.close();
  }
}
