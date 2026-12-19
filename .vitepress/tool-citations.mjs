// Derive references from the same Markdown links as the calculation notes.
// Only external source links are numbered. Keep local navigation and licenses separate.
export function collectSources(tokens) {
  const refs = new Map()
  const links = []
  for (const {children} of tokens) {
    if (!children) continue
    for (let i = 0; i < children.length; i++) {
      const link = children[i]
      if (link.type !== 'link_open') continue
      const href = link.attrGet('href')
      if (!/^https?:\/\//.test(href)) continue
      const url = new URL(href)
      if (/(^|\.)bussei\.jp$|(^|\.)creativecommons\.org$/.test(url.hostname)) continue
      let label = ''
      while (++i < children.length && children[i].type !== 'link_close') label += children[i].content
      if (!label.trim()) continue
      if (!refs.has(href)) refs.set(href, {
        number: refs.size + 1, href, label: label.trim(), publisher: url.hostname.replace(/^www\./, '')
      })
      links.push([children[i], refs.get(href).number])
    }
  }
  return { refs: Array.from(refs.values()), links }
}
export function toolCitations(md) {
  md.core.ruler.push('tool-citations', state => {
    const page = state.env.frontmatter
    if (!page?.tool && !page?.toolPath) return
    const {refs, links} = collectSources(state.tokens)
    page.toolReferences = refs
    if (refs.length <= 2) return
    for (const [closing, n] of links) {
      // Preserve the original direct link and append an internal reference marker.
      closing.meta = { ...closing.meta, citation: n }
    }
  })
  const original = md.renderer.rules.link_close
  md.renderer.rules.link_close = function (tokens, i, options, env, renderer) {
    const html = original ? original(tokens,i,options,env,renderer) : renderer.renderToken(tokens,i,options)
    const n = tokens[i].meta?.citation
    return n ? html + '<sup><a href="#tool-ref-' + n + '" aria-label="出典 ' + n + '">[' + n + ']</a></sup>' : html
  }
}
