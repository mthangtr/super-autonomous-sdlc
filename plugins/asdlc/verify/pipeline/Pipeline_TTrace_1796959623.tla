---- MODULE Pipeline_TTrace_1796959623 ----
EXTENDS Sequences, TLCExt, Toolbox, Naturals, TLC, Pipeline

_expression ==
    LET Pipeline_TEExpression == INSTANCE Pipeline_TEExpression
    IN Pipeline_TEExpression!expression
----

_trace ==
    LET Pipeline_TETrace == INSTANCE Pipeline_TETrace
    IN Pipeline_TETrace!trace
----

_inv ==
    ~(
        TLCGet("level") = Len(_TETrace)
        /\
        phase = ([f1 |-> "uatPassed", f2 |-> "build"])
        /\
        acc = ([f1 |-> "none", f2 |-> "none"])
        /\
        brief = ([b1 |-> "accepted", b2 |-> "accepted"])
        /\
        deliveredWith = ("none")
        /\
        esc = ("none")
        /\
        overwritten = (FALSE)
        /\
        fresh = ([f1 |-> FALSE, f2 |-> FALSE])
        /\
        attempts = ([b1 |-> 1, b2 |-> 1])
    )
----

_init ==
    /\ overwritten = _TETrace[1].overwritten
    /\ esc = _TETrace[1].esc
    /\ attempts = _TETrace[1].attempts
    /\ fresh = _TETrace[1].fresh
    /\ phase = _TETrace[1].phase
    /\ acc = _TETrace[1].acc
    /\ deliveredWith = _TETrace[1].deliveredWith
    /\ brief = _TETrace[1].brief
----

_next ==
    /\ \E i,j \in DOMAIN _TETrace:
        /\ \/ /\ j = i + 1
              /\ i = TLCGet("level")
        /\ overwritten  = _TETrace[i].overwritten
        /\ overwritten' = _TETrace[j].overwritten
        /\ esc  = _TETrace[i].esc
        /\ esc' = _TETrace[j].esc
        /\ attempts  = _TETrace[i].attempts
        /\ attempts' = _TETrace[j].attempts
        /\ fresh  = _TETrace[i].fresh
        /\ fresh' = _TETrace[j].fresh
        /\ phase  = _TETrace[i].phase
        /\ phase' = _TETrace[j].phase
        /\ acc  = _TETrace[i].acc
        /\ acc' = _TETrace[j].acc
        /\ deliveredWith  = _TETrace[i].deliveredWith
        /\ deliveredWith' = _TETrace[j].deliveredWith
        /\ brief  = _TETrace[i].brief
        /\ brief' = _TETrace[j].brief

\* Uncomment the ASSUME below to write the states of the error trace
\* to the given file in Json format. Note that you can pass any tuple
\* to `JsonSerialize`. For example, a sub-sequence of _TETrace.
    \* ASSUME
    \*     LET J == INSTANCE Json
    \*         IN J!JsonSerialize("Pipeline_TTrace_1796959623.json", _TETrace)

=============================================================================

 Note that you can extract this module `Pipeline_TEExpression`
  to a dedicated file to reuse `expression` (the module in the 
  dedicated `Pipeline_TEExpression.tla` file takes precedence 
  over the module `Pipeline_TEExpression` below).

---- MODULE Pipeline_TEExpression ----
EXTENDS Sequences, TLCExt, Toolbox, Naturals, TLC, Pipeline

