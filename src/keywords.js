/** @param {string} s */
export function norm(s) {
  return String(s)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9+#.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** @param {string} text */
export function tokens(text) {
  return norm(text).split(' ').filter((t) => t.length >= 2)
}

/**
 * Extract ATS keywords from JD fields.
 * Prefer structured skill/keyword lists. Title tokens are included only when
 * length >= 5 to avoid noisy verbs from free-text descriptions.
 * @param {{required_skills:string[], nice_to_have:string[], keywords:string[], description:string, title:string}} jd
 */
export function jdKeywords(jd) {
  /** @type {string[]} */
  const out = []
  const push = (v) => {
    const n = norm(v)
    if (n && !out.includes(n)) out.push(n)
  }
  for (const s of jd.required_skills) push(s)
  for (const s of jd.nice_to_have) push(s)
  for (const s of jd.keywords) push(s)
  // Do not tokenize free-text title/description into keywords — too noisy for ATS inject.
  return out
}

/**
 * Score how well a text blob overlaps keywords.
 * @param {string} text
 * @param {string[]} keywords
 */
export function overlapScore(text, keywords) {
  const bag = new Set(tokens(text))
  let score = 0
  for (const k of keywords) {
    const kt = tokens(k)
    if ((kt.length && kt.every((t) => bag.has(t))) || bag.has(norm(k))) score += 1
  }
  return score
}

/**
 * True if keyword already evidenced in master CV text corpus.
 * @param {string} keyword
 * @param {string} corpus
 */
export function evidencedIn(keyword, corpus) {
  const bag = new Set(tokens(corpus))
  const kt = tokens(keyword)
  return (kt.length > 0 && kt.every((t) => bag.has(t))) || bag.has(norm(keyword))
}
