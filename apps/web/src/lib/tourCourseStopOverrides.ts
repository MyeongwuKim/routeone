type CourseStop = {
  order: number;
  contentId: string;
  title: string;
  image: string;
  description: string;
};

/**
 * 관광공사 코스 원문과 현재 장소의 주소 또는 소개를 대조한 방문지만 연결한다.
 * 원본 ID가 다른 장소에 쓰이거나 이름이 바뀌면 자동으로 대체하지 않는다.
 */
const replacements = new Map<string, { id: string; titles: string[] }>([
  ["125789", { id: "129784", titles: ["오죽헌"] }],
  ["126793", { id: "125706", titles: ["화진포", "화진포(화진포호)"] }],
  ["1223212", { id: "4180519", titles: ["동해 논골담길 (등대 담화마을)", "논골담길"] }],
  ["1744974", { id: "4161582", titles: ["물레길"] }],
  ["1965276", { id: "4177563", titles: ["하이원추추파크"] }],
  ["2508759", { id: "800067", titles: ["국토정중앙천문대"] }],
  ["2569464", { id: "4139201", titles: ["철원 평화마을 서울캠핑장"] }],
  ["132008", { id: "132397", titles: ["화천5일장", "화천시장 (3, 8일)"] }],
  ["1938674", { id: "2633029", titles: ["인제 하추마을"] }],
  ["2511669", { id: "3539725", titles: ["갈골한과마을 명인의 집"] }],
]);

/** ID가 빠진 천문대는 확인한 코스에서만 보완한다. */
function resolveStopId(courseId: string, stop: CourseStop) {
  if (courseId === "2987565" && !stop.contentId && stop.title === "국토정중앙천문대") {
    return "800067";
  }
  const replacement = replacements.get(stop.contentId);
  return replacement?.titles.includes(stop.title) ? replacement.id : stop.contentId;
}

/** 대체로 겹친 두 항목은 첫 순서에 설명을 모으고, 원래 같은 ID로 재방문하는 일정은 유지한다. */
export function resolveTourCourseStops(courseId: string, stops: CourseStop[]) {
  const result: CourseStop[] = [];
  const unmatched = new Map<string, { originalId: string; stop: CourseStop }>();
  for (const item of stops) {
    const contentId = resolveStopId(courseId, item);
    const previous = unmatched.get(contentId);
    if (previous && previous.originalId !== item.contentId) {
      const first = previous.stop;
      first.image ||= item.image;
      if (item.description && item.description !== first.description) {
        first.description = [first.description, item.description].filter(Boolean).join("\n\n");
      }
      unmatched.delete(contentId);
      continue;
    }
    const stop = { ...item, contentId };
    result.push(stop);
    if (contentId) unmatched.set(contentId, { originalId: item.contentId, stop });
  }
  return result;
}
