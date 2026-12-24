import { randomUUID } from "expo-crypto";
import { Directory, File, FileMode, Paths } from "expo-file-system";
import { Platform, Share } from "react-native";
import {
  enqueueNativeAuthSessionOperation,
  isNativeSessionCleanupPending,
  readStoredNativeAuthSession,
} from "@/auth/nativeAuthStorage";
import type { WebViewRef } from "./types";

const MAX_BYTES = 64 * 1024 * 1024;
const CHUNK_BYTES = 192 * 1024;
type VideoRequest = {
  type: "routeone:native-video";
  session: string;
  sessionId?: unknown;
  id: string;
  action: unknown;
  size?: unknown;
  mime?: unknown;
  fileName?: unknown;
  data?: unknown;
  offset?: unknown;
};

type Transfer = {
  session: string;
  /** 전송 번호와 별개로 시작 시점의 로컬 로그인 세션을 고정한다. */
  sessionId: string;
  invalidated?: boolean;
  owner: WebViewRef["current"];
  file: File;
  size: number;
  written: number;
  timer?: ReturnType<typeof setTimeout>;
  /** OS 시트 자체는 닫을 수 없으므로 웹 취소 시 브리지의 응답 대기만 끝낸다. */
  stopWaiting?: () => void;
};

// 웹의 10분 제한보다 먼저 대기를 끝내 오류를 돌려줄 시간을 확보한다.
const SHEET_TIMEOUT_MS = 570_000;
const READ_GRACE_MS = 60_000;
const MAX_PENDING_FILES = 3;
const pendingFiles = new Map<File, ReturnType<typeof setTimeout>>();
let active: Transfer | undefined;

/** 응답과 전송을 구분할 수 있는 메시지만 받는다. 본문은 전송 단계별로 검사한다. */
export function isNativeVideoRequest(value: unknown): value is VideoRequest {
  const message = value as Partial<VideoRequest> | null;
  return message?.type === "routeone:native-video" &&
    typeof message.session === "string" && /^[a-z0-9-]{1,64}$/.test(message.session) &&
    typeof message.id === "string" && /^[a-z0-9-]{1,96}$/.test(message.id);
}

function removeFile(file: File) {
  try {
    file.delete();
  } catch {
    // 삭제 실패나 앱 강제 종료로 남은 파일은 부팅이나 전송 시작 시 정리한다.
  }
}

function removePendingFile(file: File) {
  if (!pendingFiles.has(file)) return;
  clearTimeout(pendingFiles.get(file));
  pendingFiles.delete(file);
  removeFile(file);
}

function release(transfer: Transfer, deferRemoval = false) {
  if (active !== transfer) return;
  clearTimeout(transfer.timer);
  active = undefined;
  const { file } = transfer;
  if (!deferRemoval) {
    removeFile(file);
    return;
  }

  // 웹에서 취소했거나 Android 선택 화면이 닫혀도 수신 앱이 파일을 읽고 있을 수 있다.
  // 연속 공유를 막지 않도록 유예 파일이 세 개면 가장 오래된 파일부터 정리한다.
  if (pendingFiles.size >= MAX_PENDING_FILES) {
    const oldest = pendingFiles.keys().next().value;
    if (oldest) removePendingFile(oldest);
  }
  pendingFiles.set(file, setTimeout(() => removePendingFile(file), READ_GRACE_MS));
}

function videoDirectory() {
  return new Directory(Paths.cache, "masil-travel-video");
}

/** 부팅 또는 계정 전환 시 영상 전용 캐시를 비운다. iOS에서 열린 시트는 응답 또는 시간 제한까지 파일을 유지한다. */
export function clearNativeVideoTransfer() {
  for (const timer of pendingFiles.values()) clearTimeout(timer);
  pendingFiles.clear();
  if (active) {
    active.invalidated = true;
    if (active.stopWaiting && Platform.OS === "ios") return;
    active.stopWaiting?.();
    release(active);
  }
  try {
    const directory = videoDirectory();
    if (directory.exists) directory.delete();
  } catch {
    // 캐시 삭제 실패로 로그인이나 로그아웃을 막지 않는다. 다음 전송 전에 다시 정리한다.
  }
}

