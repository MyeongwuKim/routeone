/** 선택 장소의 대표 이미지와 사용자 방문 사진을 표시하고, 사진 확대·신고·신고 취소 동작을 연결한다. */
import { useState } from "react";
import { LuArrowUpRight, LuClock, LuImageOff } from "react-icons/lu";
import type { UiText } from "@/lib/uiText";
import type { MapSheetPlace } from "@/types/place";
import type { PlaceSheetData } from "../hooks/usePlaceSheetData";
import PhotoReportDialog from "@/features/photo-report/components/PhotoReportDialog";
import ReportablePlacePhotoCard from "@/features/photo-report/components/ReportablePlacePhotoCard";
import { usePlacePhotoReport } from "@/features/photo-report/hooks/usePlacePhotoReport";
import { useAuthSession } from "@/hooks/useAuthSession";
import { ImageStripSkeleton, SkeletonBar } from "./PlaceSheetPrimitives";

type PhotoProps = {
  onOpenImageViewer: (imageUrls: string[], index: number, title: string) => void;
  selectedPlace: MapSheetPlace;
  text: UiText;
};

/** 사진마다 로딩 상태를 분리해 상세 응답이 먼저 도착해도 사진이 표시될 때까지 자리를 유지한다. */
function CoverPhoto({ url, index, count, alt, missing, onOpen }: {
  url: string;
  index: number;
  count: number;
  alt: string;
  missing: string;
  onOpen: () => void;
}) {
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  return (
    <button
      type="button"
      disabled={status === "failed"}
      aria-busy={status === "loading"}
      onClick={onOpen}
      className="relative h-[var(--cover-height)] w-[88%] shrink-0 snap-start overflow-hidden rounded-2xl bg-brand-50 only:w-full sm:w-[75%] dark:bg-slate-800"
    >
      {status === "loading" && <SkeletonBar className="h-full w-full" rounded="rounded-2xl" />}
      {status === "failed" ? (
        <span className="flex items-center justify-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <LuImageOff aria-hidden />{missing}
        </span>
      ) : (
        <img
          src={url}
          alt={alt}
          loading={index === 0 ? "eager" : "lazy"}
          fetchPriority={index === 0 ? "high" : "auto"}
          decoding="async"
          onLoad={() => setStatus("ready")}
          onError={() => setStatus("failed")}
          className={`absolute inset-0 h-full w-full cursor-zoom-in object-cover motion-safe:transition-opacity ${status === "ready" ? "opacity-100" : "opacity-0"}`}
        />
      )}
      {count > 1 && (
        <span aria-hidden className="absolute bottom-3 right-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold tabular-nums text-white">
          {index + 1} / {count}
        </span>
      )}
    </button>
  );
}

