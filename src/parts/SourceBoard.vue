<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { State } from '../engine/net'
import { sourceIds, sources } from '../engine/sources'
import { breakSource, off, quick, snapshot, traces } from '../state'
import { number } from '../words'

/** Shows how twelve services are asked, and lets one break them. */
const states: Record<State, string> = { waiting: 'питаємо', fresh: 'відповів', cached: 'із пам’яті', stale: 'попередня відповідь', failed: 'не відповів', off: 'вимкнено' }
const rows = computed(() => sourceIds.map((id) => ({ id, ...sources[id], trace: traces.get(id), off: off.has(id) })))
const longest = computed(() => Math.max(800, ...[...traces.values()].map((t) => t.start + t.ms)))
const useful = computed(() => rows.value.filter((r) => r.trace && ['fresh', 'cached', 'stale'].includes(r.trace.state)).length)
const weight = computed(() => rows.value.reduce((n, r) => n + (r.trace?.state === 'fresh' ? r.trace.bytes : 0), 0))
const comment = (id: string, state?: State) => (!state ? (id === 'spare' ? 'у запасі' : 'тут не потрібен') : states[state])

const fps = ref(0)
let frame = 0
onMounted(() => {
  let frames = 0
  let since = performance.now()
  const count = (now: number) => {
    frame = requestAnimationFrame(count)
    frames++
    if (now - since < 1000) return
    fps.value = Math.round((frames * 1000) / (now - since))
    frames = 0
    since = now
  }
  frame = requestAnimationFrame(count)
})
onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<template>
  <section class="card board" aria-labelledby="board">
    <h2 id="board">Дванадцять джерел, одна відповідь</h2>
    <p class="quiet">Усіх питаємо одразу, і ніхто ні на кого не чекає. Вимкніть будь-яке й подивіться: сайт працюватиме далі.</p>
    <dl class="numbers">
      <div><dt>Корисних відповідей</dt><dd data-testid="useful">{{ useful }} із {{ rows.length }}</dd></div>
      <div><dt>До першого прогнозу</dt><dd>{{ quick ? `${number(quick)} мс` : '…' }}</dd></div>
      <div><dt>Розрахунок тижня</dt><dd>{{ snapshot ? `${number(snapshot.took, 1)} мс` : '…' }}</dd></div>
      <div><dt>Завантажено зараз</dt><dd>{{ number(weight / 1024) }} КБ</dd></div>
      <div><dt>Кадрів за секунду</dt><dd>{{ fps || '…' }}</dd></div>
    </dl>
    <ul>
      <li v-for="r in rows" :key="r.id" :class="[r.trace?.state, { off: r.off }]">
        <button type="button" role="switch" :aria-checked="!r.off" :aria-label="`${r.name}: ${r.gives}`" @click="breakSource(r.id)"><i></i></button>
        <p class="who"><b>{{ r.name }}</b> <span class="quiet">{{ r.gives }}</span></p>
        <div class="track" aria-hidden="true"><i v-if="r.trace" :style="{ left: `${(r.trace.start / longest) * 100}%`, width: `${Math.max(0.6, (r.trace.ms / longest) * 100)}%` }"></i></div>
        <p class="state">{{ comment(r.id, r.trace?.state) }}<template v-if="r.trace?.state === 'fresh'">, {{ number(r.trace.ms) }} мс</template><template v-if="r.trace && r.trace.tries > 1 && r.trace.state === 'fresh'">, з {{ r.trace.tries }}-го разу</template></p>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.board { display: grid; gap: 14px; }
.numbers { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px 20px; padding: 6px 0; }
dt { font-size: 14px; color: var(--card-soft); }
dd { font: 600 21px/1.3 var(--title); font-variant-numeric: tabular-nums; white-space: nowrap; }
li { display: grid; grid-template-columns: 46px minmax(150px, 270px) minmax(60px, 1fr) 190px; gap: 4px 14px; align-items: center; min-height: 46px; border-top: 1.5px solid var(--line); font-size: 15px; }
.who { line-height: 1.25; padding: 5px 0; }
.who b { display: block; }
button { width: 46px; height: 44px; display: grid; place-items: center; }
button i { position: relative; width: 42px; height: 24px; border-radius: 12px; background: var(--line); transition: background-color .25s; }
button i::after { content: ''; position: absolute; left: 3px; top: 3px; width: 18px; height: 18px; border-radius: 50%; background: var(--card); transition: transform .3s cubic-bezier(.4, 1.8, .5, 1); }
[aria-checked='true'] i { background: var(--good); }
[aria-checked='true'] i::after { transform: translateX(18px); }
.track { position: relative; height: 12px; border-radius: 4px; background: var(--none); overflow: hidden; }
.track i { position: absolute; top: 0; bottom: 0; border-radius: 4px; background: var(--good); transition: width .25s, left .25s; }
.waiting .track i { animation: wait .8s linear infinite alternate; }
.cached .track i, .stale .track i { opacity: .55; }
.failed .track i, .off .track i { background: var(--hot); }
.failed .state, .off .state { color: var(--hot); font-weight: 600; }
.state { font-variant-numeric: tabular-nums; }
@keyframes wait { to { opacity: .3; } }
@media (max-width: 760px) { li { grid-template-columns: 46px minmax(0, 1fr) auto; padding: 4px 0; font-size: 14px; } .track { grid-column: 2 / -1; grid-row: 2; height: 7px; } .state { text-align: right; max-width: 130px; } }
</style>
