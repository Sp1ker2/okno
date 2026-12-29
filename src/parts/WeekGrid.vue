<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { word } from '../engine/score'
import { chosen, clockNow, hour, snapshot, today } from '../state'
import { clock, dayName, shortDay } from '../words'

/** Seven rows of days, twenty-four hours in each: a finger over it moves the sun. */
const grid = useTemplateRef('grid')
const days = computed(() => {
  const s = snapshot.value
  return s ? Array.from({ length: 7 }, (_, d) => shortDay(s.hours.at[d * 24]! + 43200, s.hours.offset)) : []
})
const best = computed(() => {
  const map = new Map<number, string>()
  snapshot.value?.best.forEach((b, n) => {
    for (let i = b.from; i < b.to; i++) map.set(i, `best n${n}${i === b.from || i % 24 === 0 ? ' from' : ''}${i === b.to - 1 || i % 24 === 23 ? ' to' : ''}`)
  })
  return map
})
const text = computed(() => {
  const s = snapshot.value
  if (!s) return ''
  const score = s.scores[hour.value]
  const t = s.hours.at[hour.value]!
  return `${dayName(t, s.hours.offset, clockNow.value)}, ${clock(t, s.hours.offset)}: ${score == null ? 'немає даних' : `${Math.round(score)} зі 100, ${word(score)}`}`
})
const set = (i: number) => (chosen.value = Math.max(today.value, Math.min(167, i)))

function point(e: PointerEvent) {
  if (e.type === 'pointermove' && !e.buttons) return
  const box = grid.value!.getBoundingClientRect()
  const x = Math.min(23, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * 24)))
  const y = Math.min(6, Math.max(0, Math.floor(((e.clientY - box.top) / box.height) * 7)))
  if (e.type === 'pointerdown') grid.value!.setPointerCapture(e.pointerId)
  set(y * 24 + x)
}
function key(e: KeyboardEvent) {
  const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -24, ArrowDown: 24, PageUp: -24, PageDown: 24 }[e.key]
  if (e.key === 'Home') set(today.value)
  else if (e.key === 'End') set(167)
  else if (by) set(hour.value + by)
  else return
  e.preventDefault()
}
</script>

<template>
  <div class="week">
    <ol class="days" aria-hidden="true"><li v-for="d in days" :key="d">{{ d }}</li></ol>
    <div ref="grid" class="grid" role="slider" tabindex="0" aria-label="Година тижня" :aria-valuemin="today" aria-valuemax="167" :aria-valuenow="hour" :aria-valuetext="text" @pointerdown="point" @pointermove="point" @keydown="key">
      <i v-for="(s, i) in snapshot?.scores ?? []" :key="i" :class="[best.get(i), { past: i < today, on: i === hour, none: s === null }]" :style="{ '--s': `${Math.round(s ?? 0)}%`, '--n': (i % 24) + Math.floor(i / 24) * 2 }"></i>
    </div>
    <ol class="hours" aria-hidden="true"><li v-for="h in [0, 6, 12, 18]" :key="h">{{ h }}:00</li></ol>
  </div>
</template>

<style scoped>
.week { display: grid; grid-template-columns: 62px minmax(0, 1fr); gap: 6px 10px; }
.days { display: grid; grid-template-rows: repeat(7, 1fr); font-size: 14px; color: var(--card-soft); }
.days li { display: flex; align-items: center; white-space: nowrap; }
.days li:first-child { color: inherit; font-weight: 700; }
.grid { display: grid; grid-template-columns: repeat(24, 1fr); gap: 3px 0; touch-action: none; cursor: pointer; border-radius: 6px; user-select: none; }
i { position: relative; height: clamp(24px, 3.2vw, 34px); margin-right: 2px; border-radius: 3px; background: color-mix(in oklab, var(--good) var(--s), var(--none)); transition: background-color .35s calc(var(--n) * 9ms); }
.past { opacity: .28; }
.none { background: repeating-linear-gradient(45deg, var(--none) 0 3px, transparent 3px 6px); }
.best::before { content: ''; position: absolute; inset: -3px -2px -3px 0; border: solid var(--hot); border-width: 2.5px 0; pointer-events: none; }
.best.from::before { left: -3px; border-left-width: 2.5px; border-radius: 6px 0 0 6px; }
.best.to::before { right: -3px; border-right-width: 2.5px; border-radius: 0 6px 6px 0; }
.best.from.to::before { border-radius: 6px; }
.on { z-index: 1; }
.on::after { content: ''; position: absolute; inset: -1px; border-radius: 5px; box-shadow: 0 0 0 3px var(--card), 0 0 0 5.5px var(--ink); animation: here 1.6s ease-in-out infinite; }
@keyframes here { 50% { inset: 1px; } }
.hours { grid-column: 2; display: grid; grid-template-columns: repeat(4, 1fr); font-size: 13px; color: var(--card-soft); }
@media (max-width: 600px) { .week { grid-template-columns: 40px minmax(0, 1fr); gap: 5px 5px; } .days { font-size: 12.5px; } i { margin-right: 1px; } }
</style>
