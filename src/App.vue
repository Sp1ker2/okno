<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { activities } from './engine/activities'
import { word } from './engine/score'
import { begin, chosen, clockNow, current, go, hour, isSaved, link, ranks, saved, snapshot, toggleSaved, traces, want, wanted } from './state'
import PlaceSearch from './parts/PlaceSearch.vue'
import SourceBoard from './parts/SourceBoard.vue'
import WeekGrid from './parts/WeekGrid.vue'
import WindowView from './parts/WindowView.vue'
import { dark, toggleTheme } from './theme'
import { calendar, clock, dayName, reasons, side, span } from './words'

const icon = `${import.meta.env.BASE_URL}icon.svg`
onMounted(begin)
const best = computed(() => snapshot.value?.best ?? [])
const main = computed(() => best.value[0])
const offset = computed(() => snapshot.value?.hours.offset ?? 0)
const when = (i: number) => dayName(snapshot.value!.hours.at[i]!, offset.value, clockNow.value)
const waiting = computed(() => !snapshot.value?.scores.some((s) => s !== null))
/** The forecast has come, but there is nothing to judge by: no sea here. */
const senseless = computed(() => waiting.value && !!snapshot.value?.forecast)
const silent = computed(() => ['forecast', 'spare'].every((id) => ['failed', 'off'].includes(traces.get(id)?.state ?? '')))
addEventListener('online', () => { if (silent.value) void begin() })
const score = computed(() => snapshot.value?.scores[hour.value] ?? null)
const why = computed(() => (snapshot.value ? reasons(current.value, snapshot.value.weather, hour.value).slice(0, 6) : []))
const trust = computed(() => {
  const s = snapshot.value
  if (!s) return ''
  const t = s.trust[hour.value] ?? 0
  return t > 0.72 ? 'Прогнозам можна вірити' : t > 0.5 ? 'Прогнози трохи розходяться' : 'Прогнози сперечаються, перевірте ближче до справи'
})
const holiday = computed(() => snapshot.value?.notes.find((n) => n.kind === 'holiday' && n.day === Math.floor(hour.value / 24)))
const notes = computed(() => snapshot.value?.notes.filter((n) => n.kind !== 'holiday') ?? [])
const passes = computed(() => {
  const s = snapshot.value
  if (!s) return []
  // Seen only when clouds let it.
  return s.passes.map((p) => ({ ...p, cloud: s.weather.cloud?.[Math.floor((p.from - s.hours.at[0]!) / 3600)] ?? null })).filter((p) => p.from > clockNow.value).slice(0, 3)
})

const copied = ref(false)
async function share() {
  const data = { title: 'Вікно', text: main.value ? `Найкращий час для ${current.value.goal}: ${when(main.value.from)}, ${span(snapshot.value!.hours, main.value.from, main.value.to)}` : '', url: link() }
  if (navigator.share && matchMedia('(pointer: coarse)').matches) return void navigator.share(data).catch(() => {})
  await navigator.clipboard.writeText(data.url).catch(() => {})
  copied.value = true
  setTimeout(() => (copied.value = false), 2000)
}
function plan() {
  const [s, b] = [snapshot.value, main.value]
  if (!s || !b) return
  const text = calendar(current.value.name, s.place.name, s.hours.at[b.from]!, s.hours.at[b.from]! + (b.to - b.from) * 3600, link())
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }))
  a.download = 'okno.ics'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
</script>

