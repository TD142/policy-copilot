# Eval report

Model `claude-sonnet-4-6` · 2026-12-13 · 3 runs per sample, figures are means.

Labels are hand-written for this repo's sample policies by the developer, not by an auditor.

| Sample | Recall | Precision | Citation hits | Valid citations (raw) | Valid citations (grounded) | Valid control ids (raw) | Dropped |
|---|---:|---:|---:|---:|---:|---:|---:|
| acceptable-use | 100% | 98% | 100% | 100% | 100% | 100% | 0.0 |
| access-control | 100% | 100% | 100% | 100% | 100% | 100% | 0.0 |
| incident-management | 86% | 100% | 86% | 100% | 100% | 100% | 0.0 |
| supplier-security | 100% | 100% | 100% | 100% | 100% | 100% | 0.0 |
| **All** | **96%** | **100%** | **96%** | **100%** | **100%** | **100%** | |

Thresholds: recall ≥ 70%, precision ≥ 70%, grounded citation validity = 100%.
**All thresholds met.**

## Details

Counts are runs out of the total for that sample.

### acceptable-use

- Missed expected controls: —
- Mapped but unlabelled: A.6.3 (1/3)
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
- Listed as a gap although expected as covered: A.5.5 (3/3)

### supplier-security

- Missed expected controls: —
- Mapped but unlabelled: —
- Mapped but must not be: —
- Listed as a gap although expected as covered: —

