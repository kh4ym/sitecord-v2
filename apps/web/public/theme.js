// Runs before the page draws, so the dark theme never flashes white and Urdu starts from the right.
var t, l
try {
  t = localStorage.getItem('theme')
  l = localStorage.getItem('lang')
} catch (e) {}
var root = document.documentElement
root.dataset.theme = t || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
root.lang = l || (/^ur\b/.test(navigator.language) ? 'ur' : 'en')
root.dir = root.lang === 'ur' ? 'rtl' : 'ltr'

// The opening plays once per visit, on the website only: not for members, nor for anyone who prefers less motion.
try {
  if (location.pathname === '/' && !localStorage.getItem('member') && !sessionStorage.getItem('intro') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    root.dataset.intro = 'play'
    sessionStorage.setItem('intro', '1')
  }
} catch (e) {}
