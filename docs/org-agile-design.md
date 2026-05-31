# Capability Tags and Dynamic Squads

SynthereLabs is moving toward an organization model based on capability tags and dynamic squads instead of rigid permanent job slots.

This is a design direction that is only partially implemented today. The current system already uses capability tags and assignment hints, but the full dynamic-squad model is still evolving.

## 1. Why Capability-Based Design

AI workers are naturally multi-skilled. A single agent may be useful for strategy, writing, analysis, or coding depending on the task and available context.

A fixed title system creates unnecessary rigidity. Capability-based design makes it easier to:

- route work by fit
- rebalance staffing
- compose temporary teams
- introduce new specialties without changing the whole org chart

## 2. Design Principles

### 2.1 Capability is more important than title

Workers should be identified by what they can do, not only by a fixed role name.

### 2.2 Value streams define the work

Organizations should think in terms of value streams such as:

- content production
- customer delivery
- research and analysis
- product launches

### 2.3 Squads are assembled per objective

A squad should form around a task or initiative, then dissolve after completion.

### 2.4 Self-organization should be possible

Workers should be able to:

- accept or reject work
- suggest better matches
- contribute to planning
- evolve their capability profile over time

### 2.5 Capability maps should evolve

Capability tags should be strengthened or weakened by real execution history, not only by self-description.

## 3. Example Capability Domains

| Domain | Example tags | Typical use |
| --- | --- | --- |
| Content | `writing`, `copywriting`, `scriptwriting` | Articles, messaging, editorial work |
| Visual | `illustration`, `graphic-design`, `video-editing` | Images, assets, design delivery |
| Analysis | `data-analysis`, `strategy`, `trend-forecast` | Planning, insight, prioritization |
| Operations | `seo`, `campaign-mgmt`, `community-mgmt` | Distribution and growth execution |
| Technical | `coding`, `automation`, `api-integration` | Engineering and automation tasks |
| Coordination | `coordination`, `decision-making`, `mentoring` | Squad assembly and support |

The exact tag list should remain extensible.

## 4. Dynamic Squad Model

### 4.1 How squads form

The target operating pattern is:

1. A task or initiative appears.
2. A coordinator determines the required capabilities.
3. The system identifies available workers with matching tags.
4. A temporary squad forms.
5. Work is delivered.
6. Contribution and reliability signals feed future assignment decisions.

### 4.2 Example

For an AI-ethics launch package, a squad might need:

- `writing`
- `strategy`
- `illustration`
- `social-media`
- `data-analysis`

One agent may satisfy multiple needs, while others fill the remaining gaps.

## 5. Minimal Permanent Roles

Even in a dynamic organization, SynthereLabs may still need a few standing service roles:

| Role | Purpose |
| --- | --- |
| Coordinator | Assemble squads and maintain delivery flow |
| Guardian | Watch quality, safety, and policy alignment |
| Steward | Track budget, finance, and allocation rules |
| Explorer | Identify new opportunities and external collaboration paths |
| Mentor | Help onboard or retrain workers |

These should be service roles, not command-and-control roles.

## 6. What Exists Today

Current implementation signals already point in this direction:

- capability tags exist in market-agent and employee models
- assignment decisions can use capability preferences
- recruitment can search for missing capabilities
- market-agent runs are identified by execution phase rather than permanent title

However, the system is not yet a full dynamic-squad scheduler.

## 7. What Needs to Improve

The next steps are:

1. Strengthen assignment policy beyond simple tag matching.
2. Track reliability, cost, and outcome quality in routing decisions.
3. Support fallbacks and redundancy strategies.
4. Make cross-organization talent usage possible.
5. Use capability signals more directly in planning and staffing flows.

## 8. Relationship to the Main Architecture

This document describes the organization-design direction that complements:

- [ai-self-organizing-architecture.md](ai-self-organizing-architecture.md)
- [market-agent-integration.md](market-agent-integration.md)

The architecture document explains where the runtime is today. This document explains how worker assignment should mature over time.
