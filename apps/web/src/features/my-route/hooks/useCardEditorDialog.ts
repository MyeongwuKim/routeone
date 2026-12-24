import { useEffectEvent, useLayoutEffect, useRef } from "react";
import { lockHistoryNavigation } from "@/lib/historyNavigationGuard";

/** 카드 위에서의 뒤로가기는 목록을 벗어나기 전에 편집기 또는 종료 확인창이 먼저 처리한다. */
export function useCardEditorDialog(requestClose: () => void) {
  const dialog = useRef<HTMLDialogElement>(null);
  const confirm = useRef<HTMLDialogElement>(null);
  const onBack = useEffectEvent(() => {
    if (confirm.current?.open) confirm.current.close();
    else requestClose();
  });

  useLayoutEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    const scrollY = window.scrollY;
    const rootOverflow = document.documentElement.style.overflow;
    const { overflow, position, top, width } = document.body.style;
    document.documentElement.style.overflow = "hidden";
    Object.assign(document.body.style, { overflow: "hidden", position: "fixed", top: `-${scrollY}px`, width: "100%" });
    element?.showModal();

    const unlock = lockHistoryNavigation(() => onBack());
    return () => {
      unlock();
      element?.close();
      document.documentElement.style.overflow = rootOverflow;
      Object.assign(document.body.style, { overflow, position, top, width });
      window.scrollTo(0, scrollY);
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  return { dialog, confirm };
}
