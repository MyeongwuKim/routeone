import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

let server, encodeTravelVideo, saveTravelVideo;
before(async () => {
  server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL("..", import.meta.url)),
    envDir: fileURLToPath(new URL(".", import.meta.url)),
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  ({ encodeTravelVideo, saveTravelVideo } = await server.ssrLoadModule(
    "/src/features/my-route/services/travelVideoExport.ts",
  ));
});
after(async () => { await server?.close(); });

function setup(t) {
  const controller = new AbortController();
  const progress = [], profiles = [], frames = [], tracks = [];
  const canvas = {
    getContext: () => ({ canvas }),
    captureStream() {
      const track = { stop: t.mock.fn() };
      tracks.push(track);
      const streamTracks = [track];
      return {
        addTrack: music => streamTracks.push(music),
        getTracks: () => streamTracks,
      };
    },
  };
  class Frame {
    constructor(_, { timestamp }) {
      this.timestamp = timestamp;
      this.close = t.mock.fn();
      frames.push(this);
    }
  }
  class Encoder {
    constructor({ output }) { this.output = output; }
    configure(profile) { profiles.push(profile); }
    encode({ timestamp }, { keyFrame }) {
      this.output({
        byteLength: 5, timestamp, type: keyFrame ? "key" : "delta",
        copyTo: data => data.set([0, 0, 0, 1, 0x65]),
      }, { decoderConfig: { description: Uint8Array.of(1, 100, 0, 40, 255, 225, 0) } });
    }
    async flush() {}
    close() {}
  }
  class Recorder {
    static isTypeSupported(type) { return type === "video/mp4"; }
    constructor(_, { mimeType }) { this.type = mimeType; }
    start() { this.state = "recording"; }
    stop() {
      this.state = "inactive";
      queueMicrotask(() => {
        this.ondataavailable?.({ data: new Blob(["recorded"], { type: this.type + ";codecs=test" }) });
        this.onstop?.();
      });
    }
  }
  const globals = {
    window: {}, document: { createElement: () => canvas }, navigator: { userAgent: "browser" },
    VideoEncoder: Encoder, VideoFrame: Frame, MediaRecorder: Recorder, AudioContext: undefined,
  };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  }
  const job = {
    duration: 0.2, signal: controller.signal, draw: t.mock.fn(), onProgress: value => progress.push(value),
  };
  return { job, canvas, controller, profiles, frames, tracks, progress };
}

function checkProgress(values) {
  assert.equal(values[0], 0);
  assert.equal(values.at(-1), 1);
  values.forEach((v, i) => assert.ok(v >= 0 && v <= 1 && (!i || values[i - 1] < v)));
}

function setupMusic(t) {
  const data = setup(t);
  const track = { kind: "audio", stop: t.mock.fn() };
  const destination = { stream: { getAudioTracks: () => [track] } };
  const gain = {
    gain: { setValueAtTime: t.mock.fn(), linearRampToValueAtTime: t.mock.fn() },
    connect: t.mock.fn(), disconnect: t.mock.fn(),
  };
  const source = {
    start: t.mock.fn(), stop: t.mock.fn(), connect: t.mock.fn(() => gain), disconnect: t.mock.fn(),
  };
  const close = t.mock.fn(async () => {});
  globalThis.AudioContext = class {
    currentTime = 0;
    state = "running";
    close = close;
    async resume() {}
    createMediaStreamDestination() { return destination; }
    createBufferSource() { return source; }
    createGain() { return gain; }
  };
  data.job.duration = 0.02;
  data.job.music = { id: "test", name: "test", buffer: { duration: 10 }, start: 3, volume: 0.4 };
  return { ...data, track, destination, gain, source, close };
}

