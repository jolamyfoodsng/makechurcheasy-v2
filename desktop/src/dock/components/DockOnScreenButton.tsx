import type { ComponentProps } from "react";
import DockSceneRoutingControl from "./DockSceneRoutingControl";
import { useOutputsOnScreen } from "../useOutputsOnScreen";

type Props = Pick<
  ComponentProps<typeof DockSceneRoutingControl>,
  "module" | "route" | "onRouteChange" | "onSaved" | "onSend" | "title" | "itemLabel"
>;

/** Toolbar icon that is there only while this tab's content is on screen. It opens Output. */
export default function DockOnScreenButton(props: Props) {
  const onScreenIn = useOutputsOnScreen(props.module, props.route);
  if (onScreenIn.length === 0) return null;
  return <DockSceneRoutingControl {...props} placement="above" iconName="cast" onScreenIn={onScreenIn} />;
}
