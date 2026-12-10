// Exhaustive explicit-state check of model.mjs: breadth-first search over every
// reachable state, checking each invariant, that no non-final state is stuck
// (deadlock), and that from every reachable state the run can still finish
// (every feature delivered): AG EF done, by reverse reachability.
// Usage: node check.mjs [--mutant <rule>=<value>]...  Exit 0 = all hold.
import { initial, actions, INVARIANTS, done, CURRENT } from "./model.mjs";

export function check(rules = CURRENT) {
  const key = (s) => JSON.stringify(s);
  const start = initial();
  const seen = new Map([[key(start), { state: start, parent: null, via: null }]]);
  const edges = new Map();
  const queue = [start];
  const violations = [];
  const trace = (k) => { const t = []; for (let c = k; c; c = seen.get(c).parent) if (seen.get(c).via) t.unshift(seen.get(c).via); return t; };
  while (queue.length) {
    const s = queue.shift();
    const k = key(s);
    for (const [name, inv] of Object.entries(INVARIANTS)) if (!inv(s, rules) && !violations.some((v) => v.property === name)) violations.push({ property: name, trace: trace(k) });
    const next = actions(s, rules);
    edges.set(k, next.map((a) => key(a.next)));
    if (!next.length && !done(s) && !violations.some((v) => v.property === "Deadlock")) violations.push({ property: "Deadlock", trace: trace(k) });
    for (const a of next) {
      const nk = key(a.next);
      if (!seen.has(nk)) { seen.set(nk, { state: a.next, parent: k, via: a.name }); queue.push(a.next); }
    }
  }
  // AG EF done: walk backwards from every done state.
  const rev = new Map();
  for (const [from, tos] of edges) for (const to of tos) rev.set(to, [...(rev.get(to) ?? []), from]);
  const canFinish = new Set([...seen.keys()].filter((k) => done(seen.get(k).state)));
  const stack = [...canFinish];
  while (stack.length) for (const p of rev.get(stack.pop()) ?? []) if (!canFinish.has(p)) { canFinish.add(p); stack.push(p); }
  const stuck = [...seen.keys()].find((k) => !canFinish.has(k));
  if (stuck) violations.push({ property: "CanAlwaysFinish", trace: trace(stuck) });
  return { states: seen.size, violations };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rules = { ...CURRENT };
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++) if (a[i] === "--mutant") { const [k, v] = a[++i].split("="); rules[k] = v === "true"; }
  const r = check(rules);
  console.log(`${r.states} distinct states explored`);
  for (const v of r.violations) console.log(`VIOLATED ${v.property}: ${v.trace.join(" → ") || "(initial state)"}`);
  if (!r.violations.length) console.log("No error found: NoForeignWedge, DeliveredOnlyIfAccepted, DecisionsFinal, RejectReopens, no deadlock, AG EF done.");
  process.exit(r.violations.length ? 1 : 0);
}
