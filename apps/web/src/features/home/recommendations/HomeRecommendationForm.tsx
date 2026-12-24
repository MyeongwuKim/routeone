import GangwonRegionPicker from "./GangwonRegionPicker";
import { DropdownSelect } from "@/components/inputs";
import ServiceAreaSelect from "@/components/inputs/ServiceAreaSelect";
import { GANGWON_ONLY, type ServiceArea, type ServiceAreaId } from "@/data/serviceAreas";
import { useUiText } from "@/lib/uiText";
import { ALL_HOME_REGIONS, type HomeSelection } from "./homeRecommendations";
import type { HomeRecommendationText } from "./homeRecommendationText";

type Props = {
  selection: HomeSelection;
  area: ServiceArea;
  text: HomeRecommendationText;
  onAreaChange: (areaId: ServiceAreaId) => void;
  onRegionsChange: (regionCodes: string[]) => void;
};

const MENU_HEIGHT_CLASS = "max-h-[min(20rem,40dvh)]";

/** 강원은 지도에서 적용한 범위로, 다른 시·도는 드롭다운 선택 즉시 추천 코스를 조회한다. */
export default function HomeRecommendationForm({ selection, area, text, onAreaChange, onRegionsChange }: Props) {
  const ui = useUiText();
  const { regionCodes } = selection;
  const regions = area.regions.map((region) => ({
    value: region.sigunguCode,
    label: ui.labels.regions[region.label] ?? region.label,
  }));
  const regionOptions = [
    { value: ALL_HOME_REGIONS, label: text.allRegions },
    ...regions,
  ];
  const selectedLabel = regionCodes.length > 1
    ? text.selectedDistrictCount(regionCodes.length)
    : regionOptions.find(({ value }) => value === regionCodes[0])?.label ?? text.allRegions;

  const toggleRegion = (code: string) => {
    if (code === ALL_HOME_REGIONS) onRegionsChange([]);
    else if (regionCodes.includes(code)) onRegionsChange(regionCodes.filter((selected) => selected !== code));
    else onRegionsChange([...regionCodes, code]);
  };

  return (
    <div className="flex min-w-0 items-center gap-2">
      {!GANGWON_ONLY && (
        <ServiceAreaSelect
          value={selection.areaId}
          onChange={onAreaChange}
          buttonClassName="min-h-11"
          menuClassName={MENU_HEIGHT_CLASS}
        />
      )}
      {area.id === "gangwon" ? (
        <GangwonRegionPicker
          areaLabel={ui.labels.regions[area.label] ?? area.label}
          regions={regions}
          regionCodes={regionCodes}
          text={text}
          onApply={onRegionsChange}
        />
      ) : (
        <div className="min-w-0 flex-1">
          <DropdownSelect
            multiple
            ariaLabel={ui.serviceArea.selectRegionAria}
            options={regionOptions}
            value={regionCodes.length ? regionCodes : [ALL_HOME_REGIONS]}
            selectedLabel={selectedLabel}
            onChange={toggleRegion}
            buttonClassName="min-h-11"
            menuClassName={`${MENU_HEIGHT_CLASS} overflow-y-auto overscroll-contain`}
          />
        </div>
      )}
    </div>
  );
}
