import { useEffect, useRef } from 'react'

/**
 * Hiện dần khi cuộn tới, một lần rồi giữ nguyên.
 * Nội dung mặc định luôn hiện: chỉ bị ẩn sau khi observer đã thật sự trả lời là nó đang nằm
 * dưới khung nhìn, nên JS hay observer hỏng cũng không để lại vùng trống.
 */
export default function Reveal({ as: Tag = 'div', delay = 0, className = '', children, ...props }) {
  const ref = useRef(null)

  useEffect(() => {
    const el = ref.current
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return undefined
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        if (el.classList.contains('sf-wait')) el.classList.replace('sf-wait', 'sf-shown')
        observer.disconnect()
      } else if (entry.boundingClientRect.top > 0) {
        el.classList.add('sf-wait')
      }
    })
    observer.observe(el)
    return () => {
      observer.disconnect()
      el.classList.remove('sf-wait')
    }
  }, [])

  return (
    <Tag ref={ref} className={className} style={delay ? { '--delay': `${delay}ms` } : undefined} {...props}>
      {children}
    </Tag>
  )
}
