import { useLayoutEffect, useRef, useState } from "react";
import type { TravelVideoDraft } from "../models/travelVideo";
import { encodeTravelVideo, saveTravelVideo } from "../services/travelVideoExport";
import { drawTravelVideo } from "../services/travelVideoRenderer";

/** 생성 중 입력을 고정하고 저장·공유는 해당 편집본으로 만든 파일에만 허용한다. */
export function useTravelVideoOutput(
  draft: TravelVideoDraft,
  images: ReadonlyMap<string, HTMLImageElement> | undefined,
  duration: number,
) {
  const [file, setFile] = useState<Blob>();
  const [progress, setProgress] = useState<number>();
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");
  const job = useRef<AbortController | null>(null);
  const english = draft.english;

  useLayoutEffect(
    () => () => {
      job.current?.abort();
      job.current = null;
    },
    [],
  );

  function cancel() {
    job.current?.abort();
    job.current = null;
    setProgress(undefined);
    setSending(false);
  }

  function reset() {
    cancel();
    setMessage("");
    setFile(undefined);
  }

  async function generate() {
    if (!images || job.current || !draft.title.trim()) return;
    const controller = new AbortController();
    job.current = controller;
    const { signal } = controller;
    setProgress(0);
    setMessage("");
    try {
      const blob = await encodeTravelVideo({
        music: draft.music,
        duration,
        signal,
        onProgress: (value) => {
          if (!signal.aborted) setProgress(Math.floor(value * 100));
        },
        draw: (ctx, seconds) => drawTravelVideo(ctx, draft, images, seconds, duration),
      });
      if (!signal.aborted) setFile(blob);
    } catch (error) {
      if (!signal.aborted)
        setMessage(
          english
            ? "Couldn’t make the video. Try again in a supported browser."
            : error instanceof Error && error.message.startsWith("이 환경")
              ? error.message
              : "영상을 만들지 못했어요. 다시 시도해 주세요.",
        );
    } finally {
      if (job.current === controller) cancel();
    }
  }

  async function send(mode: "save" | "share") {
    if (!file || job.current) return;
    const controller = new AbortController();
    job.current = controller;
    setSending(true);
    setMessage("");
    try {
      const result = await saveTravelVideo(file, `masil-${draft.style}-${Date.now()}`, mode, controller.signal);
      if (!controller.signal.aborted && result === "download") {
        setMessage(
          mode === "save"
            ? english
              ? "Download started."
              : "다운로드를 시작했어요."
            : english
              ? "Sharing is unavailable. Download started."
              : "파일 공유를 지원하지 않아 다운로드를 시작했어요.",
        );
      }
    } catch (error) {
      if (!controller.signal.aborted)
        setMessage(
          english
            ? "Couldn’t send the video. Check your app version or try again."
            : error instanceof Error && error.message.startsWith("현재 앱")
              ? error.message
              : "영상 파일을 전달하지 못했어요. 다시 시도해 주세요.",
        );
    } finally {
      if (job.current === controller) cancel();
    }
  }
  return {
    file,
    progress,
    message,
    sending,
    busy: sending || progress !== undefined,
    generate,
    send,
    reset,
    cancel,
  };
}
