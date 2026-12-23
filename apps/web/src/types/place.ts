
export type MapSheetPlace = {
  id: string;
  contentId: string;
  contentTypeId: string;
  areaCode: string;
  signguCode: string;
  touristTrendName: string;
  topRank: number | null;
  title: string;
  address: string;
  lat: number;
  lng: number;
  contentTypeLabel: string;
  categoryName: string;
  categoryCode1?: string;
  categoryCode2?: string;
  categoryCode3?: string;
  notificationRadiusMeters?: number | null;
  verificationRadiusMeters?: number | null;
  icon: string;
  images: string[];
  operatingHours?: string;
  restDate?: string;
  eventStartDate?: string;
  eventEndDate?: string;
};
