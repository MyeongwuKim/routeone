/**
 * 진입 경로: 지도에서 담은 장소 또는 공유 루트 담기 → 일정 만들기
 * 장소·날짜와 여행 속도·출발지·추천 일정 단계를 연결하고, 단계별 안내와 저장 상태를 관리한다.
 */
import { useLayoutEffect, useRef, useState, type SyntheticEvent } from "react";
import { LuArrowLeft, LuTrash2 } from "react-icons/lu";
import {
  RouteCheckoutProvider,
} from "./RouteCheckoutContext";
import { useRouteCheckout } from "../hooks/useRouteCheckout";
import { useRouteCheckoutDraftSession } from "../hooks/useRouteCheckoutDraftSession";
import { getCheckoutPlacesKey, type RouteCheckoutDraftContext } from "../models/routeCheckoutDraft";
import { useAuthUserStore } from "@/stores/authUserStore";
import TodayStartScheduleConfirmDialog from "./TodayStartScheduleConfirmDialog";
import RouteCheckoutSavingOverlay from "./RouteCheckoutSavingOverlay";
import RouteCheckoutHelpButton from "./RouteCheckoutHelpButton";
import PlaceCartItemsStep from "./cart-steps/PlaceCartItemsStep";
import PlaceCartRouteResultStep from "./cart-steps/PlaceCartRouteResultStep";
import PlaceCartScheduleStep from "./cart-steps/PlaceCartScheduleStep";
import PlaceCartStartLocationStep from "./cart-steps/PlaceCartStartLocationStep";
import type {
  PlannedRouteDay,
  RoutePlaceSearch,
  RouteStartLocation,
} from "../models/routePlanTypes";
import type { SavedPlaceItem } from "@/stores/placeCartStore";
import { useUiToastStore } from "@/stores/uiToastStore";
import type { MapSheetPlace } from "@/types/place";
import { UI_LAYER_CLASS } from "@/lib/uiLayers";
import { useUiText } from "@/lib/uiText";
import {
  getCurrentTimeValue,
  getNextCheckoutStep,
  getPreviousCheckoutStep,
  getTodayStartScheduleKey,
  getVisibleCheckoutSteps,
  isPastTodayStartTime,
  isTodayStartSchedule,
  type CartFlowStep,
} from "../models/routeCheckoutFlow";

type RouteCheckoutModalProps = {
  /** 새 일정·공유 복사·기존 DAY 추가의 저장 문맥. 홈 재개 링크는 저장된 문맥을 복원한다. */
  draftContext?: RouteCheckoutDraftContext;
  resumeDraft?: boolean;

  isOpen: boolean;

  savedPlaces: SavedPlaceItem[];

  insertCandidatePlaces: MapSheetPlace[];

  currentLocation: RouteStartLocation | null;
  /** 기존 경로에 DAY를 추가하는 흐름에서 배너에 표시할 대상 경로명 */
  appendRouteTitle?: string | null;

  headerLabel?: string;

  contextBanner?: string | null;
  /** 모달을 열었을 때 시작할 일정 만들기 단계 */
  initialStep?: CartFlowStep;
  /** 기존 경로 편집·DAY 추가 흐름에서 결과 단계에 먼저 표시할 일정 */
  initialRoutePlan?: PlannedRouteDay[] | null;
  /** 모달을 열 때 일정 상태에 적용할 여행 시작일 */
  initialTravelStartDate?: string | null;

  initialTripDays?: number;

  onClose: () => void;

  onSelectPlace: (place: MapSheetPlace) => void;

  onRemovePlace: (placeId: string) => void;

  onClearPlaces: () => void;

  onRequestSearchPlace: (search: RoutePlaceSearch) => void;
};

type RouteCheckoutModalContentProps = Omit<
  RouteCheckoutModalProps,
  "isOpen" | "initialTravelStartDate" | "initialTripDays"
>;

