import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const addSupervisorProfile = defineRpc({
  name: "asdlc.add-supervisor-profile",
  input: z.object({}),
  output: z.object({ added: z.boolean() }),
});
