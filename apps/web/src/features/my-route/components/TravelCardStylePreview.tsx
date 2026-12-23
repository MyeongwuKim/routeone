import type { TravelCardDraft, TravelCardStyle } from "../models/travelCard";
import { resolveRoutePosterPhotoSource } from "../routeCompletionPoster";
import { getTravelCardPhotoFrames } from "../utils/travelCardPhotoLayout";

type Props = { draft: TravelCardDraft; style: TravelCardStyle; color: string };

/** 사진 틀이 같은 스타일도 작은 화면에서 구분할 수 있도록 장식과 제목 위치를 축약한다. */
const ornaments = {
  magazine: <path d="M6 76h69v8H6zM6 88h43v3H6z" fill="#174c40" />,
  film: <path d="M4 6v62M76 6v62" stroke="#fbe1aa" strokeWidth="4" strokeDasharray="3 4" />,
  polaroid: <path d="M20 78h40v4H20zM28 86h24v2H28z" fill="#776959" />,
  postcard: <path d="M5 5h34v4H5zM64 3h11v8H64zM52 76v18h2V76z" fill="#ac503b" />,
  journal: <path d="M10 4v7m12-7v7m12-7v7m12-7v7m12-7v7m12-7v7" stroke="#916237" strokeWidth="4" strokeLinecap="round" />,
  blocks: <><path fill="#ee6554" d="M6 3h24v8H6z" /><path fill="#f6bd39" d="M32 3h18v8H32z" /><path fill="#328779" d="M52 3h22v8H52z" /></>,
  pixel: <path fill="#78e6be" d="M6 3h5v4h5V3h5v6h-5v3h-5V9H6zM52 4h6v6h-6zM60 4h6v6h-6zM68 4h6v6h-6z" />,
  fantasy: <path fill="#8555a5" d="M40 0l3 6 9 1-9 2-3 6-3-6-9-2 9-1zM6 6h18v2H6zM56 6h18v2H56z" />,
};

/** 현재 페이지의 사진과 방문 정보 옵션을 PNG와 같은 프레임에 배치한다. */
export default function TravelCardStylePreview({ draft, style, color }: Props) {
  const { photos, dayIndex } = draft;
  const places = draft.showPlaces ?? (dayIndex !== undefined);
  const route = draft.showRoute ?? (dayIndex !== undefined);
  const frames = getTravelCardPhotoFrames(photos.length, style, places, route);
  const dark = style === "film" || style === "pixel";
  const background = {
    film: "#1e2926", pixel: "#29344d", fantasy: "#eee3f6", journal: "#f3e9d5",
    blocks: "#fff1bd", polaroid: "#fff", magazine: color, postcard: color,
  }[style];

  return (
    <span className="relative block aspect-[4/5] w-[66%] max-w-14 overflow-hidden rounded-sm shadow-sm"
      style={{ background }}>
      {draft.background === "custom" && draft.customBackgroundDataUrl && (
        <img alt="" className="absolute inset-0 size-full object-cover opacity-30" src={draft.customBackgroundDataUrl} />
      )}
      {frames.map((frame, index) => {
        const photo = photos[index];
        return (
          <img key={photo.id} alt="" className="absolute bg-brand-200 object-cover"
            src={resolveRoutePosterPhotoSource(photo.url)}
            style={{
              left: frame.x / 10.8 + "%", top: frame.y / 13.5 + "%",
              width: frame.width / 10.8 + "%", height: frame.height / 13.5 + "%",
              objectPosition: `${photo.focal.x * 100}% ${photo.focal.y * 100}%`,
            }} />
        );
      })}
      <svg viewBox="0 0 80 100" className="absolute inset-0 size-full" fill={dark ? "#f7eeda" : "#355949"}>
        {ornaments[style]}
        {style !== "magazine" && style !== "polaroid" && <path d="M7 77h40v5H7zM7 86h27v3H7z" />}
        <g transform={photos.length ? undefined : "translate(0 -22)"}>
          {places && <path d="M8 47h23v3H8zM8 55h29v3H8zM8 63h20v3H8z" />}
          {route && <g transform={places ? undefined : "translate(-18 0)"}>
            <path d="M45 65l7-13 9 7 9-12" stroke={dark ? "#ffc870" : "#c75a39"} strokeWidth="3" fill="none" />
            <circle cx="45" cy="65" r="3" /><circle cx="70" cy="47" r="3" />
          </g>}
        </g>
      </svg>
    </span>
  );
}