<template>
  <header>
    <a class="logo" href="./" aria-label="Вікно, на початок"><img :src="icon" alt="" width="40" height="40" />Вікно</a>
    <PlaceSearch />
    <!-- The roller blind goes down for the night. -->
    <button type="button" class="blind" role="switch" aria-label="Темна тема" title="Темна тема" :aria-checked="dark" @click="toggleTheme">
      <svg viewBox="0 0 40 44" aria-hidden="true"><rect class="day" x="5" y="5" width="30" height="34" /><circle class="sun" cx="20" cy="23" r="6" /><g class="cloth"><rect x="5" y="-29" width="30" height="34" /><circle cx="20" cy="7" r="2" /></g><path d="M3 5h34M5 5v34h30V5" /></svg>
    </button>
  </header>

  <main>
    <nav aria-label="Заняття">
      <button v-for="a in activities" :key="a.id" type="button" :aria-pressed="a.id === wanted" @click="want(a.id)">{{ a.name }}</button>
    </nav>

    <section class="answer" :class="{ full: main || (waiting && !senseless && !silent) }" aria-live="polite">
      <template v-if="main && snapshot">
        <p class="lead">Найкращий час для {{ current.goal }}</p>
        <h1 :key="`${wanted}${main.from}`" data-testid="answer"><span>{{ when(main.from) }},</span> <span>{{ span(snapshot.hours, main.from, main.to) }}</span></h1>
        <p class="score"><b>{{ Math.round(main.score) }}</b> зі 100, {{ word(main.score) }}</p>
        <div class="do">
          <button type="button" class="primary" @click="plan">У календар</button>
          <button type="button" class="second" @click="share">{{ copied ? 'Посилання скопійовано' : 'Поділитися' }}</button>
          <button type="button" class="second" :aria-pressed="isSaved" @click="toggleSaved">{{ isSaved ? 'Місто збережено' : 'Зберегти місто' }}</button>
        </div>
        <p v-if="best.length > 1" class="other">Ще можна:
          <button v-for="b in best.slice(1)" :key="b.from" type="button" @click="chosen = b.from">{{ when(b.from) }}, {{ span(snapshot.hours, b.from, b.to) }}</button>
        </p>
      </template>
      <template v-else-if="senseless"><h1>Тут не вийде</h1><p class="lead">Поруч із цим місцем немає моря, або про нього нічого не відомо. Виберіть інше заняття або місто біля води.</p></template>
      <template v-else-if="!waiting"><h1>Цього тижня не варто</h1><p class="lead">Жодної вдалої години для {{ current.goal }}. Зазирніть за кілька днів: прогноз змінюється.</p></template>
      <template v-else-if="silent"><h1>Прогнози не відповідають</h1><p class="lead">Схоже, немає зв’язку. Перевірте інтернет, і вікно запрацює саме.</p><div class="do"><button type="button" class="primary" @click="snapshot ? go(snapshot.place) : begin()">Запитати ще раз</button></div></template>
      <template v-else><h1 class="wait">Дивимося у вікно…</h1><p class="lead">Питаємо про погоду, повітря, море й небо одразу дванадцять джерел.</p></template>
    </section>

    <WindowView class="view" />

    <section class="card now" aria-label="Вибрана година">
      <h2 v-if="snapshot">{{ when(hour) }}, {{ clock(snapshot.hours.at[hour]!, offset) }}</h2>
      <h2 v-else>…</h2>
      <p class="mark"><b>{{ score === null ? '—' : Math.round(score) }}</b><span class="bar"><i :style="{ transform: `scaleX(${(score ?? 0) / 100})` }"></i></span></p>
      <TransitionGroup tag="ul" name="why"><li v-for="r in why" :key="r.factor" :class="{ bad: r.loss > 0.5, so: r.loss > 0.12 && r.loss <= 0.5 }">{{ r.text }}</li></TransitionGroup>
      <p class="quiet small">{{ holiday ? `Свято: ${holiday.text}. ` : '' }}{{ snapshot?.forecast ? trust : '' }}<template v-if="snapshot?.forecast === 'spare'">. Головний прогноз мовчить, це запасний із Норвегії</template></p>
    </section>

    <section class="card wide">
      <div class="head"><h2>Увесь тиждень за годинами</h2><p class="quiet small legend">гірше <i></i> краще</p></div>
      <WeekGrid />
      <p class="quiet small">Ведіть пальцем або мишею: за вікном зміняться сонце, хмари й дощ.</p>
    </section>

    <section v-if="saved.length" class="card">
      <h2>Де краще</h2>
      <ol class="ranks">
        <li v-for="r in ranks" :key="r.place.name + r.place.lat"><button type="button" @click="go(r.place)"><b>{{ r.place.name }}</b><span>{{ dayName(r.best.from, r.offset, clockNow) }}, {{ clock(r.best.from, r.offset) }}</span><strong>{{ Math.round(r.best.score) }}</strong></button></li>
      </ol>
      <p v-if="!ranks.length" class="quiet">У збережених містах вдалого часу немає.</p>
    </section>

    <section v-if="passes.length" class="card">
      <h2>Космічна станція над головою</h2>
      <ul class="lines">
        <li v-for="p in passes" :key="p.from"><b>{{ dayName(p.from, offset, clockNow) }}, {{ clock(p.from, offset) }}</b> на {{ Math.max(1, Math.round((p.to - p.from) / 60)) }} хв, {{ side(p.azimuth) }}, висота {{ Math.round(p.top) }}°<span v-if="p.cloud !== null && p.cloud > 60" class="quiet">. Найімовірніше, закриють хмари</span></li>
      </ul>
    </section>

    <section v-if="notes.length" class="card">
      <h2>Що поруч</h2>
      <ul class="lines"><li v-for="n in notes" :key="n.text">{{ n.text }}</li></ul>
    </section>

    <section v-if="snapshot?.sights.length" class="wide sights" aria-labelledby="sights">
      <h2 id="sights">Що подивитися: {{ snapshot.place.name }}</h2>
      <ul><li v-for="s in snapshot.sights" :key="s.url"><a :href="s.url" target="_blank" rel="noopener noreferrer"><img :src="s.image" :alt="''" loading="lazy" decoding="async" width="330" height="220" /><b>{{ s.title }}</b><span>{{ s.about }}</span></a></li></ul>
    </section>

    <SourceBoard class="wide" />
  </main>

  <footer>
    <p>Погода: <a href="https://open-meteo.com/">Open-Meteo</a> (CC BY 4.0) та <a href="https://api.met.no/">MET Norway</a>. Світлини й описи: <a href="https://uk.wikipedia.org/">Вікіпедія</a>. Сайт нічого про вас не збирає. Джерела отримують лише координати місця, округлені до кілометра.</p>
    <a href="https://github.com/Sp1ker2/okno">Як це зроблено</a>
  </footer>