for (const type of ["video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/webm;codecs=vp8,opus"]) {
  test("music records the selected offset directly into " + type, async t => {
    const { job, profiles, track, destination, gain, source, close, progress } = setupMusic(t);
    MediaRecorder.isTypeSupported = mime => mime === type;
    const { MediaRecorder: Base } = globalThis;
    globalThis.MediaRecorder = class extends Base {
      constructor(stream, settings) {
        super(stream, settings);
        assert.equal(stream.getTracks()[1], track);
        assert.equal(settings.audioBitsPerSecond, 256000);
      }
    };
    const blob = await encodeTravelVideo(job);
    assert.equal(blob.type, type.split(";")[0]);
    assert.equal(profiles.length, 0);
    assert.equal(source.buffer, job.music.buffer);
    assert.equal(source.start.mock.calls[0].arguments[1], job.music.start);
    assert.equal(source.start.mock.calls[0].arguments[2], job.duration);
    assert.equal(gain.connect.mock.calls[0].arguments[0], destination);
    assert.deepEqual(gain.gain.linearRampToValueAtTime.mock.calls[0].arguments, [0, job.duration]);
    assert.equal(track.stop.mock.callCount(), 1);
    assert.equal(close.mock.callCount(), 1);
    checkProgress(progress);
  });
}

test("cancelling before audio can resume releases the captured canvas without retry", async t => {
  const { job, controller, tracks, close, source } = setupMusic(t);
  AudioContext.prototype.resume = () => {
    queueMicrotask(() => controller.abort());
    return new Promise(() => {});
  };
  await assert.rejects(encodeTravelVideo(job), { name: "AbortError" });
  assert.equal(tracks.length, 1);
  assert.equal(tracks[0].stop.mock.callCount(), 1);
  assert.equal(close.mock.callCount(), 1);
  assert.equal(source.start.mock.callCount(), 0);
});

test("cancelling music export releases both tracks and closes the audio context", async t => {
  const { job, controller, track, close, tracks, progress } = setupMusic(t);
  MediaRecorder.prototype.start = function () {
    this.state = "recording";
    queueMicrotask(() => controller.abort());
  };
  await assert.rejects(encodeTravelVideo(job), { name: "AbortError" });
  assert.equal(tracks[0].stop.mock.callCount(), 1);
  assert.equal(track.stop.mock.callCount(), 1);
  assert.equal(close.mock.callCount(), 1);
  assert.ok(!progress.includes(1));
});

test("an unsupported music export does not substitute a silent MP4", async t => {
  const { job, profiles, progress } = setupMusic(t);
  globalThis.MediaRecorder = undefined;
  await assert.rejects(encodeTravelVideo(job), /음악/);
  assert.equal(profiles.length, 0);
  assert.ok(!progress.includes(1));
});

test("1080p 30fps MP4 contains AVC samples, offsets, frame count and key table", async t => {
  const { job, profiles, frames, progress, canvas } = setup(t);
  const blob = await encodeTravelVideo(job);
  assert.equal(blob.type, "video/mp4");
  assert.deepEqual(profiles.map(p => [p.width, p.height, p.framerate]), [[1080, 1920, 30]]);
  const bytes = Buffer.from(await blob.arrayBuffer());
  const field = (name, offset) => bytes.readUInt32BE(bytes.indexOf(name) + offset);
  assert.equal(field("stco", 12), bytes.indexOf("mdat") + 4);
  assert.equal(field("stss", 12), 1);
  assert.equal(field("stsz", 12), 6);
  assert.equal(field("mdhd", 16), 30);
  assert.equal(field("mdhd", 20), 6);
  assert.equal(bytes.readUInt16BE(bytes.indexOf("avcC") - 58), 1080);
  assert.ok(frames.every(frame => frame.close.mock.callCount() === 1));
  assert.equal(canvas.width, 0);
  checkProgress(progress);
});

test("missing frames at 1080p retry at 720p without reporting false completion", async t => {
  const { job, profiles, progress } = setup(t);
  const encode = VideoEncoder.prototype.encode;
  VideoEncoder.prototype.encode = function (frame, options) {
    if (profiles.at(-1).width === 720 || frame.timestamp) encode.call(this, frame, options);
  };
  assert.equal((await encodeTravelVideo(job)).type, "video/mp4");
  assert.deepEqual(profiles.map(p => p.width), [1080, 720]);
  checkProgress(progress);
});

test("unsupported 1080p skips encoder allocation and draws 720p", async t => {
  const { job, profiles } = setup(t);
  VideoEncoder.isConfigSupported = async p => ({ supported: p.width === 720 });
  await encodeTravelVideo(job);
  assert.deepEqual(profiles.map(p => p.height), [1280]);
});

