// Old tool IDs also identify calculation settings in sessionStorage.
// Only public page paths change. Never rewrite a data directory such as /tools/feff/.
export const renamedTools = Object.freeze({
  gst225: 'local-structure',
  nano: 'nucleation-growth',
  sqs: 'alloy-order',
  neb: 'reaction-path',
  xafs: 'xafs-thickness'
})

export function toolPath(id) {
  return '/tools/' + (Object.hasOwn(renamedTools, id) ? renamedTools[id] : id)
}
