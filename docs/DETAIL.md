# Job Hunter CV

Tailor a master CV to one job description, validate honesty, show a diff, and export DOCX.

## Usage

1. Put `job-hunter/master-cv.json` and `job-hunter/jobs/<jobId>/jd.json` in the workspace.
2. Load skill `jh-tailor-cv` or ask the agent to call `tailor_cv` → `diff_cv` → `validate_cv` → `render_cv`.
3. Optionally call `generate_cover_letter`.

## Requirements

- Node 20+
- For `render_cv`: Python with `python-docx` (DSH workspace Python includes it)

## Limits

Tools never call an LLM and never invent facts. Missing JD keywords become `suggestedKeywords` only.
