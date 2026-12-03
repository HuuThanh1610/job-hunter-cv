/**
 * Deterministic cover letter fill from master CV + JD. No invented claims.
 * @param {any} master
 * @param {any} jd
 * @param {'en'|'vi'} [language]
 */
export function generateCoverLetter(master, jd, language = 'en') {
  const lang = language === 'vi' ? 'vi' : 'en'
  const topSkills = (master.skills || []).slice(0, 5).map((s) => (typeof s === 'string' ? s : s.name)).filter(Boolean)
  const topRole = (master.experience || [])[0]
  const roleLine = topRole
    ? (lang === 'vi'
      ? `Kinh nghiệm gần nhất: ${topRole.title} tại ${topRole.company}.`
      : `Most recent role: ${topRole.title} at ${topRole.company}.`)
    : ''

  const skillLine = topSkills.length
    ? (lang === 'vi'
      ? `Các năng lực đã có trong hồ sơ: ${topSkills.join(', ')}.`
      : `Skills already present in my profile: ${topSkills.join(', ')}.`)
    : ''

  const body = lang === 'vi'
    ? [
      `Kính gửi Quý công ty ${jd.company},`,
      '',
      `Tôi viết thư này để ứng tuyển vị trí ${jd.title}.`,
      roleLine,
      skillLine,
      'Tôi chỉ nêu các thông tin đã có trong hồ sơ gốc và sẵn sàng cung cấp thêm chi tiết khi được yêu cầu.',
      '',
      'Trân trọng,',
      master.name,
    ].filter((l) => l !== undefined)
    : [
      `Dear ${jd.company} Hiring Team,`,
      '',
      `I am writing to apply for the ${jd.title} role.`,
      roleLine,
      skillLine,
      'I only reference experience already present in my master CV and can provide more detail on request.',
      '',
      'Sincerely,',
      master.name,
    ].filter((l) => l !== undefined)

  return {
    language: lang,
    markdown: `${body.join('\n')}\n`,
    meta: {
      company: jd.company,
      title: jd.title,
      generatedAt: new Date().toISOString(),
      source: 'generate_cover_letter',
    },
  }
}
