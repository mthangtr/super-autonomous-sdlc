import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const addSupervisorProfile = defineRpc({
  name: "asdlc.add-supervisor-profile",
  input: z.object({}),
  output: z.object({ added: z.boolean() }),
});

export const featurePhases = defineRpc({
  name: "asdlc.feature-phases",
  input: z.object({ cwd: z.string() }),
  output: z.object({ features: z.array(z.object({ name: z.string(), phase: z.string() })) }),
});
