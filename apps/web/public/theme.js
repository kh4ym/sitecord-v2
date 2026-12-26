// Runs before the page draws, so the dark theme never flashes white.
try {
  var t = localStorage.getItem('theme')
} catch (e) {}
document.documentElement.dataset.theme = t || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
