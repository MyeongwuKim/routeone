import { verifiedDetailTitles } from "./tourCourseDetailTitles";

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

// 개별 상세가 없거나 시설 전체와 방문 구간의 명칭이 다르면 코스·장소 ID와 원본 방문지명까지 확인한다.
const courseLabels = new Map<string, [source: string, label: string]>([
  ["1871355:127617", ["황금비늘테마거리", "공지천(황금비늘테마거리)"]],
  ["2037368:1337548", ["알펜시아 리조트(숙박)", "알펜시아 리조트"]],
  ["1960290:128642", ["춘천 옥광산", "춘천옥동굴체험장(옥산가)&달아실"]],
  ["2672834:130869", ["신재생에너지전시관", "강원 신재생에너지전시관"]],
  ["1853829:125700", ["남애해변", "남애해변(남애1, 3리)"]],
  ["1853803:128914", ["속초 엑스포유람선", "속초엑스포유람선"]],
  ["2037697:128376", ["화천 풍산마을(딴산유원지)", "화천 풍산마을"]],
  ["2499865:132397", ["화천5일장", "화천오일장(3, 8일)"]],
  ["2987552:132397", ["화천시장 (3, 8일)", "화천오일장(3, 8일)"]],
  ["1967853:627419", ["점심식사(운채)", "운채"]],
  ["2361048:2357789", ["발효초콜릿황후", "초컬릿황후"]],
  ["2569741:125706", ["화진포", "화진포(화진포호)"]],
  ["2722479:2606235", ["삼척중앙시장", "삼척중앙시장 (문라이트야시장)"]],
  ["2569645:1977625", ["두루미 자는 버들골 마을", "철원 두루미자는 버들골마을"]],
  ["2569573:129784", ["오죽헌", "강릉 오죽헌"]],
  ["2511700:129784", ["오죽헌", "강릉 오죽헌"]],
  ["2022049:129784", ["오죽헌", "강릉 오죽헌"]],
  ["2672343:129784", ["오죽헌", "강릉 오죽헌"]],
  ["2385664:129784", ["오죽헌", "강릉 오죽헌"]],
  ["2390089:129784", ["오죽헌", "강릉 오죽헌"]],
]);

/** 코스 전용 이름을 우선하고, 장소 상세명은 검증 당시와 같을 때만 사용한다. */
export function resolveTourCourseStopTitle(courseId: string, stop: Pick<CourseStop, "contentId" | "title">, detailTitle?: string) {
  const key = `${courseId}:${stop.contentId}`;
  const label = courseLabels.get(key);
  if (label && label[0] === stop.title) return label[1];
  if (detailTitle && verifiedDetailTitles.get(key) === detailTitle) return detailTitle;
  return stop.title || detailTitle || "";
}

/** ID가 빠진 천문대는 확인한 코스에서만 보완한다. */
function resolveStopId(courseId: string, stop: CourseStop) {
  if (courseId === "2987565" && !stop.contentId && stop.title === "국토정중앙천문대") {
    return "800067";
  }
  const replacement = replacements.get(stop.contentId);
  return replacement?.titles.includes(stop.title) ? replacement.id : stop.contentId;
}

// 구석구석에서 빠진 방문지와 그 순번에 함께 내려오는 현재 방문지의 원본 ID 쌍이다.
const supersededStops = new Map<string, [oldId: string, oldTitle: string, currentId: string]>([
  ["2987538", ["2570295", "화천 반지교&아를테마수목공원", "2714550"]],
  ["1853958", ["135855", "정인회식당", "125773"]],
  ["2351094", ["561105", "양구생태식물원", "731520"]],
  ["2569657", ["561105", "양구생태식물원", "800067"]],
  ["2569802", ["2569464", "철원 평화마을 서울캠핑장", "125782"]],
  ["2390099", ["1965276", "하이원추추파크", "125670"]],
]);

/** 현재 방문지가 다른 순번에도 반복되는 충돌만 건너뛴다. 원본이 갱신돼 순번이 분리되면 두 곳 모두 남긴다. */
function findSupersededStop(courseId: string, stops: CourseStop[]) {
  const rule = supersededStops.get(courseId);
  if (!rule) return;
  const [oldId, oldTitle, currentId] = rule;
  const current = stops.filter(stop => stop.contentId === currentId);
  return stops.find(stop => stop.contentId === oldId && stop.title === oldTitle
    && current.some(other => other.order === stop.order)
    && current.some(other => other.order !== stop.order));
}

/** 보정 후 중복된 장소는 첫 방문에 합치되, 구석구석에서 별도 방문으로 안내하는 오죽헌과 박물관은 분리한다. */
export function resolveTourCourseStops(courseId: string, stops: CourseStop[]) {
  const result: CourseStop[] = [];
  const firstById = new Map<string, CourseStop>();
  const superseded = findSupersededStop(courseId, stops);
  const separateMuseum = courseId === "2385664" || courseId === "2390089";
  for (const item of stops) {
    if (item === superseded) continue;
    const contentId = resolveStopId(courseId, item);
    // 두 방문지가 현재 장소 상세와 좌표를 공유하므로 병합할 때만 원본 ID를 쓴다.
    const visitId = separateMuseum && contentId === "129784" ? item.contentId : contentId;
    const first = firstById.get(visitId);
    if (first) {
      first.title ||= item.title;
      first.image ||= item.image;
      if (item.description && !first.description.split("\n\n").includes(item.description)) {
        first.description = [first.description, item.description].filter(Boolean).join("\n\n");
      }
      continue;
    }
    const stop = { ...item, contentId, order: result.length + 1 };
    result.push(stop);
    if (visitId) firstById.set(visitId, stop);
  }
  return result;
}
