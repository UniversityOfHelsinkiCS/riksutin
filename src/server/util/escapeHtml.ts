// answers come from the client, so the value may not be a string
const toText = (value: unknown): string => {
  if (value == null) {
    return ''
  }
  return typeof value === 'string' ? value : JSON.stringify(value)
}

const escapeHtml = (value: unknown): string =>
  toText(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

export default escapeHtml
