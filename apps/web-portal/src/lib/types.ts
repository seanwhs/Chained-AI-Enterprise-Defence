/** TypeScript types mirroring content/schemas/registry.schema.json. */

export type Severity = "critical" | "high" | "medium" | "low" | "info";

export interface Finding {
  ruleId: string;
  severity: Severity;
  title: string;
  evidence: string;
  rationale: string;
  remediation?: string;
  recommendation?: string;
  controlRef?: string;
}

export interface Registry {
  meta: {
    name: string; title: string; version: string; schemaVersion: string;
    updated: string; license: { code: string; docs: string };
    authorBio: string; description: string; compatibility: string[];
  };
  objectives: Array<{ id: string; competency: string; description: string; stageIds: string[]; chapterIds?: string[] }>;
  components: Array<{ id: string; name: string; type: string; trustZone: string; criticality: "low" | "medium" | "high" | "critical"; stageIds: string[]; dependsOn?: string[] }>;
  trustBoundaries: Array<{ id: string; name: string; description: string; between: string[]; stageIds?: string[] }>;
  assets: Array<{ id: string; name: string; classification: string; description: string; stageIds: string[] }>;
  stages: Stage[];
  threats: Array<{ id: string; title: string; description: string; category: string; stageIds: string[]; controlIds?: string[] }>;
  aiThreats: Array<{
    id: string; domain: "agent" | "mcp" | "rag" | "model-prompt" | "data-privacy" | "infrastructure";
    title: string; description: string; defensiveNotes: string; controlIds: string[]; stageIds: string[];
    frameworkMappings?: Array<{ framework: string; item: string; note: string }>;
  }>;
  controls: Control[];
  telemetryEvents: Array<{ id: string; name: string; source: string; fields: Array<{ name: string; type: string; description: string }>; stageIds: string[] }>;
  telemetryScenarios: Array<{ id: string; name: string; description: string; eventIds: string[]; stageIds: string[]; detectionIds: string[]; normalBaseline: string; anomalyDescription: string }>;
  detections: Array<{ id: string; title: string; hypothesis: string; logSources: string[]; logic: string; stageIds: string[]; controlIds?: string[] }>;
  labs: Array<{ id: string; number: number; title: string; description: string; stageIds: string[]; file: string; chapterIds?: string[]; difficulty?: string }>;
  exercises: Array<{ id: string; title: string; description: string; stageIds: string[]; labIds?: string[] }>;
  ttxWaves: Array<{ id: string; number: number; title: string; description: string; stageIds: string[]; injectIds: string[]; complications?: string[]; facilitatorGuidance?: string; evaluationCriteria?: string[] }>;
  ttxInjects: Array<{ id: string; waveId: string; title: string; body: string; decisionRequired: string; expectedDiscussion: string[]; evaluation: string }>;
  socInvestigations: Array<{ id: string; number: number; name: string; description: string; stageIds: string[]; telemetryScenarioIds: string[]; detectionIds: string[]; objectives: string[]; guidedQuestions: string[]; solutionRef?: string }>;
  graph: {
    attackNodes: GraphNode[]; attackEdges: Array<{ source: string; target: string; label: string }>;
    defenseNodes: GraphNode[]; defenseEdges: Array<{ source: string; target: string; label: string }>;
    interrupts: Array<{ controlId: string; attackEdge: string; note?: string }>;
  };
  resilience: {
    scenarios: Array<{ id: string; name: string; failureDescription: string; componentIds: string[]; relevantControlIds: string[]; expectedExposure: string; stageIds?: string[] }>;
    presets: Array<{ id: string; name: string; description: string; controlIds: string[] }>;
    assumptions: string[];
  };
  publications: {
    book: { title: string; chapters: ChapterMeta[] };
    workbook: { title: string; labIds: string[] };
    tutorials: Array<{ id: string; number: number; title: string; file: string; stageIds: string[] }>;
    training: {
      workshop: { title: string; sessions: string[] };
      cohort: { title: string; weeks: string[] };
    };
  };
  references: Array<{ id: string; title: string; url: string; publisher: string; version?: string; note?: string }>;
  glossary: Array<{ term: string; definition: string; related?: string[] }>;
  omissions: Array<{ id: string; kind: string; targetId: string; reason: string; compensatingCoverage: string }>;
}

export interface Stage {
  id: string; anchor: string; title: string; summary: string;
  failureCategory: string;
  assetIds: string[]; trustBoundaryIds: string[];
  impact: { business: string; technical: string };
  threatIds: string[]; rootCauses: string[]; defensiveArchitecture: string;
  controls: { preventive: string[]; detective: string[]; responsive: string[]; recovery: string[] };
  aiThreatIds: string[];
  frameworkMappings: Array<{ framework: string; item: string; note: string }>;
  verification: Array<{ criterion: string; method: string }>;
  mappings: {
    chapterId: string; workbookLabIds: string[]; tutorialId: string; portalRoute: string;
    graphAttackNodeId: string; graphDefenseNodeId: string;
    telemetryScenarioIds: string[]; detectionIds: string[]; ttxWaveIds: string[];
    simulatorScenarioIds: string[]; exerciseIds?: string[]; socInvestigationIds?: string[];
  };
}

export interface Control {
  id: string; category: string; name: string;
  types: Array<"preventive" | "detective" | "responsive" | "recovery">;
  summary: string; implementation: string; stageIds: string[];
  threatIds?: string[]; aiThreatIds?: string[];
  frameworkMappings?: Array<{ framework: string; item: string; note: string }>;
  verification?: string;
}

export interface GraphNode {
  id: string; label: string; kind: "entry" | "step" | "asset" | "control" | "boundary" | "detection" | "recovery";
  description: string; stageId: string; controlIds?: string[];
}

export interface ChapterMeta { id: string; number: number; title: string; file: string; stageIds: string[]; objectiveIds?: string[] }

export interface DocJson { id: string; title: string; md: string; meta?: Record<string, unknown> }

export interface TelemetryEvent { event_type: string; event_id: string; ts: string; correlation_id: string; [k: string]: unknown }
