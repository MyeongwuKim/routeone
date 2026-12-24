/**
 * 홈과 마이에서 열며 홈으로 돌아갈 때는 지역 선택을 유지한다.
 *
 * 영어팩 준비 중에는 전역 진행 모달로 이동을 막고, 완료한 언어를 앱 설정에 반영한다.
 * 변경 후 언어별 장소·경로 캐시를 무효화하고 열린 장소 상세 화면을 닫아 이전 언어 데이터가 남지 않게 한다.
 */
import SettingsPageHeader from "@/components/settings/SettingsPageHeader";
import { LuCheck } from "react-icons/lu";
import { useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { getUiText, useUiText } from "@/lib/uiText";
import { useMapSheetStore } from "@/stores/mapSheetStore";
import {
  useAppLanguageStore,
  type AppLanguage,
} from "@/stores/appLanguageStore";
import { useUiToastStore } from "@/stores/uiToastStore";

const LANGUAGE_OPTION_VALUES: AppLanguage[] = ["ko", "en"];

function LanguageSettingsPage() {
  const text = useUiText();
  const { pathname, search } = useLocation();
  const queryClient = useQueryClient();
  const language = useAppLanguageStore((state) => state.language);
  const setLanguage = useAppLanguageStore((state) => state.setLanguage);
  const languageDownload = useAppLanguageStore((state) => state.languageDownload);
  const languageDownloadFailed = useAppLanguageStore((state) => state.languageDownloadFailed);
  const resetSheet = useMapSheetStore((state) => state.resetSheet);
  const showToast = useUiToastStore((state) => state.showToast);

  const handleSelectLanguage = async (nextLanguage: AppLanguage) => {
    if (!(await setLanguage(nextLanguage))) return;
    const nextText = getUiText(nextLanguage);
    resetSheet();
    void queryClient.invalidateQueries({ queryKey: ["gangwon-attractions"] });
    void queryClient.invalidateQueries({ queryKey: ["gangwon-festivals"] });
    void queryClient.invalidateQueries({ queryKey: ["place-detail"] });
    void queryClient.invalidateQueries({ queryKey: ["nearby-tourist"] });
    void queryClient.invalidateQueries({
      queryKey: ["shared-route-filter-places"],
    });
    showToast(
      nextLanguage === "ko"
        ? nextText.language.changedToKoToast
        : nextText.language.changedToEnToast
    );
  };

  return (
    <section className="space-y-6 pb-6 text-slate-900 dark:text-slate-100">
      <SettingsPageHeader
        title={text.routeShell.languageTitle}
        back={pathname === "/me/language"
          ? { to: "/me", label: text.common.backToMyInfo }
          : { to: `/home${search}`, label: text.common.backToHome }}
      />

      <section className="divide-y divide-brand-700/10 dark:divide-white/10" aria-label={text.language.selectLanguageAria}>
        {LANGUAGE_OPTION_VALUES.map((value) => {
          const option =
            value === "ko"
              ? {
                  value,
                  label: text.language.koLabel,
                  nativeLabel: text.language.koNativeLabel,
                }
              : {
                  value,
                  label: text.language.enLabel,
                  nativeLabel: text.language.enNativeLabel,
                };
          const isSelected = language === option.value;

          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={isSelected}
              disabled={Boolean(languageDownload)}
              onClick={() => void handleSelectLanguage(option.value)}
              className="flex min-h-16 w-full items-center gap-3 py-3 text-left hover:bg-brand-50/60 dark:hover:bg-brand-400/10"
            >
              <span className="flex flex-1 flex-wrap items-baseline gap-x-2">
                <span className="text-base font-medium">{option.label}</span>
                <span className="text-[13px] text-slate-600 dark:text-slate-300">{option.nativeLabel}</span>
              </span>
              {isSelected && (
                <LuCheck aria-hidden="true" className="shrink-0 text-2xl text-brand-700 dark:text-brand-200" />
              )}
            </button>
          );
        })}
      </section>

      {languageDownloadFailed ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-200 px-4 py-3 dark:border-brand-800">
          <p role="alert" className="text-[13px] text-slate-700 dark:text-slate-200">영어를 불러오지 못했어요. 한국어로 계속 이용할 수 있어요.</p>
          <button type="button" onClick={() => void handleSelectLanguage("en")} className="min-h-11 rounded-lg px-3 text-base font-medium text-brand-700 dark:text-brand-300">다시 시도</button>
        </div>
      ) : null}

      <p className="text-[13px] leading-5 text-slate-600 dark:text-slate-300">
        {text.language.note}
      </p>
    </section>
  );
}

export default LanguageSettingsPage;
