// Sidebar view. "Needs you" on top gathers every action waiting on the human (the
// G1/G2 gates and agents blocked on an approval or an error). Below it, one group per
// Supervisor: its features with their phase, then the Supervisor → Lead → Peer tree.
// The human talks only to the Supervisor (SPEC.md §4), so other rows read as "view".
import {
  type AgentRef,
  type PluginSidebarViewProps,
  useAgent,
  useAgents,
  usePaseo,
  useRpc,
} from "@getpaseo/plugin/client";
import { Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { roleOf } from "../shared/roles";
import { featurePhases } from "../shared/rpc";
import { ROLE_ICON, type Tone, agentState, gateAction, phaseBadge } from "../shared/view-model";
import { type LiveContext, displayTokens, stopLive, elapsed, formatDuration, formatTokens, modelName, usageOf } from "../shared/usage";

type Props = PluginSidebarViewProps;
type Colors = Props["theme"]["colors"];
type Feature = { name: string; phase: string };
type Phases = { status: "loading" | "ok" | "error"; features: Feature[] };
type Gate = { key: string; supervisor: AgentRef; feature: string; action: string };

const INDENT = 12;

function toneColor(c: Colors, tone: Tone): string {
  const map: Record<Tone, string> = { muted: c.foregroundMuted, running: c.foreground, success: c.statusSuccess, warning: c.statusWarning, danger: c.statusDanger };
  return map[tone];
}

function stateOf(a: { status: "initializing" | "idle" | "running" | "error" | "closed"; requiresAttention: boolean; attentionReason: "finished" | "error" | "permission" | null; backgroundWork: { count: number } }) {
  return agentState({ status: a.status, requiresAttention: a.requiresAttention, attentionReason: a.attentionReason, backgroundCount: a.backgroundWork.count });
}

// Re-renders every 15s so running clocks move.
function useNow(): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

// The context a running turn is using, which Paseo updates live only while a turn
// runs, tagged with the turns counted so far and the time it was read. displayTokens
// decides how long the last reading is shown after the turn ends.
function useLiveContext(reference: AgentRef, running: boolean, turns: number): LiveContext | null {
  const paseo = usePaseo();
  const [live, setLive] = useState<LiveContext | null>(null);
  const turnsRef = useRef(turns);
  turnsRef.current = turns;
  useEffect(() => {
    if (!running) {
      setLive((last) => stopLive(last, Date.now()));
      return;
    }
    const handle = paseo.agents.ref(reference);
    const take = (context: number | undefined) => {
      if (context !== undefined) setLive({ context, baseTurns: turnsRef.current, at: Date.now() });
    };
    const stop = handle.subscribe((update) => {
      if (update.kind === "upsert") take(update.agent.lastUsage?.contextWindowUsedTokens);
    });
    handle.refresh().then(() => take(handle.lastUsage?.contextWindowUsedTokens ?? undefined), () => {});
    return stop;
  }, [paseo, reference.key, running]);
  return live;
}

function StatusDot({ tone, colors }: { tone: Tone; colors: Colors }) {
  const color = toneColor(colors, tone);
  const hollow = tone === "muted";
  return <View style={{ width: 7, height: 7, borderRadius: 4, borderWidth: hollow ? 1 : 0, borderColor: color, backgroundColor: hollow ? "transparent" : color }} />;
}

function ActionBadge({ tone, label, colors }: { tone: Tone; label: string; colors: Colors }) {
  return (
    <View style={{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: 4, backgroundColor: toneColor(colors, tone) }}>
      <Text style={{ color: colors.surface0, fontSize: 11, fontWeight: "600" }} numberOfLines={1}>{label}</Text>
    </View>
  );
}

function usePhases(cwd: string | null): Phases & { retry(): void } {
  const load = useRpc(featurePhases);
  const [phases, setPhases] = useState<Phases>({ status: "loading", features: [] });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!cwd) return;
    let live = true;
    const tick = () =>
      load({ cwd })
        .then((r) => { if (live) setPhases({ status: "ok", features: r.features }); })
        .catch(() => { if (live) setPhases((p) => ({ status: "error", features: p.features })); });
    tick();
    const timer = setInterval(tick, 5000);
    return () => { live = false; clearInterval(timer); };
  }, [cwd, load, attempt]);
  return { ...phases, retry: () => setAttempt((n) => n + 1) };
}

