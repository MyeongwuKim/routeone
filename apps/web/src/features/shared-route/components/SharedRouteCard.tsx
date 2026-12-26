/** 둘러보기와 좋아요한 여행에서 공유 시점과 동선을 보여주고 상세·좋아요·필터 선택을 연결한다. */
import { memo, useState } from "react";
import { LuArrowRight, LuHeart, LuEllipsis } from "react-icons/lu";
import AccountAvatar from "@/components/account/AccountAvatar";
import { getAccountDisplayName } from "@/lib/accountDisplay";
import { useUiText } from "@/lib/uiText";
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import { getRouteProgressPercent, getRouteSkippedStopCount } from "@/features/my-route/routeDisplay";
import {
  getDisplayPlaceOptions,
  getSharedTripName,
  getDisplayShareTags,
  type SharedRoute,
  type SharedRouteFilterCandidate,
} from "../sharedRouteCardModel";
import SharedRouteCover from "./SharedRouteCover";

/** 공유 시각이 없는 이전 여행은 목록 정렬과 같은 기준으로 표시한다. */
function getSharedTime(route: SharedRoute, language: string) {
  const date = route.sharedAt ?? route.updatedAt ?? route.createdAt;
  const minutes = Math.floor((Date.now() - Date.parse(date)) / 60000);
  if (!Number.isFinite(minutes)) return null;
  const formatter = new Intl.RelativeTimeFormat(language);
  if (minutes < 1) return language === "en" ? "Just now" : "방금 전";
  if (minutes < 60) return formatter.format(-minutes, "minute");
  if (minutes < 1440) return formatter.format(-Math.floor(minutes / 60), "hour");
  return formatter.format(-Math.floor(minutes / 1440), "day");
}

type SharedRouteCardProps = {
  route: SharedRoute;
  isLiked: boolean;
  isLikePending?: boolean;
  onToggleLike: (route: SharedRoute) => void | Promise<void>;
  onOpen?: (route: SharedRoute) => void;
  onRequestFilter?: (filter: SharedRouteFilterCandidate) => void;
};

const SharedRouteCard = memo(function SharedRouteCard({
  route,
  isLiked,
  isLikePending = false,
  onToggleLike,
  onOpen,
  onRequestFilter,
}: SharedRouteCardProps) {
  const text = useUiText();
  const language = useAppLanguageStore(state => state.language);
  const [expanded, setExpanded] = useState(false);
  const labels = text.sharedRouteCard;
  const author = getAccountDisplayName(route.owner, text.account.fallbackName);
  const time = getSharedTime(route, language);
  const title = getSharedTripName(route, text);
  // 말줄임의 overflow가 카드 위에서 시작한 세로 스크롤을 가로막지 않도록 글자에만 적용한다.
  const titleLabel = <span className="block truncate">{title}</span>;
  const duration = route.tripDays <= 1 ? labels.dayTrip : labels.nightTrip(route.tripDays - 1, route.tripDays);
  const places = getDisplayPlaceOptions(route, text);
  const tags = getDisplayShareTags(route, text);
  const skipped = getRouteSkippedStopCount(route);
  const visiblePlaces = expanded ? places : places.slice(0, 3);

  return (
    <article className="relative isolate min-w-0 border-t border-brand-800/15 pt-4 text-brand-900 dark:border-brand-200/20 dark:text-brand-100">
      <div className="mb-3 flex items-center gap-2">
        <AccountAvatar user={route.owner} fallbackName={text.account.fallbackName} className="size-8" textClassName="text-xs" />
        <span className="truncate text-sm font-semibold">{author}</span>
        {time && (
          <span className="flex shrink-0 items-center gap-2 text-xs text-brand-800/75 dark:text-brand-100/75">
            <span aria-hidden>·</span>
            {time}
          </span>
        )}
        {route.isMine ? (
          <span className="ml-auto flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-semibold">
            <span className="sr-only">{labels.myShare}</span>
            <LuHeart aria-hidden size={19} fill="currentColor" />
            {route.likeCount}
          </span>
        ) : (
          <button
            type="button"
            aria-label={labels.likeAria(title)}
            aria-pressed={isLiked}
            aria-busy={isLikePending}
            onClick={() => void onToggleLike(route)}
            className="like-action relative z-10 ml-auto flex min-h-11 min-w-11 shrink-0 items-center justify-end gap-1.5 text-sm font-semibold text-brand-800/80 aria-pressed:text-rose-600 dark:text-brand-100 dark:aria-pressed:text-rose-300"
          >
            <LuHeart aria-hidden size={19} fill={isLiked ? "currentColor" : "none"} />
            {route.likeCount}
          </button>
        )}
      </div>

      <SharedRouteCover route={route} />
      <div className="flex items-center justify-between gap-2">
        <h2 className="min-w-0 text-[21px] font-bold leading-7 tracking-tight">
          {onOpen ? (
            // 눌림 효과가 ::after의 기준을 제목으로 좁히지 않도록 카드 전체의 터치 영역을 유지한다.
            <button
              type="button"
              className="block w-full scale-none text-left after:absolute after:inset-0 after:z-1 after:rounded-xl"
              onClick={() => onOpen(route)}
            >
              {titleLabel}
            </button>
          ) : titleLabel}
        </h2>
        <span className="shrink-0 text-xs font-medium text-brand-800/80 dark:text-brand-100/80">
          {duration} · {text.myRouteCard.placeCount(Math.max(0, route.totalStopCount - skipped))}
        </span>
      </div>

      <div className="mt-1 flex items-start gap-1 text-xs font-semibold text-brand-700 dark:text-brand-200">
        <div className={`flex min-w-0 items-center gap-x-2 ${expanded ? "flex-wrap" : ""}`}>
          {visiblePlaces.map((place, index) => (
            <div key={`${place.region}:${place.name}`} className="flex min-w-0 max-w-full items-center gap-2">
              {index > 0 && <LuArrowRight aria-hidden className="shrink-0 opacity-60" />}
              <button
                type="button"
                className="relative z-10 min-h-10 truncate hover:underline"
                onClick={() => onRequestFilter?.({ type: "place", value: place.name, region: place.region })}
              >
                {place.name}
              </button>
            </div>
          ))}
        </div>
        {(tags.length > 0 || places.length > 3) && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-label={expanded ? labels.folded : language === "en" ? "Show places and tags" : "장소와 태그 모두 보기"}
            className="relative z-10 ml-auto flex min-h-10 min-w-11 shrink-0 items-center justify-end"
            onClick={() => setExpanded(value => !value)}
          >
            {expanded ? labels.folded : places.length > 3 ? `+${places.length - 3}` : <LuEllipsis aria-hidden size={18} />}
          </button>
        )}
      </div>
      {expanded && (
        <div className="flex flex-wrap gap-x-3 text-xs font-medium text-slate-600 dark:text-slate-300">
          {tags.map(tag => (
            <button
              key={tag}
              type="button"
              className="relative z-10 min-h-10 max-w-full truncate hover:underline"
              onClick={() => onRequestFilter?.({ type: "tag", value: tag })}
            >
              #{tag}
            </button>
          ))}
        </div>
      )}
      {skipped > 0 && (
        <p className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          {text.myRouteCard.visitedSkippedCount(route.completedStopCount, skipped)}
          <span className="masil-progress w-14">
            <span style={{ width: `${getRouteProgressPercent(route)}%` }} />
          </span>
        </p>
      )}
    </article>
  );
});

export default SharedRouteCard;
