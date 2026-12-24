import { LuImage } from "react-icons/lu";
import { useUiText } from "@/lib/uiText";
import type { AppLanguage } from "@/stores/appLanguageStore";
import type { HomeRecommendationText } from "./homeRecommendationText";
import type { HomeTourCourse } from "./homeRecommendations";
import { useHomeCoursePreview } from "./useHomeRecommendations";

type Props = {
  course: HomeTourCourse;
  language: AppLanguage;
  text: HomeRecommendationText;
  index: number;
  onOpen: (id: string) => void;
  cover?: boolean;
};

/** 현재 표지는 옆으로 넘길 수 있고 나머지 코스는 사진과 제목으로 비교한다. */
export default function HomeRecommendedCourseCard({ course, index, language, text, onOpen, cover }: Props) {
  const { coverRef, image, title, duration, distance, markImageFailed } = useHomeCoursePreview(course, language);
  const ui = useUiText();
  const district = course.district && (ui.labels.regions[course.district] ?? course.district);
  const meta = [district, ...[duration, distance].map(item =>
    language === "ko" || item.lang === "en" ? item.text : ""
  ), course.stopCount && text.courseStopCount(course.stopCount)].filter(Boolean).join("  ·  ");

  return (
    <article
      className={cover ? "relative isolate h-full overflow-clip bg-brand-800 text-white" : "home-course-card-enter relative min-w-0"}
      style={cover ? undefined : { animationDelay: `${Math.min(index, 4) * 45}ms` }}
    >
      <div ref={coverRef} className={cover ? "absolute inset-0 -z-10" : "aspect-[1.6] overflow-hidden rounded-md bg-brand-100 dark:bg-brand-900"}>
        {image ? <img draggable={false} src={image} alt="" loading={cover ? "eager" : "lazy"} onError={() => markImageFailed(image)} className="h-full w-full object-cover" />
          : <div className="grid h-full place-items-center opacity-40"><LuImage aria-hidden className="text-3xl" /></div>}
      </div>
      <button
        type="button"
        onClick={event => { event.currentTarget.focus({ preventScroll: true }); onOpen(course.id); }}
        className={cover
          ? "flex h-full min-h-[clamp(20rem,44dvh,30rem)] w-full flex-col justify-end bg-linear-to-t from-black/85 via-black/25 to-transparent px-6 pb-18 pt-24 text-left focus-visible:outline-offset-[-4px] sm:px-10"
          : "w-full pt-3 text-left after:absolute after:inset-0"}
      >
        <span lang={title.lang} className={`line-clamp-2 break-keep tracking-tight [overflow-wrap:anywhere] ${cover ? "max-w-xl font-bold text-balance text-[clamp(1.6rem,7.3vw,2.4rem)] leading-[1.38]" : "text-[17px] font-semibold leading-snug"}`}>{title.text}</span>
        {meta && <span className={`mt-2 block text-xs leading-5 ${cover ? "text-white" : "text-slate-600 dark:text-slate-300"}`}>{meta}</span>}
      </button>
    </article>
  );
}
