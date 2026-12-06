import type { PluginClientContext } from "@getpaseo/plugin/client";
import { SdlcTree } from "./client/sdlc-tree";

export default function contribute(client: PluginClientContext) {
  const remove = client.addSidebarView({ id: "sdlc-tree", title: "asdlc: Supervisor → Lead → Peer", Component: SdlcTree });
  return () => remove();
}
