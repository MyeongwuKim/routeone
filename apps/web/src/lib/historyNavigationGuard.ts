/** 라우터보다 먼저 popstate를 받아 저장 중이거나 편집 중인 화면의 앱 내부 이동을 되돌린다. */
let installed = false;
const locks: { onBack?: () => void }[] = [];
let lockedIndex: number | null = null;

/** window의 popstate는 등록 순서로 실행되므로 React 라우터를 렌더링하기 전에 설치한다. */
export function installHistoryNavigationGuard() {
  if (installed) return;
  installed = true;
  window.addEventListener("popstate", (event) => {
    const nextIndex = window.history.state?.idx;
    if (locks.length === 0 || lockedIndex === null || typeof nextIndex !== "number" || nextIndex === lockedIndex) return;
    event.stopImmediatePropagation();
    const distance = lockedIndex - nextIndex;
    window.history.go(distance);
    // 가장 위의 대화상자만 뒤로가기를 처리한다. 복귀 이벤트나 앞으로가기는 닫기로 해석하지 않는다.
    if (distance > 0) locks.at(-1)?.onBack?.();
  });
}

/** 중첩된 진행 화면이 있어도 마지막 잠금이 해제될 때까지 진입 위치를 유지한다. */
export function lockHistoryNavigation(onBack?: () => void) {
  if (locks.length === 0) {
    const index = window.history.state?.idx;
    lockedIndex = typeof index === "number" ? index : null;
  }
  const lock = { onBack };
  locks.push(lock);
  return () => {
    const index = locks.indexOf(lock);
    if (index < 0) return;
    locks.splice(index, 1);
    if (locks.length === 0) lockedIndex = null;
  };
}
