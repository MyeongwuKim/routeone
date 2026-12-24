const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

function load(file, imports, globals = {}) {
  const source = readFileSync(path.resolve(__dirname, file), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  vm.runInNewContext(outputText, { exports, require: key => imports[key], setTimeout, clearTimeout, ...globals });
  return exports;
}

function setup(action = "shared", platform = "ios") {
  const window = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
  window.__ROUTEONE_NATIVE_AUTH_SESSION_ID__ = "first";
  const files = new Map();
  const timers = new Set();
  const state = {
    messages: [], shares: [], sessionId: "first", stored: "first", files, timers,
    get bytes() { return files.values().next().value ?? null; },
  };
  const storage = load("../src/auth/nativeAuthStorage.ts", {
    "@react-native-async-storage/async-storage": {},
  });
  class Directory {
    constructor(_, name) { assert.equal(name, "masil-travel-video"); }
    get exists() { return files.size > 0; }
    delete() { files.clear(); }
    create() {}
  }
  class File {
    constructor(_, ...parts) { this.name = parts.at(-1); this.uri = "cache/" + parts.join("/"); }
    create() { files.set(this.uri, Buffer.alloc(0)); }
    delete() { files.delete(this.uri); }
    write(data, options) {
      assert.equal(options.append, true);
      files.set(this.uri, Buffer.concat([files.get(this.uri), Buffer.from(data, options.encoding)]));
    }
    get size() { return files.get(this.uri).length; }
    open() { return { readBytes: n => files.get(this.uri).subarray(0, n), close() {} }; }
  }
  const Share = {
    sharedAction: "shared",
    async share({ url }) {
      state.shares.push({ url, bytes: files.get(url) });
      if (action === "fail") throw new Error("private path");
      if (typeof action === "function") return action();
      return { action };
    },
  };
  const native = load("../src/webview/bridge/videoBridge.ts", {
    "@/auth/nativeAuthStorage": {
      ...storage,
      readStoredNativeAuthSession: async () => ({ sessionId: state.stored, token: "test" }),
      isNativeSessionCleanupPending: async () => Boolean(state.pending),
    },
    "expo-file-system": { File, Directory, Paths: {}, FileMode: {} },
    "expo-crypto": { randomUUID: require("node:crypto").randomUUID },
    "expo-sharing": {
      isAvailableAsync: async () => action !== "unavailable",
      async shareAsync(url, { mimeType }) {
        state.shares.push({ url, mimeType, bytes: files.get(url) });
        if (action === "fail") throw new Error("private path");
        if (typeof action === "function") await action();
      },
    },
    "react-native": { Platform: { OS: platform }, Share },
  }, {
    setTimeout(callback, delay) {
      const timer = { delay, fire() { timers.delete(timer); callback(); } };
      timers.add(timer);
      return timer;
    },
    clearTimeout(timer) { timers.delete(timer); },
  });
  const ref = { current: {
    injectJavaScript(script) {
      if (!state.dropResponse) vm.runInNewContext(script, { window, CustomEvent });
    },
  } };
  state.send = message => native.handleNativeVideoRequest(message, ref, state.sessionId);
  state.clear = native.clearNativeVideoTransfer;
  state.enqueue = storage.enqueueNativeAuthSessionOperation;
  window.ReactNativeWebView = {
    postMessage(raw) {
      const message = JSON.parse(raw);
      if (message.type !== "routeone:native-video") return;
      state.messages.push(message);
      state.beforeSend?.(message);
      assert.ok(native.isNativeVideoRequest(message));
      void state.send(message);
      state.afterSend?.(message);
    },
  };
  const { ROUTEONE_WEBVIEW_BRIDGE_SCRIPT } = load("../src/webview/bridge/injectedScript.ts", {
    "@/config/webBundleUpdateConfig": { WEB_BUNDLE_UPDATE_CONFIG: {} },
  }, { process: { env: { EXPO_OS: platform } } });
  const document = {
    querySelector: () => ({ setAttribute() {} }), addEventListener() {},
    documentElement: { style: {} }, body: { style: {} },
  };
  window.fetch = () => { throw new Error("Unexpected fetch"); };
  vm.runInNewContext(ROUTEONE_WEBVIEW_BRIDGE_SCRIPT, { window, document, URL });
  class FileReader {
    async readAsDataURL(blob) {
      this.result = "data:;base64," + Buffer.from(await blob.arrayBuffer()).toString("base64");
      this.onload();
      this.onloadend();
    }
  }
  const web = "../../web/src/native-bridge/";
  const runtime = load(web + "runtime.ts", {}, { window });
  const { saveNativeVideo } = load(web + "video.ts", { "./runtime": runtime }, { window, FileReader, AbortController });
  const controller = new AbortController();
  const save = (blob, signal = controller.signal) => saveNativeVideo(blob, "../../여행?.mp4", signal);
  return { save, state, controller, window };
}

const bytes = Buffer.alloc(192 * 1024 + 5);
bytes.writeUInt32BE(24);
bytes.write("ftypisom", 4);
const video = new Blob([bytes], { type: "video/mp4;codecs=avc1" });

test("구버전 앱은 영상 요청을 보내지 않고 동기적으로 null을 반환한다", () => {
  const { save, window, state } = setup();
  window.RouteOneNative = { saveImage() {} };
  assert.equal(save(video), null);
  assert.equal(state.messages.length, 0);
});

test("제한된 크기의 청크를 순서대로 합치고 안전한 파일명으로 공유한 뒤 삭제한다", async () => {
  const { save, state } = setup();
  assert.equal(await save(video), "sheet");
  assert.deepEqual(state.messages.map(m => m.action), ["start", "chunk", "chunk", "finish"]);
  assert.equal(state.messages[1].data.length, 256 * 1024);
  assert.equal(state.shares.length, 1);
  assert.match(state.shares[0].url, /^cache\/[a-f0-9-]+\/-여행-\.mp4$/);
  assert.deepEqual(state.shares[0].bytes, bytes);
  assert.equal(state.bytes, null);
});

test("전송 도중 취소하면 다음 청크와 공유 요청 없이 파일을 삭제한다", async () => {
  const { save, state, controller } = setup();
  state.afterSend = m => { if (m.action === "chunk") controller.abort(); };
  assert.equal(await save(video), "cancelled");
  assert.deepEqual(state.messages.map(m => m.action), ["start", "chunk", "cancel"]);
  assert.equal(state.bytes, null);
});

test("공유 시트 취소와 실패를 구분하고 양쪽 모두 파일을 삭제한다", async () => {
  for (const action of ["dismissed", "fail"]) {
    const { save, state } = setup(action);
    if (action === "fail") await assert.rejects(save(video), /Native video transfer failed/);
    else assert.equal(await save(video), "cancelled");
    assert.equal(state.bytes, null);
  }
});

test("변조된 입력은 네이티브에서 거부하고 다음 요청은 정상 처리한다", async () => {
  const { save, state } = setup();
  for (const [action, fields] of [
    ["start", { size: 64 * 1024 * 1024 + 1 }],
    ["start", { mime: "image/png" }],
    ["chunk", { offset: 4 }],
    ["chunk", { data: "AAAA" }],
    ["chunk", { data: "A".repeat(256 * 1024 + 4) }],
    ["chunk", { data: "A".repeat(256 * 1024) }],
    ["chunk", { action: "finish" }],
  ]) {
    state.beforeSend = m => {
      if (m.action === action) Object.assign(m, fields);
    };
    await assert.rejects(save(video));
    assert.equal(state.bytes, null);
    assert.equal(state.shares.length, 0);
  }
  state.beforeSend = null;
  assert.equal(await save(video), "sheet");
});

test("기록 응답이 끊기면 시간 초과로 취소하고 임시 파일을 지운다", async () => {
  const { save, state, window } = setup();
  window.setTimeout = callback => setTimeout(callback, 0);
  state.beforeSend = message => { state.dropResponse = message.action === "chunk"; };
  await assert.rejects(save(video), /Native video transfer failed/);
  assert.deepEqual(state.messages.map(m => m.action), ["start", "chunk", "cancel"]);
  assert.equal(state.bytes, null);
});

test("시트가 열린 뒤 웹에서 취소해도 시스템이 닫힐 때까지 파일을 유지한다", async () => {
  const { save, state, controller } = setup(() => new Promise(resolve => {
    state.closeSheet = () => resolve({ action: "dismissed" });
    controller.abort();
  }));
  assert.equal(await save(video), "cancelled");
  assert.deepEqual(state.bytes, bytes);
  state.closeSheet();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(state.bytes, null);
});

test("부팅 시 이전 실행의 영상 전용 캐시를 지운다", () => {
  const { state } = setup();
  state.files.set("cache/previous.mp4", bytes);
  state.clear();
  assert.equal(state.bytes, null);
  assert.equal(state.shares.length, 0);
});

test("동일 WebView에서 계정 교체 시 이전 전송을 폐기하고 늦은 메시지는 새 전송을 건드리지 않는다", async () => {
  const { save, state, window } = setup();
  state.afterSend = m => {
    if (m.action !== "chunk") return;
    state.clear();
    assert.equal(state.bytes, null);
    state.sessionId = state.stored = window.__ROUTEONE_NATIVE_AUTH_SESSION_ID__ = "second";
    window.dispatchEvent(new Event("routeone:auth-session-change"));
  };
  assert.equal(await save(video), "cancelled");
  assert.ok(state.messages.every(m => m.sessionId === "first"));
  assert.equal(state.shares.length, 0);
  const [start, chunk] = state.messages;
  state.afterSend = null;
  await state.send(start);
  assert.equal(state.bytes, null);
  await state.send({ ...start, sessionId: "second" });
  await state.send(chunk);
  await state.send({ ...chunk, action: "finish" });
  await state.send({ ...chunk, action: "cancel" });
  assert.equal(state.bytes.length, 0);
  await state.send({ ...chunk, sessionId: "second", action: "cancel" });
  assert.equal(await save(video), "sheet");
  assert.equal(state.shares.length, 1);
});

test("같은 세션에서 토큰만 갱신하면 전송을 유지한다", async () => {
  const { save, state, window } = setup();
  state.afterSend = () => window.dispatchEvent(new Event("routeone:auth-session-change"));
  assert.equal(await save(video), "sheet");
});

test("시작과 공유 직전에 저장된 세션 교체와 정리 중인 세션을 거부한다", async () => {
  const { save, state } = setup();
  for (const step of ["start", "finish"]) {
    for (const change of [{ stored: "second" }, { pending: true }]) {
      state.stored = "first";
      state.pending = false;
      state.beforeSend = m => {
        if (m.action === step) void state.enqueue(async () => Object.assign(state, change));
      };
      await assert.rejects(save(video), /Native video transfer failed/);
      assert.equal(state.bytes, null);
      assert.equal(state.shares.length, 0);
    }
  }
});

test("시트가 열린 동안에도 세션 정리가 진행되고 이전 결과를 새 세션에 전달하지 않는다", async () => {
  let opened;
  const ready = new Promise(resolve => { opened = resolve; });
  const { save, state, window } = setup(() => new Promise(resolve => {
    state.closeSheet = () => resolve({ action: "shared" });
    opened();
  }));
  const responses = [];
  window.addEventListener("routeone:native-video-response", e => responses.push(e.detail.status));
  const saving = save(video);
  await ready;
  await state.enqueue(async () => {
    state.clear();
    state.sessionId = state.stored = window.__ROUTEONE_NATIVE_AUTH_SESSION_ID__ = "second";
    window.dispatchEvent(new Event("routeone:auth-session-change"));
  });
  assert.equal(await saving, "cancelled");
  assert.deepEqual(state.bytes, bytes);
  state.closeSheet();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(state.bytes, null);
  assert.deepEqual(responses, ["ready", "ready", "ready"]);
});

test("앱 정보와 WebView는 Android와 iOS에서 영상 공유를 지원한다", () => {
  for (const platform of ["android", "ios", "web"]) {
    const { window } = setup("shared", platform);
    const { NATIVE_CAPABILITIES } = load("../src/webview/bridge/nativeCapabilities.ts", {}, {
      process: { env: { EXPO_OS: platform } },
    });
    assert.equal(window.RouteOneNative.videoChunksV1, platform !== "web");
    assert.equal(NATIVE_CAPABILITIES.includes("video.share.v1"), platform !== "web");
  }
});

test("Android에서는 MP4 파일을 공유하고 같은 이름으로 재공유해도 각각 유예 후 삭제한다", async () => {
  const { save, state } = setup("shared", "android");
  assert.equal(await save(video), "sheet");
  const first = state.shares[0];
  assert.equal(first.mimeType, "video/mp4");
  assert.match(first.url, /^cache\/-여행--[a-f0-9-]+\.mp4$/);
  assert.deepEqual(first.bytes, bytes);
  assert.deepEqual(state.files.get(first.url), bytes);
  assert.equal(await save(video), "sheet");
  const second = state.shares[1];
  assert.notEqual(first.url, second.url);
  assert.equal(state.files.size, 2);
  const [firstTimer, secondTimer] = state.timers;
  assert.equal(firstTimer.delay, 60_000);
  firstTimer.fire();
  assert.equal(state.files.has(first.url), false);
  assert.deepEqual(state.files.get(second.url), bytes);
  secondTimer.fire();
  assert.equal(state.files.size, 0);
});

test("Android 공유 불가, 시트 실패, 전송 중 취소는 유예 없이 정리한다", async () => {
  for (const action of ["unavailable", "fail", "abort"]) {
    const { save, state, controller } = setup(action, "android");
    if (action === "abort") {
      state.afterSend = m => { if (m.action === "chunk") controller.abort(); };
      assert.equal(await save(video), "cancelled");
    } else {
      await assert.rejects(save(video), /Native video transfer failed/);
    }
    assert.equal(state.shares.length, action === "fail" ? 1 : 0);
    assert.equal(state.files.size, 0);
    assert.equal(state.timers.size, 0);
  }
});

test("Android에서 계정이 바뀌면 유예 중인 파일과 열린 시트의 파일을 함께 폐기한다", async () => {
  let opened;
  const ready = new Promise(resolve => { opened = resolve; });
  const { save, state, window } = setup(() => {
    if (state.shares.length === 2) return new Promise(resolve => {
      state.closeSheet = resolve;
      opened();
    });
  }, "android");
  assert.equal(await save(video), "sheet");
  const saving = save(video);
  await ready;
  assert.equal(state.files.size, 2);
  await state.enqueue(async () => {
    state.clear();
    state.sessionId = state.stored = window.__ROUTEONE_NATIVE_AUTH_SESSION_ID__ = "second";
    window.dispatchEvent(new Event("routeone:auth-session-change"));
  });
  assert.equal(await saving, "cancelled");
  assert.equal(state.files.size, 0);
  assert.equal(state.timers.size, 0);
  state.closeSheet();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(state.timers.size, 0);
  assert.equal(await save(video), "sheet");
  state.clear();
  assert.equal(state.files.size, 0);
});

test("Android 연속 공유는 최근 세 파일만 유예하고 이전 타이머를 해제한다", async () => {
  const { save, state } = setup("shared", "android");
  for (let index = 0; index < 4; index++) assert.equal(await save(video), "sheet");
  assert.deepEqual([...state.files.keys()], state.shares.slice(1).map(share => share.url));
  assert.equal(state.timers.size, 3);
  state.clear();
  assert.equal(state.timers.size, 0);
  assert.equal(state.files.size, 0);
});

for (const platform of ["ios", "android"]) {
  test(`${platform} 시트 무응답은 웹보다 먼저 만료되고 늦은 결과가 다음 공유에 영향을 주지 않는다`, async () => {
    const first = Promise.withResolvers();
    const second = Promise.withResolvers();
    const opened = [Promise.withResolvers(), Promise.withResolvers()];
    const { save, state, window } = setup(() => {
      const index = state.shares.length - 1;
      opened[index].resolve();
      return [first, second][index].promise;
    }, platform);
    const responses = [];
    window.addEventListener("routeone:native-video-response", event => {
      if (event.detail.status !== "ready") responses.push(event.detail.status);
    });

    const saving = save(video);
    await opened[0].promise;
    const [timeout] = state.timers;
    assert.equal(timeout.delay, 570_000);
    timeout.fire();
    await assert.rejects(saving, /Native video transfer failed/);
    assert.equal(state.files.size, 0);
    assert.equal(state.timers.size, 0);
    assert.deepEqual(responses, ["error"]);

    const retry = save(video);
    await opened[1].promise;
    assert.notEqual(state.shares[0].url, state.shares[1].url);
    if (platform === "ios") first.resolve({ action: "shared" });
    else first.reject(new Error("Late result"));
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(responses, ["error"]);
    assert.deepEqual(state.files.get(state.shares[1].url), bytes);
    assert.equal(state.timers.size, 1);
    second.resolve({ action: "shared" });
    assert.equal(await retry, "sheet");
    assert.deepEqual(responses, ["error", "sheet"]);
    state.clear();
  });

  test(`${platform} 웹 취소는 시트 응답 없이도 재공유를 허용하고 유예 파일만 나중에 지운다`, async () => {
    const opened = Promise.withResolvers();
    const { save, state, controller } = setup(() => {
      if (state.shares.length === 1) {
        opened.resolve();
        return new Promise(() => {});
      }
      return { action: "shared" };
    }, platform);
    const saving = save(video);
    await opened.promise;
    controller.abort();
    assert.equal(await saving, "cancelled");
    assert.equal(state.files.size, 1);
    const [grace] = state.timers;
    assert.equal(grace.delay, 60_000);
    assert.equal(await save(video, new AbortController().signal), "sheet");
    assert.notEqual(state.shares[0].url, state.shares[1].url);
    grace.fire();
    assert.equal(state.files.has(state.shares[0].url), false);
    state.clear();
    assert.equal(state.timers.size, 0);
  });
}
