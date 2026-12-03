import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createTools } from './src/tools.js'
import { loadSkills } from './src/skills.js'

export const name = 'job-hunter-cv'
// workingDirectory is optional at inject-time; tools resolve it from exec.agent.ctx when present.
export const inject = ['tools', 'skills']

/**
 * @param {any} ctx
 * @param {{workspaceRoot?: string|null, pythonBin?: string}} [config]
 */
export function apply(ctx, config = {}) {
  const { tools } = createTools(config)
  for (const tool of tools) ctx.tools.register(tool)

  const here = path.dirname(fileURLToPath(import.meta.url))
  if (ctx.skills?.register) {
    for (const skill of loadSkills(path.join(here, 'skills'), name)) {
      ctx.skills.register(skill)
    }
  }
}
