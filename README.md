# @local/job-hunter-cv

DSH host plugin for **Job Hunter §5 — Tạo CV theo JD**.

## Tools

| Tool | Function |
|---|---|
| `tailor_cv` | Build tailored CV JSON from master CV + JD (reorder + evidenced ATS keywords) |
| `validate_cv` | Ensure tailored CV does not invent facts vs master |
| `render_cv` | Export DOCX via python-docx (requires prior successful validation) |
| `generate_cover_letter` | Deterministic EN/VI cover letter markdown |
| `diff_cv` | Structured diff for quick review |

Skill: `jh-tailor-cv`.

## Workspace layout

```
job-hunter/
  master-cv.json
  jobs/<jobId>/jd.json
  jobs/<jobId>/cv/tailored.json
  jobs/<jobId>/cv/validation.json
  jobs/<jobId>/exports/cv.docx
  jobs/<jobId>/exports/cover-letter.en.md
```

## Config

- `workspaceRoot` (null = cwd): parent of `job-hunter/`
- `pythonBin` (default `python3`): interpreter with `python-docx`

## Test

```bash
cd plugins/job-hunter-cv   # or this artifact folder
node --test tests
```

## Install (separate approval)

```text
plugin_manager install_bundle with local path to this package
```

After `render_cv`, use DSH `present` on the returned path if you want a download card.

## Install from GitHub

```bash
git clone https://github.com/HuuThanh1610/job-hunter-cv.git
```

In DeepSeek Harness Plugin Manager, install the local folder (or linked checkout) as a bundle, then start a new session whose workspace will contain `job-hunter/`.

Configure `pythonBin` if needed so `render_cv` can find `python-docx`.

Smoke:
1. Create `job-hunter/master-cv.json` and `job-hunter/jobs/demo/jd.json`
2. Ask the agent to load `jh-tailor-cv` or call `tailor_cv` → `diff_cv` → `validate_cv` → `render_cv`