test("aborting pending flush releases encoder without recorder retry", async t => {
  const { job, controller, progress, tracks } = setup(t);
  const close = VideoEncoder.prototype.close = t.mock.fn();
  VideoEncoder.prototype.flush = () => {
    queueMicrotask(() => controller.abort());
    return new Promise(() => {});
  };
  await assert.rejects(encodeTravelVideo(job), { name: "AbortError" });
  assert.equal(close.mock.callCount(), 1);
  assert.equal(tracks.length, 0);
  assert.ok(!progress.includes(1));
});

test("drawing errors are not retried as codec errors", async t => {
  const { job, profiles } = setup(t);
  job.draw = () => { throw new Error("scene"); };
  await assert.rejects(encodeTravelVideo(job), /scene/);
  assert.equal(profiles.length, 1);
});

for (const type of ["video/mp4", "video/webm"]) {
  test("MediaRecorder waits for final data and normalizes " + type, async t => {
    const { job, tracks, progress } = setup(t);
    globalThis.VideoEncoder = undefined;
    MediaRecorder.isTypeSupported = mime => mime === type;
    const blob = await encodeTravelVideo({ ...job, duration: 0.01 });
    assert.equal(blob.type, type);
    assert.equal(await blob.text(), "recorded");
    assert.equal(tracks[0].stop.mock.callCount(), 1);
    checkProgress(progress);
  });
}

for (const phase of ["start", "stop"]) {
  test("cancel during recorder " + phase + " without waiting for stop event", async t => {
    const { job, controller, tracks, progress } = setup(t);
    globalThis.VideoEncoder = undefined;
    MediaRecorder.prototype[phase] = function () {
      this.state = phase === "start" ? "recording" : "inactive";
      queueMicrotask(() => controller.abort());
    };
    await assert.rejects(encodeTravelVideo({ ...job, duration: 0.01 }), { name: "AbortError" });
    assert.equal(tracks.length, 1);
    assert.equal(tracks[0].stop.mock.callCount(), 1);
    assert.ok(!progress.includes(1));
  });
}

test("WebView without video bridge rejects download and WebM fallback", async t => {
  const { job } = setup(t);
  window.ReactNativeWebView = {};
  globalThis.VideoEncoder = undefined;
  MediaRecorder.isTypeSupported = mime => mime === "video/webm";
  await assert.rejects(encodeTravelVideo(job), /지원하지/);
  await assert.rejects(saveTravelVideo(new Blob(["mp4"], { type: "video/mp4" }), "trip.mp4", "save", job.signal), /업데이트/);
});

test("Web Share runs in the click task with the real extension and respects cancellation", async t => {
  const { job } = setup(t);
  navigator.canShare = () => true;
  navigator.share = t.mock.fn(async () => { throw new DOMException("cancel", "AbortError"); });
  const result = saveTravelVideo(new Blob(["video"], { type: "video/webm" }), "day.mp4", "share", job.signal);
  assert.equal(navigator.share.mock.calls[0].arguments[0].files[0].name, "day.webm");
  assert.equal(await result, "cancelled");
});

test("unsupported web share requests a download then releases its URL", async t => {
  const { job } = setup(t);
  const link = { download: "", click: t.mock.fn(), remove: t.mock.fn() };
  document.createElement = () => link;
  document.body = { append: t.mock.fn() };
  const revoke = t.mock.method(URL, "revokeObjectURL");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const blob = new Blob(["mp4"], { type: "video/mp4" });
  assert.equal(await saveTravelVideo(blob, "trip", "share", job.signal), "download");
  assert.equal(link.download, "trip.mp4");
  assert.equal(link.click.mock.callCount(), 1);
  assert.equal(link.remove.mock.callCount(), 1);
  assert.equal(revoke.mock.callCount(), 0);
  t.mock.timers.tick(60_000);
  assert.equal(revoke.mock.calls[0].arguments[0], link.href);
});

test("asynchronous encoder error releases the first encoder and retries at 720p", async t => {
  const { job, profiles, progress } = setup(t);
  const Base = VideoEncoder;
  const closed = t.mock.fn();
  globalThis.VideoEncoder = class extends Base {
    constructor(init) {
      super(init);
      this.close = closed;
      if (!profiles.length) queueMicrotask(() => init.error(new Error("encoder allocation")));
    }
  };
  assert.equal((await encodeTravelVideo(job)).type, "video/mp4");
  assert.deepEqual(profiles.map(p => p.width), [1080, 720]);
  assert.equal(closed.mock.callCount(), 2);
  checkProgress(progress);
});
