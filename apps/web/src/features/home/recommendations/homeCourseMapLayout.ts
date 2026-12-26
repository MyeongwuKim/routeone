export type CourseCoordinate = { lat: number; lng: number; number: number };
export type MapPoint = { x: number; y: number };

/** 좌표가 없는 방문지는 건너뛰되 목록 번호와 재방문 순서를 유지한다. */
export function courseCoordinates(stops: { place: Pick<CourseCoordinate, "lat" | "lng"> | null }[]) {
  return stops.flatMap(({ place }, index) =>
    place && Number.isFinite(place.lat) && Math.abs(place.lat) <= 85 &&
    Number.isFinite(place.lng) && Math.abs(place.lng) <= 180
      ? [{ lat: place.lat, lng: place.lng, number: index + 1 }] : [],
  );
}

/** 지도 영역과 대체 개략도에 같은 남서·북동 경계를 사용한다. */
export function courseBounds(coords: CourseCoordinate[]) {
  const lat = coords.map(point => point.lat);
  const lng = coords.map(point => point.lng);
  return { south: Math.min(...lat), north: Math.max(...lat), west: Math.min(...lng), east: Math.max(...lng) };
}

/** 타일을 표시할 수 없을 때 위도에 따른 경도 간격을 보정해 북쪽을 위로 둔다. */
export function approximatePoints(coords: CourseCoordinate[], width: number, height: number) {
  const { north, south, east, west } = courseBounds(coords);
  const center = (north + south) / 2;
  const factor = Math.cos(center * Math.PI / 180);
  const scale = 1 / Math.max((east - west) * factor / (width - 108), (north - south) / (height - 108), 1e-8);
  return coords.map(({ lat, lng }) => ({
    x: width / 2 + (lng - (east + west) / 2) * factor * scale,
    y: height / 2 + (center - lat) * scale,
  }));
}

/** 번호를 놓으면 경로가 가려지는지 선분의 가장 가까운 점을 기준으로 판단한다. */
function distanceToSegment(point: MapPoint, start: MapPoint, end: MapPoint) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const t = ((point.x - start.x) * dx + (point.y - start.y) * dy) / (dx * dx + dy * dy || 1);
  const ratio = Math.max(0, Math.min(1, t));
  return Math.hypot(point.x - start.x - ratio * dx, point.y - start.y - ratio * dy);
}

/** 고립된 번호는 제자리에 두고 밀집한 번호만 실제 지점과 경로를 가리지 않는 칸부터 배정한다. */
export function layoutCourse(coords: CourseCoordinate[], points: MapPoint[], width: number, height: number) {
  const overlaps = (a: MapPoint, b: MapPoint) => Math.abs(a.x - b.x) < 44 && Math.abs(a.y - b.y) < 44;
  const fixed = points.filter((point, i) =>
    point.x >= 22 && point.x <= width - 22 && point.y >= 22 && point.y <= height - 54 &&
    !points.some((other, j) => j !== i && overlaps(point, other)),
  );
  const columns = Math.max(1, Math.floor(width / 44));
  const rows = Math.floor((height - 32) / 44);
  const slots = Array.from({ length: columns * rows }, (_, i) => ({
    x: (i % columns + 0.5) * width / columns,
    y: (Math.floor(i / columns) + 0.5) * (height - 32) / rows,
  }));
  // 좁은 화면에서 자리가 부족할 때만 전체 격자를 사용해 각 번호의 터치 영역을 확보한다.
  const free = slots.filter(slot => !fixed.some(point => overlaps(point, slot)));
  const keepFixed = free.length >= points.length - fixed.length;
  const candidates = (keepFixed ? free : slots).map(slot => {
    const coversPoint = points.some(p => Math.hypot(slot.x - p.x, slot.y - p.y) < 30);
    const coversPath = points.some((p, i) => i > 0 && coords[i - 1].number + 1 === coords[i].number &&
      distanceToSegment(slot, points[i - 1], p) < 19);
    return { slot, penalty: coversPoint ? 100 : coversPath ? 44 : 0 };
  });
  const markers = points.map((point, i) => {
    const { x, y } = point;
    let button = point;
    if (!keepFixed || !fixed.includes(point)) {
      const cost = ({ slot, penalty }: typeof candidates[number]) => Math.hypot(slot.x - x, slot.y - y) + penalty;
      const nearest = candidates.reduce((best, candidate, j) => cost(candidate) < cost(candidates[best]) ? j : best, 0);
      button = candidates.splice(nearest, 1)[0].slot;
    }
    return { x, y, button, number: coords[i].number };
  });
  const path = markers.map(({ x, y, number }, i) =>
    `${markers[i - 1]?.number === number - 1 ? "L" : "M"}${x} ${y}`,
  ).join(" ");
  return { markers, path };
}
