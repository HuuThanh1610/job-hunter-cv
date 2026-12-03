import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { PluginError, Codes } from './errors.js'

/**
 * All Job Hunter CV data lives in <workspaceRoot>/job-hunter/.
 * @param {{workspaceRoot?: string|null}} [config]
 */
export function createStore(config = {}) {
  const base = config.workspaceRoot || process.cwd()
  const root = path.resolve(base, 'job-hunter')

  /** @param {string} rel */
  const abs = (rel) => {
    const p = path.resolve(root, rel)
    if (p !== root && !p.startsWith(root + path.sep)) {
      throw new PluginError('path escapes job-hunter/', Codes.PATH_ESCAPE)
    }
    return p
  }

  /**
   * @param {string} rel
   * @param {string | null} [fallback]
   */
  const readText = async (rel, fallback = null) => {
    try {
      return await fs.readFile(abs(rel), 'utf8')
    } catch (e) {
      if (e && /** @type {NodeJS.ErrnoException} */ (e).code === 'ENOENT') return fallback
      throw e
    }
  }

  /**
   * Atomic write: temp file then rename.
   * @param {string} rel
   * @param {string} text
   */
  const writeText = async (rel, text) => {
    const p = abs(rel)
    await fs.mkdir(path.dirname(p), { recursive: true })
    const tmp = path.join(path.dirname(p), `.${crypto.randomUUID()}.tmp`)
    await fs.writeFile(tmp, text)
    await fs.rename(tmp, p)
    return p
  }

  return {
    root,
    abs,
    readText,
    writeText,
    /**
     * @param {string} rel
     * @param {unknown} [fallback]
     */
    readJson: async (rel, fallback = null) => {
      const t = await readText(rel, null)
      return t === null ? fallback : JSON.parse(t)
    },
    /**
     * @param {string} rel
     * @param {unknown} value
     */
    writeJson: (rel, value) => writeText(rel, `${JSON.stringify(value, null, 2)}\n`),
    /** @param {string} rel */
    exists: async (rel) => fs.access(abs(rel)).then(() => true, () => false),
    /**
     * @param {string} rel
     * @param {Buffer | Uint8Array} buf
     */
    writeBinary: async (rel, buf) => {
      const p = abs(rel)
      await fs.mkdir(path.dirname(p), { recursive: true })
      const tmp = path.join(path.dirname(p), `.${crypto.randomUUID()}.tmp`)
      await fs.writeFile(tmp, buf)
      await fs.rename(tmp, p)
      return p
    },
  }
}

/**
 * Safe job id: alphanumerics, dash, underscore.
 * @param {string} jobId
 */
export function assertJobId(jobId) {
  if (typeof jobId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(jobId)) {
    throw new PluginError('jobId must be 1-64 chars [A-Za-z0-9_-]', Codes.INVALID_ARGS)
  }
  return jobId
}
