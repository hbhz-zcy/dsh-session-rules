// Self-test for dsh-session-rules: verifies the single prompt section, the
// "#"-comment document format, and the live re-read. Run: node test/selftest.mjs
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const pluginDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const { apply, toRulesText } = await import(pathToFileURL(path.join(pluginDir, 'index.js')).href)

/** Wrap processed rules the way the prompt section does. */
const wrap = (text) => `<session-rules>\n${text}\n</session-rules>`

/** Build a stub host context that records the plugin's section. */
function stubContext() {
  const recorded = { section: undefined }
  const ctx = {
    effect(fn) {
      return fn()
    },
    systemPrompt: {
      section(options) {
        recorded.section = options
        return () => {}
      },
    },
  }
  return { ctx, recorded }
}

// 1. toRulesText: comment lines are dropped, everything else is joined in order.
assert.equal(
  toRulesText('# 标题\n## 规则  \n\n1. 规则一  \n   # 缩进注释\n2. 规则二  \n'),
  '1. 规则一  \n2. 规则二  ',
  'whole-line comments (any indentation) are removed; other lines stay verbatim',
)
assert.equal(toRulesText('#\nrule 1\n# trailing note\n'), 'rule 1', 'a bare "#" line is a comment')
assert.equal(
  toRulesText('规则里可以出现 # 号\n2. 行中 # 不是注释\n'),
  '规则里可以出现 # 号\n2. 行中 # 不是注释',
  'only a leading # starts a comment',
)
assert.equal(
  toRulesText('\uFEFF# 标题\r\nrule 1\r\n\r\n# note\r\nrule 2\r\n'),
  'rule 1\n\nrule 2',
  'BOM and CRLF are normalized; interior blank lines survive',
)
assert.equal(toRulesText(''), '', 'empty document has no rules text')
assert.equal(toRulesText('   \n\n\t'), '', 'whitespace-only document has no rules text')
assert.equal(toRulesText('# only comment\n  # another\n'), '', 'comment-only document has no rules text')
assert.equal(toRulesText(undefined), '', 'non-text input has no rules text')

const dir = mkdtempSync(path.join(tmpdir(), 'session-rules-'))
const doc = path.join(dir, 'custom.md')
writeFileSync(doc, '# R1\n\n- first rule\n', 'utf8')

// 2. Apply with an absolute document path; the section keeps its public interface.
const first = stubContext()
apply(first.ctx, { file: doc })
const section = first.recorded.section
assert.ok(section, 'section registered')
assert.equal(section.name, 'plugin:session-rules')
assert.equal(section.order, 10050)
assert.equal(section.interpolate, false, 'document text must stay literal')
assert.equal(typeof section.text, 'function', 'text is read lazily per assembly')
assert.equal(section.text(), wrap('- first rule'), 'comment lines never reach the prompt')

// 3. Editing the document is visible on the next assembly (no reload needed).
writeFileSync(doc, '# R2\n\n{{not-a-variable}} literal\n', 'utf8')
assert.equal(section.text(), wrap('{{not-a-variable}} literal'))

// 4. Empty, comment-only and missing documents degrade to a notice.
writeFileSync(doc, '   \n', 'utf8')
assert.ok(section.text().includes('缺失、为空或只有注释行'))
writeFileSync(doc, '# title only\n  # note\n', 'utf8')
assert.ok(section.text().includes('缺失、为空或只有注释行'))
rmSync(doc, { force: true })
assert.ok(section.text().includes('缺失、为空或只有注释行'))

// 5. Relative file names resolve against the package directory (bundled rules.md),
//    and the bundled document's "#" title is treated as a comment.
const second = stubContext()
apply(second.ctx, {})
const bundled = readFileSync(path.join(pluginDir, 'rules.md'), 'utf8')
assert.equal(second.recorded.section.text(), wrap(toRulesText(bundled)), 'bundled document renders')
assert.ok(!second.recorded.section.text().includes('## 规则'), 'bundled title line is a comment')

rmSync(dir, { recursive: true, force: true })
console.log('session-rules self-test: OK')
