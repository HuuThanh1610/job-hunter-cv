import { norm, tokens } from './keywords.js'
import { masterCorpus, parseMasterCv } from './schemas.js'

/**
 * @param {string} value
 * @param {Set<string>} bag
 */
function claimMissing(value, bag) {
  const parts = tokens(value)
  if (!parts.length) return false
  // Require every token of the claim to appear in master corpus tokens.
  return !parts.every((t) => bag.has(t))
}

/**
 * Validate tailored CV does not invent experience, education, projects, skills, or metrics
 * relative to the master CV.
 *
 * @param {any} masterRaw
 * @param {any} tailoredRaw
 */
export function validateCv(masterRaw, tailoredRaw) {
  const master = parseMasterCv(masterRaw)
  const tailored = parseMasterCv(tailoredRaw)
  /** @type {{path:string, message:string, value?:string}[]} */
  const violations = []

  const bag = new Set(tokens(masterCorpus(master)))
  const masterCompanies = new Set(master.experience.map((e) => norm(e.company)))
  const masterTitles = new Set(master.experience.map((e) => norm(e.title)))
  const masterSchools = new Set(master.education.map((e) => norm(e.school)))
  const masterDegrees = new Set(master.education.map((e) => norm(e.degree)))
  const masterProjects = new Set(master.projects.map((p) => norm(p.name)))
  const masterSkillNames = new Set(master.skills.map((s) => norm(s.name)))
  const masterSkillKeywords = new Set(master.skills.flatMap((s) => (s.keywords || []).map((k) => norm(k))))
  const masterBullets = new Set([
    ...master.experience.flatMap((e) => e.bullets || []),
    ...master.projects.flatMap((p) => p.bullets || []),
  ].map((b) => norm(b)))

  if (norm(tailored.name) !== norm(master.name)) {
    violations.push({ path: 'name', message: 'name differs from master CV', value: tailored.name })
  }

  for (const [i, e] of tailored.experience.entries()) {
    if (!masterCompanies.has(norm(e.company))) {
      violations.push({ path: `experience[${i}].company`, message: 'invented employer', value: e.company })
    }
    if (!masterTitles.has(norm(e.title))) {
      violations.push({ path: `experience[${i}].title`, message: 'invented job title', value: e.title })
    }
    for (const [j, b] of (e.bullets || []).entries()) {
      if (!masterBullets.has(norm(b)) && claimMissing(b, bag)) {
        violations.push({ path: `experience[${i}].bullets[${j}]`, message: 'bullet not evidenced in master CV', value: b })
      }
      if (/\d/.test(b) && claimMissing(b, bag)) {
        violations.push({ path: `experience[${i}].bullets[${j}]`, message: 'metric/number not evidenced in master CV', value: b })
      }
    }
  }

  for (const [i, e] of tailored.education.entries()) {
    if (!masterSchools.has(norm(e.school))) {
      violations.push({ path: `education[${i}].school`, message: 'invented school', value: e.school })
    }
    if (!masterDegrees.has(norm(e.degree))) {
      violations.push({ path: `education[${i}].degree`, message: 'invented degree', value: e.degree })
    }
  }

  for (const [i, p] of tailored.projects.entries()) {
    if (!masterProjects.has(norm(p.name))) {
      violations.push({ path: `projects[${i}].name`, message: 'invented project', value: p.name })
    }
    for (const [j, b] of (p.bullets || []).entries()) {
      if (!masterBullets.has(norm(b)) && claimMissing(b, bag)) {
        violations.push({ path: `projects[${i}].bullets[${j}]`, message: 'project bullet not evidenced', value: b })
      }
    }
    for (const [j, s] of (p.stack || []).entries()) {
      if (claimMissing(s, bag)) {
        violations.push({ path: `projects[${i}].stack[${j}]`, message: 'stack item not evidenced', value: s })
      }
    }
  }

  for (const [i, s] of tailored.skills.entries()) {
    const nameOk = masterSkillNames.has(norm(s.name)) || !claimMissing(s.name, bag)
    if (!nameOk) {
      violations.push({ path: `skills[${i}].name`, message: 'invented skill', value: s.name })
    }
    for (const [j, k] of (s.keywords || []).entries()) {
      const ok = masterSkillKeywords.has(norm(k)) || !claimMissing(k, bag)
      if (!ok) {
        violations.push({ path: `skills[${i}].keywords[${j}]`, message: 'invented skill keyword', value: k })
      }
    }
  }

  // Tailored summary must not introduce tokens absent from master (except short glue words already filtered by tokens()).
  if (tailored.summary && claimMissing(tailored.summary, bag)) {
    // Soft: only flag if summary contains a number/metric not in master.
    if (/\d/.test(tailored.summary)) {
      violations.push({ path: 'summary', message: 'summary metric not evidenced in master CV', value: tailored.summary })
    }
  }

  return {
    ok: violations.length === 0,
    violations,
    checkedAt: new Date().toISOString(),
  }
}
