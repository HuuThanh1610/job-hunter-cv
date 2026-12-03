import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createTools } from '../src/tools.js'
import { tailorCv } from '../src/tailor.js'
import { validateCv } from '../src/validate.js'
import { diffCv } from '../src/diff.js'
import { generateCoverLetter } from '../src/cover-letter.js'
import { parseMasterCv, parseJd } from '../src/schemas.js'
import { PluginError, Codes } from '../src/errors.js'

const masterFixture = {
  name: 'Nguyen Van A',
  contact: { email: 'a@example.com', phone: null, location: 'Ho Chi Minh', links: ['https://github.com/a'] },
  summary: 'Backend engineer with Node.js and PostgreSQL experience.',
  skills: [
    { name: 'Node.js', keywords: ['javascript', 'express'] },
    { name: 'PostgreSQL', keywords: ['sql'] },
    { name: 'Docker', keywords: [] },
  ],
  experience: [
    {
      title: 'Backend Engineer',
      company: 'Acme Soft',
      dates: '2022-01 – 2024-12',
      bullets: [
        'Built REST APIs with Node.js and Express',
        'Reduced p95 latency by 40% on checkout',
      ],
    },
    {
      title: 'Junior Developer',
      company: 'Startup XYZ',
      dates: '2020-06 – 2021-12',
      bullets: ['Maintained internal tools'],
    },
  ],
  education: [
    { degree: 'BSc Computer Science', school: 'HCMUS', dates: '2016 – 2020', details: null },
  ],
  projects: [
    {
      name: 'Job Board Parser',
      dates: '2023',
      stack: ['Node.js', 'PostgreSQL'],
      bullets: ['Parsed job listings into structured JSON'],
    },
  ],
}

const jdFixture = {
  title: 'Senior Backend Engineer',
  company: 'Example Corp',
  description: 'Looking for Node.js PostgreSQL Docker Kubernetes experience. ATS keywords: Express.',
  required_skills: ['Node.js', 'PostgreSQL', 'Kubernetes'],
  nice_to_have: ['Docker'],
  keywords: ['Express'],
  language: 'en',
}

async function tempWorkspace() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'jh-cv-test-'))
  return dir
}

function toolMap(config) {
  const { tools } = createTools(config)
  return Object.fromEntries(tools.map((t) => [t.name, t]))
}

const fakeExec = { signal: { throwIfAborted() {}, aborted: false, addEventListener() {}, removeEventListener() {} } }

test('parseMasterCv rejects missing name', () => {
  assert.throws(() => parseMasterCv({}), (e) => e instanceof PluginError && e.code === Codes.INVALID_ARGS)
})

test('tailorCv reorders experience toward Node/Postgres and suggests Kubernetes', () => {
  const master = parseMasterCv(masterFixture)
  const jd = parseJd(jdFixture)
  const { tailored, suggestedKeywords, injectedKeywords } = tailorCv(master, jd)
  assert.equal(tailored.experience[0].company, 'Acme Soft')
  assert.ok(suggestedKeywords.map((k) => k.toLowerCase()).includes('kubernetes'))
  // Express is evidenced via skill keywords / bullets → may be injected
  assert.ok(Array.isArray(injectedKeywords))
  const v = validateCv(master, tailored)
  assert.equal(v.ok, true, JSON.stringify(v.violations, null, 2))
})

test('validateCv catches invented employer and skill', () => {
  const master = parseMasterCv(masterFixture)
  const bad = structuredClone(master)
  bad.experience.push({ title: 'CTO', company: 'FakeCorp', dates: '2025', bullets: ['Grew revenue 900%'] })
  bad.skills.push({ name: 'Kubernetes', keywords: [] })
  const v = validateCv(master, bad)
  assert.equal(v.ok, false)
  assert.ok(v.violations.some((x) => x.message.includes('invented employer')))
  assert.ok(v.violations.some((x) => x.message.includes('invented skill') || x.path.includes('skills')))
})

test('diffCv reports order change', () => {
  const master = parseMasterCv(masterFixture)
  const jd = parseJd(jdFixture)
  const { tailored } = tailorCv(master, jd)
  const d = diffCv(master, tailored)
  assert.ok(d.notes.length >= 1)
  assert.equal(d.experience.after[0].company, 'Acme Soft')
})

