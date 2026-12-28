// Before the first picture, so that the night does not begin with a flash.
try { const t = localStorage.getItem('okno-theme'); if (t) document.documentElement.dataset.theme = t } catch {}