async function checkStoredSession(sessionId: string) {
  const [stored, pending] = await Promise.all([
    readStoredNativeAuthSession(),
    isNativeSessionCleanupPending(),
  ]);
  if (pending || !stored.token || stored.sessionId !== sessionId) {
    throw new Error("Inactive video session");
  }
}

function resetTimeout(transfer: Transfer) {
  clearTimeout(transfer.timer);
  transfer.timer = setTimeout(() => release(transfer), 60_000);
}

function start(message: VideoRequest, owner: Transfer["owner"], sessionId: string) {
  const { size, fileName, mime, session } = message;
  if (active || !owner || mime !== "video/mp4" || typeof fileName !== "string" ||
      fileName.length > 128 || typeof size !== "number" || !Number.isSafeInteger(size) ||
      size < 16 || size > MAX_BYTES) {
    throw new Error("Invalid video request");
  }

  // 웹에서 받은 이름은 파일명 본문에만 사용한다. 디렉터리와 확장자는 앱이 정한다.
  const name = fileName.replace(/\.mp4$/i, "").replace(/[^a-zA-Z0-9가-힣_-]+/g, "-").slice(0, 64);
  const directory = videoDirectory();
  if (!pendingFiles.size && directory.exists) directory.delete();
  directory.create({ idempotent: true });
  // 응답이 끊긴 시트가 다음 영상의 URI를 읽지 않도록 매번 새 경로를 쓴다.
  // iOS에서는 상위 폴더를 구분해 공유 시트에 표시할 파일명을 유지한다.
  const stem = name || "masil";
  const file = Platform.OS === "android"
    ? new File(directory, stem + "-" + randomUUID() + ".mp4")
    : new File(directory, randomUUID(), stem + ".mp4");
  file.create({ intermediates: true });
  active = { session, sessionId, owner, file, size, written: 0 };
  resetTimeout(active);
}

function append(transfer: Transfer, { offset, data }: VideoRequest) {
  const bytes = Math.min(CHUNK_BYTES, transfer.size - transfer.written);
  if (offset !== transfer.written || !bytes || typeof data !== "string" ||
      data.length !== 4 * Math.ceil(bytes / 3) || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    throw new Error("Invalid video chunk");
  }
  transfer.file.write(data, { encoding: "base64", append: true });
  transfer.written += bytes;
  if (transfer.file.size !== transfer.written) throw new Error("Incomplete video write");
  if (offset === 0) {
    const handle = transfer.file.open(FileMode.ReadOnly);
    try {
      const header = handle.readBytes(16);
      const brand = String.fromCharCode(...header.slice(4, 12));
      const length = new DataView(header.buffer, header.byteOffset).getUint32(0);
      if (length < 16 || length > transfer.size || !/^ftyp(isom|iso[2-9]|mp4[12]|avc1|M4V )$/.test(brand)) {
        throw new Error("Invalid MP4 header");
      }
    } finally {
      handle.close();
    }
  }
  resetTimeout(transfer);
}

// iOS는 기존 Share API를 유지하고 Android에서만 Expo 네이티브 모듈을 로드한다.
function androidSharing(): typeof import("expo-sharing") {
  return require("expo-sharing");
}

