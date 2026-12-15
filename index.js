/**
 * dsh-session-rules — present one Markdown document to every agent, comments removed.
 *
 * The whole plugin is a single registration: a global system-prompt section whose
 * text is the processed document content. There is no "read this file" instruction,
 * no tool guard, and no per-session state — the processed document itself is what the
 * model sees, from the first request of every session onwards.
 *
 * Document format: a line whose first non-whitespace character is `#` is a comment.
 * Comment lines are dropped; every other line is kept verbatim, in source order, and
 * the survivors are joined with "\n" into the single text that gets presented. Leading
 * and trailing blank lines are trimmed and CRLF/CR line endings are normalized to LF,
 * so a Markdown title such as `## 规则` can stay in the file without reaching the
 * model while lists, indentation and hard line breaks keep their layout.
 *
 * The file is re-read and re-parsed on every prompt assembly, so editing the document
 * takes effect immediately without reloading the plugin.
 *
 * @module dsh-session-rules
 */

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'session-rules'

/** Host services this plugin contributes to. */
export const inject = ['systemPrompt']

/** Prompt-section name owned by this plugin. */
const SECTION_NAME = 'plugin:session-rules'

/** Prompt-section order: after first-party guidance, before the environment suffix. */
const SECTION_ORDER = 10050

/** Document used when the row does not configure a file. */
const DEFAULT_FILE = 'rules.md'

/** This package's directory, used to resolve a relative document path. */
const PLUGIN_DIR = path.dirname(fileURLToPath(import.meta.url))

/** A whole-line comment: the first non-whitespace character of the line is `#`. */
const COMMENT_LINE = /^\s*#/

/**
 * Resolve the configured document path.
 * An absolute path is used as-is; a relative path is resolved against the
 * plugin directory, so `file: rules.md` means the bundled document.
 * @param file - raw configured file name.
 * @returns the absolute document path.
 */
function resolveFile(file) {
  return path.resolve(PLUGIN_DIR, file)
}

/**
 * Turn raw document content into the text presented to the model.
 *
 * Whole-line comments (first non-whitespace character `#`) are removed; all other
 * lines are kept verbatim and joined in source order with "\n". Blank lines left at
 * either edge are trimmed, and CRLF/CR endings (plus a UTF-8 BOM) are normalized.
 * Comment detection is purely line-based: it does not understand Markdown code
 * fences, so a `#` line inside a fenced block is dropped as well.
 *
 * @param raw - the document as read from disk.
 * @returns the concatenated non-comment text, possibly empty.
 */
export function toRulesText(raw) {
  if (typeof raw !== 'string') return ''
  const source = raw.replace(/^\uFEFF/, '')
  if (source.trim() === '') return ''

  const kept = source
    .split(/\r\n|\r|\n/)
    .filter((line) => !COMMENT_LINE.test(line))

  // Only edge blank lines are removed; interior spacing stays exactly as written.
  while (kept.length > 0 && kept[0].trim() === '') kept.shift()
  while (kept.length > 0 && kept[kept.length - 1].trim() === '') kept.pop()
  return kept.join('\n')
}

/**
 * Read, process and return the document, degrading to a short notice instead of
 * failing assembly. A document that is missing, empty, or made only of comment
 * lines contributes no rules, so it renders the same notice.
 * @param file - absolute document path.
 * @returns the processed document text.
 */
function loadDocument(file) {
  try {
    const text = toRulesText(readFileSync(file, 'utf8'))
    if (text !== '') return text
  } catch {
    // Fall through: a missing or unreadable document must not break the prompt.
  }
  return `（会话规则文档缺失、为空或只有注释行：${file}）`
}

/**
 * Install the document's system-prompt section.
 *
 * The public interface is unchanged: the row still takes only `file`, and the section
 * still owns one global registration. Only the text is now built from the document's
 * non-comment lines (see `toRulesText`).
 *
 * @param ctx - host context carrying the prompt registry.
 * @param config - raw row config; only `file` is read.
 * @returns nothing; the registration is owned by one effect.
 */
export function apply(ctx, config = {}) {
  const configured = typeof config?.file === 'string' ? config.file.trim() : ''
  const file = resolveFile(configured === '' ? DEFAULT_FILE : configured)

  ctx.effect(
    () =>
      ctx.systemPrompt.section({
        name: SECTION_NAME,
        order: SECTION_ORDER,
        interpolate: false,
        text: () => `<session-rules>\n${loadDocument(file)}\n</session-rules>`,
      }),
    'session-rules: document section',
  )
}
