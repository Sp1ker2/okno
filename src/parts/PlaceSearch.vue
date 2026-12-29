<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import type { Place } from '../engine/types'
import { findPlaces, go, place } from '../state'

const text = ref('')
const list = ref<Place[] | null>(null)
const at = ref(0)
const open = ref(false)
const failed = ref(false)
let timer = 0
let round = 0
watch(text, (t) => {
  clearTimeout(timer)
  const mine = ++round
  if (t.trim().length < 2) return void (list.value = null)
  timer = window.setTimeout(async () => {
    const found = await findPlaces(t.trim())
    if (mine !== round) return
    failed.value = found === null
    list.value = found ?? []
    at.value = 0
  }, 220)
})
onBeforeUnmount(() => clearTimeout(timer))
function pick(p: Place | undefined) {
  if (!p) return
  go(p)
  text.value = ''
  list.value = null
  open.value = false
  ;(document.activeElement as HTMLElement | null)?.blur()
}
const locating = ref(false)
function here() {
  locating.value = true
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => { locating.value = false; go({ name: 'Поруч зі мною', region: '', country: '', zone: Intl.DateTimeFormat().resolvedOptions().timeZone, lat: Math.round(coords.latitude * 100) / 100, lon: Math.round(coords.longitude * 100) / 100 }) },
    () => (locating.value = false), { timeout: 10_000, maximumAge: 600_000 },
  )
}
</script>

<template>
  <form role="search" @submit.prevent="pick(list?.[at])">
    <input v-model="text" type="search" role="combobox" aria-label="Місто" :aria-expanded="open && !!list" aria-controls="found" :aria-activedescendant="open && list?.length ? `found-${at}` : undefined" autocomplete="off" spellcheck="false" maxlength="60"
      :placeholder="place?.name ?? 'Місто'" @focus="open = true" @blur="open = false"
      @keydown.down.prevent="at = Math.min((list?.length ?? 1) - 1, at + 1)" @keydown.up.prevent="at = Math.max(0, at - 1)" @keydown.esc="text = ''" />
    <button type="button" class="here" aria-label="Там, де я зараз" title="Там, де я зараз" :class="{ locating }" @click="here"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" /></svg></button>
    <ul v-if="open && list" id="found" role="listbox" aria-label="Знайдені місця">
      <li v-for="(p, i) in list" :id="`found-${i}`" :key="i" role="option" :aria-selected="i === at" @pointerdown.prevent="pick(p)" @pointermove="at = i"><b>{{ p.name }}</b> <span>{{ [p.region, p.country].filter(Boolean).join(', ') }}</span></li>
      <li v-if="!list.length" class="nothing">{{ failed ? 'Пошук міст зараз не відповідає' : 'Такого місця не знайшлося. Спробуйте латиницею' }}</li>
    </ul>
  </form>
</template>

<style scoped>
form { position: relative; display: flex; flex: 1 1 200px; max-width: 420px; }
input { width: 100%; min-height: 48px; padding: 0 52px 0 18px; border: 2.5px solid var(--ink); border-radius: 14px; background: var(--card); font-weight: 600; }
input::placeholder { color: var(--ink); opacity: 1; }
input:focus::placeholder { opacity: .45; }
input::-webkit-search-cancel-button { display: none; }
.here { position: absolute; right: 4px; top: 2px; width: 44px; height: 44px; display: grid; place-items: center; }
svg { width: 24px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; }
.locating svg { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
ul { position: absolute; z-index: 20; top: calc(100% + 6px); left: 0; right: 0; padding: 6px; border-radius: 14px; background: var(--card); border: 2.5px solid var(--ink); animation: fall .2s; }
@keyframes fall { from { opacity: 0; transform: translateY(-8px); } }
li { padding: 9px 12px; border-radius: 9px; cursor: pointer; line-height: 1.3; }
li span { color: var(--card-soft); font-size: 15px; }
[aria-selected='true'] { background: var(--none); }
.nothing { cursor: default; }
</style>
