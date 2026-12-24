import { isNativeRuntime } from "../../../native-bridge/runtime";
import { saveNativeVideo } from "../../../native-bridge/video";
import { playTravelMusic, type TravelVideoMusic } from "./travelVideoMusic";
import { muxTravelVideo } from "./travelVideoMux";

type ExportOptions = {
  duration: number;
  /** 미리보기에서 고른 시작 위치·음량을 사용하며, 생략하면 무음으로 만든다. */
  music?: TravelVideoMusic;
  draw: (ctx: CanvasRenderingContext2D, seconds: number) => void;
  signal: AbortSignal;
  onProgress: (value: number) => void;
};

const fullHD = { width: 1080, height: 1920, bitrate: 10_000_000, codec: "avc1.640028" };
const hd = { width: 720, height: 1280, bitrate: 5_000_000, codec: "avc1.42E01F" };
const fps = 30;
const timeout = 15_000;

function inWebView() {
  const config = window.RouteOneRuntimeConfig;
  return isNativeRuntime() || Boolean(config?.nativeAppVariant || config?.routerMode === "hash") ||
    /; wv\)|\bRouteOneWebView\b/i.test(navigator.userAgent) ||
    (/AppleWebKit/.test(navigator.userAgent) && /Mobile\//.test(navigator.userAgent) &&
      !/Safari\//.test(navigator.userAgent));
}

function checkAbort(signal: AbortSignal) {
  if (signal.aborted) throw new DOMException("영상 만들기를 취소했어요.", "AbortError");
}

// 코덱이 응답하지 않아도 취소하거나 다음 인코딩 방식으로 넘어갈 수 있게 한다.
async function waitForCodec<T>(pending: Promise<T>, signal: AbortSignal, limit = timeout) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abort: (() => void) | undefined;
  const interruption = new Promise<never>((_, reject) => {
    abort = () => reject(new DOMException("취소했어요.", "AbortError"));
    timer = setTimeout(() => reject(new Error("영상 처리 시간이 초과됐어요.")), limit);
    signal.addEventListener("abort", abort);
    if (signal.aborted) abort();
  });
  try {
    return await Promise.race([pending, interruption]);
  } finally {
    clearTimeout(timer);
    if (abort) signal.removeEventListener("abort", abort);
  }
}

async function encodeAvc(
  ctx: CanvasRenderingContext2D, options: ExportOptions, profile: typeof hd,
) {
  const { width, height } = profile;
  const { signal, duration, draw, onProgress } = options;
  const count = Math.ceil(duration * fps);
  const samples: Parameters<typeof muxTravelVideo>[0] = [];
  let config = new Uint8Array();
  let failure: Error | undefined;
  const settings: VideoEncoderConfig = {
    ...profile, framerate: fps, latencyMode: "realtime", avc: { format: "avc" },
  };
  if (typeof VideoEncoder.isConfigSupported === "function") {
    const support = await waitForCodec(VideoEncoder.isConfigSupported(settings), signal);
    checkAbort(signal);
    if (!support.supported) throw new Error("지원되지 않는 영상 해상도예요.");
  }
  const encoder = new VideoEncoder({
    output(chunk, metadata) {
      if (failure || signal.aborted) return;
      const description = metadata?.decoderConfig?.description;
      if (description) {
        const bytes = ArrayBuffer.isView(description)
          ? new Uint8Array(description.buffer, description.byteOffset, description.byteLength)
          : new Uint8Array(description);
        if (config.length && (config.length !== bytes.length || config.some((v, i) => v !== bytes[i]))) {
          failure = new Error("영상 인코딩 설정이 변경됐어요.");
          return;
        }
        config = bytes.slice();
      }
      try {
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        samples.push({ data, key: chunk.type === "key", timestamp: chunk.timestamp });
      } catch {
        failure = new Error("영상 프레임을 복사하지 못했어요.");
      }
    },
    error(error) { failure = error; },
  });
  try {
    encoder.configure(settings);
    for (let i = 0; i < count; i++) {
      checkAbort(signal);
      if (failure) throw failure;
      draw(ctx, i / fps);
      const frame = new VideoFrame(ctx.canvas, { timestamp: Math.round(i * 1_000_000 / fps) });
      try {
        encoder.encode(frame, { keyFrame: i % fps === 0 });
      } finally {
        frame.close();
      }
      // 원본 프레임이 쌓이지 않게 대기하고 빠른 기기에서도 취소 입력을 처리한다.
      const start = performance.now();
      if (i % 3 === 2 || encoder.encodeQueueSize > 4) {
        do {
          await new Promise(resolve => setTimeout(resolve, 4));
          checkAbort(signal);
          if (failure) throw failure;
          if (performance.now() - start > timeout) throw new Error("영상 인코딩이 지연되고 있어요.");
        } while (encoder.encodeQueueSize > 4);
        onProgress((i + 1) / count);
      }
    }
    await waitForCodec(encoder.flush(), signal);
    if (failure) throw failure;
    return muxTravelVideo(samples, config, { width, height, fps, count });
  } finally {
    if (encoder.state !== "closed") encoder.close();
  }
}