/** OS 응답이 유실돼도 브리지와 파일을 계속 점유하지 않도록 대기 시간을 제한한다. */
async function waitForSheet(transfer: Transfer): Promise<"sheet" | "cancelled"> {
  clearTimeout(transfer.timer);
  const stopped = new Promise<never>((_, reject) => {
    transfer.stopWaiting = () => reject(new Error("Video sharing stopped"));
    transfer.timer = setTimeout(transfer.stopWaiting, SHEET_TIMEOUT_MS);
  });
  let deferRemoval = false;
  try {
    if (Platform.OS === "android") {
      // Expo는 대상 선택과 취소를 구분하지 않으므로 시트만 표시한 것으로 응답한다.
      const result = androidSharing().shareAsync(transfer.file.uri, { mimeType: "video/mp4" });
      await Promise.race([result, stopped]);
      deferRemoval = true;
      return "sheet";
    }

    const file = transfer.file;
    const result = Share.share({ url: file.uri }, { subject: file.name });
    // 웹 취소 이후 iOS가 먼저 닫히면 유예 중인 해당 파일만 즉시 정리한다.
    const onClose = () => removePendingFile(file);
    void result.then(onClose, onClose);
    const choice = await Promise.race([result, stopped]);
    return choice.action === Share.sharedAction ? "sheet" : "cancelled";
  } finally {
    release(transfer, deferRemoval);
  }
}

async function openSheet(transfer: Transfer, ref: WebViewRef) {
  // 시트가 열린 뒤에는 사용자 선택을 기다리는 동안에도 인증 큐가 로그아웃을 처리할 수 있다.
  const { result } = await enqueueNativeAuthSessionOperation(async () => {
    await checkStoredSession(transfer.sessionId);
    if (active !== transfer || transfer.owner !== ref.current || transfer.stopWaiting) {
      throw new Error("Expired video transfer");
    }
    return { result: waitForSheet(transfer) };
  });
  return result;
}

/**
 * 같은 WebView에서도 로그인 세션과 전송 번호가 모두 일치해야 기록을 이어간다.
 * 시작과 공유 직전에는 인증 변경 큐 안에서 저장된 세션과 정리 표식을 다시 확인한다.
 */
export async function handleNativeVideoRequest(
  message: VideoRequest,
  ref: WebViewRef,
  sessionId?: string | null
) {
  const owner = ref.current;
  const current = () => active?.session === message.session && active.owner === owner &&
    active.sessionId === message.sessionId ? active : undefined;
  const transfer = current();
  let status: "ready" | "sheet" | "cancelled" | "error" = "ready";
  try {
    if ((Platform.OS !== "ios" && Platform.OS !== "android") || !sessionId || sessionId !== message.sessionId) {
      throw new Error("Invalid video session");
    }

    if (message.action === "start") {
      await enqueueNativeAuthSessionOperation(async () => {
        if (Platform.OS === "android" && !(await androidSharing().isAvailableAsync())) {
          throw new Error("Video sharing unavailable");
        }
        await checkStoredSession(sessionId);
        if (owner !== ref.current) throw new Error("Detached WebView");
        start(message, owner, sessionId);
      });
    } else if (message.action === "cancel") {
      // 시작 검사가 아직 진행 중이면 생성 직후에 정리한다.
      const cancel = () => {
        const transfer = current();
        if (!transfer) return;
        transfer.invalidated = true;
        transfer.stopWaiting?.();
        release(transfer, Boolean(transfer.stopWaiting));
      };
      if (transfer) cancel();
      else await enqueueNativeAuthSessionOperation(async () => cancel());
      return;
    } else {
      if (!transfer || transfer.stopWaiting) throw new Error("Inactive transfer");
      if (message.action === "chunk") {
        append(transfer, message);
      } else if (message.action === "finish" && transfer.written === transfer.size) {
        status = await openSheet(transfer, ref);
      } else {
        throw new Error("Unexpected video request");
      }
    }
  } catch {
    if (transfer && !transfer.stopWaiting) release(transfer);
    status = "error";
  }
  if (!transfer?.invalidated && owner && owner === ref.current && message.action !== "cancel") {
    const detail = JSON.stringify({ id: message.id, status });
    owner.injectJavaScript(
      `window.dispatchEvent(new CustomEvent("routeone:native-video-response",{detail:${detail}})); true;`
    );
  }
}
