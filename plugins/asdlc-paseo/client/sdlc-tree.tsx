// Sidebar view: the Supervisor → Lead → Peer tree. Only the Supervisor row opens
// a chat; the others open read-only so the human talks to one agent (SPEC.md §4).
import {
  type AgentRef,
  type PluginSidebarViewProps,
  useAgent,
  useAgents,
} from "@getpaseo/plugin/client";
import { Pressable, ScrollView, Text, View } from "react-native";
import { ROLE_KEY, asRole } from "../shared/roles";

type Props = PluginSidebarViewProps;

function AgentRow({ reference, depth, ...props }: Props & { reference: AgentRef; depth: number }) {
  const agent = useAgent(reference, (a) => ({
    title: a.title,
    status: a.status,
    role: asRole(a.metadata?.[ROLE_KEY]),
  }));
  const children = useAgents({ where: (a) => a.parentAgent?.key === reference.key });
  if (!agent) return null;
  const { theme, navigation } = props;
  const label = agent.role ?? "agent";
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label} ${agent.title ?? ""}, ${agent.status}`}
        onPress={() => navigation.openAgent(reference)}
        style={{ paddingVertical: 6, paddingLeft: 12 + depth * 14, paddingRight: 12 }}
      >
        <Text style={{ color: theme.colors.foreground }} numberOfLines={1}>
          {agent.role === "supervisor" ? "● " : "○ "}
          {agent.title ?? label}
        </Text>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>
          {label} · {agent.status}
          {agent.role && agent.role !== "supervisor" ? " · view only" : ""}
        </Text>
      </Pressable>
      {children.map((child) => (
        <AgentRow key={child.key} reference={child} depth={depth + 1} {...props} />
      ))}
    </View>
  );
}

export function SdlcTree(props: Props) {
  const supervisors = useAgents({
    where: (a) => asRole(a.metadata?.[ROLE_KEY]) === "supervisor",
    orderBy: ["lastActivityAt", "desc"],
  });
  const { theme } = props;
  return (
    <ScrollView style={{ backgroundColor: theme.colors.surface0 }}>
      {supervisors.length === 0 ? (
        <Text style={{ color: theme.colors.foregroundMuted, padding: 12 }}>
          No asdlc Supervisor yet. In a terminal inside your project folder, run: paseo run --provider claude --title "Supervisor" --label asdlc.role=supervisor --env ASDLC_ROLE=supervisor "&lt;your request&gt;". It appears here; open it and talk only to it.
        </Text>
      ) : (
        supervisors.map((s) => <AgentRow key={s.key} reference={s} depth={0} {...props} />)
      )}
    </ScrollView>
  );
}
