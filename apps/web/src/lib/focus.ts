// Moving between pages without a reload is silent to a screen reader, and leaves the keyboard where the old page was.
// So each new page names itself in the tab and takes the focus at its heading.
import { useEffect } from 'react'
import { useLocation } from 'react-router'

const heading = () => document.querySelector<HTMLElement>('main h1')

export function focusHeading() {
  const h = heading()
  if (!h) return
  h.tabIndex = -1
  h.focus({ preventScroll: true })
}

let last: string | undefined

export function usePageFocus(personId: string | undefined) {
  const { pathname } = useLocation()
  useEffect(() => {
    const here = `${personId ?? ''} ${pathname}`
    let tries = 0
    let timer: ReturnType<typeof setTimeout>
    const settle = () => {
      const h = heading()
      // The heading may still be loading.
      if (!h) return void (tries++ < 50 && (timer = setTimeout(settle, 100)))
      document.title = `${h.textContent} · SiteCord`
      const typing = document.activeElement?.matches('input, textarea')
      if (last !== undefined && last !== here && !typing && !document.querySelector('dialog[open]')) focusHeading()
      last = here
    }
    settle()
    return () => clearTimeout(timer)
  }, [pathname, personId])
}