test('generateCoverLetter stays within master facts', () => {
  const master = parseMasterCv(masterFixture)
  const jd = parseJd(jdFixture)
  const en = generateCoverLetter(master, jd, 'en')
  assert.match(en.markdown, /Example Corp/)
  assert.match(en.markdown, /Nguyen Van A/)
  assert.doesNotMatch(en.markdown, /Kubernetes/)
  const vi = generateCoverLetter(master, jd, 'vi')
  assert.match(vi.markdown, /ứng tuyển/)
})

test('tools: tailor → validate → diff happy path', async () => {
  const root = await tempWorkspace()
  const tools = toolMap({ workspaceRoot: root })
  await fs.mkdir(path.join(root, 'job-hunter', 'jobs', 'job1'), { recursive: true })
  await fs.writeFile(path.join(root, 'job-hunter', 'master-cv.json'), JSON.stringify(masterFixture, null, 2))
  await fs.writeFile(path.join(root, 'job-hunter', 'jobs', 'job1', 'jd.json'), JSON.stringify(jdFixture, null, 2))

  const tailored = await tools.tailor_cv.execute({ jobId: 'job1' }, fakeExec)
  assert.ok(tailored.path.endsWith(path.join('jobs', 'job1', 'cv', 'tailored.json')))

  const validation = await tools.validate_cv.execute({ jobId: 'job1' }, fakeExec)
  assert.equal(validation.ok, true)

  const diff = await tools.diff_cv.execute({ jobId: 'job1' }, fakeExec)
  assert.ok(Array.isArray(diff.notes))

  const letter = await tools.generate_cover_letter.execute({ jobId: 'job1', language: 'en' }, fakeExec)
  assert.ok(letter.path.endsWith('.md'))
  const md = await fs.readFile(letter.path, 'utf8')
  assert.match(md, /Senior Backend Engineer/)
})

test('render_cv refuses without validation', async () => {
  const root = await tempWorkspace()
  const tools = toolMap({ workspaceRoot: root })
  await fs.mkdir(path.join(root, 'job-hunter', 'jobs', 'job1', 'cv'), { recursive: true })
  await fs.writeFile(path.join(root, 'job-hunter', 'master-cv.json'), JSON.stringify(masterFixture, null, 2))
  await fs.writeFile(path.join(root, 'job-hunter', 'jobs', 'job1', 'cv', 'tailored.json'), JSON.stringify(masterFixture, null, 2))
  await assert.rejects(
    () => tools.render_cv.execute({ jobId: 'job1' }, fakeExec),
    (e) => e instanceof PluginError && e.code === Codes.VALIDATION_FAILED,
  )
})

test('render_cv writes docx after validation when python-docx available', async () => {
  const root = await tempWorkspace()
  const python = process.env.JOB_HUNTER_PYTHON
    || '/Users/thanhnh/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/python/bin/python3'
  const tools = toolMap({ workspaceRoot: root, pythonBin: python })
  await fs.mkdir(path.join(root, 'job-hunter', 'jobs', 'job1'), { recursive: true })
  await fs.writeFile(path.join(root, 'job-hunter', 'master-cv.json'), JSON.stringify(masterFixture, null, 2))
  await fs.writeFile(path.join(root, 'job-hunter', 'jobs', 'job1', 'jd.json'), JSON.stringify(jdFixture, null, 2))
  await tools.tailor_cv.execute({ jobId: 'job1' }, fakeExec)
  const v = await tools.validate_cv.execute({ jobId: 'job1' }, fakeExec)
  assert.equal(v.ok, true)
  const out = await tools.render_cv.execute({ jobId: 'job1' }, fakeExec)
  const st = await fs.stat(out.path)
  assert.ok(st.size > 1000)
  assert.ok(out.path.endsWith('.docx'))
})

test('path escape rejected', async () => {
  const root = await tempWorkspace()
  const tools = toolMap({ workspaceRoot: root })
  await fs.mkdir(path.join(root, 'job-hunter'), { recursive: true })
  await fs.writeFile(path.join(root, 'job-hunter', 'master-cv.json'), JSON.stringify(masterFixture, null, 2))
  await assert.rejects(
    () => tools.tailor_cv.execute({ jobId: '../evil' }, fakeExec),
    (e) => e instanceof PluginError && e.code === Codes.INVALID_ARGS,
  )
})