function RouteCheckoutModalContent({
  savedPlaces,
  insertCandidatePlaces,
  appendRouteTitle,
  headerLabel,
  contextBanner,
  initialStep = "cart",
  initialRoutePlan,
  onClose,
  onSelectPlace,
  onRemovePlace,
  onClearPlaces,
  onRequestSearchPlace,
}: RouteCheckoutModalContentProps) {
  const text = useUiText();
  const {
    isSavingRoute,
    isRouteSaveInFlight,
    step,
    setStep,
    tempo,
    startLocation,
    travelStartDate,
    tripDays,
    dailyStartTime,
    setDailyStartTime,
    isScheduleValid,
    scheduleValidationMessage,
  } = useRouteCheckout();
  const showToast = useUiToastStore((state) => state.showToast);
  const lastFocusedElementRef = useRef<HTMLElement | null>(null);
  const [isTodayStartConfirmOpen, setIsTodayStartConfirmOpen] = useState(false);
  const [confirmedTodayStartScheduleKey, setConfirmedTodayStartScheduleKey] =
    useState<string | null>(null);
  const visibleSteps = getVisibleCheckoutSteps(initialStep);
  const firstVisibleStep = visibleSteps[0] ?? initialStep;
  const canRestartCheckout = step !== firstVisibleStep;
  const stepIndex = Math.max(visibleSteps.indexOf(step), 0) + 1;
  const totalStepCount = visibleSteps.length;
  const todayStartScheduleKey = getTodayStartScheduleKey(
    travelStartDate,
    tripDays,
    dailyStartTime
  );
  const hasPastTodayStartTime = isPastTodayStartTime(
    travelStartDate,
    dailyStartTime
  );

  const handleBack = () => {
    if (isRouteSaveInFlight()) {
      return;
    }

    const previousStep = getPreviousCheckoutStep(step, visibleSteps);
    if (previousStep) {
      setStep(previousStep);
      return;
    }

    onClose();
  };

  const handleRestartCheckout = () => {
    if (isRouteSaveInFlight()) {
      return;
    }

    setStep(firstVisibleStep);
  };

  const moveToNextStep = () => {
    const nextStep = getNextCheckoutStep(step, visibleSteps);
    if (nextStep) {
      setStep(nextStep);
      return;
    }

    onClose();
  };

  const handleNext = () => {
    if (isRouteSaveInFlight()) {
      return;
    }

    if (step === "schedule") {
      if (!isScheduleValid) {
        showToast(scheduleValidationMessage);
        return;
      }

      if (
        isTodayStartSchedule(travelStartDate) &&
        confirmedTodayStartScheduleKey !== todayStartScheduleKey
      ) {
        setIsTodayStartConfirmOpen(true);
        return;
      }
    }

    moveToNextStep();
  };

  const handleConfirmTodayStartSchedule = () => {
    setConfirmedTodayStartScheduleKey(todayStartScheduleKey);
    setIsTodayStartConfirmOpen(false);
    moveToNextStep();
  };

  const handleUseCurrentTime = () => {
    setDailyStartTime(getCurrentTimeValue());
    setConfirmedTodayStartScheduleKey(null);
    setIsTodayStartConfirmOpen(false);
    showToast(text.cart.currentTimeAppliedToast);
  };

  const blockInteractionWhileSaving = (event: SyntheticEvent) => {
    if (isRouteSaveInFlight()) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const nextDisabled =
    (step === "cart" && savedPlaces.length === 0) ||
    (step === "start-location" && !startLocation);
  const stepTitle =
    step === "cart"
      ? text.cart.savedPlacesTitle(savedPlaces.length)
      : text.cart.stepTitles[step];
  const progressLabel = `${stepIndex} / ${totalStepCount}`;

  return (
    <section
      className={`route-checkout-modal-enter fixed inset-0 ${UI_LAYER_CLASS.routeCheckout} h-dvh overflow-hidden bg-paper dark:bg-slate-950`}
    >
      <div
        inert={isSavingRoute}
        aria-busy={isSavingRoute}
        onFocusCapture={(event) => {
          lastFocusedElementRef.current = event.target;
        }}
        onClickCapture={blockInteractionWhileSaving}
        onPointerDownCapture={blockInteractionWhileSaving}
        onKeyDownCapture={blockInteractionWhileSaving}
        className="mx-auto flex h-full min-h-0 w-full max-w-3xl flex-col"
      >
        <header className="app-safe-area-header flex shrink-0 items-center justify-between gap-2 px-4 pb-3 border-b border-brand-100 dark:bg-slate-950">
          <div className="flex min-w-0 items-center">
            <button
              type="button"
              aria-label={text.cart.backAria}
              onClick={handleBack}
              disabled={isSavingRoute}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-xl text-brand-700 motion-safe:transition hover:bg-brand-100 dark:text-brand-200 dark:hover:bg-[#13423e]"
            >
              <LuArrowLeft />
            </button>
            <div className="ml-1 min-w-0">
              <p className="flex items-center gap-2 text-xs font-bold tabular-nums text-brand-700 dark:text-brand-300">
                <span aria-hidden="true" className="flex shrink-0 items-center gap-1">
                  {visibleSteps.map((id, index) => (
                    <span
                      key={id}
                      className={`h-1.5 rounded-full motion-safe:transition-all motion-safe:duration-300 ${
                        index === stepIndex - 1
                          ? "w-5 bg-brand-700 dark:bg-brand-200"
                          : index < stepIndex
                            ? "w-1.5 bg-brand-600 dark:bg-brand-300"
                            : "w-1.5 bg-brand-200 dark:bg-slate-600"
                      }`}
                    />
                  ))}
                </span>
                <span className="truncate">{headerLabel ? `${progressLabel} · ${headerLabel}` : progressLabel}</span>
              </p>
              <h2 className="break-keep text-lg font-bold tracking-tight max-[360px]:text-base max-[360px]:leading-5 text-brand-900 dark:text-brand-100">
                {stepTitle}
              </h2>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {step === "cart" ? (
              <button
                type="button"
                onClick={onClearPlaces}
                disabled={savedPlaces.length === 0}
                aria-label={text.common.clearAll}
                title={text.common.clearAll}
                className="inline-flex size-11 items-center justify-center rounded-full border border-slate-200 bg-white text-base text-slate-500 shadow-sm motion-safe:transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 motion-safe:active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 dark:border-brand-400/20 dark:bg-[#0b211f] dark:text-slate-300 dark:hover:border-rose-400/30 dark:hover:bg-rose-400/10 dark:hover:text-rose-300"
              >
                <LuTrash2 aria-hidden="true" />
              </button>
            ) : canRestartCheckout ? (
              <button
                type="button"
                aria-label={text.cart.restartCheckoutAria}
                onClick={handleRestartCheckout}
                disabled={isSavingRoute}
                className="min-h-11 rounded-full border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 shadow-sm motion-safe:transition hover:bg-brand-100 dark:border-brand-400/30 dark:bg-[#0f3431] dark:text-brand-200 dark:shadow-[0_10px_24px_rgba(0,0,0,0.22)] dark:hover:bg-[#13423e]"
              >
                {text.cart.restartCheckout}
              </button>
            ) : null}
            <RouteCheckoutHelpButton step={step} disabled={isSavingRoute} />
          </div>
        </header>

        {appendRouteTitle ? (
          <div className="shrink-0 border-b border-brand-100 bg-brand-50 px-4 py-2 text-xs font-bold text-brand-700">
            {text.cart.appendRouteBanner(appendRouteTitle)}
          </div>
        ) : contextBanner ? (
          <div className="shrink-0 border-b border-brand-100 bg-brand-50 px-4 py-2 text-xs font-bold text-brand-700">
            {contextBanner}
          </div>
        ) : null}

        {step === "result" && tempo ? (
          <PlaceCartRouteResultStep
            key={getCheckoutPlacesKey(savedPlaces)}
            savedPlaces={savedPlaces}
            candidatePlaces={insertCandidatePlaces}
            initialRoutePlan={initialRoutePlan}
            currentLocation={startLocation}
            onClose={onClose}
            onClearPlaces={onClearPlaces}
            onRequestSearchPlace={onRequestSearchPlace}
          />
        ) : (
          <>
            <div key={step} className="scrollbar-hide mx-auto min-h-0 w-full max-w-xl flex-1 overflow-y-auto overscroll-contain px-4 py-4">
              <div className="route-checkout-step-enter">
                {step === "cart" ? (
                  <PlaceCartItemsStep
                    savedPlaces={savedPlaces}
                    onSelectPlace={onSelectPlace}
                    onRemovePlace={onRemovePlace}
                  />
                ) : null}

                {step === "schedule" ? (
                  <PlaceCartScheduleStep
                    recommendationPlaces={
                      appendRouteTitle || initialRoutePlan
                        ? undefined
                        : savedPlaces
                    }
                  />
                ) : null}

                {step === "start-location" ? (
                  <PlaceCartStartLocationStep savedPlaces={savedPlaces} />
                ) : null}
              </div>
            </div>

            <footer className="app-safe-area-footer mx-auto w-full max-w-xl shrink-0 px-4 py-3">
              <button
                type="button"
                onClick={handleNext}
                disabled={nextDisabled}
                className="min-h-12 w-full rounded-2xl bg-brand-800 px-4 py-3 text-base font-bold text-white active:bg-brand-900 disabled:opacity-40"
              >
                {text.cart.nextStepLabels[step]}
              </button>
            </footer>
          </>
        )}
      </div>

      {isTodayStartConfirmOpen ? (
        <TodayStartScheduleConfirmDialog
          tripDays={tripDays}
          hasPastStartTime={hasPastTodayStartTime}
          onClose={() => setIsTodayStartConfirmOpen(false)}
          onConfirm={handleConfirmTodayStartSchedule}
          onUseCurrentTime={handleUseCurrentTime}
        />
      ) : null}

      {isSavingRoute ? (
        <RouteCheckoutSavingOverlay returnFocusRef={lastFocusedElementRef} />
      ) : null}
    </section>
  );
}

function RouteCheckoutSession({
  initialStep = "cart",
  initialTravelStartDate,
  initialTripDays,
  draftContext = { mode: "new" },
  resumeDraft = false,
  ...contentProps
}: RouteCheckoutModalProps) {
  const session = useRouteCheckoutDraftSession({
    context: draftContext,
    resumeDraft,
    initialStep,
    initialTravelStartDate,
    initialTripDays,
    ...contentProps,
  });
  const userId = useAuthUserStore((state) => state.user?.id ?? null);
  const sessionOwnerId = useRef(session.draft.ownerUserId);
  const { onClose } = contentProps;
  // 로그인 중인 작성 화면은 유지하되 다른 계정으로 바뀐 경우 이전 작성 화면을 닫는다.
  useLayoutEffect(() => {
    if (userId && sessionOwnerId.current && userId !== sessionOwnerId.current) onClose();
    else if (userId) sessionOwnerId.current = userId;
  }, [userId, onClose]);
  const appendRouteTitle = session.draft.context.mode === "append"
    ? session.draft.context.target.routeTitle : null;

  return (
    <RouteCheckoutProvider
      key={session.draft.id}
      draft={session.draft}
      savedPlaces={session.savedPlaces}
    >
      <RouteCheckoutModalContent
        {...contentProps}
        savedPlaces={session.savedPlaces}
        initialStep={session.draft.initialStep}
        initialRoutePlan={session.draft.initialRoutePlan}
        appendRouteTitle={appendRouteTitle}
        onRemovePlace={session.removePlace}
        onClearPlaces={session.clearPlaces}
      />
    </RouteCheckoutProvider>
  );
}

/** 모달을 닫으면 UI만 해제하고 입력·결과는 초안에 남겨 다음 진입에서 복원한다. */
function RouteCheckoutModal(props: RouteCheckoutModalProps) {
  return props.isOpen ? <RouteCheckoutSession {...props} /> : null;
}

export default RouteCheckoutModal;
