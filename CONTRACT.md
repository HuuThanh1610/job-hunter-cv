# Contract: job-hunter-cv (Job Hunter §5)

Approved via harness run `3add77e3-1195-4209-b038-59a8483cae78`.

## Objective

Host plugin that creates a job-specific CV from a master CV JSON + JD, with a separate honesty validation step, DOCX render, cover letter, and diff for review.

## Tools

| Tool | Role |
|---|---|
| `tailor_cv` | Deterministic reorder + evidenced ATS keyword inject |
| `validate_cv` | Reject invented claims vs master |
| `render_cv` | DOCX via python-docx (requires validation ok unless `force`) |
| `generate_cover_letter` | Deterministic EN/VI markdown template |
| `diff_cv` | Structured master↔tailored review |

## Data root

`<workspaceRoot>/job-hunter/` only:

- `master-cv.json`
- `jobs/<jobId>/jd.json`
- `jobs/<jobId>/cv/tailored.json`
- `jobs/<jobId>/cv/validation.json`
- `jobs/<jobId>/exports/*`

## Non-goals

No LLM inside tools, no auto-apply, no Playwright/Tectonic, no CareerPilot `careerpilot/` layout.
