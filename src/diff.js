import { parseMasterCv } from './schemas.js'
import { norm } from './keywords.js'

/**
 * @param {string[]} before
 * @param {string[]} after
 * @param {(x:string)=>string} [keyFn]
 */
function listDiff(before, after, keyFn = (x) => x) {
  const b = before.map(keyFn)
  const a = after.map(keyFn)
  const removed = before.filter((x) => !a.includes(keyFn(x)))
  const added = after.filter((x) => !b.includes(keyFn(x)))
  const orderChanged = before.length === after.length
    && removed.length === 0
    && added.length === 0
    && before.some((x, i) => keyFn(x) !== keyFn(after[i]))
  return { added, removed, orderChanged }
}

/**
 * Structured diff between master and tailored CV for quick review.
 * @param {any} masterRaw
 * @param {any} tailoredRaw
 */
export function diffCv(masterRaw, tailoredRaw) {
  const master = parseMasterCv(masterRaw)
  const tailored = parseMasterCv(tailoredRaw)

  const expKeys = (e) => `${norm(e.company)}|${norm(e.title)}`
  const projKeys = (p) => norm(p.name)
  const skillKeys = (s) => norm(s.name)

  const experience = listDiff(master.experience, tailored.experience, expKeys)
  const projects = listDiff(master.projects, tailored.projects, projKeys)
  const skills = listDiff(master.skills, tailored.skills, skillKeys)

  /** @type {string[]} */
  const notes = []
  if (experience.orderChanged) notes.push('Experience order changed to emphasize JD overlap.')
  if (projects.orderChanged) notes.push('Projects order changed to emphasize JD overlap.')
  if (skills.orderChanged) notes.push('Skills order changed to emphasize JD overlap.')
  if (experience.added.length) notes.push(`Experience added (unexpected): ${experience.added.map((e) => e.company).join(', ')}`)
  if (experience.removed.length) notes.push(`Experience removed: ${experience.removed.map((e) => e.company).join(', ')}`)
  if (skills.added.length) notes.push(`Skills added: ${skills.added.map((s) => s.name).join(', ')}`)
  if (skills.removed.length) notes.push(`Skills removed: ${skills.removed.map((s) => s.name).join(', ')}`)

  const injected = Array.isArray(tailoredRaw?.meta?.injectedKeywords) ? tailoredRaw.meta.injectedKeywords : []
  const suggested = Array.isArray(tailoredRaw?.meta?.suggestedKeywords) ? tailoredRaw.meta.suggestedKeywords : []
  if (injected.length) notes.push(`ATS keywords injected (evidenced): ${injected.join(', ')}`)
  if (suggested.length) notes.push(`Suggested keywords (not added): ${suggested.slice(0, 20).join(', ')}`)

  return {
    experience: {
      orderChanged: experience.orderChanged,
      before: master.experience.map((e) => ({ title: e.title, company: e.company })),
      after: tailored.experience.map((e) => ({ title: e.title, company: e.company })),
      added: experience.added.map((e) => ({ title: e.title, company: e.company })),
      removed: experience.removed.map((e) => ({ title: e.title, company: e.company })),
    },
    projects: {
      orderChanged: projects.orderChanged,
      before: master.projects.map((p) => p.name),
      after: tailored.projects.map((p) => p.name),
      added: projects.added.map((p) => p.name),
      removed: projects.removed.map((p) => p.name),
    },
    skills: {
      orderChanged: skills.orderChanged,
      before: master.skills.map((s) => s.name),
      after: tailored.skills.map((s) => s.name),
      added: skills.added.map((s) => s.name),
      removed: skills.removed.map((s) => s.name),
    },
    injectedKeywords: injected,
    suggestedKeywords: suggested,
    notes,
  }
}
