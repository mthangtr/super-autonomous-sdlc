import type { PluginServerContext } from "@getpaseo/plugin/server";
import type { PaseoApi } from "@getpaseo/client";
import { ROLE_KEY, ROLE_SKILL, asRole, roleOf } from "./shared/roles.ts";
import { permissionDecision } from "./server/policy.ts";
import { launchMode } from "./server/launch.ts";
import { withSupervisorProfile } from "./shared/profile.ts";
import { addSupervisorProfile, featurePhases } from "./shared/rpc.ts";
import { pendingGates, readState } from "./server/gates.ts";
import { observerAlert, runObserver } from "./server/observer.ts";
import { USAGE_KEY, addTurn, usageOf } from "./shared/usage.ts";

export default function contribute(server: PluginServerContext) {
  const notified = new Set<string>();
  const usageWrites = new Map<string, Promise<void>>();
  let profileChecked = false;

  // The "asdlc Supervisor" profile is in every model picker as soon as the plugin
  // is installed: the app asks for it on load, and the first agent created anywhere
  // checks again in case the app's request never ran.
  async function ensureProfile(paseo: PaseoApi) {
    const { config } = await paseo.config.get();
    const next = withSupervisorProfile(config.agentProfiles ?? []);
    if (next) await paseo.config.patch({ agentProfiles: next });
    profileChecked = true;
    if (next) console.log("[asdlc] added the asdlc Supervisor profile");
    return next !== null;
  }

  // Store the role an agent is created with (`paseo run --env ASDLC_ROLE=...`, or the
  // Supervisor profile) and start it in Auto mode. Any other chat stays ordinary.
  server.addHook("agent.create.before", async ({ request }, { paseo }) => {
    if (!profileChecked) await ensureProfile(paseo).catch((e) => console.log(`[asdlc] could not add the profile: ${e}`));
    const role = roleOf({ metadata: request.metadata, env: request.env, systemPrompt: request.config.systemPrompt });
    if (!role) return;
    return {
      ...request,
      config: { ...request.config, modeId: launchMode(role, request.config.modeId) },
      metadata: { ...request.metadata, [ROLE_KEY]: role },
    };
  });

  // Every launch of an asdlc agent carries its role, its id and the runtime name,
  // and starts by loading its role skill. A role known only from the label (an agent
  // run without --env) is stored in metadata here, because the turn and permission
  // hooks see metadata but not labels. Paseo refuses a metadata change in this hook's
  // result (its type allows one), so it is written through the API without waiting:
  // a permission request in the first second of the agent's life may miss the role.
  server.addHook("agent.open.before", async ({ request }, { paseo }) => {
    const role = roleOf({ metadata: request.metadata, labels: request.labels, env: request.env });
    if (!role) return;
    if (!asRole(request.metadata[ROLE_KEY])) {
      void paseo.agents.ref(request.agentId).setMetadata({ [ROLE_KEY]: role }).catch((e) => console.log(`[asdlc] could not store the role of ${request.agentId}: ${e}`));
    }
    if (request.purpose !== "interactive") return;
    return {
      ...request,
      env: { ...request.env, ASDLC_ROLE: role, ASDLC_AGENT_ID: request.agentId, ASDLC_RUNTIME: "paseo" },
      appendSystemPrompt: [
        ...(request.appendSystemPrompt ?? []),
        `You are the asdlc ${role} (runtime: paseo). Load the ${ROLE_SKILL[role]} skill before anything else.`,
      ],
    };
  });

  server.addHook("agent.permission.before", async ({ agent, request }, { paseo }) => {
    const decision = permissionDecision(roleOf(agent), request);
    if (!decision) return;
    console.log(`[asdlc] ${agent.id} ${request.name}: ${decision.behavior}`);
    await paseo.agents.ref(agent.id).respondToPermission({ requestId: request.id, response: decision });
  });

  // Keep each asdlc agent's token total: Paseo reports only the last turn's usage.
  // The turn's usage is read as soon as the turn ends, before waiting behind an
  // earlier write; every turn counts, failed and canceled ones too; and one agent's
  // writes run one after another so two turns ending together cannot overwrite each
  // other. When the read fails nothing is written rather than a stale total.
  server.addHook("agent.turn.after", async ({ agent }, { paseo }) => {
    if (!roleOf(agent)) return;
    const ref = paseo.agents.ref(agent.id);
    const read = async () => {
      if (!(await ref.refresh())) throw new Error("Paseo returned no snapshot");
    };
    try {
      await read();
    } catch (e) {
      console.log(`[asdlc] usage not recorded for ${agent.id}: ${e}`);
      return;
    }
    const turn = ref.lastUsage;
    const write = (usageWrites.get(agent.id) ?? Promise.resolve()).then(async () => {
      await read();
      const total = addTurn(usageOf(ref.metadata), turn);
      await ref.setMetadata({ [USAGE_KEY]: { ...total } });
      console.log(`[asdlc] ${agent.id} usage: ${total.tokens} tokens over ${total.turns} turns`);
    }).catch((e) => console.log(`[asdlc] usage not recorded for ${agent.id}: ${e}`));
    usageWrites.set(agent.id, write);
    await write;
    if (usageWrites.get(agent.id) === write) usageWrites.delete(agent.id);
  });

  // After a Lead's turn, run the protocol observer and send high findings to its Supervisor.
  server.addHook("agent.turn.after", async ({ agent, outcome }, { paseo }) => {
    if (outcome.kind !== "completed" || roleOf(agent) !== "lead" || !agent.parentAgentId) return;
    const report = await runObserver(agent.cwd);
    const message = report && observerAlert(report);
    if (message) await paseo.agents.ref(agent.parentAgentId).send(message);
  });

  // When the Supervisor's turn leaves a human gate open, tell the human.
  server.addHook("agent.turn.after", async ({ agent, outcome }) => {
    if (outcome.kind !== "completed" || roleOf(agent) !== "supervisor") return;
    for (const gate of pendingGates(await readState(agent.cwd))) {
      if (notified.has(gate.key)) continue;
      notified.add(gate.key);
      await server.notifications.send({ title: gate.title, body: gate.body });
    }
  });

  server.handle(addSupervisorProfile, async (_input, { paseo }) => ({ added: await ensureProfile(paseo) }));

  // The sidebar shows each Supervisor's features and their phase.
  server.handle(featurePhases, async ({ cwd }) => {
    const state = (await readState(cwd)) as { features?: Record<string, { phase?: string }> } | null;
    return { features: Object.entries(state?.features ?? {}).map(([name, f]) => ({ name, phase: f.phase ?? "unknown" })) };
  });

  return () => {};
}
