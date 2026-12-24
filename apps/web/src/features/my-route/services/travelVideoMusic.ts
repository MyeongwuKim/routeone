/** 편집 중에만 유지하는 디코딩 결과와 재생 구간. 원본 파일은 저장하지 않는다. */
export type TravelVideoMusic = {
  buffer: AudioBuffer;
  start: number;
  volume: number;
  id: string;
  name: string;
};

/** 영상이 길어지면 시작점을 앞당기고, 짧은 음원은 반복해서 마지막 1초에 소리를 줄인다. */
export function playTravelMusic(
  context: AudioContext,
  destination: AudioNode,
  music: TravelVideoMusic,
  duration: number,
  offset: number,
) {
  const source = context.createBufferSource();
  const gain = context.createGain();
  source.buffer = music.buffer;
  source.loop = true;
  source.connect(gain).connect(destination);
  const start = Math.min(music.start, Math.max(0, music.buffer.duration - duration));
  const now = context.currentTime;
  const remaining = duration - offset;
  gain.gain.setValueAtTime(music.volume * Math.min(1, remaining), now);
  if (remaining > 1) gain.gain.setValueAtTime(music.volume, now + remaining - 1);
  gain.gain.linearRampToValueAtTime(0, now + remaining);
  source.start(now, (start + offset) % music.buffer.duration, remaining);
  return () => {
    source.stop();
    source.disconnect();
    gain.disconnect();
  };
}