expression == 
    [
        \* To hide variables of the `Pipeline` spec from the error trace,
        \* remove the variables below.  The trace will be written in the order
        \* of the fields of this record.
        overwritten |-> overwritten
        ,esc |-> esc
        ,attempts |-> attempts
        ,fresh |-> fresh
        ,phase |-> phase
        ,acc |-> acc
        ,deliveredWith |-> deliveredWith
        ,brief |-> brief
        
        \* Put additional constant-, state-, and action-level expressions here:
        \* ,_stateNumber |-> _TEPosition
        \* ,_overwrittenUnchanged |-> overwritten = overwritten'
        
        \* Format the `overwritten` variable as Json value.
        \* ,_overwrittenJson |->
        \*     LET J == INSTANCE Json
        \*     IN J!ToJson(overwritten)
        
        \* Lastly, you may build expressions over arbitrary sets of states by
        \* leveraging the _TETrace operator.  For example, this is how to
        \* count the number of times a spec variable changed up to the current
        \* state in the trace.
        \* ,_overwrittenModCount |->
        \*     LET F[s \in DOMAIN _TETrace] ==
        \*         IF s = 1 THEN 0
        \*         ELSE IF _TETrace[s].overwritten # _TETrace[s-1].overwritten
        \*             THEN 1 + F[s-1] ELSE F[s-1]
        \*     IN F[_TEPosition - 1]
    ]

=============================================================================



Parsing and semantic processing can take forever if the trace below is long.
 In this case, it is advised to uncomment the module below to deserialize the
 trace from a generated binary file.

\*
\*---- MODULE Pipeline_TETrace ----
\*EXTENDS IOUtils, TLC, Pipeline
\*
\*trace == IODeserialize("Pipeline_TTrace_1796959623.bin", TRUE)
\*
\*=============================================================================
\*

---- MODULE Pipeline_TETrace ----
EXTENDS TLC, Pipeline

