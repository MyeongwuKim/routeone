/** 계정 역할과 식별 정보, 로그인 수단 및 가입일을 표시한다. */
import type { ReactNode } from "react";
import { LuCalendarDays, LuKeyRound, LuMail, LuUserRound } from "react-icons/lu";
import type { AuthProvider } from "@/generated/graphql";
import { getAccountDisplayName } from "@/lib/accountDisplay";
import { useUiText } from "@/lib/uiText";
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import type { AuthUser } from "@/stores/authUserStore";
import AccountAvatar from "./AccountAvatar";
import { AccountLoadError, AccountLoadingState } from "./AccountQueryFeedback";

function AccountInfoRow({
  icon,
  label,
  children,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
      <dt className="flex items-center gap-3 text-base font-medium">
        <span aria-hidden="true" className="text-xl text-brand-700 dark:text-brand-200">
          {icon}
        </span>
        {label}
      </dt>
      <dd className="ml-auto min-w-0 max-w-full text-right text-[13px] text-slate-600 [overflow-wrap:anywhere] dark:text-slate-300">
        {children}
      </dd>
    </div>
  );
}

function formatJoinedAt(value: string, language: "ko" | "en") {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat(language === "ko" ? "ko-KR" : "en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
}

type AccountDetailsSectionProps = {
  user: AuthUser | null;
  isLoading: boolean;
  onRetry: () => void;
};

export default function AccountDetailsSection({
  user,
  isLoading,
  onRetry,
}: AccountDetailsSectionProps) {
  const text = useUiText();
  const language = useAppLanguageStore((state) => state.language);
  if (!user) {
    return isLoading ? (
      <AccountLoadingState variant="details" />
    ) : (
      <AccountLoadError onRetry={onRetry} />
    );
  }
  const socialAuthProviders = user.authProviders.filter(
    (provider) => provider === "GOOGLE" || provider === "APPLE"
  );
  const authProviders: AuthProvider[] =
    socialAuthProviders.length > 0 ? socialAuthProviders : ["UNKNOWN"];
  const displayName = getAccountDisplayName(user, text.account.fallbackName);
  const accountRoleLabel =
    user.role === "OWNER"
      ? text.account.masterAccount
      : user.role === "REVIEWER"
        ? text.account.reviewerAccount
        : null;
  return (
    <>
      <div className="flex items-center gap-4 py-2">
        <AccountAvatar user={user} fallbackName={text.account.fallbackName} />
        <div className="min-w-0">
          <h2 className="text-lg font-semibold [overflow-wrap:anywhere]">{displayName}</h2>
          {accountRoleLabel && (
            <p className="text-[13px] text-brand-700 dark:text-brand-200">{accountRoleLabel}</p>
          )}
        </div>
      </div>
      <section className="border-t border-brand-700/10 pt-4 dark:border-white/10">
        <h2 className="mb-1 text-lg font-semibold">{text.account.accountSection}</h2>
        <dl>
          {user.email ? (
            <AccountInfoRow icon={<LuMail />} label={text.account.email}>
              {user.email}
            </AccountInfoRow>
          ) : null}
          {user.accountId ? (
            <AccountInfoRow
              icon={<LuUserRound />}
              label={text.account.accountId}
            >
              {user.accountId}
            </AccountInfoRow>
          ) : null}
          <AccountInfoRow icon={<LuKeyRound />} label={text.account.loginMethods}>
            <span className="flex flex-wrap justify-end gap-x-2 gap-y-1">
              {authProviders.map((provider) => (
                <span key={provider}>{text.account.providers[provider]}</span>
              ))}
            </span>
          </AccountInfoRow>
          <AccountInfoRow icon={<LuCalendarDays />} label={text.account.joinedAt}>
            {formatJoinedAt(user.createdAt, language)}
          </AccountInfoRow>
        </dl>
      </section>
    </>
  );
}
