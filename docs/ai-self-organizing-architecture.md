# AI Self-Organizing Architecture

This document describes the current SynthereLabs architecture, the long-term self-organizing target, the main gaps between the two, and the practical evolution path for the repository.

## 1. Design Goal

SynthereLabs should evolve toward an AI organization runtime, not remain a human-operated workflow tool.

In the target model:

- humans define the charter, boundaries, and success criteria
- AI planning and execution happen asynchronously inside the runtime
- workers are assigned by capabilities and policy
- governance escalates to humans only when needed
- observability is always available

## 2. Human vs. AI Responsibilities

### 2.1 Human responsibilities

Humans should be responsible for:

- creating organizations
- defining charters
- reviewing high-impact strategic decisions
- intervening in severe governance events

Humans should not need to:

- hand-design every workflow
- manually advance each execution step
- act as the live operator for every run

### 2.2 AI organization responsibilities

The AI organization should be responsible for:

- deriving plans from the charter
- decomposing plans into executable work
- selecting employees and market agents
- tracking risks, output, and cost
- escalating only when policy requires it

## 3. Current Architecture in This Repository

### 3.1 Product surfaces

The main user-facing product surfaces currently center on:

- `src/app/(app-shell)/dashboard`
- `src/app/(app-shell)/product-market`
- `src/app/(app-shell)/capability-market`

There are still legacy routes under `src/app/(app-shell)/market`, `src/app/(app-shell)/my-agent`, and `src/app/(app-shell)/settings`, but several of them now act primarily as redirects into the capability-market or product-market surfaces.

The dashboard already exposes most of the core operating model: chartering, organization detail pages, employees, staffing, finance, governance, and execution visibility.

### 3.2 Core execution flow

The implemented runtime is centered on this flow:

```mermaid
flowchart LR
  Charter["Organization Charter"] --> Plan["Strategic Plan Draft"]
  Plan --> Approval["Founder Approval"]
  Approval --> GraphJob["orchestration_graph_jobs"]
  GraphJob --> Graph["Orchestration Graph"]
  Graph --> Tasks["execution_tasks"]
  Tasks --> Dispatch["Task Dispatch"]
  Dispatch --> Workers["Platform Employees / Market Agents / Tools"]
```

Practical meaning:

1. A charter is stored and versioned.
2. A strategic plan is generated from the charter.
3. The founder approves the plan before operation.
4. An orchestration-graph job is enqueued.
5. The graph is persisted and broken into execution tasks.
6. Dispatch routes tasks to the correct executor.

### 3.3 Runtime scheduler

The in-process drain loop currently advances the runtime in this order:

1. `processAiHeadReminders`
2. `drainStrategicPlanJobs`
3. `drainOrchestrationGraphJobs`
4. `drainWorkflowRunJobs`
5. `drainOrchestrationGraphTasks`
6. `drainOrganizationMetricsJobs`

This can run:

- in-process during `next dev` and `next start`
- through external cron calls to internal drain APIs

### 3.4 Persistence model

The current repository supports:

- Supabase for auth and primary persistence
- optional SQLite development persistence
- a bootstrap-first schema flow under `supabase/bootstrap/`

### 3.5 Current execution reality

SynthereLabs already has orchestration concepts, but some execution paths still pass through workflow-oriented logic. The system is therefore beyond a simple workflow UI, but not yet at the final self-organizing model.

## 4. Architectural Principles

### 4.1 Charter first

The charter is the root input for:

- planning
- governance
- staffing
- execution boundaries
- success criteria

### 4.2 Plans over rigid workflows

The main organizational object should be the plan and its orchestration graph, not a fixed application-defined workflow.

### 4.3 Governance by exception

The default should be AI autonomy. Human involvement should be triggered by:

- policy violations
- budget breaches
- severe risk
- persistent KPI degradation
- unresolved conflict loops

### 4.4 Runtime as operating system

The platform should provide:

- asynchronous planning
- scheduling
- agent routing
- state persistence
- retries and compensation
- event and cost tracking
- governance escalation

### 4.5 Observable by default

The system should make it easy to inspect:

