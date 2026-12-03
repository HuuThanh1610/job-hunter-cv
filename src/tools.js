import fs from 'node:fs/promises'
import path from 'node:path'
import { PluginError, Codes } from './errors.js'
import { createStore, assertJobId } from './store.js'
import { parseMasterCv, parseJd } from './schemas.js'
import { tailorCv } from './tailor.js'
import { validateCv } from './validate.js'
import { diffCv } from './diff.js'
import { generateCoverLetter } from './cover-letter.js'
import { renderCvDocx } from './render-docx.js'

/** @param {unknown} value */
function textResult(value) {
  return [{ type: 'text', text: JSON.stringify(value, null, 2) }]
}

/**
 * Resolve a path relative to job-hunter root. Absolute paths must stay inside the root.
 * @param {ReturnType<typeof createStore>} store
 * @param {string} input
 */
function toStoreRel(store, input) {
  if (path.isAbsolute(input)) {
    const rel = path.relative(store.root, input)
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
      throw new PluginError('path escapes job-hunter/', Codes.PATH_ESCAPE)
    }
    return rel
  }
  return input
}

/**
 * @param {ReturnType<typeof createStore>} store
 * @param {string} jobId
 * @param {string} [jdPath]
 */
async function loadJd(store, jobId, jdPath) {
  const rel = jdPath ? toStoreRel(store, jdPath) : `jobs/${jobId}/jd.json`
  const raw = await store.readJson(rel, null)
  if (raw == null) throw new PluginError(`JD not found at job-hunter/${rel}`, Codes.NOT_FOUND)
  return parseJd(raw)
}

/**
 * @param {ReturnType<typeof createStore>} store
 * @param {string} [masterCvPath]
 */
async function loadMaster(store, masterCvPath) {
  const rel = masterCvPath ? toStoreRel(store, masterCvPath) : 'master-cv.json'
  const raw = await store.readJson(rel, null)
  if (raw == null) throw new PluginError(`master CV not found at job-hunter/${rel}`, Codes.NOT_FOUND)
  return { raw, master: parseMasterCv(raw), rel }
}

/**
 * Resolve the session workspace for one tool call.
 * Prefer explicit config.workspaceRoot, then DSH workingDirectory service, then process.cwd().
 * @param {{workspaceRoot?: string|null}} config
 * @param {any} exec
 */
function resolveWorkspaceRoot(config, exec) {
  if (config.workspaceRoot) return path.resolve(config.workspaceRoot)
  try {
    const agent = exec?.agent
    const wd = agent?.ctx?.workingDirectory
    if (wd && typeof wd.get === 'function' && agent.session) {
      return path.resolve(wd.get(agent.session))
    }
  } catch {
    // fall through
  }
  return process.cwd()
}

/**
 * @param {{workspaceRoot?: string|null, pythonBin?: string}} config
 * @param {any} exec
 */
function storeFor(config, exec) {
  return createStore({ workspaceRoot: resolveWorkspaceRoot(config, exec) })
}

/**
 * Build the five Job Hunter §5 tools.
 * @param {{workspaceRoot?: string|null, pythonBin?: string}} config
 */