function PlaceSheetMediaSection({
  activeImageList,
  isSelectedPlaceDetailReady,
  onOpenGoogleImageSearch,
  onOpenImageViewer,
  placeStaySummaryLabel,
  selectedPlace,
  text,
}: PhotoProps & Pick<PlaceSheetData, "activeImageList" | "isSelectedPlaceDetailReady" | "placeStaySummaryLabel"> & {
  onOpenGoogleImageSearch: () => void;
}) {
  return (
    <>
      <div
        key={selectedPlace.id}
        className="scrollbar-hide mt-3 flex snap-x snap-mandatory gap-2 overflow-x-auto"
      >
        {activeImageList.length ? activeImageList.map((url, index) => (
          <CoverPhoto
            key={url}
            url={url}
            index={index}
            count={activeImageList.length}
            alt={text.placeSheet.placeImageAlt(selectedPlace.title, index + 1)}
            missing={text.placeSheet.imageMissingTitle}
            onOpen={() => onOpenImageViewer(activeImageList, index, selectedPlace.title)}
          />
        )) : !isSelectedPlaceDetailReady ? (
          <ImageStripSkeleton />
        ) : (
          <div className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-50 py-5 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <LuImageOff aria-hidden />{text.placeSheet.imageMissingTitle}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs">
        <span className="py-2 text-slate-500 dark:text-slate-400">{text.placeSheet.dataSourceAttribution}</span>
        {isSelectedPlaceDetailReady && (
          <button type="button" onClick={onOpenGoogleImageSearch}
            className="inline-flex min-h-11 items-center gap-1 font-semibold text-brand-700 dark:text-brand-200">
            {text.placeSheet.viewOnGoogle}<LuArrowUpRight aria-hidden className="text-sm" />
          </button>
        )}
      </div>
      {placeStaySummaryLabel !== text.placeSheet.stayEmpty && (
        <div className="flex flex-wrap items-center gap-x-2 text-[13px] leading-6 text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1 font-semibold text-brand-700 dark:text-brand-200">
            <LuClock aria-hidden />
            {text.placeSheet.userAverageStay}
          </span>
          {placeStaySummaryLabel}
        </div>
      )}
    </>
  );
}

/** 방문자가 올린 사진을 소개 아래에 표시하고 확대와 신고를 연결한다. */
export function VisitorPhotos({
  isPlacePhotosLoading,
  onOpenImageViewer,
  selectedPlace,
  text,
  userPlacePhotos,
  userPlacePhotoViewerUrls,
}: PhotoProps & Pick<PlaceSheetData, "isPlacePhotosLoading" | "userPlacePhotos" | "userPlacePhotoViewerUrls">) {
  const { isAuthenticated } = useAuthSession();
  const [reportPhotoId, setReportPhotoId] = useState<string | null>(null);
  const { cancelReport, isSubmitting, isUpdating, submitReport } = usePlacePhotoReport(
    text.photoReport,
  );

  return (
    <>
      {(isPlacePhotosLoading || userPlacePhotos.length > 0) && (
        <div className="border-t border-brand-100 pt-5 dark:border-brand-400/20">
          <div className="mb-2 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-lg font-bold text-brand-900 dark:text-brand-100">
                {text.placeSheet.userPhotosTitle}
              </p>
            </div>
            {userPlacePhotos.length > 0 ? (
              <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-700 ring-1 ring-brand-100 dark:bg-brand-400/15 dark:text-brand-100 dark:ring-brand-400/25">
                {userPlacePhotos.length}
              </span>
            ) : null}
          </div>
          <div
            className="scrollbar-hide -mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-1"
          >
            {isPlacePhotosLoading && !userPlacePhotos.length ? (
              <SkeletonBar className="h-2 w-28" />
            ) : (
              userPlacePhotos.map((photo, index) => (
                <ReportablePlacePhotoCard
                  key={photo.id}
                  photo={photo}
                  text={text}
                  alt={text.placeSheet.userPhotoAlt(selectedPlace.title, index + 1)}
                  canReport={isAuthenticated}
                  isUpdating={isUpdating}
                  onCancelReport={() => cancelReport(photo.id)}
                  onReport={() => setReportPhotoId(photo.id)}
                  onOpen={() =>
                    onOpenImageViewer(
                      userPlacePhotoViewerUrls,
                      userPlacePhotoViewerUrls.indexOf(photo.imageUrl),
                      text.placeSheet.userPhotoViewerTitle(selectedPlace.title),
                    )
                  }
                />
              ))
            )}
          </div>
        </div>
      )}

      <PhotoReportDialog
        key={reportPhotoId ?? "closed"}
        isOpen={Boolean(reportPhotoId)}
        isSubmitting={isSubmitting}
        onClose={() => setReportPhotoId(null)}
        onSubmit={(reason, details) => {
          if (!reportPhotoId) return;
          submitReport({ photoId: reportPhotoId, reason, details });
          setReportPhotoId(null);
        }}
        text={text.photoReport}
      />
    </>
  );
}

export default PlaceSheetMediaSection;
