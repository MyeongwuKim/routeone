import type { IconType } from "react-icons";
import { LuInbox } from "react-icons/lu";
import "./appStatusIcon.css";

/** 작업 중에는 점 세 개를, 빈 화면에는 해당 목록의 아이콘을 표시한다. */
export default function AppStatusIcon({
  animated = true,
  compact = false,
  emptyIcon: EmptyIcon = LuInbox,
}: {
  animated?: boolean;
  compact?: boolean;
  emptyIcon?: IconType;
}) {
  const color = "shrink-0 text-[#215a45] dark:text-[#a9d7bc]";

  if (!animated) {
    return (
      <EmptyIcon
        aria-hidden="true"
        focusable="false"
        className={`${color} ${compact ? "size-6" : "size-8"}`}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 32 16"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      className={`masil-status-dots ${color} ${compact ? "h-4 w-8" : "h-5 w-10"}`}
    >
      <circle cx="6" cy="9" r="3" />
      <circle cx="16" cy="9" r="3" />
      <circle cx="26" cy="9" r="3" />
    </svg>
  );
}
