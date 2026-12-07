// Sidebar view: one card per Supervisor with its features' phases, and the
// Supervisor → Lead → Peer tree under it. Rows show what each agent is doing and
// flag what waits on the human. Only the Supervisor is for chatting (SPEC.md §4).
import {
  type AgentRef,
  type PluginSidebarViewProps,
  useAgent,
  useAgents,
  useRpc,
} from "@getpaseo/plugin/client";
import { Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { ROLE_KEY, asRole } from "../shared/roles";
import { featurePhases } from "../shared/rpc";
import { ROLE_ICON, type Tone, agentState, phaseBadge } from "../shared/view-model";

type Props = PluginSidebarViewProps;
type Colors = Props["theme"]["colors"];

function toneColor(c: Colors, tone: Tone): string {
  return { muted: c.foregroundMuted, info: c.accent, success: c.statusSuccess, warning: c.statusWarning, danger: c.statusDanger }[tone];
}

function Badge({ tone, label, colors }: { tone: Tone; label: string; colors: Colors }) {
  const color = toneColor(colors, tone);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999, borderWidth: 1, borderColor: color }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
      <Text style={{ color, fontSize: 11 }} numberOfLines={1}>{label}</Text>
    </View>
  );
}

function AgentRow({ reference, depth, ...props }: Props & { reference: AgentRef; depth: number }) {
  const agent = useAgent(reference, (a) => ({
    title: a.title,
    role: asRole(a.metadata?.[ROLE_KEY]),
    model: a.model,
    background: a.backgroundWork.count,
    state: agentState(a),
  }));
  const children = useAgents({ where: (a) => a.parentAgent?.key === reference.key, orderBy: ["createdAt", "asc"] });
  const [hover, setHover] = useState(false);
  if (!agent) return null;
  const { theme, navigation, active } = props;
  const c = theme.colors;
  const selected = active.agent?.key === reference.key;
  const role = agent.role ?? "agent";
  const title = (agent.title ?? role).replace(/^(lead|peer|reviewer|uat-verifier):\s*/i, "");
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${role} ${title}, ${agent.state.label}`}
        onPress={() => navigation.openAgent(reference)}
        onHoverIn={() => setHover(true)}
        onHoverOut={() => setHover(false)}
        style={{
          flexDirection: "row", alignItems: "center", gap: 8,
          marginLeft: 8 + depth * 16, marginRight: 8, marginVertical: 1,
          paddingVertical: 6, paddingHorizontal: 8, borderRadius: 6,
          backgroundColor: selected ? c.surface2 : hover ? c.surface1 : "transparent",
          borderLeftWidth: depth > 0 ? 1 : 0, borderLeftColor: c.border,
        }}
      >
        <Icon name={ROLE_ICON[role] ?? "Bot"} size={14} color={role === "supervisor" ? c.foreground : c.foregroundMuted} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: c.foreground, fontSize: 13 }} numberOfLines={1}>{title}</Text>
          <Text style={{ color: c.foregroundMuted, fontSize: 11 }} numberOfLines={1}>
            {role}{agent.model ? ` · ${agent.model.replace(/^claude-/, "")}` : ""}{agent.background ? ` · ${agent.background} bg` : ""}
          </Text>
        </View>
        <Badge tone={agent.state.tone} label={agent.state.label} colors={c} />
      </Pressable>
      {children.map((child) => (
        <AgentRow key={child.key} reference={child} depth={depth + 1} {...props} />
      ))}
    </View>
  );
}

function SupervisorCard({ reference, ...props }: Props & { reference: AgentRef }) {
  const cwd = useAgent(reference, (a) => a.cwd);
  const loadPhases = useRpc(featurePhases);
  const [features, setFeatures] = useState<Array<{ name: string; phase: string }>>([]);
  useEffect(() => {
    if (!cwd) return;
    let live = true;
    const tick = () => loadPhases({ cwd }).then((r) => live && setFeatures(r.features)).catch(() => {});
    tick();
    const timer = setInterval(tick, 5000);
    return () => { live = false; clearInterval(timer); };
  }, [cwd, loadPhases]);
  const c = props.theme.colors;
  const project = cwd?.split("/").filter(Boolean).pop() ?? "";
  return (
    <View style={{ marginHorizontal: 8, marginTop: 8, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface1 }}>
      <Text style={{ color: c.foregroundMuted, fontSize: 11, paddingHorizontal: 12, paddingBottom: 4 }} numberOfLines={1}>{project}</Text>
      {features.length ? (
        <View style={{ paddingHorizontal: 12, paddingBottom: 6, gap: 4 }}>
          {features.map((f) => (
            <View key={f.name} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <Text style={{ color: c.foreground, fontSize: 12, flexShrink: 1 }} numberOfLines={1}>{f.name}</Text>
              <Badge {...phaseBadge(f.phase)} colors={c} />
            </View>
          ))}
        </View>
      ) : null}
      <AgentRow reference={reference} depth={0} {...props} />
    </View>
  );
}

export function SdlcTree(props: Props) {
  const supervisors = useAgents({
    where: (a) => asRole(a.metadata?.[ROLE_KEY]) === "supervisor",
    orderBy: ["lastActivityAt", "desc"],
  });
  const c = props.theme.colors;
  return (
    <ScrollView style={{ backgroundColor: c.surface0 }} contentContainerStyle={{ paddingBottom: 12 }}>
      <Text style={{ color: c.foregroundMuted, fontSize: 11, letterSpacing: 0.5, paddingHorizontal: 16, paddingTop: 12 }}>ASDLC</Text>
      {supervisors.length === 0 ? (
        <View style={{ margin: 8, padding: 12, borderRadius: 8, borderWidth: 1, borderColor: c.border, gap: 6 }}>
          <Text style={{ color: c.foreground, fontSize: 13 }}>No Supervisor yet</Text>
          <Text style={{ color: c.foregroundMuted, fontSize: 12 }}>
            Open a new chat in a project that ran `asdlc init`, pick the "asdlc Supervisor" profile in the model picker, and describe what you want built.
          </Text>
        </View>
      ) : (
        supervisors.map((s) => <SupervisorCard key={s.key} reference={s} {...props} />)
      )}
    </ScrollView>
  );
}
