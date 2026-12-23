import { extractYoutubeId } from '../../utils/mediaUrl'

const ALLOWED = new Set(
  ('P BR HR DIV SPAN STRONG B EM I U S SUB SUP H1 H2 H3 H4 H5 H6 UL OL LI BLOCKQUOTE PRE CODE A IMG ' +
    'TABLE THEAD TBODY TR TH TD FIGURE FIGCAPTION VIDEO AUDIO SOURCE IFRAME').split(' ')
)
const DROPPED = new Set(
  'SCRIPT STYLE TEMPLATE NOSCRIPT OBJECT EMBED SVG MATH TEXTAREA SELECT TITLE HEAD'.split(' ')
)
const PLAIN_ATTRS = ['alt', 'title', 'colspan', 'rowspan', 'data-checked', 'data-list']
const STYLES = ['color', 'background-color', 'text-align']

function safeUrl(value, protocols) {
  try {
    const url = new URL(value, window.location.origin)
    return protocols.includes(url.protocol) ? url.href : ''
  } catch {
    return ''
  }
}

function copyAttributes(from, to) {
  PLAIN_ATTRS.forEach((name) => from.hasAttribute(name) && to.setAttribute(name, from.getAttribute(name)))
  STYLES.forEach((name) => {
    const value = from.style.getPropertyValue(name)
    if (value && !value.includes('url(')) to.style.setProperty(name, value)
  })
  const quillClasses = [...from.classList].filter((c) => c.startsWith('ql-'))
  if (quillClasses.length) to.className = quillClasses.join(' ')

  if (to.tagName === 'A') {
    const href = safeUrl(from.getAttribute('href') || '', ['http:', 'https:', 'mailto:', 'tel:'])
    if (href) to.setAttribute('href', href)
    to.setAttribute('target', '_blank')
    to.setAttribute('rel', 'noopener noreferrer')
  } else if (from.hasAttribute('src')) {
    const src = safeUrl(from.getAttribute('src'), ['http:', 'https:'])
    if (src) to.setAttribute('src', src)
    if (to.tagName === 'IMG') to.setAttribute('loading', 'lazy')
  }
  if (to.tagName === 'VIDEO' || to.tagName === 'AUDIO') to.setAttribute('controls', '')
}

function copyInto(from, to, doc) {
  from.childNodes.forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      to.append(doc.createTextNode(node.data))
      return
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return
    const tag = node.tagName.toUpperCase()
    if (DROPPED.has(tag)) return
    if (!ALLOWED.has(tag)) {
      copyInto(node, to, doc)
      return
    }
    const el = doc.createElement(tag)
    if (tag === 'IFRAME') {
      const id = extractYoutubeId(node.getAttribute('src'))
      if (!id) return
      el.setAttribute('src', `https://www.youtube.com/embed/${encodeURIComponent(id)}`)
      el.setAttribute('title', 'Video bài học')
      el.setAttribute('allowfullscreen', '')
    } else {
      copyAttributes(node, el)
      copyInto(node, el, doc)
    }
    to.append(el)
  })
}

/**
 * RichContentViewer đưa thẳng HTML vào trang. Trang bán hàng ai cũng mở được, còn token
 * đăng nhập nằm trong localStorage, nên dựng lại nội dung chỉ từ thẻ và thuộc tính cho phép.
 */
export function safeHtml(html) {
  if (!html) return ''
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const out = doc.createElement('div')
  copyInto(doc.body, out, doc)
  return out.innerHTML
}
