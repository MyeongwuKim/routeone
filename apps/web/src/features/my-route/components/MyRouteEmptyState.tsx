import { Link } from "react-router-dom";
import { LuRoute } from "react-icons/lu";
import EmptyState from "@/components/feedback/EmptyState";
import { useUiText } from "@/lib/uiText";

export default function MyRouteEmptyState() {
  const text = useUiText();
  return (
    <EmptyState
      icon={LuRoute}
      title={text.myRoute.emptyTitle}
      description={text.myRoute.emptyDescription}
      action={<Link to="/home/map">{text.myRoute.createFromMap}</Link>}
    />
  );
}
