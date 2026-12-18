import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

// TeX definitions and cross-references can affect later expressions in the same renderer.
const stateful = /\\(?:[egx]?def|let|(?:re)?new(?:command|environment)|providecommand|DeclareMathOperator|require|label|(?:eq)?ref|tag|setcounter|definecolor|newcolumntype|configmacros)\b/
const invalid = /data-mjx-error|<merror\b/

function restore(file) {
  if (!file || !existsSync(file)) return new Map()
  try {
    const entries = new Map(JSON.parse(readFileSync(file, 'utf8')))
    for (const [key, html] of entries) {
      if (typeof key !== 'string' || typeof html !== 'string' ||
          !html.startsWith('<mjx-container ') || invalid.test(html)) {
        throw new Error('invalid math cache entry')
      }
    }
    return entries
  } catch (error) {
    console.warn('[math] Rebuilding unusable cache:', error.message)
    return new Map()
  }
}

// One cache per build. The Actions key isolates versions of the renderer and its options.
export function mathRendering(mode = process.env.MATH_CACHE) {
  if (mode === 'off' || process.env.NODE_ENV !== 'production') {
    return { markdown: { math: true } }
  }

  const file = mode === 'disk' ? '.cache/mathjax.json' : null
  const previous = restore(file)
  const current = new Map()
  let reused = 0
  let rendered = 0
  let skipped = 0

  function config(md) {
    const rules = md.renderer.rules
    let contextual = false
    for (const name of ['math_inline', 'math_block']) {
      const render = rules[name]
      if (!render) continue
      rules[name] = function (tokens, index, ...args) {
        const tex = tokens[index].content
        if (contextual || stateful.test(tex)) {
          contextual = true
          skipped++
          return render.call(this, tokens, index, ...args)
        }
        const key = name + ':' + tex
        if (current.has(key)) return current.get(key)
        let html = previous.get(key)
        if (html === undefined) {
          html = render.call(this, tokens, index, ...args)
          rendered++
          if (invalid.test(html)) return html
        } else {
          reused++
        }
        current.set(key, html)
        return html
      }
    }
  }

  function buildEnd() {
    console.info('[math] rendered=' + rendered + ' restored=' + reused +
      ' unique=' + current.size + ' contextual=' + skipped)
    if (!file || (rendered === 0 && current.size === previous.size)) return
    // Retain only expressions used by this build. Never write into the Pages artifact.
    try {
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, JSON.stringify([...current]))
    } catch (error) {
      console.warn('[math] Skipping cache save:', error.message)
    }
  }

  return { markdown: { math: true, config }, buildEnd }
}
