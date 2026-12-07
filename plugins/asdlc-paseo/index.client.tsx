import type { PluginClientContext } from "@getpaseo/plugin/client";
import { SdlcTree } from "./client/sdlc-tree";
import { EnsureProfile } from "./client/ensure-profile";

export default function contribute(client: PluginClientContext) {
  const removeView = client.addSidebarView({ id: "sdlc-tree", title: "asdlc: Supervisor → Lead → Peer", Component: SdlcTree });
  const removeSetup = client.addWorkspaceRowBadgeItem({ id: "asdlc-setup", title: "asdlc", icon: () => null, Component: EnsureProfile });
  return () => { removeView(); removeSetup(); };
}
