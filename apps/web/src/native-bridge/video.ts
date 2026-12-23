import { getNativeBridgeApi, getReactNativeWebViewApi, postNativeMessage } from "./runtime";

const CHUNK_BYTES = 192 * 1024;
const MAX_BYTES = 64 * 1024 * 1024;
const RESPONSE = "routeone:native-video-response";
type Result = "sheet" | "cancelled";
type Reply = { id: string; status: Result | "ready" | "error" };

function readChunk(chunk: Blob, signal: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const abort = () => reader.abort();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onabort = reader.onerror = () => reject(new Error("Video read failed"));
    reader.onloadend = () => signal.removeEventListener("abort", abort);
    reader.readAsDataURL(chunk);
    signal.addEventListener("abort", abort, { once: true });
  });
}

/** 각 요청의 응답만 기다린다. 공유 시트에서는 사용자가 선택할 시간을 더 둔다. */
function request(
  { session, sessionId }: { session: string; sessionId: string },
  signal: AbortSignal,
  part: { action: "start"; size: number; fileName: string; mime: string }
    | { action: "chunk"; offset: number; data: string }
    | { action: "finish" }
): Promise<Reply["status"]> {
  const id = session + "-" + (part.action === "chunk" ? part.offset : part.action);
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(fail, part.action === "finish" ? 600_000 : 30_000);
    function cleanup() {
      window.clearTimeout(timer);
      window.removeEventListener(RESPONSE, receive);
      signal.removeEventListener("abort", fail);
    }
    function fail() {
      cleanup();
      reject(new Error("Native video transfer failed"));
    }
    function receive(event: Event) {
      const reply = (event as CustomEvent<Reply>).detail;
      if (reply?.id !== id) return;
      const valid = part.action === "finish"
        ? reply.status === "sheet" || reply.status === "cancelled"
        : reply.status === "ready";
      if (!valid) return fail();
      cleanup();
      resolve(reply.status);
    }
    if (signal.aborted || window.__ROUTEONE_NATIVE_AUTH_SESSION_ID__ !== sessionId) return fail();
    window.addEventListener(RESPONSE, receive);
    signal.addEventListener("abort", fail, { once: true });
    try {
      if (!postNativeMessage({ type: "routeone:native-video", session, sessionId, id, ...part })) fail();
    } catch {
      fail();
    }
  });
}

async function transfer(blob: Blob, fileName: string, signal: AbortSignal): Promise<Result> {
  if (signal.aborted) return "cancelled";
  const mime = blob.type.split(";")[0].trim();
  if (mime !== "video/mp4" || blob.size < 16 || blob.size > MAX_BYTES) {
    throw new Error("Invalid MP4 type or size");
  }
  const sessionId = window.__ROUTEONE_NATIVE_AUTH_SESSION_ID__;
  if (!sessionId) return "cancelled";
  const session = Date.now() + "-" + Math.random().toString(36).slice(2);
  const identity = { session, sessionId };
  const controller = new AbortController();
  const abort = () => controller.abort();
  // 같은 세션의 토큰 갱신은 유지하고, 계정이 바뀌면 시트 응답 대기와 읽기를 중단한다.
  const onSessionChange = () => {
    if (window.__ROUTEONE_NATIVE_AUTH_SESSION_ID__ !== sessionId) abort();
  };
  signal.addEventListener("abort", abort, { once: true });
  window.addEventListener("routeone:auth-session-change", onSessionChange);
  try {
    await request(identity, controller.signal, { action: "start", size: blob.size, mime, fileName: fileName.slice(0, 128) });
    // 한 조각의 기록이 확인된 뒤에만 다음 조각을 읽어 WebView의 메모리 사용을 제한한다.
    for (let offset = 0; offset < blob.size; offset += CHUNK_BYTES) {
      if (controller.signal.aborted) throw controller.signal.reason;
      const data = await readChunk(blob.slice(offset, offset + CHUNK_BYTES), controller.signal);
      await request(identity, controller.signal, { action: "chunk", offset, data });
    }
    const status = await request(identity, controller.signal, { action: "finish" });
    return status === "sheet" ? "sheet" : "cancelled";
  } catch (error) {
    try {
      postNativeMessage({ type: "routeone:native-video", ...identity, id: session + "-cancel", action: "cancel" });
    } catch {
      // WebView 연결이 끊겨도 네이티브의 유휴 타이머가 임시 파일을 지운다.
    }
    if (controller.signal.aborted || window.__ROUTEONE_NATIVE_AUTH_SESSION_ID__ !== sessionId) return "cancelled";
    throw error;
  } finally {
    signal.removeEventListener("abort", abort);
    window.removeEventListener("routeone:auth-session-change", onSessionChange);
  }
}

/**
 * 여행 영상을 앱의 공유 시트에 전달한다. 구버전 앱과 일반 웹에서는 동기적으로 null을 반환한다.
 * sheet는 시스템 시트 처리 결과로, 사진 보관함에 저장됐는지는 알 수 없다.
 */
export function saveNativeVideo(blob: Blob, fileName: string, signal: AbortSignal): Promise<Result> | null {
  if (!getNativeBridgeApi()?.videoChunksV1 || !getReactNativeWebViewApi()?.postMessage) return null;
  return transfer(blob, fileName, signal);
}
