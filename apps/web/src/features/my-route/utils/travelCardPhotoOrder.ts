/** 썸네일 중심이 이웃 칸에 들어가면 목적지를 바꾼다. 추가 버튼은 이동 범위에서 제외한다. */
export function getPhotoDragPosition(from: number, count: number, stride: number, distance: number) {
  const offset = Math.max(-from * stride, Math.min((count - 1 - from) * stride, distance));
  const to = from + Math.sign(offset) * Math.round(Math.abs(offset) / stride);
  return { from, to, offset, stride };
}

/** 사진과 구도를 함께 옮기고 사이에 있던 사진은 상대 순서를 유지한다. */
export function moveTravelCardPhoto<T extends { id: string }>(photos: T[], id: string, to: number) {
  const from = photos.findIndex(photo => photo.id === id);
  if (from < 0 || from === to || to < 0 || to >= photos.length) return photos;
  const next = photos.slice();
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
