import { PluginError, Codes } from './errors.js'

/** @param {unknown} v */
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
/** @param {unknown} v */
const isStr = (v) => typeof v === 'string'
/** @param {unknown} v */
const strArr = (v) => Array.isArray(v) && v.every(isStr)

/**
 * Normalize skill entries to {name, keywords?}.
 * @param {unknown} skills
 */
export function normalizeSkills(skills) {
  if (!Array.isArray(skills)) throw new PluginError('skills must be an array', Codes.INVALID_ARGS)
  return skills.map((s, i) => {
    if (isStr(s)) return { name: s.trim(), keywords: /** @type {string[]} */ ([]) }
    if (!isObj(s) || !isStr(s.name)) throw new PluginError(`skills[${i}] invalid`, Codes.INVALID_ARGS)
    const keywords = s.keywords == null
      ? []
      : strArr(s.keywords) ? s.keywords.map((k) => String(k).trim()).filter(Boolean) : null
    if (keywords === null) throw new PluginError(`skills[${i}].keywords invalid`, Codes.INVALID_ARGS)
    return { name: s.name.trim(), keywords }
  }).filter((s) => s.name)
}

/**
 * @param {unknown} raw
 */
export function parseMasterCv(raw) {
  if (!isObj(raw)) throw new PluginError('master CV must be an object', Codes.INVALID_ARGS)
  if (!isStr(raw.name) || !raw.name.trim()) throw new PluginError('master CV name required', Codes.INVALID_ARGS)

  const contact = isObj(raw.contact) ? {
    email: raw.contact.email == null ? null : String(raw.contact.email),
    phone: raw.contact.phone == null ? null : String(raw.contact.phone),
    location: raw.contact.location == null ? null : String(raw.contact.location),
    links: strArr(raw.contact.links) ? raw.contact.links.map(String) : [],
  } : { email: null, phone: null, location: null, links: [] }

  const experience = Array.isArray(raw.experience) ? raw.experience.map((e, i) => {
    if (!isObj(e) || !isStr(e.title) || !isStr(e.company)) {
      throw new PluginError(`experience[${i}] invalid`, Codes.INVALID_ARGS)
    }
    return {
      title: e.title,
      company: e.company,
      dates: e.dates == null ? null : String(e.dates),
      location: e.location == null ? null : String(e.location),
      bullets: strArr(e.bullets) ? e.bullets.map(String) : [],
    }
  }) : []

  const education = Array.isArray(raw.education) ? raw.education.map((e, i) => {
    if (!isObj(e) || !isStr(e.degree) || !isStr(e.school)) {
      throw new PluginError(`education[${i}] invalid`, Codes.INVALID_ARGS)
    }
    return {
      degree: e.degree,
      school: e.school,
      dates: e.dates == null ? null : String(e.dates),
      details: e.details == null ? null : String(e.details),
    }
  }) : []

  const projects = Array.isArray(raw.projects) ? raw.projects.map((p, i) => {
    if (!isObj(p) || !isStr(p.name)) throw new PluginError(`projects[${i}] invalid`, Codes.INVALID_ARGS)
    return {
      name: p.name,
      dates: p.dates == null ? null : String(p.dates),
      bullets: strArr(p.bullets) ? p.bullets.map(String) : [],
      stack: strArr(p.stack) ? p.stack.map(String) : [],
    }
  }) : []

  return {
    name: raw.name.trim(),
    contact,
    summary: raw.summary == null ? null : String(raw.summary),
    skills: normalizeSkills(raw.skills ?? []),
    experience,
    education,
    projects,
  }
}

/**
 * @param {unknown} raw
 */
export function parseJd(raw) {
  if (!isObj(raw)) throw new PluginError('JD must be an object', Codes.INVALID_ARGS)
  if (!isStr(raw.title) || !isStr(raw.company)) {
    throw new PluginError('JD title and company required', Codes.INVALID_ARGS)
  }
  return {
    title: raw.title,
    company: raw.company,
    description: raw.description == null ? '' : String(raw.description),
    required_skills: strArr(raw.required_skills) ? raw.required_skills.map(String) : [],
    nice_to_have: strArr(raw.nice_to_have) ? raw.nice_to_have.map(String) : [],
    keywords: strArr(raw.keywords) ? raw.keywords.map(String) : [],
    language: raw.language === 'vi' ? 'vi' : 'en',
  }
}

/**
 * Flatten master CV into a searchable corpus for evidence checks.
 * @param {ReturnType<typeof parseMasterCv>} cv
 */
export function masterCorpus(cv) {
  const parts = [
    cv.name,
    cv.summary ?? '',
    ...cv.skills.map((s) => `${s.name} ${(s.keywords || []).join(' ')}`),
    ...cv.experience.flatMap((e) => [e.title, e.company, e.dates ?? '', ...(e.bullets || [])]),
    ...cv.education.flatMap((e) => [e.degree, e.school, e.dates ?? '', e.details ?? '']),
    ...cv.projects.flatMap((p) => [p.name, ...(p.bullets || []), ...(p.stack || [])]),
  ]
  return parts.join('\n')
}
