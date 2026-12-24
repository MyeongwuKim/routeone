import { useEffect, useMemo, useState } from "react";
import { AUTH_SESSION_CHANGE_EVENT, createAuthSessionRequest } from "@/lib/authToken";
import { createPortal } from "react-dom";
import { LuFilm, LuImages, LuPlay, LuX } from "react-icons/lu";
import type { MyRoute } from "../types";
import { useCardEditorDialog } from "../hooks/useCardEditorDialog";
import { getMemoryPhotos } from "../models/memoryPhotos";
import { getTravelVideoPeriods, type TravelVideoScope } from "../models/travelVideo";
import { loadTravelVideoHistory } from "../services/travelVideoHistory";
import { getCompletedPosterDayGroups, resolveRoutePosterPhotoSource } from "../routeCompletionPoster";
import TravelVideoEditor from "./TravelVideoEditor";
import "./travelVideo.css";

type Props = {
  route?: MyRoute;
  dayIndex?: number;
  english: boolean;
  onCard: () => void;
  onClose: () => void;
};

/** 기간 선택과 편집에서 같은 조회 결과를 사용해 선택한 달의 기록이 바뀌지 않게 한다. */
export default function TravelMemoryDialog(props: Props) {
  const [scope, select] = useState<TravelVideoScope | null>(null);
  const [session] = useState(createAuthSessionRequest);
  const [monthly, setMonthly] = useState(false);
  const [routes, setRoutes] = useState<MyRoute[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const { route, english, onClose } = props;
  // 네이티브 재로그인과 다른 탭의 토큰 변경도 열린 편집 세션을 끝낸다.
  useEffect(() => {
    const check = () => {
      if (!session.isCurrent()) onClose();
    };
    window.addEventListener(AUTH_SESSION_CHANGE_EVENT, check);
    window.addEventListener("storage", check);
    return () => {
      window.removeEventListener(AUTH_SESSION_CHANGE_EVENT, check);
      window.removeEventListener("storage", check);
    };
  }, [onClose, session]);
  // 목록 진입 시 카드 선택에는 영상용 조회가 필요 없다.
  useEffect(() => {
    if (route && !scope) return;
    if (routes) return;
    const controller = new AbortController();
    loadTravelVideoHistory(scope, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setRoutes(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [attempt, route, routes, scope]);

  if (scope && routes) {
    return (
      <TravelVideoEditor
        routes={routes}
        scope={scope}
        english={english}
        onClose={onClose}
        onBack={() => select(null)}
      />
    );
  }
  return (
    <MemoryPicker
      {...props}
      monthly={monthly}
      setMonthly={setMonthly}
      pending={!!scope || !route}
      routes={routes}
      select={select}
      failed={failed}
      retry={() => {
        setFailed(false);
        retry((value) => value + 1);
      }}
    />
  );
}

function MemoryPicker({
  route,
  dayIndex,
  english,
  onCard,
  onClose,
  select,
  pending,
  routes,
  failed,
  retry,
  monthly,
  setMonthly,
}: Props & {
  monthly: boolean;
  setMonthly: (value: boolean) => void;
  select: (scope: TravelVideoScope) => void;
  pending: boolean;
  routes?: MyRoute[];
  failed: boolean;
  retry: () => void;
}) {
  const { dialog } = useCardEditorDialog(onClose);
  const title = route ? (english ? "Create a memory" : "추억 만들기") : english ? "Recap" : "여행 결산";
  const periods = useMemo(() => getTravelVideoPeriods(routes ?? []), [routes]);
  const months = periods.filter((period) => period.includes("-"));
  const visiblePeriods = monthly ? months : periods.filter((period) => !period.includes("-"));
  // 한 행은 3.5rem이다. 한 번에 네 행까지 보여 주고 나머지는 목록 안에서 스크롤한다.
  const listHeight = (count: number) => `min(46dvh, ${Math.min(count, 4) * 3.5}rem)`;
  const { photos, cardPhoto } = useMemo(() => {
    const stops = route ? getCompletedPosterDayGroups(route)
      .filter((day) => dayIndex === undefined || day.dayIndex === dayIndex)
      .flatMap((day) => day.stops) : [];
    const sources = stops.map((stop) => getMemoryPhotos(stop.verificationPhotoUrl, stop.place.imageUrl));
    const personal = sources.flatMap(({ personal }) => personal ? [personal] : []);
    const video = personal.length ? personal : sources.flatMap(({ representative }) => representative ? [representative] : []);
    const first = stops.find((stop) => stop.verificationPhotoUrl)?.verificationPhotoUrl;
    return {
      photos: [...new Set(video)].slice(0, 3).map(resolveRoutePosterPhotoSource),
      cardPhoto: first && resolveRoutePosterPhotoSource(first),
    };
  }, [route, dayIndex]);
  const format = (period: string) => {
    const [year, month] = period.split("-");
    if (!month) return english ? year : year + "년";
    return english
      ? new Date(+year, +month - 1, 1).toLocaleString("en-US", { month: "long", year: "numeric" })
      : year + "년 " + Number(month) + "월";
  };
  return createPortal(
    <dialog
      ref={dialog}
      aria-label={title}
      // 더 긴 월간 목록을 기준으로 상단을 고정해 전환 중에도 탭 위치를 유지한다.
      style={!route && months.length ? {
        marginTop: `max(1rem, (100dvh - 9.75rem - ${listHeight(months.length)}) / 2)`,
      } : undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl bg-paper p-5 text-brand-900 backdrop:bg-black/40 dark:bg-slate-900 dark:text-brand-50"
    >
      <header className="mb-3 flex items-center justify-between">
        <h2 className="text-xl font-bold">{title}</h2>
        <button
          aria-label={english ? "Close" : "닫기"}
          className="-mr-2 grid size-11 place-items-center"
          onClick={onClose}
        >
          <LuX size={22} />
        </button>
      </header>
      {failed ? (
        <div className="py-6 text-center">
          <p role="alert">{english ? "Couldn’t load your trips." : "여행 기록을 불러오지 못했어요."}</p>
          <button className="mt-3 min-h-11 font-bold underline" onClick={retry}>
            {english ? "Try again" : "다시 시도"}
          </button>
        </div>
      ) : pending && !routes ? (
        <p role="status" className="py-10 text-center text-sm">
          {english ? "Loading trips…" : "여행 기록을 불러오는 중이에요."}
        </p>
      ) : route ? (
        <div className="grid grid-cols-2 gap-3">
          {[false, true].map((video) => (
            <button
              key={String(video)}
              className="group rounded-xl pb-2 font-bold"
              onClick={() => {
                if (!video) return onCard();
                select({ type: dayIndex === undefined ? "trip" : "day", route, dayIndex });
              }}
            >
              <span
                aria-hidden
                className="mb-3 grid aspect-[4/5] place-items-center overflow-hidden rounded-2xl bg-[#e3e9df] text-brand-800"
              >
                {video ? (
                  <span className="relative grid h-[88%] aspect-[9/16] place-items-center overflow-hidden rounded-lg bg-brand-800 text-white shadow-md">
                    {photos.map((url, i) => (
                      <img
                        alt=""
                        key={i}
                        src={url}
                        className="memory-frame absolute inset-0 size-full object-cover"
                        style={{ animationDelay: i * 2 + "s", animationDuration: photos.length * 2 + "s" }}
                      />
                    ))}
                    <span className="relative grid size-10 place-items-center rounded-full bg-black/40">
                      {photos.length ? <LuPlay fill="currentColor" /> : <LuFilm />}
                    </span>
                  </span>
                ) : (
                  <span className="grid w-[74%] -rotate-6 gap-2 bg-white p-2 shadow-md motion-safe:transition-transform group-hover:rotate-0">
                    <span className="grid aspect-square place-items-center overflow-hidden bg-brand-50">
                      {cardPhoto ? (
                        <img alt="" src={cardPhoto} className="size-full object-cover" />
                      ) : (
                        <LuImages />
                      )}
                    </span>
                    <span className="mb-1 h-1 w-2/3 rounded-full bg-brand-200" />
                  </span>
                )}
              </span>
              {video ? (english ? "Travel video" : "여행 영상") : english ? "Travel card" : "여행 카드"}
            </button>
          ))}
        </div>
      ) : periods.length ? (
        <>
          <div className="relative flex rounded-full bg-brand-50 p-1 dark:bg-white/10">
            <span
              aria-hidden
              className="absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-brand-800 motion-safe:transition-transform motion-safe:duration-200"
              style={{ transform: monthly ? "translateX(100%)" : "translateX(0)" }}
            />
            {[false, true].map((month) => (
              <button
                key={String(month)}
                aria-pressed={monthly === month}
                onClick={() => setMonthly(month)}
                className="relative min-h-10 flex-1 rounded-full text-sm font-bold motion-safe:transition-colors aria-pressed:text-white"
              >
                {month ? (english ? "Monthly" : "월간") : english ? "Yearly" : "연간"}
              </button>
            ))}
          </div>
          <div
            className="mt-3 overflow-hidden motion-safe:transition-[height] motion-safe:duration-200 motion-safe:ease-out"
            style={{ height: listHeight(visiblePeriods.length) }}
          >
            <div key={String(monthly)} className="recap-periods h-full overflow-auto overscroll-contain">
              {visiblePeriods.map((period) => (
                <button
                  className="flex min-h-14 w-full items-center justify-between rounded-xl px-3 text-left font-semibold hover:bg-brand-100/30"
                  key={period}
                  onClick={() => select({ type: monthly ? "month" : "year", period })}
                >
                  {format(period)}
                  <LuPlay aria-hidden size={17} />
                </button>
              ))}
            </div>
          </div>
        </>
      ) : (
        <p className="py-5">{english ? "No completed days yet." : "아직 완료한 일정이 없어요."}</p>
      )}
    </dialog>,
    document.body,
  );
}
