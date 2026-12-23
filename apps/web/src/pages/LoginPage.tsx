/**
 * 진입 경로: 로그인이 필요한 기능 → 로그인
 *
 * 이메일·비밀번호를 검증해 로그인 API를 호출하고 성공한 사용자를 인증 Store와 사용자 Query에 반영한다.
 * 로그인 후에는 요청 전 위치로 돌아가며, 처리 중 중복 제출과 화면 이탈을 막고 서버 오류를 입력 폼에 표시한다.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";
import { MdLogin, MdPassword } from "react-icons/md";
import { authApi, ME_QUERY_KEY } from "@/api/authApi";
import {
  NOTIFICATION_INBOX_QUERY_KEY,
  NOTIFICATION_SETTINGS_QUERY_KEY,
} from "@/api/notificationApi";
import {
  consumeAuthSessionExpired,
  setAuthToken,
} from "@/lib/authToken";
import { clearRouteArrivalTransitions } from "@/features/my-route/services/routeArrivalTransitionLock";
import { clearRouteStartAttempts } from "@/features/my-route/services/routeStartAttemptJournal";
import { getLoginNavigation } from "@/hooks/useLoginRequest";
import { useUiText } from "@/lib/uiText";
import { APP_DISPLAY_NAMES, useAppLanguageStore } from "@/stores/appLanguageStore";
import { useAuthUserStore } from "@/stores/authUserStore";
import { useUiToastStore } from "@/stores/uiToastStore";

function getAuthErrorMessage(error: unknown, english: boolean) {
  return error instanceof Error
    ? error.message
    : english ? "Couldn’t log in. Please try again." : "로그인에 실패했어요. 다시 시도해 주세요.";
}

function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { returnTo, backgroundLocation } = getLoginNavigation(location.state);
  const language = useAppLanguageStore((state) => state.language);
  const english = language === "en";
  const text = useUiText();
  const queryClient = useQueryClient();
  const showToast = useUiToastStore((state) => state.showToast);
  const setAuthUser = useAuthUserStore((state) => state.setUser);
  const [accountId, setAccountId] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isLoginScreenActiveRef = useRef(false);

  useEffect(() => {
    isLoginScreenActiveRef.current = true;
    if (consumeAuthSessionExpired()) {
      showToast(english ? "Your session has expired. Please log in again." : "로그인 세션이 종료되었어요. 다시 로그인해 주세요.", 3200);
    }
    return () => { isLoginScreenActiveRef.current = false; };
  }, [english, showToast]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting) {
      return;
    }

    setIsSubmitting(true);

    try {
      const payload = await authApi.loginWithPassword({
        accountId,
        password,
        displayName: displayName.trim() || undefined,
      });

      // 응답 전에 브라우저 뒤로가기로 나갔다면 일정 화면에 늦게 도착한 로그인 결과를 적용하지 않는다.
      if (!isLoginScreenActiveRef.current) return;

      clearRouteArrivalTransitions();
      clearRouteStartAttempts();
      setAuthToken(payload.loginWithPassword.token);
      setAuthUser(payload.loginWithPassword.user);
      queryClient.setQueryData(ME_QUERY_KEY, {
        me: payload.loginWithPassword.user,
      });
      queryClient.removeQueries({
        queryKey: NOTIFICATION_INBOX_QUERY_KEY,
      });
      queryClient.removeQueries({
        queryKey: NOTIFICATION_SETTINGS_QUERY_KEY,
      });
      void queryClient.invalidateQueries({
        queryKey: ["my-routes"],
      });
      const name = payload.loginWithPassword.user.displayName ?? accountId;
      showToast(english ? `Logged in as ${name}.` : `${name} 계정으로 로그인했어요.`);
      navigate(returnTo, {
        replace: true,
      });
    } catch (error) {
      if (isLoginScreenActiveRef.current) showToast(getAuthErrorMessage(error, english), 2600);
    } finally {
      if (isLoginScreenActiveRef.current) setIsSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-paper px-6 pt-[calc(env(safe-area-inset-top)+2rem)] pb-[calc(env(safe-area-inset-bottom)+2rem)] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <section className="w-full max-w-sm">
        <header className="space-y-1 pb-3">
          <p className="text-sm font-semibold text-brand-700 dark:text-brand-300">{APP_DISPLAY_NAMES[language]}</p>
          <h1 className="text-2xl font-bold tracking-tight text-brand-800 dark:text-brand-100">{text.auth.login}</h1>
        </header>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <label className="block">
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{english ? "Account ID" : "아이디"}</span>
            <input
              value={accountId}
              onChange={(event) => setAccountId(event.target.value)}
              autoComplete="username"
              className="mt-1.5 w-full rounded-xl border border-brand-200 bg-white dark:border-slate-600 dark:bg-slate-900 px-3 py-3 text-base font-medium outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-500/20"
              placeholder="masil"
              required
              minLength={3}
            />
          </label>

          <label className="block">
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{english ? "Password" : "비밀번호"}</span>
            <div className="mt-1.5 flex items-center rounded-xl border border-brand-200 bg-white dark:border-slate-600 dark:bg-slate-900 px-3 focus-within:border-brand-700 focus-within:ring-2 focus-within:ring-brand-500/20">
              <MdPassword className="mr-2 text-lg text-slate-400" />
              <input
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                type="password"
                autoComplete="current-password"
                className="min-w-0 flex-1 py-3 text-base font-medium outline-none"
                placeholder={english ? "At least 4 characters" : "4자 이상"}
                required
                minLength={4}
              />
            </div>
          </label>

          <label className="block">
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{english ? "Nickname" : "닉네임"}</span>
            <input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              autoComplete="nickname"
              className="mt-1.5 w-full rounded-xl border border-brand-200 bg-white dark:border-slate-600 dark:bg-slate-900 px-3 py-3 text-base font-medium outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-500/20"
              placeholder={english ? "Optional" : "선택"}
            />
          </label>

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 hover:bg-brand-800 px-4 py-3 text-base font-bold text-white disabled:opacity-40"
          >
            <MdLogin className="text-lg" />
            {isSubmitting
              ? (english ? "Please wait…" : "처리 중...")
              : (english ? "Create account / Log in" : "계정 만들기 / 로그인")}
          </button>
          {backgroundLocation ? (
            <button
              type="button"
              onClick={() => navigate(-1)}
              disabled={isSubmitting}
              className="w-full rounded-xl hover:bg-brand-100 dark:hover:bg-slate-800 dark:text-slate-200 px-4 py-3 text-sm font-bold text-slate-600 disabled:opacity-40"
            >
              {text.common.cancel}
            </button>
          ) : null}
        </form>
      </section>
    </main>
  );
}

export default LoginPage;
