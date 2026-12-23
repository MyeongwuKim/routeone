/**
 * 사용 위치: 내 루트·다녀온 루트·공유 루트 → DAY 일정
 *
 * 선택한 DAY의 출발지, 장소 순서와 방문·인증 상태를 표시하고 편집 권한에 맞는 장소 이동·방문·사진 동작을 연결한다.
 * 상태와 서버 변경은 useDayRoutePopupController에 맡기며, 이 컴포넌트는 헤더·일정 목록·하단 액션·팝업을 포털로 조합한다.
 */
import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { DayRoutePopupProps } from "../models/dayRoutePopupTypes";
import { useDayRoutePopupController, type DayRoutePopupController } from "../hooks/useDayRoutePopupController";
import DayRoutePopupHeader from "./day-route/DayRoutePopupHeader";
import DayRouteScheduleList from "./day-route/DayRouteScheduleList";
import DayRoutePopupFooter from "./day-route/DayRoutePopupFooter";
import DayRoutePopupOverlays from "./day-route/DayRoutePopupOverlays";

type PopupProps = DayRoutePopupProps & {
  renderOverview?: (
    controller: DayRoutePopupController,
    openDay: (day: DayRoutePopupProps["day"]) => void
  ) => ReactNode;
};

function DayRoutePopupContent(props: PopupProps) {
  // 전체 코스에서 일차별 상세로 이동할 때도 기존 지도·장소·방문 사진 동작을 사용한다.
  const [showDay, setShowDay] = useState(false);
  const controller = useDayRoutePopupController(props);

  const openDay = (day: DayRoutePopupProps["day"]) => {
    controller.schedule.handleSelectDay(day);
    setShowDay(true);
  };

  return createPortal(
    <div className="fixed inset-0 z-[2300] bg-paper dark:bg-[#061b19]">
      <div className="mx-auto flex h-full max-w-3xl flex-col">
        {props.renderOverview && (
          <div className={showDay ? "hidden" : "flex min-h-0 flex-1 flex-col"}>
            {props.renderOverview(controller, openDay)}
          </div>
        )}
        {(!props.renderOverview || showDay) && (
          <>
            <DayRoutePopupHeader controller={props.renderOverview
              ? { ...controller.header, onClose: () => setShowDay(false) }
              : controller.header} />
            <DayRouteScheduleList
              controller={controller.schedule}
              openAtCurrentDestination={props.openAtCurrentDestination}
            />
            <DayRoutePopupFooter controller={controller.footer} />
          </>
        )}
      </div>
      <DayRoutePopupOverlays controller={controller.overlays} />
    </div>,
    document.body
  );
}

function DayRoutePopup(props: PopupProps) {
  return (
    <DayRoutePopupContent
      key={`${props.route.id}:${props.day.id}`}
      {...props}
    />
  );
}

export default DayRoutePopup;
