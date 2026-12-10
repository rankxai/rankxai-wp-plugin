// Reads tags by attribute, not by attribute order: WordPress 7.2 prints attributes sorted.

export function attrs(tag) {
  const out = {}
  const body = tag.replace(/^<[a-z0-9]+/i, '').replace(/\/?>$/, '')
  for (const m of body.matchAll(/([^\s"'=<>\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
    out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? ''
  }
  return out
}

export function tags(html, name) {
  return [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'gi'))].map((m) => ({ tag: m[0], index: m.index, attrs: attrs(m[0]) }))
}

export function inputs(html) {
  return tags(html, 'input')
}

export function input(html, name, value) {
  return inputs(html).find((i) => i.attrs.name === name && (value === undefined || i.attrs.value === value))
}

export function inputValue(html, name) {
  return input(html, name)?.attrs.value
}

export function hasInput(html, name, value) {
  return Boolean(input(html, name, value))
}

export function forms(html) {
  return tags(html, 'form').map((f) => {
    const end = html.indexOf('</form>', f.index)
    return { attrs: f.attrs, html: html.slice(f.index, end === -1 ? html.length : end + 7) }
  })
}

export function formWith(html, name, value) {
  return forms(html).find((f) => hasInput(f.html, name, value))?.html
}

export function formNonce(html, name, value) {
  const form = formWith(html, name, value)
  return form ? inputValue(form, '_wpnonce') : undefined
}

export function setInputValue(html, name, value) {
  const found = input(html, name)
  if (!found) return html
  const tag = /\bvalue\s*=\s*("[^"]*"|'[^']*')/i.test(found.tag)
    ? found.tag.replace(/\bvalue\s*=\s*("[^"]*"|'[^']*')/i, `value="${value}"`)
    : found.tag.replace(/\s*\/?>$/, ` value="${value}">`)
  return html.slice(0, found.index) + tag + html.slice(found.index + found.tag.length)
}

export function linkText(html, link) {
  const end = html.indexOf('</a>', link.index)
  return html.slice(link.index + link.tag.length, end === -1 ? undefined : end).replace(/<[^>]*>/g, '').trim()
}
