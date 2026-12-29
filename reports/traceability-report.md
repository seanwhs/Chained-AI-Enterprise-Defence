# Traceability Report

**Result:** PASS — no critical traceability errors
**Stages validated:** 12  
**Critical errors:** 0  
**Warnings:** 5

## Warnings

- Lab 'LAB-011' (RAG pre-ingestion review) is cross-cutting and mapped to no single stage (intentional for AI/RAG coverage)
- Lab 'LAB-017' (Detection hypothesis development) is not mapped from any stage though it targets stages ['STAGE-01', 'STAGE-04', 'STAGE-08']
- Lab 'LAB-018' (Incident response) is not mapped from any stage though it targets stages ['STAGE-01', 'STAGE-06', 'STAGE-12']
- Lab 'LAB-019' (Architecture resilience simulation) is not mapped from any stage though it targets stages ['STAGE-01', 'STAGE-04', 'STAGE-08', 'STAGE-10']
- Lab 'LAB-020' (Enterprise defense design) is not mapped from any stage though it targets stages ['STAGE-01', 'STAGE-02', 'STAGE-03', 'STAGE-04', 'STAGE-05', 'STAGE-06', 'STAGE-07', 'STAGE-08', 'STAGE-09', 'STAGE-10', 'STAGE-11', 'STAGE-12']

## Per-stage coverage

| Stage | Chapter | Labs | Tutorial | Detections | Telemetry | TTX | Simulator | Errors |
|---|---|---|---|---|---|---|---|---|
| STAGE-01 | CHAPTER-003 | LAB-001, LAB-002 | TUTORIAL-002 | DETECT-001, DETECT-002 | TSCEN-001 | TTXW-1 | SIM-001, SIM-009 | 0 |
| STAGE-02 | CHAPTER-004 | LAB-003 | TUTORIAL-003 | DETECT-003 | TSCEN-002 | TTXW-2 | SIM-009 | 0 |
| STAGE-03 | CHAPTER-005 | LAB-004 | TUTORIAL-003 | DETECT-004 | TSCEN-007 | omitted (documented) | SIM-002, SIM-009 | 0 |
| STAGE-04 | CHAPTER-006 | LAB-005, LAB-006 | TUTORIAL-004 | DETECT-005 | TSCEN-003 | TTXW-2 | SIM-003, SIM-009 | 0 |
| STAGE-05 | CHAPTER-007 | LAB-016 | TUTORIAL-005 | DETECT-013 | TSCEN-007 | TTXW-3 | SIM-009 | 0 |
| STAGE-06 | CHAPTER-007 | LAB-007 | TUTORIAL-005 | DETECT-006 | TSCEN-005 | TTXW-3 | SIM-006, SIM-009 | 0 |
| STAGE-07 | CHAPTER-008 | LAB-008 | TUTORIAL-005 | DETECT-007 | TSCEN-005 | omitted (documented) | SIM-004, SIM-009 | 0 |
| STAGE-08 | CHAPTER-009 | LAB-009, LAB-010 | TUTORIAL-006 | DETECT-008 | TSCEN-004 | TTXW-4 | SIM-004, SIM-009 | 0 |
| STAGE-09 | CHAPTER-012 | LAB-012 | TUTORIAL-008 | DETECT-009 | TSCEN-006 | TTXW-4 | SIM-005, SIM-009 | 0 |
| STAGE-10 | CHAPTER-013 | LAB-013 | TUTORIAL-008 | DETECT-010 | TSCEN-007 | TTXW-4 | SIM-005, SIM-009 | 0 |
| STAGE-11 | CHAPTER-014 | LAB-014 | TUTORIAL-009 | DETECT-011 | TSCEN-007 | TTXW-5 | SIM-002, SIM-009 | 0 |
| STAGE-12 | CHAPTER-015 | LAB-015 | TUTORIAL-009 | DETECT-012 | TSCEN-008 | TTXW-5 | SIM-007, SIM-008, SIM-009 | 0 |

## Intentional omissions

- **STAGE-03** (stage-ttx): API documentation exposure is a disclosure-stage weakness with limited time-pressured decision content; a tabletop wave would not exercise realistic command tension. Compensating coverage: Covered by LAB-004 (API exposure assessment), DETECT-004, SOCINV-007, and SIM-002 in the resilience simulator.
- **STAGE-07** (stage-ttx): Administrative configuration exposure is handled inside the stage-3/4 operational narrative; a dedicated inject would duplicate the secrets-rotation decision already exercised in wave four. Compensating coverage: Covered by LAB-008 (secrets management), DETECT-007, SOCINV-005, and SIM-004 in the resilience simulator.
