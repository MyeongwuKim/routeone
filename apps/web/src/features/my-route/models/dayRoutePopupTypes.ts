/**
 * 하루 경로 팝업이 표시할 경로와 닫기·수정 동작을 부모 화면에서 전달받는 Props를 정의한다.
 */
import type { ReactNode } from "react";
import type { PlannedRouteDay } from "@/features/route-checkout/models/routePlanTypes";
import type { MapSheetPlace } from "@/types/place";
import type { MyRoute, MyRouteDay } from "../types";

export type DayRoutePopupProps = {

  route: MyRoute;

  day: MyRouteDay;

  focusedStopId?: string | null;
  /** 진행 중인 오늘 카드에서 열 때 현재 목적지로 한 번 이동한다. */
  openAtCurrentDestination?: boolean;

  onClose: () => void;

  isReadOnly?: boolean;

  allowVisitCompletion?: boolean;

  visitCompletionMode?: "live" | "retrospective";

  headerLabel?: string;

  headerBadge?: string;

  headerIdentity?: ReactNode;
  /** 기본 경로명 대신 DAY 팝업 헤더에 표시할 제목 */
  headerTitle?: string;

  headerMeta?: ReactNode;

  enableStartPreview?: boolean;

  enableVerificationPhotoPreview?: boolean;

  onRequestPlaceRouteFilter?: (place: MapSheetPlace) => void;

  onRequestCheckout?: (routePlan: PlannedRouteDay[]) => void;

  onRequestStartRoute?: (route: MyRoute) => void;

  isRouteStartPending?: boolean;

  readOnlyFooterAction?: {
    label: string;
    ariaLabel?: string;
    icon?: ReactNode;
    isActive?: boolean;
    disabled?: boolean;
    onClick: () => void;
  };

  /** 현재 선택한 일차에 만들 수 있는 카드가 없으면 버튼을 표시하지 않는다. */
  getReadOnlyPosterAction?: (dayIndex: number) => {
    label: string;
    ariaLabel?: string;
    disabled?: boolean;
    onClick: () => void;
  } | undefined;
};