async function recordCanvas(ctx: CanvasRenderingContext2D, options: ExportOptions, mimeType: string) {
  const { signal, duration, draw, onProgress, music } = options;
  draw(ctx, 0);
  const stream = ctx.canvas.captureStream(fps);
  let recorder: MediaRecorder | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let audio: AudioContext | undefined;
  let destination: MediaStreamAudioDestinationNode | undefined;
  let stopMusic: (() => void) | undefined;
  try {
    if (music) {
      // 스피커나 마이크를 거치지 않고 선택한 곡만 영상과 같은 스트림에 넣는다.
      audio = new AudioContext({ sampleRate: 48000 });
      await waitForCodec(audio.resume(), signal);
      checkAbort(signal);
      destination = audio.createMediaStreamDestination();
      const track = destination.stream.getAudioTracks()[0];
      if (!track) throw new Error("음악 트랙을 준비하지 못했어요.");
      stream.addTrack(track);
    }
    const active = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: hd.bitrate,
      ...(music && { audioBitsPerSecond: 256000 }),
    });
    recorder = active;
    const parts: Blob[] = [];
    const recording = new Promise<Blob>((resolve, reject) => {
      let finished = false;
      active.ondataavailable = event => {
        if (event.data.size) parts.push(event.data);
      };
      active.onerror = () => reject(new Error("영상 녹화에 실패했어요."));
      active.onstop = () => {
        // Safari에서는 종료 시점에만 데이터가 오거나 recorder.mimeType이 비어 있을 수 있다.
        const type = (parts[0]?.type || active.mimeType || mimeType).split(";")[0].trim().toLowerCase();
        if (!finished || !parts.length || type !== mimeType.split(";")[0]) {
          reject(new Error("영상 녹화를 완료하지 못했어요."));
        } else {
          resolve(new Blob(parts, { type }));
        }
      };
      active.start();
      if (music && audio && destination) {
        stopMusic = playTravelMusic(audio, destination, music, duration, 0);
      }
      const start = performance.now();
      // 실제 녹화 시간에 맞춰 늦어진 프레임을 건너뛴다.
      function tick() {
        try {
          checkAbort(signal);
          if (audio && audio.state !== "running") throw new Error("음악 녹화가 중단됐어요.");
          const seconds = (performance.now() - start) / 1000;
          if (seconds >= duration) {
            finished = true;
            active.stop();
            return;
          }
          draw(ctx, seconds);
          onProgress(seconds / duration);
          const nextFrame = (Math.floor(seconds * fps) + 1) / fps;
          const deadline = start + Math.min(nextFrame, duration) * 1000;
          timer = setTimeout(tick, Math.max(0, deadline - performance.now()));
        } catch (error) {
          reject(error);
        }
      }
      tick();
    });
    return await waitForCodec(recording, signal, duration * 1000 + timeout);
  } finally {
    clearTimeout(timer);
    if (recorder) {
      recorder.onstop = recorder.onerror = recorder.ondataavailable = null;
      if (recorder.state !== "inactive") {
        try { recorder.stop(); } catch { /* 트랙 종료로 녹화를 정리한다. */ }
      }
    }
    stopMusic?.();
    stream.getTracks().forEach(track => track.stop());
    if (audio) void audio.close().catch(() => {});
  }
}

/**
 * 무음 영상은 AVC 인코딩을 우선하고 음악이 있으면 캔버스와 음원을 함께 실시간 녹화한다.
 * 앱에서는 MP4만 전송할 수 있으며 일반 웹에서는 WebM도 허용한다.
 * 코덱을 바꿔 재시도해도 진행률은 감소하지 않으며 파일 완성 시에만 1을 전달한다.
 */
