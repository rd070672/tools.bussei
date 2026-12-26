// This function also runs inside the isolated srcdoc. Do not expose files or HTML.
export default function listenForSettings(tool) {
  const permitted = {
    xrd: ['xLine', 'xWave', 'xWidth', 'xLo', 'xHi', 'xSize', 'xStrain'],
    tem: ['kv', 'length', 'radius', 'uvw'],
    crystal: ['size', 'cutoff', 'indices'],
    interface: ['matS', 'matF', 'limit', 'gap', 'vacuum']
  }[tool]
  window.addEventListener('message', async event => {
    const port = event.ports[0]
    if (!port || event.source !== parent || event.data?.command !== 'assistant-fields' || event.data.tool !== tool) return
    try {
      const fields = Object.entries(event.data.values)
      if (!permitted || !fields.length || fields.some(([id]) => !permitted.includes(id))) throw Error()
      for (const [id, v] of fields) {
        const el = document.getElementById(id)
        if (!el || el.disabled || typeof v !== 'string' || v.length > 40) throw Error()
        if (el.tagName === 'SELECT') {
          if (![...el.options].some(o => o.value === v && !o.disabled)) throw Error()
        } else if (['uvw', 'indices'].includes(id)) {
          if (!/^-?\d{1,2} -?\d{1,2} -?\d{1,2}$/.test(v) || !v.split(' ').some(Number)) throw Error()
        } else if (!Number.isFinite(Number(v)) || !v.trim()) throw Error()
        el.value = v
        if (!el.checkValidity()) throw Error()
        el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
        if (el.tagName !== 'SELECT') el.dispatchEvent(new Event('change', { bubbles: true }))
      }
      await new Promise(resolve => setTimeout(resolve, 220))
      const ok = fields.every(([id, v]) => document.getElementById(id)?.value === v)
      port.postMessage({ ok })
    } catch {
      port.postMessage({ ok: false })
    } finally {
      port.close()
    }
  })
}
