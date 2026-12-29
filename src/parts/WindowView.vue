<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { moon, sun } from '../engine/sky'
import { hour, snapshot } from '../state'
import { calmView, Scene, type View } from '../scene'

/** The window opens when it is worth going out. */
const canvas = useTemplateRef('canvas')
const score = computed(() => snapshot.value?.scores[hour.value] ?? null)
const open = computed(() => (score.value ?? 0) >= 60)

const view = computed<View>(() => {
  const s = snapshot.value
  if (!s) return calmView
  const i = hour.value
  const t = s.hours.at[i]! + 1800
  const { lat, lon } = s.place
  const [a, m] = [sun(t, lat, lon), moon(t, lat, lon)]
  const get = (f: keyof typeof s.weather, otherwise = 0) => s.weather[f]?.[i] ?? otherwise
  const kp = get('magnet')
  const snow = get('snow')
  return {
    sun: a.altitude, sunAt: a.azimuth, moon: m.altitude, moonAt: m.azimuth, light: m.light, growing: m.growing ? 1 : 0,
    cloud: get('cloud', 25), rain: get('rain'), snow: snow > 0 ? Math.max(0.15, snow) : 0, storm: get('storm'), wind: get('wind', 2),
    fog: Math.max(0, 1 - get('sight', 30) / 6), aurora: Math.min(1, Math.max(0, (Math.abs(lat) - 66 + kp * 2) / 5 + (kp >= 3 ? 0.1 : 0))), cold: get('temp', 10) < -1 ? 1 : 0, south: lat >= 0 ? 1 : 0,
  }
})

let frame = 0
let stop = () => {}
onMounted(() => {
  const scene = new Scene(canvas.value!)
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  let seen = true
  let last = performance.now()
  const paint = (now: number) => {
    frame = requestAnimationFrame(paint)
    if (!seen || now - last < 15) return
    const step = Math.min(0.1, (now - last) / 1000)
    last = now
    scene.draw(view.value, now / 1000, step)
  }
  const still = () => scene.draw(view.value, 20, 0, true)
  if (calm) {
    still()
    const off = watch(view, still)
    const size = new ResizeObserver(still)
    size.observe(canvas.value!)
    stop = () => { off(); size.disconnect() }
  } else {
    // Nobody looks: nothing is drawn, the battery rests.
    const eye = new IntersectionObserver(([e]) => (seen = e!.isIntersecting))
    eye.observe(canvas.value!)
    frame = requestAnimationFrame(paint)
    stop = () => eye.disconnect()
  }
})
onBeforeUnmount(() => { cancelAnimationFrame(frame); stop() })
</script>

<template>
  <figure class="window" :class="{ open }">
    <div class="hole">
      <canvas ref="canvas"></canvas>
      <div class="sash left" aria-hidden="true"><i></i></div>
      <div class="sash right" aria-hidden="true"><i></i></div>
    </div>
    <div class="sill" aria-hidden="true">
      <svg class="cat" viewBox="0 0 110 80">
        <path class="tail" d="M88 66q22 2 16-20" />
        <path d="M30 72q-6-34 22-38 34-2 40 38z" /><path d="M14 40l2-22 12 9q8-3 14 0l12-9 1 22q0 18-20 18-21 0-21-18z" />
        <g class="eyes"><ellipse cx="26" cy="39" rx="3.5" ry="4.5" /><ellipse cx="43" cy="39" rx="3.5" ry="4.5" /></g><path class="nose" d="M33 46h4l-2 2.5z" />
      </svg>
      <svg class="plant" viewBox="0 0 70 100">
        <g class="leaves"><path d="M35 64Q30 30 8 22q0 30 27 42z" /><path d="M35 64q-2-40 6-60 14 26-6 60z" /><path d="M35 64q6-28 28-34 0 28-28 34z" /></g><path class="pot" d="M16 62h38l-5 36H21z" />
      </svg>
    </div>
    <figcaption class="sr">Вид із вікна: {{ open ? 'вікно відчинене, саме час вийти' : 'вікно зачинене' }}</figcaption>
  </figure>
</template>

<style scoped>
.window { position: relative; container-type: inline-size; }
.hole { position: relative; aspect-ratio: 16 / 11.5; border: clamp(9px, 2.4cqw, 18px) solid var(--frame); border-radius: 6px 6px 0 0; box-shadow: 0 0 0 2px var(--frame-dark), inset 0 0 0 2px var(--frame-dark); perspective: 2600px; background: #9cc8ee; }
canvas { display: block; width: 100%; height: 100%; }
.sash { position: absolute; top: 0; bottom: 0; width: 50%; border: clamp(6px, 1.7cqw, 13px) solid var(--frame); background: linear-gradient(115deg, #ffffff2e 0 22%, transparent 22% 30%, #ffffff1f 30% 36%, transparent 36%); box-shadow: inset 0 0 0 1.5px var(--frame-dark), 0 0 0 1px var(--frame-dark); transition: transform 1.1s cubic-bezier(.5, .1, .2, 1); }
.sash i { position: absolute; left: 0; right: 0; top: 34%; height: clamp(5px, 1.3cqw, 10px); background: var(--frame); box-shadow: 0 1.5px var(--frame-dark); }
.left { left: 0; transform-origin: 0 50%; }
.right { right: 0; transform-origin: 100% 50%; }
.left::after, .right::after { content: ''; position: absolute; top: 52%; width: 5px; height: 11%; border-radius: 4px; background: #c9952c; }
.left::after { right: -9px; } .right::after { left: -9px; }
.open .left { transform: rotateY(-74deg); }
.open .right { transform: rotateY(74deg); }
.sill { position: relative; height: clamp(18px, 4cqw, 30px); margin: 0 -2.5%; background: linear-gradient(var(--frame) 55%, var(--frame-dark)); border-radius: 4px; }
.cat, .plant { position: absolute; bottom: 62%; }
.cat { right: 11%; width: 17%; fill: light-dark(#1d1a4b, #0b0922); }
.eyes { fill: #ffd84d; animation: blink 5.5s infinite; transform-origin: 0 39px; }
.nose { fill: #ff9db3; }
.tail { fill: none; stroke: light-dark(#1d1a4b, #0b0922); stroke-width: 8; stroke-linecap: round; transform-origin: 88px 66px; animation: tail 3.6s ease-in-out infinite; }
.plant { left: 7%; width: 9.5%; }
.leaves { fill: #2f8a5b; transform-origin: 35px 64px; animation: sway 6s ease-in-out infinite; }
.open .leaves { animation-duration: 2.4s; }
.pot { fill: #c2264b; }
@keyframes blink { 0%, 93%, 100% { transform: none; } 96% { transform: scaleY(.1); } }
@keyframes tail { 50% { transform: rotate(-24deg); } }
@keyframes sway { 50% { transform: rotate(4deg); } }
@media (max-height: 520px) and (min-width: 640px) { .hole { aspect-ratio: auto; height: calc(100dvh - 120px); min-height: 210px; } }
</style>