export async function encodeTravelVideo(options: ExportOptions): Promise<Blob> {
  const { duration, signal, onProgress } = options;
  checkAbort(signal);
  if (!Number.isFinite(duration) || duration <= 0) throw new Error("영상 길이를 확인해 주세요.");
  const canvas = document.createElement("canvas");
  function context(profile: typeof hd) {
    canvas.width = profile.width;
    canvas.height = profile.height;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("영상 그리기를 지원하지 않는 환경이에요.");
    return ctx;
  }

  let progress = 0;
  let attemptStart = 0;
  let drawFailed = false;
  const job = {
    ...options,
    draw(context: CanvasRenderingContext2D, seconds: number) {
      try {
        options.draw(context, seconds);
      } catch (error) {
        drawFailed = true;
        throw error;
      }
    },
    onProgress(value: number) {
      // 재시도는 남은 구간에서 진행하고 인코더 종료와 파일 조립에 일부를 남긴다.
      const next = Math.min(0.99, attemptStart + (1 - attemptStart) * value * 0.95);
      if (next > progress) {
        progress = next;
        onProgress(next);
      }
    },
  };
  try {
    onProgress(0);
    const attempts: (() => Promise<Blob>)[] = [];
    if (!options.music && typeof VideoEncoder !== "undefined" && typeof VideoFrame !== "undefined") {
      // 지원 조회를 통과해도 메모리 부족이나 프레임 누락이 발생하면 작은 캔버스로 다시 만든다.
      for (const profile of [fullHD, hd]) {
        attempts.push(() => encodeAvc(context(profile), job, profile));
      }
    }
    if (typeof MediaRecorder !== "undefined" && typeof canvas.captureStream === "function") {
      const formats = options.music
        ? ["video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/mp4"]
        : ["video/mp4;codecs=avc1.42E01F", "video/mp4"];
      if (!inWebView()) {
        if (options.music) formats.push("video/webm;codecs=vp8,opus");
        formats.push("video/webm");
      }
      for (const type of formats) {
        if (!MediaRecorder.isTypeSupported || MediaRecorder.isTypeSupported(type)) {
          attempts.push(() => recordCanvas(context(hd), job, type));
        }
      }
    }
    let cause: unknown;
    for (const attempt of attempts) {
      checkAbort(signal);
      attemptStart = progress;
      let blob: Blob;
      try {
        blob = await attempt();
      } catch (error) {
        checkAbort(signal);
        if (drawFailed) throw error;
        canvas.width = canvas.height = 0;
        cause = error;
        continue;
      }
      checkAbort(signal);
      onProgress(1);
      return blob;
    }
    checkAbort(signal);
    if (options.music) {
      throw new Error("이 환경에서는 음악을 넣어 영상을 만들지 못했어요. 음악을 끄거나 다른 브라우저에서 시도해 주세요.", { cause });
    }
    throw new Error(attempts.length
      ? "영상을 만들지 못했어요. 다시 시도해 주세요."
      : "이 환경에서는 영상 만들기를 지원하지 않아요. 다른 브라우저에서 시도해 주세요.", { cause });
  } finally {
    canvas.width = canvas.height = 0;
  }
}

/**
 * 파일 생성 후 별도 클릭에서 호출한다. 공유 시트 호출 전에 비동기 작업을 끼우지 않는다.
 * download는 다운로드 요청, sheet는 네이티브 시트 전달을 뜻한다.
 */
export async function saveTravelVideo(
  blob: Blob, fileName: string, mode: "save" | "share", signal: AbortSignal,
): Promise<"download" | "shared" | "sheet" | "cancelled"> {
  if (signal.aborted) return "cancelled";
  if (!blob.size || !["video/mp4", "video/webm"].includes(blob.type)) {
    throw new Error("영상 파일을 확인해 주세요.");
  }
  const extension = blob.type === "video/mp4" ? ".mp4" : ".webm";
  const name = fileName.replace(/\.(mp4|webm)$/i, "") + extension;
  try {
    const native = blob.type === "video/mp4" && saveNativeVideo(blob, name, signal);
    if (native) {
      const result = await native;
      return signal.aborted ? "cancelled" : result;
    }
    if (inWebView()) throw new Error("현재 앱에서는 영상 저장과 공유를 지원하지 않아요. 앱을 업데이트해 주세요.");
    if (mode === "share" && navigator.share && navigator.canShare) {
      const files = [new File([blob], name, { type: blob.type })];
      if (navigator.canShare({ files })) {
        await navigator.share({ files });
        return signal.aborted ? "cancelled" : "shared";
      }
    }
    const link = document.createElement("a");
    if (!("download" in link)) throw new Error("이 브라우저에서는 영상을 저장할 수 없어요.");
    link.download = name;
    link.href = URL.createObjectURL(blob);
    try {
      document.body.append(link);
      link.click();
      return "download";
    } finally {
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    }
  } catch (error) {
    if (signal.aborted || (error instanceof Error && error.name === "AbortError")) return "cancelled";
    throw error;
  }
}
