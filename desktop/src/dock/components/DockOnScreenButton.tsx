import type { ComponentProps } from "react";
import DockSceneRoutingControl from "./DockSceneRoutingControl";
import { isDockOutputRouted } from "../dockSceneRouting";
import { useOutputsOnScreen } from "../useOutputsOnScreen";

type Props = Pick<
  ComponentProps<typeof DockSceneRoutingControl>,
  "module" | "route" | "onRouteChange" | "onSaved" | "onSend" | "title" | "itemLabel"
>;

/**
 * Toolbar icon for operators who chose extra scenes or a display. It is there only while that choice is on
 * and this tab's content is on screen. Without it, content goes to MCE Presentation as usual and no icon shows.
 */
export default function DockOnScreenButton(props: Props) {
  if (!isDockOutputRouted(props.route)) return null;
  return <OnScreenButton {...props} />;
}

function OnScreenButton(props: Props) {
  const onScreenIn = useOutputsOnScreen(props.module, props.route);
  if (onScreenIn.length === 0) return null;
  return <DockSceneRoutingControl {...props} placement="above" iconName="cast" onScreenIn={onScreenIn} />;
}
