import { LuChevronRight } from "react-icons/lu";
import {
  getAccountDisplayName,
  getAccountIdentifier,
  getAccountProviderLabels,
} from "@/lib/accountDisplay";
import { useUiText } from "@/lib/uiText";
import type { AuthUser } from "@/stores/authUserStore";
import AccountAvatar from "./AccountAvatar";
import { AccountLoadError, AccountLoadingState } from "./AccountQueryFeedback";

type AccountSummaryCardProps = {
  user: AuthUser | null;
  isLoading: boolean;
  onRetry: () => void;
  onClick: () => void;
};

export default function AccountSummaryCard({
  user,
  isLoading,
  onRetry,
  onClick,
}: AccountSummaryCardProps) {
  const text = useUiText();
  if (!user) {
    return isLoading ? (
      <AccountLoadingState />
    ) : (
      <AccountLoadError onRetry={onRetry} />
    );
  }
  const displayName = getAccountDisplayName(user, text.account.fallbackName);
  const identifier = getAccountIdentifier(user) ?? text.myInfo.localTestAccount;
  const providerSummary = getAccountProviderLabels(
    user,
    text.account.providers
  ).join(" · ");
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-4 rounded-xl py-2 text-left hover:bg-brand-100/50 dark:hover:bg-white/5"
    >
      <span className="sr-only">{text.account.title}</span>
      <AccountAvatar
        user={user}
        fallbackName={text.account.fallbackName}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-lg font-semibold text-brand-700 dark:text-brand-100">
          {displayName}
        </span>
        <span className="mt-1 block truncate text-[13px] text-slate-600 dark:text-slate-300">
          {identifier}
        </span>
        <span className="block truncate text-[13px] text-brand-700 dark:text-brand-200">
          {providerSummary}
        </span>
      </span>
      <LuChevronRight aria-hidden="true" className="shrink-0 text-xl text-brand-700 dark:text-brand-200" />
    </button>
  );
}