function Row({ onPress, label, hint, selected, depth, colors, children }: {
  onPress(): void; label: string; hint?: string; selected?: boolean; depth: number; colors: Colors; children: ReactNode;
}) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      style={{
        flexDirection: "row", alignItems: "center", gap: 8,
        marginLeft: 8 + depth * INDENT, marginRight: 8, paddingVertical: 5, paddingHorizontal: 8, borderRadius: 6,
        backgroundColor: selected ? colors.surface2 : hover ? colors.surface1 : "transparent",
        borderWidth: 1, borderColor: focus ? colors.accent : "transparent",
      }}
    >
      {children}
    </Pressable>
  );
}

function AgentRow({ reference, depth, ...props }: Props & { reference: AgentRef; depth: number }) {
  const agent = useAgent(reference, (a) => ({
    title: a.title, role: roleOf(a), model: a.model, state: stateOf(a), usage: usageOf(a.metadata),
    clock: { status: a.status, createdAt: a.createdAt, lastActivityAt: a.lastActivityAt, backgroundCount: a.backgroundWork.count },
  }));
  const now = useNow();
  const live = useLiveContext(reference, agent?.clock.status === "running", agent?.usage?.turns ?? 0);
  const children = useAgents({ where: (a) => a.parentAgent?.key === reference.key, orderBy: ["createdAt", "asc"] });
  if (!agent) return null;
  const { theme, navigation, active } = props;
  const c = theme.colors;
  const primary = agent.role === "supervisor";
  const role = agent.role ?? "agent";
  const title = (agent.title ?? role).replace(/^(lead|peer|reviewer|uat-verifier):\s*/i, "");
  const tokens = displayTokens(agent.usage, live, agent.clock.status === "running", now);
  const meta = [role, modelName(agent.model), primary ? null : "view"].filter(Boolean).join(" · ");
  return (
    <View>
      <Row
        onPress={() => navigation.openAgent(reference)}
        label={`${role} ${title}, ${agent.state.label}`}
        hint={primary ? "Opens the Supervisor chat" : "Opens this agent to watch it; talk to the Supervisor instead"}
        selected={active.agent?.key === reference.key}
        depth={depth}
        colors={c}
      >
        <StatusDot tone={agent.state.tone} colors={c} />
        <Icon name={ROLE_ICON[role] ?? "Bot"} size={14} color={primary ? c.foreground : c.foregroundMuted} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: primary ? c.foreground : c.foregroundMuted, fontSize: 13, fontWeight: primary ? "600" : "400" }} numberOfLines={1}>{title}</Text>
          <Text style={{ color: c.foregroundMuted, fontSize: 11 }} numberOfLines={1}>{meta}</Text>
        </View>
        {agent.state.actionable ? (
          <ActionBadge tone={agent.state.tone} label={agent.state.label} colors={c} />
        ) : (
          <View style={{ alignItems: "flex-end" }}>
            <Text style={{ color: c.foregroundMuted, fontSize: 11, fontVariant: ["tabular-nums"] }}>{formatDuration(elapsed(agent.clock, now))}</Text>
            {tokens ? <Text style={{ color: c.foregroundMuted, fontSize: 11, fontVariant: ["tabular-nums"] }}>{formatTokens(tokens.tokens, tokens.estimate)}</Text> : null}
          </View>
        )}
      </Row>
      {children.length ? (
        <View>
          <View style={{ position: "absolute", left: 8 + depth * INDENT + 11, top: 0, bottom: 6, width: 1, backgroundColor: c.border }} />
          {children.map((child) => (
            <AgentRow key={child.key} reference={child} depth={depth + 1} {...props} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function SupervisorGroup({ reference, onPhases, ...props }: Props & { reference: AgentRef; onPhases(key: string, features: Feature[]): void }) {
  const cwd = useAgent(reference, (a) => a.cwd);
  const phases = usePhases(cwd ?? null);
  useEffect(() => { onPhases(reference.key, phases.features); }, [reference.key, phases.features, onPhases]);
  const c = props.theme.colors;
  const project = cwd?.split("/").filter(Boolean).pop();
  const open = () => props.navigation.openAgent(reference);
  return (
    <View style={{ marginTop: 10 }}>
      {project ? <Text style={{ color: c.foreground, fontSize: 13, fontWeight: "600", paddingHorizontal: 16, paddingBottom: 2 }} numberOfLines={1}>{project}</Text> : null}
      {phases.status === "loading" && !phases.features.length ? (
        <Text style={{ color: c.foregroundMuted, fontSize: 11, paddingHorizontal: 16 }}>Reading features…</Text>
      ) : null}
      {phases.status === "error" ? (
        <Pressable accessibilityRole="button" onPress={phases.retry} style={{ paddingHorizontal: 16, paddingVertical: 2 }}>
          <Text style={{ color: c.statusDanger, fontSize: 11 }}>Couldn't read features · retry</Text>
        </Pressable>
      ) : null}
      {phases.features.map((f) => {
        const badge = phaseBadge(f.phase);
        return (
          <Row key={f.name} onPress={open} label={`Feature ${f.name}, ${badge.label}`} hint="Opens the Supervisor" depth={0} colors={c}>
            <StatusDot tone={badge.tone} colors={c} />
            <Text style={{ color: c.foreground, fontSize: 13, flex: 1 }} numberOfLines={1}>{f.name}</Text>
            <Text style={{ color: badge.tone === "muted" ? c.foregroundMuted : toneColor(c, badge.tone), fontSize: 11 }} numberOfLines={1}>{badge.label}</Text>
          </Row>
        );
      })}
      <AgentRow reference={reference} depth={0} {...props} />
    </View>
  );
}

function BlockedRow({ reference, ...props }: Props & { reference: AgentRef }) {
  const agent = useAgent(reference, (a) => ({ title: a.title, state: stateOf(a) }));
  if (!agent) return null;
  const c = props.theme.colors;
  const what = agent.state.tone === "danger" ? "Error" : "Approve";
  return (
    <Row onPress={() => props.navigation.openAgent(reference)} label={`${what}: ${agent.title ?? "agent"}`} hint="Opens the agent that is waiting" depth={0} colors={c}>
      <StatusDot tone={agent.state.tone} colors={c} />
      <Text style={{ color: c.foreground, fontSize: 13, flex: 1 }} numberOfLines={1}>{what}: {agent.title ?? "agent"}</Text>
    </Row>
  );
}

function NeedsYou({ gates, ...props }: Props & { gates: Gate[] }) {
  const blocked = useAgents({ where: (a) => roleOf(a) !== null && stateOf(a).actionable, orderBy: ["lastActivityAt", "desc"] });
  const c = props.theme.colors;
  if (!gates.length && !blocked.length) return null;
  return (
    <View style={{ marginBottom: 4 }}>
      <Text style={{ color: c.statusWarning, fontSize: 11, fontWeight: "600", paddingHorizontal: 16, paddingBottom: 2 }}>Needs you · {gates.length + blocked.length}</Text>
      {gates.map((g) => (
        <Row key={g.key} onPress={() => props.navigation.openAgent(g.supervisor)} label={`${g.action}: ${g.feature}`} hint="Opens the Supervisor chat" depth={0} colors={c}>
          <StatusDot tone="warning" colors={c} />
          <Text style={{ color: c.foreground, fontSize: 13, flex: 1 }} numberOfLines={1}>{g.action}: {g.feature}</Text>
        </Row>
      ))}
      {blocked.map((ref) => <BlockedRow key={ref.key} reference={ref} {...props} />)}
    </View>
  );
}

export function SdlcTree(props: Props) {
  const supervisors = useAgents({ where: (a) => roleOf(a) === "supervisor", orderBy: ["createdAt", "desc"] });
  const [phasesBySupervisor, setPhasesBySupervisor] = useState<Record<string, Feature[]>>({});
  const onPhases = useCallback((key: string, features: Feature[]) => {
    setPhasesBySupervisor((prev) => (prev[key] === features ? prev : { ...prev, [key]: features }));
  }, []);
  const gates: Gate[] = supervisors.flatMap((s) =>
    (phasesBySupervisor[s.key] ?? []).flatMap((f) => {
      const action = gateAction(f.phase);
      return action ? [{ key: `${s.key}:${f.name}`, supervisor: s, feature: f.name, action }] : [];
    }),
  );
  const c = props.theme.colors;
  return (
    <ScrollView style={{ backgroundColor: c.surface0 }} contentContainerStyle={{ paddingTop: 8, paddingBottom: 12 }}>
      <NeedsYou gates={gates} {...props} />
      {supervisors.length === 0 ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 8, gap: 4 }}>
          <Text style={{ color: c.foreground, fontSize: 13, fontWeight: "600" }}>No Supervisor yet</Text>
          <Text style={{ color: c.foregroundMuted, fontSize: 12 }}>
            In a project that ran asdlc init, open a new chat, pick the "asdlc Supervisor" profile in the model picker, and describe what you want built.
          </Text>
        </View>
      ) : (
        supervisors.map((s) => <SupervisorGroup key={s.key} reference={s} onPhases={onPhases} {...props} />)
      )}
    </ScrollView>
  );
}
