type Sample = {
  data: Uint8Array<ArrayBuffer>;
  key: boolean;
  timestamp: number;
};

const zeros = (length: number) => new Uint8Array(length);
const text = (value: string) => new TextEncoder().encode(value);
const uint16 = (n: number) => Uint8Array.of(n >>> 8, n);
const uint32 = (n: number) => Uint8Array.of(n >>> 24, n >>> 16, n >>> 8, n);

type BoxPart = Blob | Uint8Array<ArrayBuffer>;

function box(name: string, ...parts: BoxPart[]) {
  const size = parts.reduce((sum, part) => sum + (part instanceof Blob ? part.size : part.byteLength), 8);
  if (size > 0xffffffff) throw new Error("영상 파일이 너무 커요.");
  return new Blob([uint32(size), text(name), ...parts]);
}

function fullBox(name: string, ...parts: BoxPart[]) {
  return box(name, uint32(0), ...parts);
}

/**
 * 길이 접두사가 있는 AVC 프레임을 하나의 무음 MP4 트랙으로 묶는다.
 * 고정 프레임 간격과 디코딩 순서가 전제이므로 누락되거나 순서가 바뀐 출력은 거부한다.
 */
export function muxTravelVideo(
  samples: Sample[],
  config: Uint8Array<ArrayBuffer>,
  { width, height, fps, count }: { width: number; height: number; fps: number; count: number },
): Blob {
  if (
    config[0] !== 1 || config.length < 7 || !samples[0]?.key || samples.length !== count ||
    samples.some((sample, i) => !sample.data.length || (i > 0 && sample.timestamp <= samples[i - 1].timestamp))
  ) {
    throw new Error("영상 프레임을 완성하지 못했어요.");
  }

  // 영화와 트랙 모두 한 프레임을 시간 단위 1로 사용한다.
  const identity = [uint32(65536), zeros(12), uint32(65536), zeros(12), uint32(1 << 30)];
  const movie = fullBox("mvhd", zeros(8), uint32(fps), uint32(count), uint32(65536),
    uint16(256), zeros(10), ...identity, zeros(24), uint32(2));
  const track = box("tkhd", uint32(7), zeros(8), uint32(1), zeros(4), uint32(count),
    zeros(16), ...identity, uint32(width << 16), uint32(height << 16));
  const media = fullBox("mdhd", zeros(8), uint32(fps), uint32(count), uint16(0x55c4), uint16(0));
  const handler = fullBox("hdlr", uint32(0), text("vide"), zeros(12), text("VideoHandler\0"));
  const avc = box("avc1", zeros(6), uint16(1), zeros(16), uint16(width), uint16(height),
    uint32(72 << 16), uint32(72 << 16), uint32(0), uint16(1), zeros(32), uint16(24),
    uint16(65535), box("avcC", config));

  // mdat의 첫 바이트부터 모든 프레임을 한 청크에 쓴다. 키 프레임 번호는 1부터 시작한다.
  const header = box("ftyp", text("isom"), uint32(512), text("isomiso2avc1mp41"));
  const keys = samples.flatMap((sample, i) => sample.key ? [uint32(i + 1)] : []);
  const table = box("stbl",
    fullBox("stsd", uint32(1), avc),
    fullBox("stts", uint32(1), uint32(count), uint32(1)),
    fullBox("stss", uint32(keys.length), ...keys),
    fullBox("stsc", uint32(1), uint32(1), uint32(count), uint32(1)),
    fullBox("stsz", uint32(0), uint32(count), ...samples.map(({ data }) => uint32(data.length))),
    fullBox("stco", uint32(1), uint32(header.size + 8)),
  );
  const info = box("minf", box("vmhd", uint32(1), zeros(8)),
    box("dinf", fullBox("dref", uint32(1), box("url ", uint32(1)))), table);
  const metadata = box("moov", movie, box("trak", track, box("mdia", media, handler, info)));
  const data = box("mdat", ...samples.map(sample => sample.data));
  return new Blob([header, data, metadata], { type: "video/mp4" });
}
