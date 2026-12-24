/**
 * 진입 경로: 내 정보 → 계정 관리
 *
 * 현재 로그인 사용자의 프로필과 로그인 이메일을 표시하고 로그아웃·회원 탈퇴를 실행한다.
 * 푸시 기기와 네이티브 알림을 먼저 해제한 뒤 작성 중 일정·인증·사용자 Store·Query 캐시를 비우며,
 * 회원 탈퇴는 확인 단계와 요청 중 잠금을 거친 뒤 같은 정리 흐름을 사용한다.
 */
import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { LuArrowRightLeft, LuLogOut, LuTrash2 } from "react-icons/lu";
import { authApi } from "@/api/authApi";
import { notificationApi } from "@/api/notificationApi";
import SettingsPageHeader from "@/components/settings/SettingsPageHeader";
import AccountDetailsSection from "@/components/account/AccountDetailsSection";
import { useAccountUser } from "@/components/account/useAccountUser";
import { clearAuthToken, getAuthToken } from "@/lib/authToken";
import { clearRouteArrivalTransitions } from "@/features/my-route/services/routeArrivalTransitionLock";
import { clearRouteStartAttempts } from "@/features/my-route/services/routeStartAttemptJournal";
import { useUiText } from "@/lib/uiText";
import { nativeBridge } from "@/native-bridge";
import { useAuthUserStore } from "@/stores/authUserStore";
import { useHomeExploreStore } from "@/stores/homeExploreStore";
import { useMapSheetStore } from "@/stores/mapSheetStore";
import { useRouteEditFlowStore } from "@/stores/routeEditFlowStore";
import { useRouteCheckoutDraftStore } from "@/stores/routeCheckoutDraftStore";
import { useDefaultServiceArea } from "@/stores/serviceAreaStore";
import { useUiModalStore } from "@/stores/uiModalStore";
import { useUiLoadingStore } from "@/stores/uiLoadingStore";
import { useUiToastStore } from "@/stores/uiToastStore";

const SESSION_ACTION_MIN_LOADING_MS = 500;

/** 작업이 빠르게 끝나도 사용자가 세션 처리 상태를 인지할 수 있도록 최소 표시 시간을 보장한다. */
async function waitForSessionLoading(startedAt: number) {
  const remaining = SESSION_ACTION_MIN_LOADING_MS - (Date.now() - startedAt);

  if (remaining > 0) {
    await new Promise((resolve) => window.setTimeout(resolve, remaining));
  }
}

function AccountActionRow({
  icon,
  title,
  description,
  tone = "default",
  disabled = false,
  loading = false,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  tone?: "default" | "danger";
  disabled?: boolean;
  loading?: boolean;
  onClick: () => void;
}) {
  const isDanger = tone === "danger";

  return (
    <button
      type="button"
      aria-busy={loading}
      disabled={disabled}
      onClick={onClick}
      className={`flex min-h-12 w-full items-center gap-3 rounded-lg py-3 text-left text-base font-medium disabled:cursor-wait disabled:opacity-50 ${
        isDanger
          ? "text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-400/10"
          : "hover:bg-brand-100/50 dark:hover:bg-white/5"
      }`}
    >
      <span aria-hidden="true" className={isDanger ? "text-xl" : "text-xl text-brand-700 dark:text-brand-200"}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        {title}
        {description && (
          <span className="mt-1 block text-[13px] font-normal text-slate-600 dark:text-slate-300">
            {description}
          </span>
        )}
      </span>
      {loading ? (
        <span
          aria-hidden="true"
          className="size-5 shrink-0 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600"
        />
      ) : null}
    </button>
  );
}

