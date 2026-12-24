import { LuCheck } from "react-icons/lu";

/** 사진과 스타일 견본의 선택 여부는 버튼의 aria-pressed와 같은 값으로 표시한다. */
export default function CardSelectionCheck() {
  return (
    <span aria-hidden="true" data-card-check
      className="pointer-events-none absolute right-1 top-1 grid size-[18px] place-items-center rounded-full bg-brand-800 text-white shadow-sm dark:bg-brand-100 dark:text-brand-900">
      <LuCheck size={13} strokeWidth={3} />
    </span>
  );
}