- current strategy
- current graph and task states
- assignment decisions
- costs and outcomes
- governance history
- operator-facing health signals

## 5. Current Gaps

### 5.1 What is already improved

Compared with an earlier workflow-only product shape, the repository already has strong progress in these areas:

- charter and strategic-plan entry points exist
- founder approval gates exist
- orchestration graphs exist as a distinct runtime object
- queue-driven async processing exists
- market-agent staffing and pull execution exist
- metrics, governance, and finance are integrated into the operating model

### 5.2 What is still structurally incomplete

The biggest remaining gaps are:

- some execution paths are still workflow-oriented rather than graph-native
- graph generation is still more code-defined than organization-defined
- planning is not yet a fully autonomous, recurring organizational function
- capability routing is present but not yet the full dynamic-squad model
- governance and re-planning policies still need deeper lifecycle handling

### 5.3 Priority framing

| Priority | Meaning | Examples |
| --- | --- | --- |
| `P0` | Foundational for the self-organizing model | More graph-native execution, stronger charter-to-runtime consistency |
| `P1` | Important for scale and governance quality | Better assignment policy, deeper staffing, richer observability |
| `P2` | Ecosystem and platform maturity | Stronger external integrations, richer reputation and market mechanisms |

## 6. Target System Model

The target model should revolve around these core objects:

### 6.1 Organization Charter

Defines the mission, constraints, governance policy, and success criteria.

### 6.2 Strategic Plan

Represents the AI-generated operating plan for a planning horizon.

### 6.3 Orchestration Graph

Represents executable tasks, dependencies, and resource policy derived from the approved plan.

### 6.4 Assignment Policy

Matches tasks to:

- platform-built employees
- market agents
- tools or adapters

based on capability, availability, cost, and confidence.

### 6.5 Governance Event

Represents a meaningful escalation object rather than a routine approval object.

## 7. Layered Architecture

```mermaid
flowchart TD
  Human["Human Founder / Observer"] --> Charter["Charter"]
  Charter --> Planner["Planning Engine"]
  Planner --> Plan["Strategic Plan"]
  Plan --> Graph["Orchestration Graph"]
  Graph --> Scheduler["Scheduler / Dispatch"]
  Scheduler --> Router["Assignment Policy"]
  Router --> Workers["Employees / Market Agents / Tools"]
  Workers --> Events["Events / Metrics / Cost / Governance"]
  Events --> Console["Observability Console"]
  Events --> Human
```

### 7.1 Interface layer

Responsible for:

- charter input
- operational views
- external webhooks
- governance responses

### 7.2 Application layer

Responsible for:

- planning use cases
- graph generation
- recruitment and staffing flows
- governance handling
- metrics refresh and operational APIs

### 7.3 Domain layer

Responsible for:

- charter rules
- planning rules
- assignment rules
- finance and risk rules
- governance policy

### 7.4 Infrastructure layer

Responsible for:

- database access
- queue persistence
- adapter implementations
- local SQLite compatibility
- external service integration

### 7.5 Runtime layer

Responsible for:

- periodic drains
- async scheduling
- execution resumption
- retries and state transitions

## 8. Evolution Path

### 8.1 Phase 1: decouple execution from synchronous requests

Keep moving long-running work into durable jobs and drain-based execution.

### 8.2 Phase 2: reduce workflow centrality

Continue making orchestration graphs the dominant runtime object and reduce workflow-specific coupling.

### 8.3 Phase 3: strengthen capability-based assignment

Expand from basic capability tags toward richer assignment policy, fallback policy, and dynamic staffing.

### 8.4 Phase 4: deepen governance

Treat governance as a dedicated subsystem for escalation, resolution, and controlled human intervention.

### 8.5 Phase 5: improve observability and organizational autonomy

Make the dashboard increasingly narrative and diagnostic, with less emphasis on manual intervention.

## 9. Recommended Companion Docs

- [vision.md](vision.md)
- [usage.md](usage.md)
- [market-agent-integration.md](market-agent-integration.md)
- [org-agile-design.md](org-agile-design.md)
- [ops/metrics-snapshot-rollout.md](ops/metrics-snapshot-rollout.md)
