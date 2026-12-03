# Evidence

## Local automated checks

- Command: `JOB_HUNTER_PYTHON=<dsh-python> node --test tests/cv.test.mjs`
- Covers: tailor reorder, validate invented claims, diff notes, cover letter, tool happy path, render refusal without validation, DOCX render with python-docx, invalid jobId.
- Limitation: does not prove the plugin is installed or callable inside a live DSH session.

## Runtime integration

- Status: unverified until an authorized `plugin_manager` install and a chat smoke call of each tool.
