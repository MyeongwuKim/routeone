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
  const scale = 1 / Math.max((east - west) * factor / (width - 60), (north - south) / (height - 60), 1e-8);
  return coords.map(({ lat, lng }) => ({
    x: width / 2 + (lng - (east + west) / 2) * factor * scale,
    y: height / 2 + (center - lat) * scale,
  }));
}

/** 버튼이 겹치면 가까운 빈 칸으로 분산한다. 직선 경로는 원래 좌표를 따르고 누락 구간은 잇지 않는다. */
export function layoutCourse(coords: CourseCoordinate[], points: MapPoint[], width: number, height: number) {
  const columns = Math.max(1, Math.floor(width / 44));
  const rows = Math.floor((height - 32) / 44);
  const slots = Array.from({ length: columns * rows }, (_, i) => ({
    x: (i % columns + 0.5) * width / columns,
    y: (Math.floor(i / columns) + 0.5) * (height - 32) / rows,
  }));
  const aligned = points.every(({ x, y }, i) =>
    x >= 22 && x <= width - 22 && y >= 22 && y <= height - 54 &&
    points.every((other, j) => j >= i || Math.abs(other.x - x) >= 44 || Math.abs(other.y - y) >= 44),
  );
  const markers = points.map(({ x, y }, i) => {
    let button = points[i];
    if (!aligned) {
      const distance = (slot: MapPoint) => (slot.x - x) ** 2 + (slot.y - y) ** 2;
      const nearest = slots.reduce((best, slot, j) => distance(slot) < distance(slots[best]) ? j : best, 0);
      [button] = slots.splice(nearest, 1);
    }
    return { x, y, button, number: coords[i].number };
  });
  const path = markers.map(({ x, y, number }, i) =>
    `${markers[i - 1]?.number === number - 1 ? "L" : "M"}${x} ${y}`,
  ).join(" ");
  return { markers, path };
}
