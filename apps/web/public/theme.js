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
