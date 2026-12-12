# Sprint 4 WP6.4 — AEOOptimizerAgent Implementation Roadmap

1. **Contract** `ai/research/aeo.schema.ts`: versioned Zod `AEOReport` (`schemaVersion: 1`, 32 KB cap, bounded arrays/strings, application-assigned `aeo_issue_N` / `aeo_rev_N` IDs).
2. **Analyzer** `ai/research/aeoAnalyzer.service.ts`: pure deterministic markdown analysis, 7 weighted dimensions, explicit deductions, unassessed dimensions excluded and weights renormalized, schema *recommendations* only, revision suggestions derived from issues.
3. **Agent** `ai/agent/aeoOptimizer.agent.ts`: validates input, honors `AbortSignal`, never mutates article, never calls a provider.
4. **Workflow**: `enableAEO` opt-in stage `aeo` after `fact_check`; checkpoint `stages.aeo`; recovery skips completed stages; `published:false`, `requiresHumanApproval:true` preserved.
5. **Tests** `tests/sprint4Wp64AEOOptimizer.test.js` (19 scenarios) + full Sprint 1–4 regression.
6. **Reports** implementation + test reports, gate decision, stop.
