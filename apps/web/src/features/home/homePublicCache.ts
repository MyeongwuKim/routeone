/**
 * 홈에서 이미 검증한 공개 데이터만 보관한다. 계정별 쿼리와 지도 SDK 타일은 저장하지 않는다.
 * 갱신 시점은 React Query가 판단하므로 복원할 때도 최초 조회 시각을 유지한다.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { GANGWON_ONLY } from "@/data/serviceAreas";

type PublicKey = readonly [
  "tour-attractions" | "festivals" | "home-official-tour-courses" | "home-official-tour-course-stops",
  ...unknown[],
];
type Entry = { savedAt: number; value: unknown };
const STORE = "snapshots";
const MAX_AGE = 24 * 60 * 60 * 1000;
const LIMIT = 32;
let opening: Promise<IDBDatabase> | undefined;

function openDatabase() {
  if (!opening) {
    opening = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("masil-public-home", 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE).createIndex("savedAt", "savedAt");
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        // 이후 저장이 없어도 다음 실행에서 만료된 조회 기록을 삭제한다.
        const store = db.transaction(STORE, "readwrite").objectStore(STORE);
        const expired = store.index("savedAt").openKeyCursor(IDBKeyRange.upperBound(Date.now() - MAX_AGE));
        expired.onsuccess = () => {
          const row = expired.result;
          if (!row) return;
          store.delete(row.primaryKey);
          row.continue();
        };
        db.onversionchange = () => { db.close(); opening = undefined; };
        db.onclose = () => { opening = undefined; };
        resolve(db);
      };
    }).catch(error => {
      opening = undefined;
      throw error;
    });
  }
  return opening;
}

function storageKey(key: PublicKey) {
  return JSON.stringify([1, GANGWON_ONLY, ...key]);
}

/** 빈 결과와 부분 실패는 다음 조회를 막지 않는다. 예전 정상 응답도 24시간까지만 사용한다. */
export function usableSnapshot(key: PublicKey, entry: Entry, now = Date.now()) {
  if (!entry || !Number.isFinite(entry.savedAt) || entry.savedAt > now || now - entry.savedAt >= MAX_AGE) return false;
  const data = entry.value;
  if (!data || typeof data !== "object") return false;
  switch (key[0]) {
    case "tour-attractions":
      return "allAttractions" in data && Array.isArray(data.allAttractions) && data.allAttractions.length > 0
        && "sourceAttractions" in data && Array.isArray(data.sourceAttractions)
        && "topAttractions" in data && Array.isArray(data.topAttractions)
        && "sigunguCode" in data && data.sigunguCode === key[3];
    case "festivals":
      return Array.isArray(data) && data.length > 0;
    case "home-official-tour-course-stops":
      return Array.isArray(data) && data.length > 0 && data.every(stop =>
        Number.isFinite(stop?.place?.lat) && Number.isFinite(stop?.place?.lng) && stop.description);
    case "home-official-tour-courses": {
      if (!("pages" in data) || !Array.isArray(data.pages) || data.pages.length !== 1 ||
          !("pageParams" in data) || !Array.isArray(data.pageParams) || data.pageParams[0] !== 1) return false;
      const page = data.pages[0];
      return !!page && !page.hadLookupError && Array.isArray(page.courses) && page.courses.length > 0;
    }
  }
}

/** 저장 공간 부족이나 WebView 저장소 제한이 원본 조회의 성공 여부에 영향을 주지 않게 한다. */
export async function saveHomeSnapshot(key: PublicKey, value: unknown) {
  const entry = { savedAt: Date.now(), value };
  // 정상 응답에서 삭제된 코스나 축제가 재진입할 때 되살아나지 않도록 이전 값도 제거한다.
  const valid = usableSnapshot(key, entry);
  try {
    const db = await openDatabase();
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    if (valid) store.put(entry, storageKey(key));
    else store.delete(storageKey(key));
    // 큰 관광지 배열을 다시 읽지 않고 오래된 키만 정리한다.
    const cursor = store.index("savedAt").openKeyCursor(null, "prev");
    let count = 0;
    cursor.onsuccess = () => {
      const row = cursor.result;
      if (!row) return;
      if (++count > LIMIT || Number(row.key) <= entry.savedAt - MAX_AGE) store.delete(row.primaryKey);
      row.continue();
    };
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
  } catch {
    // 메모리 캐시는 계속 사용한다.
  }
}

async function readSnapshot(key: PublicKey) {
  const db = await openDatabase();
  return new Promise<Entry | undefined>((resolve, reject) => {
    const request = db.transaction(STORE).objectStore(STORE).get(storageKey(key));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** 저장소가 응답하지 않아도 네트워크 조회가 시작되며, 늦게 도착한 복원 결과는 무시한다. */
export function useHomeCacheReady(key: PublicKey, enabled = true) {
  const client = useQueryClient();
  const restore = useQuery({
    queryKey: ["home-cache-restore", ...key],
    enabled,
    networkMode: "always",
    gcTime: 0,
    staleTime: Infinity,
    queryFn: async ({ signal }) => {
      if (client.getQueryData(key) !== undefined) return true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const entry = await Promise.race([
          readSnapshot(key),
          new Promise<undefined>(resolve => { timer = setTimeout(resolve, 350); }),
        ]);
        if (entry && !signal.aborted && usableSnapshot(key, entry) && client.getQueryData(key) === undefined) {
          client.setQueryData(key, entry.value, { updatedAt: entry.savedAt });
        }
      } catch {
        // 저장소를 사용할 수 없으면 원본을 조회한다.
      } finally {
        clearTimeout(timer);
      }
      return true;
    },
  });
  return restore.isSuccess;
}
