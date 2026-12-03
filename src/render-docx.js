import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { PluginError, Codes } from './errors.js'

/**
 * Resolve a Python with python-docx. Prefer DSH workspace Python when present.
 * @param {string | undefined} pythonBin
 */
function resolvePython(pythonBin) {
  if (pythonBin) return pythonBin
  if (process.env.JOB_HUNTER_PYTHON) return process.env.JOB_HUNTER_PYTHON
  return 'python3'
}

/**
 * Render CV JSON to DOCX via a short python-docx script.
 * Keeps rendering out of Node deps; requires python-docx available to the interpreter.
 *
 * @param {any} cv
 * @param {string} outPath absolute path
 * @param {{pythonBin?: string, signal?: AbortSignal}} [opts]
 */
export async function renderCvDocx(cv, outPath, opts = {}) {
  const python = resolvePython(opts.pythonBin)
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'jh-cv-'))
  const jsonPath = path.join(tmpDir, 'cv.json')
  const scriptPath = path.join(tmpDir, 'render.py')
  await fs.writeFile(jsonPath, JSON.stringify(cv))
  await fs.writeFile(scriptPath, RENDER_PY)

  try {
    await run(python, [scriptPath, jsonPath, outPath], opts.signal)
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    throw new PluginError(`DOCX render failed: ${msg}`, Codes.RENDER_FAILED)
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {})
  }
  return outPath
}

/**
 * @param {string} cmd
 * @param {string[]} args
 * @param {AbortSignal | undefined} signal
 */
function run(cmd, args, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    let stderr = ''
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (c) => { stderr += c })
    const onAbort = () => {
      child.kill('SIGTERM')
      reject(new Error('cancelled'))
    }
    if (signal) {
      if (signal.aborted) return onAbort()
      signal.addEventListener('abort', onAbort, { once: true })
    }
    child.on('error', (err) => {
      if (signal) signal.removeEventListener('abort', onAbort)
      reject(err)
    })
    child.on('close', (code) => {
      if (signal) signal.removeEventListener('abort', onAbort)
      if (code === 0) resolve(undefined)
      else reject(new Error(stderr.trim() || `exit ${code}`))
    })
  })
}

const RENDER_PY = `#!/usr/bin/env python3
import json, sys
from docx import Document
from docx.shared import Pt

cv_path, out_path = sys.argv[1], sys.argv[2]
cv = json.load(open(cv_path, encoding='utf-8'))
doc = Document()
style = doc.styles['Normal']
style.font.name = 'Calibri'
style.font.size = Pt(11)

name = cv.get('name') or ''
doc.add_heading(name, level=0)
contact = cv.get('contact') or {}
bits = [x for x in [contact.get('location'), contact.get('email'), contact.get('phone')] if x]
links = contact.get('links') or []
line = ' | '.join(bits + list(links))
if line:
    doc.add_paragraph(line)

summary = cv.get('summary')
if summary:
    doc.add_heading('Summary', level=1)
    doc.add_paragraph(summary)

skills = cv.get('skills') or []
if skills:
    doc.add_heading('Skills', level=1)
    names = []
    for s in skills:
        if isinstance(s, str):
            names.append(s)
        else:
            label = s.get('name') or ''
            kws = s.get('keywords') or []
            names.append(label + (f" ({', '.join(kws)})" if kws else ''))
    doc.add_paragraph(', '.join(names))

exp = cv.get('experience') or []
if exp:
    doc.add_heading('Experience', level=1)
    for e in exp:
        title = e.get('title') or ''
        company = e.get('company') or ''
        dates = e.get('dates') or ''
        head = f"{title}, {company}" + (f" — {dates}" if dates else '')
        p = doc.add_paragraph()
        run = p.add_run(head)
        run.bold = True
        for b in e.get('bullets') or []:
            doc.add_paragraph(b, style='List Bullet')

projects = cv.get('projects') or []
if projects:
    doc.add_heading('Projects', level=1)
    for p in projects:
        head = p.get('name') or ''
        dates = p.get('dates') or ''
        line = head + (f" — {dates}" if dates else '')
        para = doc.add_paragraph()
        run = para.add_run(line)
        run.bold = True
        stack = p.get('stack') or []
        if stack:
            doc.add_paragraph('Stack: ' + ', '.join(stack))
        for b in p.get('bullets') or []:
            doc.add_paragraph(b, style='List Bullet')

edu = cv.get('education') or []
if edu:
    doc.add_heading('Education', level=1)
    for e in edu:
        degree = e.get('degree') or ''
        school = e.get('school') or ''
        dates = e.get('dates') or ''
        head = f"{degree}, {school}" + (f" — {dates}" if dates else '')
        para = doc.add_paragraph()
        run = para.add_run(head)
        run.bold = True
        if e.get('details'):
            doc.add_paragraph(e['details'])

doc.save(out_path)
`
