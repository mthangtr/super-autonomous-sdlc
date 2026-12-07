// Renders nothing. Mounted on the sidebar's workspace rows, which the app shows on
// load, so the "asdlc Supervisor" profile is added without the human doing anything.
import { useRpc } from "@getpaseo/plugin/client";
import { useEffect } from "react";
import { addSupervisorProfile } from "../shared/rpc";

let requested = false;

export function EnsureProfile() {
  const add = useRpc(addSupervisorProfile);
  useEffect(() => {
    if (requested) return;
    requested = true;
    add({}).catch(() => { requested = false; });
  }, [add]);
  return null;
}