trace == 
    <<
    ([phase |-> [f1 |-> "grill", f2 |-> "build"],acc |-> [f1 |-> "none", f2 |-> "none"],brief |-> [b1 |-> "absent", b2 |-> "absent"],deliveredWith |-> "none",esc |-> "none",overwritten |-> FALSE,fresh |-> [f1 |-> FALSE, f2 |-> FALSE],attempts |-> [b1 |-> 1, b2 |-> 1]]),
    ([phase |-> [f1 |-> "spec", f2 |-> "build"],acc |-> [f1 |-> "none", f2 |-> "none"],brief |-> [b1 |-> "absent", b2 |-> "absent"],deliveredWith |-> "none",esc |-> "none",overwritten |-> FALSE,fresh |-> [f1 |-> FALSE, f2 |-> FALSE],attempts |-> [b1 |-> 1, b2 |-> 1]]),
    ([phase |-> [f1 |-> "approved", f2 |-> "build"],acc |-> [f1 |-> "none", f2 |-> "none"],brief |-> [b1 |-> "absent", b2 |-> "absent"],deliveredWith |-> "none",esc |-> "none",overwritten |-> FALSE,fresh |-> [f1 |-> FALSE, f2 |-> FALSE],attempts |-> [b1 |-> 1, b2 |-> 1]]),
    ([phase |-> [f1 |-> "build", f2 |-> "build"],acc |-> [f1 |-> "none", f2 |-> "none"],brief |-> [b1 |-> "absent", b2 |-> "absent"],deliveredWith |-> "none",esc |-> "none",overwritten |-> FALSE,fresh |-> [f1 |-> FALSE, f2 |-> FALSE],attempts |-> [b1 |-> 1, b2 |-> 1]]),
    ([phase |-> [f1 |-> "build", f2 |-> "build"],acc |-> [f1 |-> "none", f2 |-> "none"],brief |-> [b1 |-> "open", b2 |-> "absent"],deliveredWith |-> "none",esc |-> "none",overwritten |-> FALSE,fresh |-> [f1 |-> FALSE, f2 |-> FALSE],attempts |-> [b1 |-> 1, b2 |-> 1]]),
    ([phase |-> [f1 |-> "build", f2 |-> "build"],acc |-> [f1 |-> "none", f2 |-> "none"],brief |-> [b1 |-> "submitted", b2 |-> "absent"],deliveredWith |-> "none",esc |-> "none",overwritten |-> FALSE,fresh |-> [f1 |-> FALSE, f2 |-> FALSE],attempts |-> [b1 |-> 1, b2 |-> 1]]),
    ([phase |-> [f1 |-> "build", f2 |-> "build"],acc |-> [f1 |-> "none", f2 |-> "none"],brief |-> [b1 |-> "accepted", b2 |-> "absent"],deliveredWith |-> "none",esc |-> "none",overwritten |-> FALSE,fresh |-> [f1 |-> FALSE, f2 |-> FALSE],attempts |-> [b1 |-> 1, b2 |-> 1]]),
    ([phase |-> [f1 |-> "build", f2 |-> "build"],acc |-> [f1 |-> "none", f2 |-> "none"],brief |-> [b1 |-> "accepted", b2 |-> "open"],deliveredWith |-> "none",esc |-> "none",overwritten |-> FALSE,fresh |-> [f1 |-> FALSE, f2 |-> FALSE],attempts |-> [b1 |-> 1, b2 |-> 1]]),
    ([phase |-> [f1 |-> "build", f2 |-> "build"],acc |-> [f1 |-> "none", f2 |-> "none"],brief |-> [b1 |-> "accepted", b2 |-> "submitted"],deliveredWith |-> "none",esc |-> "none",overwritten |-> FALSE,fresh |-> [f1 |-> FALSE, f2 |-> FALSE],attempts |-> [b1 |-> 1, b2 |-> 1]]),
    ([phase |-> [f1 |-> "build", f2 |-> "build"],acc |-> [f1 |-> "none", f2 |-> "none"],brief |-> [b1 |-> "accepted", b2 |-> "accepted"],deliveredWith |-> "none",esc |-> "none",overwritten |-> FALSE,fresh |-> [f1 |-> FALSE, f2 |-> FALSE],attempts |-> [b1 |-> 1, b2 |-> 1]]),
    ([phase |-> [f1 |-> "build", f2 |-> "build"],acc |-> [f1 |-> "none", f2 |-> "none"],brief |-> [b1 |-> "accepted", b2 |-> "accepted"],deliveredWith |-> "none",esc |-> "none",overwritten |-> FALSE,fresh |-> [f1 |-> TRUE, f2 |-> FALSE],attempts |-> [b1 |-> 1, b2 |-> 1]]),
    ([phase |-> [f1 |-> "uatPassed", f2 |-> "build"],acc |-> [f1 |-> "none", f2 |-> "none"],brief |-> [b1 |-> "accepted", b2 |-> "accepted"],deliveredWith |-> "none",esc |-> "none",overwritten |-> FALSE,fresh |-> [f1 |-> TRUE, f2 |-> FALSE],attempts |-> [b1 |-> 1, b2 |-> 1]]),
    ([phase |-> [f1 |-> "uatPassed", f2 |-> "build"],acc |-> [f1 |-> "none", f2 |-> "none"],brief |-> [b1 |-> "accepted", b2 |-> "accepted"],deliveredWith |-> "none",esc |-> "none",overwritten |-> FALSE,fresh |-> [f1 |-> FALSE, f2 |-> FALSE],attempts |-> [b1 |-> 1, b2 |-> 1]])
    >>
----


=============================================================================

---- CONFIG Pipeline_TTrace_1796959623 ----
CONSTANTS
    MaxAttempts = 2
    GateAllRoles = TRUE
    RejectReopens = FALSE
    DeliverNeedsAccept = TRUE
    DecisionsFinal = TRUE
    LeadWaitsOnEscalation = TRUE

INVARIANT
    _inv

CHECK_DEADLOCK
    \* CHECK_DEADLOCK off because of PROPERTY or INVARIANT above.
    FALSE

INIT
    _init

NEXT
    _next

CONSTANT
    _TETrace <- _trace

ALIAS
    _expression
=============================================================================
\* Generated on Fri Dec 11 10:27:04 ICT 2026