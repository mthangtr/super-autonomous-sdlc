---------------------------- MODULE Pipeline ----------------------------
\* The asdlc pipeline, the same transitions as model.mjs (checked by check.mjs).
\* f1 is built by one epic with briefs b1, b2; f2 is another feature whose work
\* lands while f1 waits. Run: ./run.sh (needs TLA2TOOLS=<path to tla2tools.jar>).
EXTENDS Naturals

CONSTANTS MaxAttempts, GateAllRoles, RejectReopens, DeliverNeedsAccept, DecisionsFinal, LeadWaitsOnEscalation

Briefs == {"b1", "b2"}
Features == {"f1", "f2"}

VARIABLES phase, fresh, acc, brief, attempts, esc, overwritten, deliveredWith
vars == <<phase, fresh, acc, brief, attempts, esc, overwritten, deliveredWith>>

Init ==
  /\ phase = [f \in Features |-> IF f = "f1" THEN "grill" ELSE "build"]
  /\ fresh = [f \in Features |-> FALSE]
  /\ acc = [f \in Features |-> "none"]
  /\ brief = [b \in Briefs |-> "absent"]
  /\ attempts = [b \in Briefs |-> 1]
  /\ esc = "none"
  /\ overwritten = FALSE
  /\ deliveredWith = "none"

\* A product commit makes every feature's UAT evidence and G2 acceptance stale.
Commit == /\ fresh' = [f \in Features |-> FALSE] /\ acc' = [f \in Features |-> "none"]

LeadBlocked ==
  \/ \E b \in Briefs : brief[b] = "open"
  \/ (((\E b \in Briefs : brief[b] = "submitted") \/ (\A b \in Briefs : brief[b] = "absent"))
      /\ ~(LeadWaitsOnEscalation /\ esc = "open"))

StaleG2 == \E f \in Features : phase[f] = "uatPassed" /\ ~fresh[f]
\* The stop gate of the Lead of f2 (any role other than the Supervisor).
OtherLeadBlocked == GateAllRoles /\ StaleG2

Spec1 == phase["f1"] = "grill" /\ phase' = [phase EXCEPT !["f1"] = "spec"] /\ UNCHANGED <<fresh, acc, brief, attempts, esc, overwritten, deliveredWith>>
ApproveG1 == phase["f1"] = "spec" /\ phase' = [phase EXCEPT !["f1"] = "approved"] /\ UNCHANGED <<fresh, acc, brief, attempts, esc, overwritten, deliveredWith>>
StartBuild == phase["f1"] = "approved" /\ phase' = [phase EXCEPT !["f1"] = "build"] /\ UNCHANGED <<fresh, acc, brief, attempts, esc, overwritten, deliveredWith>>

Write(b) == phase["f1"] = "build" /\ brief[b] = "absent" /\ brief' = [brief EXCEPT ![b] = "open"] /\ UNCHANGED <<phase, fresh, acc, attempts, esc, overwritten, deliveredWith>>
Submit(b) == brief[b] = "open" /\ brief' = [brief EXCEPT ![b] = "submitted"] /\ Commit /\ UNCHANGED <<phase, attempts, esc, overwritten, deliveredWith>>
AcceptB(b) == brief[b] = "submitted" /\ esc # "open" /\ brief' = [brief EXCEPT ![b] = "accepted"] /\ Commit /\ UNCHANGED <<phase, attempts, esc, overwritten, deliveredWith>>
RejectB(b) == brief[b] = "submitted" /\ esc # "open" /\ brief' = [brief EXCEPT ![b] = "rejected"] /\ UNCHANGED <<phase, fresh, acc, attempts, esc, overwritten, deliveredWith>>
Retry(b) ==
  /\ brief[b] = "rejected" /\ attempts[b] < MaxAttempts
  /\ attempts' = [attempts EXCEPT ![b] = @ + 1]
  /\ IF DecisionsFinal
       THEN brief' = [brief EXCEPT ![b] = "open"] /\ UNCHANGED overwritten
       ELSE brief' = [brief EXCEPT ![b] = "submitted"] /\ overwritten' = TRUE
  /\ UNCHANGED <<phase, fresh, acc, esc, deliveredWith>>
Rescope(b) ==
  /\ brief[b] = "rejected" /\ attempts[b] >= MaxAttempts /\ esc = "answered"
  /\ brief' = [brief EXCEPT ![b] = "open"] /\ attempts' = [attempts EXCEPT ![b] = 1] /\ esc' = "none"
  /\ UNCHANGED <<phase, fresh, acc, overwritten, deliveredWith>>

