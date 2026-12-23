/**
 * 진입 경로: 내 정보 → 차단 사용자 관리
 *
 * 현재 계정이 차단한 사용자 목록을 조회하고 사용자별 차단 해제를 제공한다.
 * 해제 성공 시 해당 사용자를 목록 캐시에서 즉시 제거하고 공개 경로·좋아요 경로·장소 사진 Query를 다시 조회한다.
 */
import SettingsPageHeader from "@/components/settings/SettingsPageHeader";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LuBan, LuUserCheck } from "react-icons/lu";
import {
  BLOCKED_USERS_QUERY_KEY,
  userBlockApi,
} from "@/api/userBlockApi";
import AccountAvatar from "@/components/account/AccountAvatar";
import EmptyState from "@/components/feedback/EmptyState";
import { BlockedUsersListSkeleton } from "../components/BlockedUsersSkeleton";
import {
  LIKED_SHARED_ROUTES_QUERY_KEY,
  SHARED_ROUTES_QUERY_KEY,
} from "@/features/shared-route/queries/sharedRouteQueryKeys";
import type { BlockedUsersQuery } from "@/generated/graphql";
import { getAccountDisplayName } from "@/lib/accountDisplay";
import { useUiText } from "@/lib/uiText";
import { useUiToastStore } from "@/stores/uiToastStore";

function BlockedUsersPage() {
  const text = useUiText();
  const queryClient = useQueryClient();
  const showToast = useUiToastStore((state) => state.showToast);
  const blockedUsersQuery = useQuery({
    queryKey: BLOCKED_USERS_QUERY_KEY,
    queryFn: userBlockApi.blockedUsers,
  });
  const unblockMutation = useMutation({
    mutationFn: userBlockApi.unblockUser,
    onSuccess: (result) => {
      const unblockedUser = result.unblockUser;
      queryClient.setQueryData<BlockedUsersQuery>(
        BLOCKED_USERS_QUERY_KEY,
        (current) =>
          current
            ? {
                blockedUsers: current.blockedUsers.filter(
                  (user) => user.id !== unblockedUser.id
                ),
              }
            : current
      );
      void queryClient.invalidateQueries({ queryKey: SHARED_ROUTES_QUERY_KEY });
      void queryClient.invalidateQueries({
        queryKey: LIKED_SHARED_ROUTES_QUERY_KEY,
      });
      void queryClient.invalidateQueries({ queryKey: ["place-photos"] });
      showToast(
        text.userBlock.unblockedToast(
          getAccountDisplayName(unblockedUser, text.account.fallbackName)
        )
      );
    },
    onError: (error) => {
      showToast(
        error instanceof Error ? error.message : text.userBlock.unblockFailed,
        3000
      );
    },
  });
  const blockedUsers = blockedUsersQuery.data?.blockedUsers ?? [];

  return (
    <section className="flex min-h-full flex-col gap-4 pb-4 text-slate-900 dark:text-slate-100">
      <SettingsPageHeader title={text.userBlock.pageTitle} />

      <div className="text-[13px] leading-5 text-slate-600 dark:text-slate-300">
        {text.userBlock.pageDescription}
      </div>

      {blockedUsersQuery.isPending ? (
        <BlockedUsersListSkeleton />
      ) : blockedUsersQuery.isError ? (
        <div className="text-[13px] text-rose-700 dark:text-rose-200" role="alert">
          <p>{text.userBlock.loadError}</p>
          <button
            type="button"
            onClick={() => void blockedUsersQuery.refetch()}
            className="mt-2 min-h-11 rounded-xl bg-brand-700 px-4 text-base font-medium text-white"
          >
            {text.common.retry}
          </button>
        </div>
      ) : blockedUsers.length === 0 ? (
        <EmptyState icon={LuBan} title={text.userBlock.emptyTitle} />
      ) : (
        <ul className="divide-y divide-brand-700/10 dark:divide-white/10">
          {blockedUsers.map((user) => {
            const displayName = getAccountDisplayName(
              user,
              text.account.fallbackName
            );
            const isPending =
              unblockMutation.isPending && unblockMutation.variables === user.id;

            return (
              <li
                key={user.id}
                className="flex items-center gap-3 py-3"
              >
                <AccountAvatar
                  user={user}
                  fallbackName={text.account.fallbackName}
                  className="size-11 ring-2"
                  textClassName="text-base"
                />
                <span className="min-w-0 flex-1 truncate text-base font-medium text-slate-900 dark:text-white">
                  {displayName}
                </span>
                <button
                  type="button"
                  aria-label={text.userBlock.unblockAria(displayName)}
                  disabled={isPending}
                  onClick={() => unblockMutation.mutate(user.id)}
                  className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-2 text-base font-medium text-brand-700 hover:bg-brand-50 disabled:cursor-wait disabled:opacity-50 dark:text-brand-200 dark:hover:bg-brand-400/10"
                >
                  <LuUserCheck aria-hidden="true" />
                  {text.userBlock.unblock}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default BlockedUsersPage;
