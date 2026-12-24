import { useLocation, useNavigate } from "react-router-dom";
import { useUiText } from "@/lib/uiText";

/** 기록 화면을 불러오는 동안에도 같은 탭으로 복귀한다. 직접 연 주소에는 앱 내 이전 화면이 없을 수 있다. */
export function useHistoryBack() {
  const location = useLocation();
  const navigate = useNavigate();
  const text = useUiText();
  const fromMyRoute = new URLSearchParams(location.search).get("from") === "my-route";
  const backLabel = fromMyRoute ? text.common.backToMyRoute : text.common.backToMyInfo;

  function handleBack() {
    if (fromMyRoute && location.state?.fromMyRoute) {
      navigate(-1);
    } else if (fromMyRoute) {
      navigate("/my-route", { replace: true });
    } else {
      navigate("/me");
    }
  }

  return { fromMyRoute, backLabel, handleBack };
}