Escalate == phase["f1"] = "build" /\ esc = "none" /\ esc' = "open" /\ UNCHANGED <<phase, fresh, acc, brief, attempts, overwritten, deliveredWith>>
\* Natively the Supervisor runs only after its Lead ends its turn.
Answer == esc = "open" /\ ~LeadBlocked /\ esc' = "answered" /\ UNCHANGED <<phase, fresh, acc, brief, attempts, overwritten, deliveredWith>>

Built == \A b \in Briefs : brief[b] = "accepted"
Evidence == phase["f1"] = "build" /\ Built /\ ~fresh["f1"] /\ fresh' = [fresh EXCEPT !["f1"] = TRUE] /\ UNCHANGED <<phase, acc, brief, attempts, esc, overwritten, deliveredWith>>
UatPassed == phase["f1"] = "build" /\ fresh["f1"] /\ phase' = [phase EXCEPT !["f1"] = "uatPassed"] /\ UNCHANGED <<fresh, acc, brief, attempts, esc, overwritten, deliveredWith>>
HumanAccept == phase["f1"] = "uatPassed" /\ fresh["f1"] /\ acc["f1"] = "none" /\ acc' = [acc EXCEPT !["f1"] = "accept"] /\ UNCHANGED <<phase, fresh, brief, attempts, esc, overwritten, deliveredWith>>
BackToBuild == phase["f1"] = "uatPassed" /\ phase' = [phase EXCEPT !["f1"] = "build"] /\ UNCHANGED <<fresh, acc, brief, attempts, esc, overwritten, deliveredWith>>
HumanReject ==
  /\ phase["f1"] = "uatPassed" /\ acc["f1"] = "none"
  /\ acc' = [acc EXCEPT !["f1"] = "reject"]
  /\ phase' = IF RejectReopens THEN [phase EXCEPT !["f1"] = "build"] ELSE phase
  /\ UNCHANGED <<fresh, brief, attempts, esc, overwritten, deliveredWith>>
Deliver ==
  /\ phase["f1"] = "uatPassed" /\ fresh["f1"]
  /\ IF DeliverNeedsAccept THEN acc["f1"] = "accept" ELSE acc["f1"] # "none"
  /\ phase' = [phase EXCEPT !["f1"] = "delivered"] /\ deliveredWith' = acc["f1"]
  /\ UNCHANGED <<fresh, acc, brief, attempts, esc, overwritten>>
FixAfterReject == phase["f1"] = "build" /\ acc["f1"] = "reject" /\ Commit /\ UNCHANGED <<phase, brief, attempts, esc, overwritten, deliveredWith>>
OtherWork == phase["f2"] = "build" /\ Commit /\ UNCHANGED <<phase, brief, attempts, esc, overwritten, deliveredWith>>
DeliverF2 == phase["f2"] = "build" /\ phase' = [phase EXCEPT !["f2"] = "delivered"] /\ UNCHANGED <<fresh, acc, brief, attempts, esc, overwritten, deliveredWith>>

Done == phase["f1"] = "delivered" /\ phase["f2"] = "delivered"

Next ==
  \/ Spec1 \/ ApproveG1 \/ StartBuild
  \/ \E b \in Briefs : Write(b) \/ Submit(b) \/ AcceptB(b) \/ RejectB(b) \/ Retry(b) \/ Rescope(b)
  \/ Escalate \/ Answer \/ Evidence \/ UatPassed \/ HumanAccept \/ BackToBuild \/ HumanReject \/ Deliver \/ FixAfterReject \/ OtherWork \/ DeliverF2
  \/ (Done /\ UNCHANGED vars)

Spec == Init /\ [][Next]_vars /\ WF_vars(Next)

NoForeignWedge == ~OtherLeadBlocked
DeliveredOnlyIfAccepted == phase["f1"] = "delivered" => deliveredWith = "accept"
DecisionsFinal_ == ~overwritten
RejectReopens_ == ~(phase["f1"] = "uatPassed" /\ acc["f1"] = "reject" /\ ~fresh["f1"])
\* From every reachable state the run can still finish (AG EF Done) is checked by
\* check.mjs; TLC checks the weaker liveness below under weak fairness.
EventuallyDone == <>Done
=============================================================================
