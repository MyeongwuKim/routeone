import { useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { getPhotoDragPosition } from "../utils/travelCardPhotoOrder";

type Press = { pointerId: number; startX: number; stride: number; dragging: boolean };

/** 가로 드래그 중에는 화면만 재배치하고 놓을 때 한 번만 카드 생성을 요청한다. */
export function useTravelCardPhotoDrag(count: number, disabled: boolean, move: (id: string, to: number) => void, select: (id: string) => void) {
  const press = useRef<Press | null>(null);
  const [preview, setPreview] = useState<ReturnType<typeof getPhotoDragPosition> | null>(null);
  const suppressClick = useRef(false);

  function cancel(event: PointerEvent<HTMLButtonElement>) {
    if (press.current?.pointerId !== event.pointerId) return;
    press.current = null;
    setPreview(null);
  }

  /** 실제 그리드 간격을 사용해 끌고 있는 사진과 밀려나는 사진의 이동량을 맞춘다. */
  function thumbnailProps(id: string, index: number) {
    const lifted = preview?.from === index;
    let offset = 0;
    if (preview) {
      const { from, to, stride } = preview;
      if (lifted) offset = preview.offset;
      else if (from < index && index <= to) offset = -stride;
      else if (to <= index && index < from) offset = stride;
    }

    return {
      style: { transform: `translateX(${offset}px)`, zIndex: lifted ? 1 : undefined },
      "data-dragging": lifted || undefined,
      "data-shifting": Boolean(preview && !lifted) || undefined,
      onPointerDown(event: PointerEvent<HTMLButtonElement>) {
        if (!event.isPrimary || event.button !== 0 || disabled || press.current) return;
        suppressClick.current = false;
        const row = event.currentTarget.parentElement;
        if (!row || count < 2) return;
        const stride = (row.children[1] as HTMLElement).offsetLeft - (row.children[0] as HTMLElement).offsetLeft;
        if (stride <= 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        press.current = { pointerId: event.pointerId, startX: event.clientX, stride, dragging: false };
      },
      onPointerMove(event: PointerEvent<HTMLButtonElement>) {
        const start = press.current;
        if (!start || start.pointerId !== event.pointerId || disabled) return;
        const distance = event.clientX - start.startX;
        if (!start.dragging && Math.abs(distance) < 7) return;
        start.dragging = true;
        suppressClick.current = true;
        setPreview(getPhotoDragPosition(index, count, start.stride, distance));
      },
      onPointerUp(event: PointerEvent<HTMLButtonElement>) {
        const start = press.current;
        if (!start || start.pointerId !== event.pointerId) return;
        cancel(event);
        if (!start.dragging || disabled) return;
        const { to } = getPhotoDragPosition(index, count, start.stride, event.clientX - start.startX);
        if (index !== to) move(id, to);
      },
      onPointerCancel: cancel,
      onLostPointerCapture: cancel,
      onClick(event: MouseEvent<HTMLButtonElement>) {
        // 드롭 직후 합성 클릭만 무시하고 키보드·보조 기술의 클릭은 허용한다.
        if (!suppressClick.current || event.detail === 0) select(id);
        suppressClick.current = false;
      },
    };
  }

  return thumbnailProps;
}
