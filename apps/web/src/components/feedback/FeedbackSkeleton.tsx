/**
 * 사용 위치: 내 정보 → 불편사항 보내기 화면을 불러오는 동안
 *
 * 용도:
 * 문의 화면의 구성과 비슷한 자리 표시자를 먼저 보여준다.
 *
 * 구조:
 * 상단 제목, 문의 안내, 이메일 복사 영역로 구성되어 있다.
 */
import SettingsPageHeader from "@/components/settings/SettingsPageHeader";
import { useUiText } from "@/lib/uiText";

function FeedbackSkeleton() {
  const text = useUiText();

  return (
    <section
      aria-busy="true"
      aria-label={text.feedback.title}
      className="space-y-6 pb-6 text-slate-900 dark:text-slate-100"
    >
      <SettingsPageHeader title={text.feedback.title} />

      <section className="space-y-4">
        <div>
          <div className="skeleton-shimmer h-5 w-32 rounded-full bg-slate-200 dark:bg-slate-700" />
          <div className="skeleton-shimmer mt-3 h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800" />
        </div>
        <div className="skeleton-shimmer h-12 w-full rounded-xl bg-brand-200 dark:bg-brand-400/20" />
        <div className="skeleton-shimmer h-3 w-3/4 rounded-full bg-slate-100 dark:bg-slate-800" />
      </section>

      <section className="space-y-3 border-t border-brand-700/10 pt-6 dark:border-white/10">
        <div>
          <div className="skeleton-shimmer h-4 w-28 rounded-full bg-slate-200 dark:bg-slate-700" />
        </div>
        <div className="skeleton-shimmer h-11 w-full rounded-xl bg-brand-50 dark:bg-brand-400/10" />
        <div className="skeleton-shimmer h-11 w-full rounded-xl bg-slate-100 dark:bg-slate-800" />
      </section>
    </section>
  );
}

export default FeedbackSkeleton;
