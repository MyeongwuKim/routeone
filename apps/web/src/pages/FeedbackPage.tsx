/**
 * 진입 경로: 내 정보 → 불편사항 보내기
 *
 * 확인된 앱·OS 버전을 포함한 문의 메일 링크를 만들어 네이티브 메일 앱 또는 브라우저로 연다.
 * 메일 앱을 열 수 없으면 문의 주소 복사를 제공하고, 클립보드도 실패하면 사용자가 직접 복사할 수 있게 선택한다.
 */
import SettingsPageHeader from "@/components/settings/SettingsPageHeader";
import { LuCopy, LuMail } from "react-icons/lu";
import { useFeedbackEmail } from "@/features/feedback/hooks/useFeedbackEmail";
import { FEEDBACK_EMAIL } from "@/features/feedback/utils/feedbackEmail";
import { useUiText } from "@/lib/uiText";

function FeedbackPage() {
  const text = useUiText();
  const feedback = text.feedback;
  const { emailUrl, emailInputRef, copyStatus, openFailed, handleOpenEmail, handleCopyEmail } = useFeedbackEmail();

  return (
    <section className="space-y-6 pb-6 text-slate-900 dark:text-slate-100">
      <SettingsPageHeader title={feedback.title} />

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">{feedback.heading}</h2>
          <p className="mt-2 text-[13px] leading-5 text-slate-600 dark:text-slate-300">{feedback.description}</p>
        </div>
        <a
          href={emailUrl}
          onClick={handleOpenEmail}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-base font-medium text-white transition hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          <LuMail className="shrink-0 text-xl" aria-hidden="true" />
          {feedback.openEmail}
        </a>
        <p className="text-[13px] leading-5 text-slate-600 dark:text-slate-300">{feedback.environmentNote}</p>
        {openFailed ? <p role="alert" className="text-[13px] text-red-600 dark:text-red-300">{feedback.openFailed}</p> : null}
      </section>

      <section className="space-y-3 border-t border-brand-700/10 pt-6 dark:border-white/10">
        <div>
          <h2 className="text-lg font-semibold">{feedback.fallbackTitle}</h2>
        </div>
        <input
          ref={emailInputRef}
          type="text"
          readOnly
          value={FEEDBACK_EMAIL}
          aria-label={feedback.recipientLabel}
          onFocus={(event) => event.currentTarget.select()}
          className="min-h-11 w-full min-w-0 select-text rounded-xl border border-brand-100 bg-brand-50 px-3 text-base text-brand-800 focus:outline-brand-600 dark:border-brand-400/20 dark:bg-brand-400/10 dark:text-brand-100"
        />
        <button
          type="button"
          onClick={() => void handleCopyEmail()}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-brand-200 px-3 py-2 text-base font-medium text-brand-700 transition hover:bg-brand-50 dark:border-brand-400/30 dark:text-brand-200 dark:hover:bg-brand-400/10"
        >
          <LuCopy aria-hidden="true" />
          {feedback.copyEmail}
        </button>
        <p role="status" className="empty:hidden text-[13px] leading-5 text-brand-700 dark:text-brand-200">
          {copyStatus === "copied" ? feedback.copied : copyStatus === "manual" ? feedback.copyManually : ""}
        </p>
      </section>
    </section>
  );
}

export default FeedbackPage;
