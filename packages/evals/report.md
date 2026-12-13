# Eval report

Model `claude-sonnet-4-6` · 2026-12-13 · 3 runs per sample, figures are means.

Labels are hand-written for this repo's sample policies by the developer, not by an auditor.

| Sample | Recall | Precision | Citation hits | Valid citations (raw) | Valid citations (grounded) | Valid control ids (raw) | Dropped |
|---|---:|---:|---:|---:|---:|---:|---:|
| acceptable-use | 100% | 100% | 100% | 100% | 100% | 100% | 0.0 |
| access-control | 100% | 100% | 100% | 100% | 100% | 100% | 0.0 |
| incident-management | 86% | 100% | 86% | 100% | 100% | 100% | 0.0 |
| supplier-security | 100% | 100% | 100% | 100% | 100% | 100% | 0.0 |
| **All** | **96%** | **100%** | **96%** | **100%** | **100%** | **100%** | |

Thresholds: recall ≥ 70%, precision ≥ 70%, citation hits ≥ 70%, gaps closed ≥ 70%.
**All thresholds met.**

## Details

Counts are runs out of the total for that sample.

### acceptable-use

- Missed expected controls: —
- Mapped but unlabelled: —
- Mapped but must not be: —
- Listed as a gap although expected as covered: —

### access-control

- Missed expected controls: —
- Mapped but unlabelled: —
- Mapped but must not be: —
- Listed as a gap although expected as covered: —

### incident-management

- Missed expected controls: A.5.5 (3/3)
- Mapped but unlabelled: —
- Mapped but must not be: —
- Listed as a gap although expected as covered: A.5.5 (1/3)

### supplier-security

- Missed expected controls: —
- Mapped but unlabelled: —
- Mapped but must not be: —
- Listed as a gap although expected as covered: —

## Closing gaps

For up to three gaps or partial mappings per sample (from the first run), the suggested wording is accepted and the policy analysed again. **Closed** means the control is now covered and cites the new text; **improved** means a gap became a partial mapping; **uncited** means it was mapped, but not because of the new text; **rejected** means the suggestion failed the anchor check. **Lost** lists controls the re-analysis no longer maps, which includes the analysis's own run-to-run variation.

Closed: **100%** of 12 (threshold 70%).

| Sample | Control | Was | Outcome | Lost |
|---|---|---|---|---|
| acceptable-use | A.5.1 | gap | closed | — |
| acceptable-use | A.5.2 | gap | closed | — |
| acceptable-use | A.6.2 | gap | closed | — |
| access-control | A.5.36 | gap | closed | A.5.11, A.6.1 |
| access-control | A.8.3 | gap | closed | A.5.11, A.6.1 |
| access-control | A.6.7 | gap | closed | — |
| incident-management | A.5.2 | gap | closed | — |
| incident-management | A.5.33 | gap | closed | — |
| incident-management | A.5.34 | partial | closed | — |
| supplier-security | A.5.9 | gap | closed | — |
| supplier-security | A.8.10 | gap | closed | A.5.11 |
| supplier-security | A.5.21 | partial | closed | — |

