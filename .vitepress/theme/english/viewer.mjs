// The sandboxed viewer cannot access the parent document or its English runtime.
export default function localizeViewer(labels) {
  if (document.documentElement.lang === 'en') return
  document.documentElement.lang = 'en'
  const japanese = /[ぁ-ヶ一-龯々]/
  const lookup = key => Object.hasOwn(labels, key) ? labels[key] : ''
  const fragments = Object.keys(labels).filter(k => k.length > 1)
    .sort((a, b) => b.length - a.length)
    .map(k => k.replace(/[.*+?^$()|[\]\\]/g, '\\$&'))
  const parts = new RegExp(fragments.join('|') + '|[ぁ-ヶ一-龯々ー]', 'gu')
  function translate(text) {
    if (!text || !japanese.test(text)) return text
    const key = text.trim()
    const exact = lookup(key)
    if (exact) return text.replace(key, () => exact)
    // Leave numbers, lattice indices and units in generated readouts intact.
    return text.replace(parts, word => {
      const value = lookup(word)
      return value ? ' ' + value + ' ' : word
    }).replaceAll('（', ' (').replaceAll('）', ')').replaceAll('、', ', ')
      .replaceAll('。', '. ').replace(/[ \t]+/g, ' ').replace(/ +([.,%)])/g, '$1')
  }

  const attributes = ['title', 'aria-label', 'placeholder', 'alt']
  function paint(node) {
    if (!node.isConnected) return
    if (node.nodeType === Node.TEXT_NODE) {
      const parent = node.parentElement
      if (!parent || parent.closest('script,style,textarea,pre,code,[translate=no]')) return
      const value = parent.dataset.en || translate(node.data)
      if (value === node.data) return
      if (parent.matches('option:not([value])')) parent.setAttribute('value', parent.value)
      node.data = value
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      for (const attr of attributes) {
        const original = node.getAttribute(attr)
        const value = translate(original)
        if (value !== original) node.setAttribute(attr, value)
      }
      for (const child of node.childNodes) paint(child)
    }
  }
  paint(document.body)
  new MutationObserver(records => {
    for (const change of records) {
      if (change.type === 'childList') {
        for (const child of change.addedNodes) paint(child)
      } else paint(change.target)
    }
  }).observe(document.body, {subtree:true, childList:true, characterData:true, attributeFilter:attributes})

  // Only the viewer's own canvases are in this document.
  for (const canvas of document.querySelectorAll('canvas')) {
    const ctx = canvas.getContext('2d')
    if (!ctx) continue
    const draw = ctx.fillText
    ctx.fillText = function (text, ...args) {
      return draw.call(this, translate(String(text)), ...args)
    }
  }
}