function MyAccountPage() {
  const text = useUiText();
  const serviceArea = useDefaultServiceArea();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const showToast = useUiToastStore((state) => state.showToast);
  const openModal = useUiModalStore((state) => state.openModal);
  const showLoading = useUiLoadingStore((state) => state.showLoading);
  const hideLoading = useUiLoadingStore((state) => state.hideLoading);
  const clearAuthUser = useAuthUserStore((state) => state.clearUser);
  const resetHomeForArea = useHomeExploreStore(
    (state) => state.resetForArea
  );
  const resetMapSheet = useMapSheetStore((state) => state.resetSheet);
  const clearAppendTarget = useRouteEditFlowStore(
    (state) => state.clearAppendTarget
  );
  const clearCheckoutDraft = useRouteCheckoutDraftStore((state) => state.clearDraft);
  const [isSwitchingAccount, setIsSwitchingAccount] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const { user, isLoading, retry } = useAccountUser();
  const isBusy = isSwitchingAccount || isLoggingOut || isDeleting;

  const clearNativeNotifications = async () => {
    await Promise.allSettled([
      nativeBridge.notifications.syncRouteArrivals({
        places: [],
      }),
      nativeBridge.notifications.syncFestivals([]),
      nativeBridge.notifications.syncRouteReviews([]),
    ]);
  };

  const unregisterPushDevice = async (authToken = getAuthToken()) => {
    const pushToken = await nativeBridge.notifications.getPushToken(false);

    if (pushToken?.expoPushToken) {
      await notificationApi.unregisterPushDevice(
        pushToken.expoPushToken,
        authToken
      );
    }

    await clearNativeNotifications();
  };

  const finishSession = (toastMessage: string, destination = "/home") => {
    resetHomeForArea(serviceArea.defaultRegion.sigunguCode);
    resetMapSheet();
    clearAppendTarget();
    clearCheckoutDraft();
    clearRouteArrivalTransitions();
    clearRouteStartAttempts();
    clearAuthToken();
    clearAuthUser();
    queryClient.clear();
    showToast(toastMessage);
    navigate(destination, {
      replace: true,
    });
  };

  const handleSwitchAccount = async () => {
    if (isBusy) {
      return;
    }

    setIsSwitchingAccount(true);
    const loadingStartedAt = Date.now();
    showLoading({
      title: text.account.switchingAccount,
      description: text.account.switchAccountDescription,
      footerText: "",
      animation: "running",
      blocking: true,
    });

    const authToken = getAuthToken();
    const isNativeApp = nativeBridge.runtime.isAvailable();

    try {
      await unregisterPushDevice(authToken);
      await waitForSessionLoading(loadingStartedAt);
      hideLoading();
      finishSession(
        text.account.switchAccountToast,
        isNativeApp ? "/home" : "/login"
      );

      if (isNativeApp) {
        window.setTimeout(() => {
          nativeBridge.auth.requestLogin("account-switch");
        }, 250);
      }
    } catch (error) {
      console.warn(
        "[push-device] account switch cleanup failed",
        error instanceof Error ? error.message : error
      );
      showToast(text.account.sessionEndError, 3000);
      hideLoading();
      setIsSwitchingAccount(false);
    }
  };

  const handleLogout = async () => {
    if (isBusy) {
      return;
    }

    setIsLoggingOut(true);
    const loadingStartedAt = Date.now();
    showLoading({
      title: text.account.loggingOut,
      description: text.account.logoutDescription,
      footerText: "",
      animation: "running",
      blocking: true,
    });

    const authToken = getAuthToken();

    try {
      await unregisterPushDevice(authToken);
      await waitForSessionLoading(loadingStartedAt);
      hideLoading();
      finishSession(text.myInfo.logoutToast);
    } catch (error) {
      console.warn(
        "[push-device] logout cleanup failed",
        error instanceof Error ? error.message : error
      );
      showToast(text.account.sessionEndError, 3000);
      hideLoading();
      setIsLoggingOut(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (isBusy) {
      return;
    }

    setIsDeleting(true);

    try {
      await unregisterPushDevice();
      await authApi.deleteMyAccount();
      finishSession(text.account.deleteSuccess);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : text.account.deleteError,
        3000
      );
      setIsDeleting(false);
    }
  };

  const handleRequestDeleteAccount = () => {
    if (isBusy) {
      return;
    }

    openModal({
      title: text.account.deleteConfirmTitle,
      description: text.account.deleteConfirmDescription,
      detail: text.account.deleteConfirmDetail,
      actions: [
        {
          label: text.common.cancel,
          variant: "secondary",
        },
        {
          label: text.account.deleteConfirmAction,
          variant: "danger",
          onClick: () => {
            void handleDeleteAccount();
          },
        },
      ],
    });
  };

  return (
    <section className="space-y-4 pb-8 text-slate-900 dark:text-slate-100">
      <SettingsPageHeader title={text.account.title} />

      <AccountDetailsSection user={user} isLoading={isLoading} onRetry={retry} />

      <section className="border-t border-brand-700/10 pt-4 dark:border-white/10">
        <h2 className="mb-1 text-lg font-semibold">{text.account.managementSection}</h2>
        <AccountActionRow
          icon={<LuArrowRightLeft />}
          title={
            isSwitchingAccount
              ? text.account.switchingAccount
              : text.account.switchAccount
          }
          disabled={isBusy}
          loading={isSwitchingAccount}
          onClick={handleSwitchAccount}
        />

        <AccountActionRow
          icon={<LuLogOut />}
          title={isLoggingOut ? text.account.loggingOut : text.account.logout}
          disabled={isBusy}
          loading={isLoggingOut}
          onClick={() => {
            void handleLogout();
          }}
        />
      </section>

      {user?.role === "USER" ? (
        <div className="border-t border-brand-700/10 pt-3 dark:border-white/10">
          <AccountActionRow
            icon={<LuTrash2 />}
            title={
              isDeleting ? text.account.deleting : text.account.deleteAccount
            }
            description={text.account.deleteAccountDescription}
            tone="danger"
            loading={isDeleting}
            disabled={isBusy}
            onClick={handleRequestDeleteAccount}
          />
        </div>
      ) : null}
    </section>
  );
}

export default MyAccountPage;
