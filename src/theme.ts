import { ref } from 'vue'

const system = matchMedia('(prefers-color-scheme: dark)')
const now = () => (document.documentElement.dataset.theme ?? (system.matches ? 'dark' : 'light')) === 'dark'
export const dark = ref(now())
system.addEventListener('change', () => (dark.value = now()))
export function toggleTheme() {
  const next = dark.value ? 'light' : 'dark'
  document.documentElement.dataset.theme = next
  try { localStorage.setItem('okno-theme', next) } catch { /* Remembered until the page is closed. */ }
  dark.value = now()
}