</template>

<style scoped>
header, main, footer { width: min(1320px, 100% - clamp(24px, 6vw, 88px)); margin-inline: auto; }
header { display: flex; align-items: center; gap: 12px 22px; padding: 16px 0; }
.logo { display: flex; align-items: center; gap: 10px; font: 700 25px var(--title); text-decoration: none; margin-right: auto; }
.blind { width: 48px; height: 48px; overflow: hidden; }
.blind svg { width: 40px; height: 44px; fill: none; stroke: var(--ink); stroke-width: 3; stroke-linejoin: round; overflow: hidden; }
.day { fill: #7cc0f5; stroke: none; } .sun { fill: #fff6c9; stroke: none; }
.cloth { fill: #5b4fd6; stroke: none; transition: transform .6s cubic-bezier(.5, 1.4, .5, 1); }
.cloth circle { fill: #ffd84d; }
[aria-checked='true'] .cloth { transform: translateY(27px); }

main { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 22px; padding-bottom: 40px; }
main > * { grid-column: span 6; }
nav, .wide { grid-column: 1 / -1; }
nav { position: relative; z-index: 1; display: flex; flex-wrap: wrap; gap: 8px; }
nav button { background: var(--wall); min-height: 44px; padding: 0 17px; border: 2.5px solid var(--ink); border-radius: 22px; font-weight: 600; white-space: nowrap; transition: transform .2s cubic-bezier(.4, 1.8, .5, 1), background-color .2s; }
nav button:hover { transform: translateY(-3px); }
nav [aria-pressed='true'] { background: var(--ink); color: var(--wall); }

.view { grid-column: 1 / 8; grid-row: 2 / span 2; align-self: start; }
.answer { grid-column: 8 / -1; align-self: center; display: grid; gap: 14px; justify-items: start; }
.full { min-height: 352px; align-content: center; } /* the answer takes the place of the question, the window under it stays */
.now { grid-column: 8 / -1; align-self: end; display: grid; gap: 12px; }
.lead { font-size: 19px; }
h1 { font-size: clamp(25px, 3.1vw, 48px); font-weight: 700; letter-spacing: -.02em; }
h1 span { display: inline-block; animation: rise .6s cubic-bezier(.2, 1.2, .3, 1) backwards; }
h1 span:first-letter { text-transform: uppercase; }
h1 span + span { animation-delay: .1s; }
@keyframes rise { from { opacity: 0; transform: translateY(.6em) rotate(2deg); } }
.wait { animation: breathe 1.4s ease-in-out infinite alternate; }
@keyframes breathe { to { opacity: .45; } }
.score { font-size: 19px; } .score b { font: 700 25px var(--title); }
.do { display: flex; flex-wrap: wrap; gap: 9px; }
.do button { min-height: 48px; padding: 0 19px; border-radius: 13px; font-weight: 650; border: 2.5px solid var(--ink); transition: transform .15s; }
.do button:active { transform: scale(.96); }
.primary { background: var(--ink); color: var(--wall); }
.other { display: flex; flex-wrap: wrap; gap: 4px 14px; align-items: baseline; }
.other button { min-height: 36px; text-decoration: underline; text-underline-offset: 4px; font-weight: 600; }

.now h2:first-letter { text-transform: uppercase; }
.mark { display: flex; align-items: center; gap: 14px; font: 700 30px/1 var(--title); font-variant-numeric: tabular-nums; }
.mark b { min-width: 2.2ch; }
.bar { flex: 1; height: 14px; border-radius: 7px; background: var(--none); overflow: hidden; }
.bar i { display: block; height: 100%; background: var(--good); transform-origin: left; transition: transform .35s cubic-bezier(.2, .9, .3, 1); }
.now ul { display: flex; flex-wrap: wrap; gap: 6px 8px; height: 108px; overflow: hidden; align-content: start; } /* Always one height: the week below must not run from the finger. */
.now h2 { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.now .small { min-height: 3em; }
.now li { padding: 4px 12px; border-radius: 9px; background: var(--none); font-size: 15px; }
.now .so { box-shadow: inset 0 0 0 2px var(--good); }
.now .bad { background: var(--hot); color: light-dark(#fff, #17153a); font-weight: 600; }
.why-enter-active { transition: opacity .2s, transform .25s; } .why-enter-from { opacity: 0; transform: scale(.85); } .why-leave-active { display: none; }
.small { font-size: 14.5px; }
.card { display: grid; gap: 14px; align-content: start; }
.head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 4px 20px; }
.legend { display: flex; align-items: center; gap: 8px; }
.legend i { width: 90px; height: 12px; border-radius: 4px; background: linear-gradient(90deg in oklab, var(--none), var(--good)); }
.ranks button { width: 100%; min-height: 50px; display: grid; grid-template-columns: 1fr auto 44px; gap: 12px; align-items: center; text-align: left; border-top: 1.5px solid var(--line); }
.ranks button:hover b { text-decoration: underline; }
.ranks strong { font: 700 20px var(--title); text-align: right; }
.lines { display: grid; gap: 9px; }
.sights { display: grid; gap: 16px; padding-top: 12px; }
.sights ul { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 18px; }
.sights a { display: grid; gap: 3px; text-decoration: none; line-height: 1.3; }
.sights img { width: 100%; height: auto; aspect-ratio: 3 / 2; object-fit: cover; border-radius: 10px; margin-bottom: 6px; background: var(--card); transition: transform .3s cubic-bezier(.3, 1.4, .5, 1); }
.sights a:hover img { transform: scale(1.04) rotate(-1deg); }
.sights span { font-size: 14.5px; color: var(--soft); display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
footer { display: flex; flex-wrap: wrap; gap: 10px 40px; justify-content: space-between; padding: 22px 0 34px; border-top: 2.5px solid var(--ink); font-size: 14.5px; }
footer p { max-width: 82ch; }

@media (max-width: 1000px) {
  .view { grid-column: 1 / -1; grid-row: auto; }
  .answer, .now { grid-column: 1 / -1; }
  main > .card:not(.now, .wide) { grid-column: span 6; }
  .sights ul { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (max-width: 640px) {
  header { flex-wrap: wrap; padding: 10px 0; gap: 8px; }
  header form { order: 3; flex-basis: 100%; max-width: none; }
  main { gap: 16px; }
  main > .card:not(.now, .wide) { grid-column: 1 / -1; }
  nav { flex-wrap: nowrap; overflow-x: auto; margin-inline: calc(clamp(24px, 6vw, 88px) / -2); padding: 3px calc(clamp(24px, 6vw, 88px) / 2); scrollbar-width: none; }
  nav button { flex: none; }
  .answer { gap: 9px; }
  .do button { padding: 0 14px; min-height: 44px; font-size: 15px; }
  .sights ul { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
}
/* A phone on its side: the window and the answer stand next to each other. */
@media (max-height: 520px) and (min-width: 640px) {
  header { padding: 6px 0; }
  main { gap: 14px; }
  nav { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; } nav button { flex: none; }
  .view { grid-column: 1 / 7; grid-row: 2; }
  .answer { grid-column: 7 / -1; gap: 6px; }
  h1 { font-size: 25px; } .lead, .score { font-size: 15px; } .other { display: none; }
  .do button { min-height: 40px; padding: 0 12px; font-size: 14px; }
}
</style>