export function createTools(config = {}) {
  const pythonBin = config.pythonBin

  /** @type {any[]} */
  const tools = []

  tools.push({
    name: 'tailor_cv',
    description: 'Create a tailored CV JSON from master CV + JD by reordering sections and injecting evidenced ATS keywords. Does not call an LLM and never invents employers, titles, skills, or metrics.',
    parameters: {
      type: 'object',
      properties: {
        jobId: { type: 'string', description: 'Job id under job-hunter/jobs/<jobId>/' },
        masterCvPath: { type: 'string', description: 'Optional path relative to job-hunter/ (default master-cv.json)' },
        jdPath: { type: 'string', description: 'Optional JD path relative to job-hunter/ (default jobs/<jobId>/jd.json)' },
      },
      required: ['jobId'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          jobId: { type: 'string' },
          path: { type: 'string' },
          changes: { type: 'array', items: { type: 'string' } },
          injectedKeywords: { type: 'array', items: { type: 'string' } },
          suggestedKeywords: { type: 'array', items: { type: 'string' } },
        },
        required: ['jobId', 'path', 'changes', 'injectedKeywords', 'suggestedKeywords'],
        additionalProperties: false,
      },
      render: (_a, v) => textResult(v),
    },
    async execute(args, exec) {
      exec.signal.throwIfAborted()
      const store = storeFor(config, exec)
      const jobId = assertJobId(args.jobId)
      const { master } = await loadMaster(store, args.masterCvPath)
      const jd = await loadJd(store, jobId, args.jdPath)
      const { tailored, changes, injectedKeywords, suggestedKeywords } = tailorCv(master, jd)
      const rel = `jobs/${jobId}/cv/tailored.json`
      await store.writeJson(rel, tailored)
      return {
        jobId,
        path: store.abs(rel),
        changes,
        injectedKeywords,
        suggestedKeywords,
      }
    },
  })

  tools.push({
    name: 'validate_cv',
    description: 'Validate a tailored CV against the master CV. Reports invented employers, titles, schools, projects, skills, or metrics. Prefer calling this before render_cv.',
    parameters: {
      type: 'object',
      properties: {
        jobId: { type: 'string' },
        masterCvPath: { type: 'string' },
        tailoredPath: { type: 'string', description: 'Optional path relative to job-hunter/ (default jobs/<jobId>/cv/tailored.json)' },
      },
      required: ['jobId'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          path: { type: 'string' },
          violationCount: { type: 'integer' },
          violations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                path: { type: 'string' },
                message: { type: 'string' },
                value: { type: 'string' },
              },
              required: ['path', 'message'],
              additionalProperties: true,
            },
          },
        },
        required: ['ok', 'path', 'violationCount', 'violations'],
        additionalProperties: false,
      },
      render: (_a, v) => textResult(v),
    },
    async execute(args, exec) {
      exec.signal.throwIfAborted()
      const store = storeFor(config, exec)
      const jobId = assertJobId(args.jobId)
      const { master } = await loadMaster(store, args.masterCvPath)
      const tRel = args.tailoredPath || `jobs/${jobId}/cv/tailored.json`
      const tailored = await store.readJson(tRel, null)
      if (tailored == null) throw new PluginError(`tailored CV not found at job-hunter/${tRel}`, Codes.NOT_FOUND)
      const result = validateCv(master, tailored)
      const vRel = `jobs/${jobId}/cv/validation.json`
      await store.writeJson(vRel, result)
      return {
        ok: result.ok,
        path: store.abs(vRel),
        violationCount: result.violations.length,
        violations: result.violations.map((v) => ({
          path: v.path,
          message: v.message,
          ...(v.value != null ? { value: String(v.value).slice(0, 200) } : {}),
        })),
      }
    },
  })

  tools.push({
    name: 'render_cv',
    description: 'Render the tailored CV JSON to a DOCX file using the built-in template (python-docx). By default refuses to render when validation is missing or failed.',
    parameters: {
      type: 'object',
      properties: {
        jobId: { type: 'string' },
        force: { type: 'boolean', description: 'If true, render even when validation failed (default false)' },
        tailoredPath: { type: 'string' },
      },
      required: ['jobId'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          jobId: { type: 'string' },
        },
        required: ['path', 'jobId'],
        additionalProperties: false,
      },
      render: (_a, v) => textResult(v),
    },
    async execute(args, exec) {
      exec.signal.throwIfAborted()
      const store = storeFor(config, exec)
      const jobId = assertJobId(args.jobId)
      const force = args.force === true
      const validation = await store.readJson(`jobs/${jobId}/cv/validation.json`, null)
      if (!force) {
        if (validation == null) throw new PluginError('validation.json missing; call validate_cv first', Codes.VALIDATION_FAILED)
        if (!validation.ok) throw new PluginError('validation failed; refuse to render (pass force=true to override)', Codes.VALIDATION_FAILED)
      }
      const tRel = args.tailoredPath || `jobs/${jobId}/cv/tailored.json`
      const tailored = await store.readJson(tRel, null)
      if (tailored == null) throw new PluginError(`tailored CV not found at job-hunter/${tRel}`, Codes.NOT_FOUND)
      const outRel = `jobs/${jobId}/exports/cv.docx`
      const outAbs = store.abs(outRel)
      await fs.mkdir(path.dirname(outAbs), { recursive: true })
      await renderCvDocx(tailored, outAbs, { pythonBin, signal: exec.signal })
      return { jobId, path: outAbs }
    },
  })

  tools.push({
    name: 'generate_cover_letter',
    description: 'Generate a cover letter (markdown) from master CV + JD using a deterministic template. Does not invent skills or experience.',
    parameters: {
      type: 'object',
      properties: {
        jobId: { type: 'string' },
        language: { type: 'string', description: 'en or vi (default from JD or en)' },
        masterCvPath: { type: 'string' },
        jdPath: { type: 'string' },
      },
      required: ['jobId'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          language: { type: 'string' },
          preview: { type: 'string' },
        },
        required: ['path', 'language', 'preview'],
        additionalProperties: false,
      },
      render: (_a, v) => textResult(v),
    },
    async execute(args, exec) {
      exec.signal.throwIfAborted()
      const store = storeFor(config, exec)
      const jobId = assertJobId(args.jobId)
      const { master } = await loadMaster(store, args.masterCvPath)
      const jd = await loadJd(store, jobId, args.jdPath)
      const language = args.language === 'vi' || args.language === 'en' ? args.language : jd.language
      const letter = generateCoverLetter(master, jd, language)
      const rel = `jobs/${jobId}/exports/cover-letter.${language}.md`
      await store.writeText(rel, letter.markdown)
      return {
        path: store.abs(rel),
        language: letter.language,
        preview: letter.markdown.slice(0, 500),
      }
    },
  })

  tools.push({
    name: 'diff_cv',
    description: 'Show structured changes between the master CV and the tailored CV for quick user review (order changes, added/removed items, injected keywords).',
    parameters: {
      type: 'object',
      properties: {
        jobId: { type: 'string' },
        masterCvPath: { type: 'string' },
        tailoredPath: { type: 'string' },
      },
      required: ['jobId'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          notes: { type: 'array', items: { type: 'string' } },
          injectedKeywords: { type: 'array', items: { type: 'string' } },
          suggestedKeywords: { type: 'array', items: { type: 'string' } },
          experience: { type: 'object', additionalProperties: true },
          projects: { type: 'object', additionalProperties: true },
          skills: { type: 'object', additionalProperties: true },
        },
        required: ['notes', 'injectedKeywords', 'suggestedKeywords', 'experience', 'projects', 'skills'],
        additionalProperties: true,
      },
      render: (_a, v) => textResult(v),
    },
    async execute(args, exec) {
      exec.signal.throwIfAborted()
      const store = storeFor(config, exec)
      const jobId = assertJobId(args.jobId)
      const { master } = await loadMaster(store, args.masterCvPath)
      const tRel = args.tailoredPath || `jobs/${jobId}/cv/tailored.json`
      const tailored = await store.readJson(tRel, null)
      if (tailored == null) throw new PluginError(`tailored CV not found at job-hunter/${tRel}`, Codes.NOT_FOUND)
      return diffCv(master, tailored)
    },
  })

  return { tools }
}
