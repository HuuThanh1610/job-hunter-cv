import { jdKeywords, overlapScore, evidencedIn, norm } from './keywords.js'
import { masterCorpus } from './schemas.js'

/**
 * Deterministic tailor: reorder experience/projects/skills by JD overlap,
 * inject ATS keywords only when already evidenced in master corpus.
 * Never invents employers, titles, metrics, degrees, or skills.
 *
 * @param {import('./schemas.js').parseMasterCv extends Function ? any : never} master
 * @param {any} jd
 */
export function tailorCv(master, jd) {
  const keywords = jdKeywords(jd)
  const corpus = masterCorpus(master)

  const experience = [...master.experience]
    .map((e, index) => ({
      ...e,
      bullets: [...(e.bullets || [])],
      _score: overlapScore(`${e.title} ${e.company} ${(e.bullets || []).join(' ')}`, keywords),
      _index: index,
    }))
    .sort((a, b) => b._score - a._score || a._index - b._index)
    .map(({ _score, _index, ...rest }) => rest)

  const projects = [...master.projects]
    .map((p, index) => ({
      ...p,
      bullets: [...(p.bullets || [])],
      stack: [...(p.stack || [])],
      _score: overlapScore(`${p.name} ${(p.bullets || []).join(' ')} ${(p.stack || []).join(' ')}`, keywords),
      _index: index,
    }))
    .sort((a, b) => b._score - a._score || a._index - b._index)
    .map(({ _score, _index, ...rest }) => rest)

  const skills = [...master.skills]
    .map((s, index) => ({
      ...s,
      keywords: [...(s.keywords || [])],
      _score: overlapScore(`${s.name} ${(s.keywords || []).join(' ')}`, keywords),
      _index: index,
    }))
    .sort((a, b) => b._score - a._score || a._index - b._index)
    .map(({ _score, _index, ...rest }) => rest)

  /** @type {string[]} */
  const injectedKeywords = []
  /** @type {string[]} */
  const suggestedKeywords = []

  for (const kw of keywords) {
    const alreadyListed = skills.some((s) => norm(s.name) === norm(kw) || (s.keywords || []).some((k) => norm(k) === norm(kw)))
    if (alreadyListed) continue
    if (evidencedIn(kw, corpus)) {
      // Attach evidenced keyword to the top skill as ATS alias, or create a keyword-only skill row
      // only when an exact skill name match exists in corpus tokens — never invent new skill names.
      const host = skills[0]
      if (host) {
        if (!host.keywords.some((k) => norm(k) === norm(kw))) {
          host.keywords.push(kw)
          injectedKeywords.push(kw)
        }
      }
    } else {
      suggestedKeywords.push(kw)
    }
  }

  const tailored = {
    name: master.name,
    contact: { ...master.contact, links: [...(master.contact.links || [])] },
    summary: master.summary,
    skills,
    experience,
    education: master.education.map((e) => ({ ...e })),
    projects,
    meta: {
      source: 'tailor_cv',
      tailoredAt: new Date().toISOString(),
      jdTitle: jd.title,
      jdCompany: jd.company,
      injectedKeywords,
      suggestedKeywords,
      keywordCount: keywords.length,
    },
  }

  const changes = [
    `Reordered experience by JD keyword overlap (${experience.length} roles).`,
    `Reordered projects by JD keyword overlap (${projects.length} projects).`,
    `Reordered skills; injected ${injectedKeywords.length} evidenced ATS keyword(s).`,
    suggestedKeywords.length
      ? `Suggested (not invented) missing keywords: ${suggestedKeywords.slice(0, 12).join(', ')}${suggestedKeywords.length > 12 ? '…' : ''}.`
      : 'No missing keyword suggestions.',
  ]

  return { tailored, changes, injectedKeywords, suggestedKeywords, keywords }
}
