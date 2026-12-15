/**
 * Browser half of dsh-session-rules.
 *
 * It adds one block to the bundle's own page (`plugins.bundle.config`, keyed by
 * the package name): the openable documents. Two entries are offered — the core
 * content document the Host presents to every agent (`rules.md` by default), and
 * the README that explains the comment format and configuration.
 *
 * Opening goes through the Host `desktopFiles` Remote, because the package lives
 * outside any workspace: the client resolves this bundle's package directory from
 * `pluginManager.listBundles` (`source: "link:<path>"` or `"file:<path>"`) and
 * asks the Host desktop to open the file with the system default application.
 */

window.__ModuleLoader__.load({
  id: 'dsh-session-rules',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** Locale/copy namespace owned by this plugin. */
    const NS = 'sessionRulesUi'
    /** Package name; also the key of its own bundle page block. */
    const PACKAGE_NAME = 'dsh-session-rules'
    /** Class-name prefix kept unique to this plugin. */
    const P = 'srdui_'
    /** Default core document (mirrors the Host DEFAULT_FILE). */
    const RULES_FILE = 'rules.md'
    /** Documentation file shipped beside the plugin. */
    const README_FILE = 'README.md'

    const zh = {
      summary: '把文档的非注释行作为会话规则呈现给每个 Agent；在这里打开核心文档与说明。',
      title: '规则文档',
      description:
        '下方链接会直接用系统默认程序打开文件。规则文件每次请求都会重新读取，改完保存立即生效，不需要重启。',
      docRules: '核心规则（rules.md）',
      docReadme: '说明文档（README.md）',
      failed: '打开失败：',
      unavailable: '当前 Host 不提供桌面文件打开能力，链接已禁用。',
    }

    const en = {
      summary: 'Presents the non-comment lines of a document to every agent; open the core document and the README here.',
      title: 'Rule documents',
      description:
        'The links open the files with the system default application. The rule document is re-read on every request, so a saved edit applies immediately without a reload.',
      docRules: 'Core rules (rules.md)',
      docReadme: 'README (README.md)',
      failed: 'Could not open: ',
      unavailable: 'This Host exposes no desktop file opening; the links are disabled.',
    }

    const CSS = `
.${P}section{display:flex;flex-direction:column;gap:8px;padding:4px 0}
.${P}title{margin:0;font-size:14px;font-weight:600;color:var(--dsw-alias-label-primary);line-height:20px}
.${P}desc{margin:0;font-size:13px;color:var(--dsw-alias-label-secondary);line-height:20px}
.${P}links{display:flex;flex-wrap:wrap;gap:8px;padding-top:2px}
.${P}link{height:30px;padding:0 12px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-link);font-size:13px;cursor:pointer;font-family:inherit;text-decoration:underline;text-underline-offset:2px}
.${P}link:disabled{opacity:.5;cursor:default}
.${P}error{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-state-error-primary)}
.${P}hint{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}
`

    /**
     * Resolve this bundle's package directory through the Host plugin manager.
     * Linked bundles report `source: "link:<path>"`; a file install reports
     * `file:<path>`. Registry installs expose no local path, so links stay disabled.
     * @param ctx - browser plugin context carrying the pluginManager Remote.
     * @returns the absolute package directory, or undefined.
     */
    async function packageDirOf(ctx) {
      try {
        const result = await ctx.remote.pluginManager.listBundles({})
        if (!result || result.ok !== true) return undefined
        const bundles = Array.isArray(result.value) ? result.value : []
        const bundle = bundles.find((entry) => entry !== null && typeof entry === 'object' && entry.name === PACKAGE_NAME)
        const source = bundle === undefined ? undefined : bundle.source
        if (typeof source !== 'string') return undefined
        const match = /^(?:link|file):(.+)$/i.exec(source.trim())
        return match === null ? undefined : match[1]
      } catch {
        return undefined
      }
    }

    /**
     * Open one package file with the system default application.
     * @param ctx - browser plugin context.
     * @param file - path relative to the package root.
     * @returns whether the Host accepted the open request.
     */
    async function openDocFile(ctx, file) {
      const dir = await packageDirOf(ctx)
      if (dir === undefined) return { ok: false, message: 'package directory is unavailable' }
      const path = String(dir).replace(/[\\/]+$/, '') + '\\' + file
      try {
        const result = await ctx.remote.desktopFiles.open({ path })
        return result !== undefined && result.ok === true
          ? { ok: true }
          : {
              ok: false,
              message:
                result !== undefined && result.error !== undefined
                  ? String(result.error.message ?? result.error.code ?? '')
                  : '',
            }
      } catch (error) {
        return {
          ok: false,
          message: error !== null && typeof error === 'object' && error.message !== undefined ? String(error.message) : String(error),
        }
      }
    }

    /** The bundle page block: title, hint, and the two document links. */
    function DocsPage(props) {
      const t = props.t
      const [notice, setNotice] = React.useState(null)
      if (props.view === 'summary') return t('summary')
      const available = typeof props.openDoc === 'function'
      const open = async (file) => {
        if (!available) return
        setNotice(null)
        const result = await props.openDoc(file)
        if (result === undefined || result.ok !== true) {
          setNotice(t('failed') + (result !== undefined && result.message !== undefined ? result.message : ''))
        }
      }
      return h('section', { className: P + 'section' },
        h('h4', { className: P + 'title' }, t('title')),
        h('p', { className: P + 'desc' }, t('description')),
        h('div', { className: P + 'links' },
          h('button', {
            type: 'button',
            className: P + 'link',
            disabled: !available,
            onClick: () => { open(RULES_FILE) },
          }, t('docRules')),
          h('button', {
            type: 'button',
            className: P + 'link',
            disabled: !available,
            onClick: () => { open(README_FILE) },
          }, t('docReadme'))),
        available ? null : h('p', { className: P + 'hint' }, t('unavailable')),
        notice === null ? null : h('p', { className: P + 'error', role: 'status' }, notice))
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.pluginManager', 'remote.desktopFiles'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'session-rules: dictionaries')
        ctx.effect(() => {
          const style = document.createElement('style')
          style.dataset.plugin = PACKAGE_NAME
          style.textContent = CSS
          document.head.appendChild(style)
          return () => style.remove()
        }, 'session-rules: styles')
        const t = ctx.locale.bind(NS)
        const openDoc = (file) => openDocFile(ctx, file)
        ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
          name: 'plugins.bundle.config',
          key: PACKAGE_NAME,
          locale: NS,
          inject: () => ({ t, openDoc }),
        }, DocsPage))
      },
    }
  },
})
