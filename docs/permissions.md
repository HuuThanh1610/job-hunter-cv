# Permissions

- **Read:** `job-hunter/master-cv.json`, `job-hunter/jobs/<id>/jd.json`, tailored/validation files.
- **Write:** only under `job-hunter/jobs/<id>/cv/` and `job-hunter/jobs/<id>/exports/`.
- **Network:** none.
- **LLM:** none inside tools.
- **Secrets:** none stored.
- **External side effects:** none (no email, apply, or browser automation).

Path traversal outside `job-hunter/` is rejected with `PATH_ESCAPE`.
