/** 팝업이 닫히면서 브라우저가 원래 항목에 포커스를 돌려도 터치·클릭 후에는 선을 그리지 않는다. */
export function installFocusIndicator() {
  const root = document.documentElement;
  document.addEventListener("pointerdown", () => {
    root.setAttribute("data-pointer-focus", "");
  }, true);
  document.addEventListener("keydown", (event) => {
    // 닫기(Escape)와 문자 입력은 탐색 방식 전환으로 보지 않는다.
    if (event.key !== "Tab" && event.target instanceof Element &&
        event.target.closest("input, textarea, [contenteditable]")) return;
    if (["Tab", "Home", "End", "PageUp", "PageDown"].includes(event.key) || event.key.startsWith("Arrow")) {
      root.removeAttribute("data-pointer-focus");
    }
  }, true);
}
