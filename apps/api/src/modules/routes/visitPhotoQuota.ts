import { UserFacingError } from "../../graphql/userFacingError.js";

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 20;

/** 프로세스에서 사용자별로 최근 1분간 허용한 발급 요청을 기록한다. 발급 실패도 한 번으로 센다. */
export function createVisitPhotoQuota(maxUsers = 10_000) {
  const requests = new Map<string, number[]>();

  return (userId: string, now = performance.now()) => {
    const cutoff = now - WINDOW_MS;

    // 마지막 허용 시각 순으로 유지하므로 만료된 사용자까지만 앞에서 정리한다.
    for (const [id, times] of requests) {
      if (times[times.length - 1] > cutoff) break;
      requests.delete(id);
    }

    const recent = requests.get(userId) ?? [];
    while (recent.length && recent[0] <= cutoff) recent.shift();
    if (recent.length >= MAX_REQUESTS) {
      throw new UserFacingError("사진 업로드 요청이 많아요. 잠시 후 다시 시도해 주세요.");
    }

    // 한도에 도달해도 이미 사용 중인 계정의 기록을 지우지 않는다.
    if (!recent.length && requests.size >= maxUsers) {
      throw new UserFacingError("사진 업로드가 지연되고 있어요. 잠시 후 다시 시도해 주세요.");
    }
    recent.push(now);
    requests.delete(userId);
    requests.set(userId, recent);
  };
}
