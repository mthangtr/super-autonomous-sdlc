import type { PluginServerContext } from "@getpaseo/plugin/server";
import type { PaseoApi } from "@getpaseo/client";
import { ROLE_KEY, ROLE_SKILL, asRole, roleOf } from "./shared/roles";
import { permissionDecision } from "./server/policy";
import { launchMode, launchRole } from "./server/launch";
import { withSupervisorProfile } from "./shared/profile";
import { addSupervisorProfile, featurePhases } from "./shared/rpc";
import { pendingGates, readState } from "./server/gates";
import { observerAlert, runObserver } from "./server/observer";
import { USAGE_KEY, addTurn, usageOf } from "./shared/usage";

export default function contribute(server: PluginServerContext) {
  const notified = new Set<string>();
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

  // Persist the role an agent was launched with (`paseo run --env ASDLC_ROLE=...`, or
  // Supervisor for a chat started from the asdlc Supervisor profile), so hooks that
  // only see agent metadata can find it. Any other chat stays an ordinary agent.
  server.addHook("agent.create.before", async ({ request }, { paseo }) => {
    if (!profileChecked) await ensureProfile(paseo).catch((e) => console.log(`[asdlc] could not add the profile: ${e}`));
    const role = asRole(launchRole(request.env, request.config.systemPrompt));
    if (!role) return;
    return {
      ...request,
      config: { ...request.config, modeId: launchMode(role, request.config.modeId) },
      metadata: { ...request.metadata, [ROLE_KEY]: role },
    };
  });

  // Every launch of an asdlc agent carries its role, its id and the runtime name,
  // and starts by loading its role skill.
  // A role known only from a label or env is stored in metadata here, because the
  // turn hooks see an agent's metadata but not its labels.
  server.addHook("agent.open.before", async ({ request }, { paseo }) => {
    const role = asRole(request.metadata[ROLE_KEY]) ?? asRole(request.labels[ROLE_KEY]) ?? asRole(request.env.ASDLC_ROLE);
    if (role && !asRole(request.metadata[ROLE_KEY])) {
      void paseo.agents.ref(request.agentId).setMetadata({ [ROLE_KEY]: role }).catch((e) => console.log(`[asdlc] could not store the role of ${request.agentId}: ${e}`));
    }
    if (!role || request.purpose !== "interactive") return;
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
  server.addHook("agent.turn.after", async ({ agent, outcome }, { paseo }) => {
    if (outcome.kind !== "completed" || !roleOf(agent)) return;
    const ref = paseo.agents.ref(agent.id);
    await ref.refresh().catch((e) => console.log(`[asdlc] usage refresh failed for ${agent.id}: ${e}`));
    const total = addTurn(usageOf(ref.metadata), ref.lastUsage);
    await ref.setMetadata({ [USAGE_KEY]: { ...total } });
    console.log(`[asdlc] ${agent.id} usage: ${total.tokens} tokens over ${total.turns} turns`);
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
