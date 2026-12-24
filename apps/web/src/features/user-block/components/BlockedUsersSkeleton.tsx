/**
 * 사용 위치: 내 정보 → 차단 사용자 관리 화면의 코드·목록 로딩 상태
 *
 * 용도:
 * 차단 사용자 화면과 같은 구조를 먼저 보여줘 화면 전환 시 빈 영역을 줄인다.
 *
 * 구조:
 * 페이지용 헤더·안내 영역과 재사용 가능한 사용자 행 스켈레톤으로 구성되어 있다.
 */
import SettingsPageHeader from "@/components/settings/SettingsPageHeader";
import { useUiText } from "@/lib/uiText";

export function BlockedUsersListSkeleton() {
  return (
    <ul
      aria-hidden="true"
      className="divide-y divide-brand-700/10 dark:divide-white/10"
    >
      {["first", "second", "third"].map((rowKey) => (
        <li
          key={rowKey}
          className="flex items-center gap-3 py-3"
        >
          <div className="skeleton-shimmer size-11 shrink-0 rounded-full bg-brand-100 dark:bg-brand-400/15" />
          <div className="skeleton-shimmer h-4 w-28 max-w-[40%] rounded-full bg-slate-200 dark:bg-slate-700" />
          <div className="skeleton-shimmer ml-auto h-9 w-20 shrink-0 rounded-full bg-slate-100 dark:bg-slate-800" />
        </li>
      ))}
    </ul>
  );
}

function BlockedUsersPageSkeleton() {
  const text = useUiText();

  return (
    <section
      aria-busy="true"
      className="space-y-4 pb-8 text-slate-900 dark:text-slate-100"
    >
      <SettingsPageHeader title={text.userBlock.pageTitle} />

      <div className="text-[13px] leading-5 text-slate-600 dark:text-slate-300">
        {text.userBlock.pageDescription}
      </div>

      <BlockedUsersListSkeleton />
    </section>
  );
}

export default BlockedUsersPageSkeleton;
