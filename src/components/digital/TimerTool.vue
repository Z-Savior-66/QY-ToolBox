<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Pause, Play, RotateCcw, TimerReset } from 'lucide-vue-next'
import SegmentedControl from '@/components/SegmentedControl.vue'
import ToggleSwitch from '@/components/ToggleSwitch.vue'
import { useI18n } from '@/composables/useI18n'
import { selectAllOnFocus } from '@/utils/office/common'

const { t } = useI18n()

type TimerMode = 'countdown' | 'stopwatch'

interface LapItem {
  index: number
  total: number
  split: number
}

const mode = ref<TimerMode>('countdown')
const hours = ref(0)
const minutes = ref(5)
const seconds = ref(0)
const remaining = ref(5 * 60 * 1000)
const elapsed = ref(0)
const running = ref(false)
const finished = ref(false)
const soundEnabled = ref(true)
const laps = ref<LapItem[]>([])

let countdownEnd = 0
let stopwatchBase = 0
let startedAt = 0
let frame = 0
let audioContext: AudioContext | null = null

const modeOptions = computed(() => [
  { value: 'countdown' as const, label: t('digital.timer.countdown') },
  { value: 'stopwatch' as const, label: t('digital.timer.stopwatch') },
])

const duration = computed(() => {
  const safe = (value: number) => Math.max(0, Math.floor(Number(value) || 0))
  return (safe(hours.value) * 3600 + safe(minutes.value) * 60 + safe(seconds.value)) * 1000
})

const displayValue = computed(() =>
  formatTime(mode.value === 'countdown' ? remaining.value : elapsed.value),
)

const primaryLabel = computed(() => {
  if (running.value) return t('digital.timer.pause')
  const paused =
    mode.value === 'countdown'
      ? remaining.value > 0 && remaining.value < duration.value
      : elapsed.value > 0
  return paused ? t('digital.timer.resume') : t('digital.timer.start')
})

const canLap = computed(() => mode.value === 'stopwatch' && running.value)

watch([hours, minutes, seconds], () => {
  if (!running.value && !finished.value) remaining.value = duration.value
})

watch(mode, () => {
  stopLoop()
  running.value = false
  finished.value = false
})

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function formatTime(value: number): string {
  const total = Math.max(0, Math.floor(value))
  const centis = Math.floor((total % 1000) / 10)
  const totalSeconds = Math.floor(total / 1000)
  return `${pad(Math.floor(totalSeconds / 3600))}:${pad(Math.floor(totalSeconds / 60) % 60)}:${pad(totalSeconds % 60)}.${pad(centis)}`
}

function stopLoop() {
  cancelAnimationFrame(frame)
}

function loop() {
  if (!running.value) return
  const now = performance.now()
  if (mode.value === 'countdown') {
    remaining.value = Math.max(0, countdownEnd - now)
    if (remaining.value <= 0) {
      finish()
      return
    }
  } else {
    elapsed.value = stopwatchBase + (now - startedAt)
  }
  frame = requestAnimationFrame(loop)
}

function startLoop() {
  stopLoop()
  frame = requestAnimationFrame(loop)
}

function start() {
  if (running.value) return
  if (mode.value === 'countdown') {
    if (finished.value || remaining.value <= 0) {
      remaining.value = duration.value
      finished.value = false
    }
    if (remaining.value <= 0) return
    countdownEnd = performance.now() + remaining.value
    ensureAudio()
  } else {
    stopwatchBase = elapsed.value
    startedAt = performance.now()
  }
  running.value = true
  startLoop()
}

function pause() {
  if (!running.value) return
  if (mode.value === 'countdown') {
    remaining.value = Math.max(0, countdownEnd - performance.now())
  } else {
    stopwatchBase += performance.now() - startedAt
    elapsed.value = stopwatchBase
  }
  running.value = false
  stopLoop()
}

function toggle() {
  if (running.value) pause()
  else start()
}

function reset() {
  running.value = false
  finished.value = false
  stopLoop()
  if (mode.value === 'countdown') {
    remaining.value = duration.value
  } else {
    elapsed.value = 0
    stopwatchBase = 0
    laps.value = []
  }
}

function finish() {
  running.value = false
  finished.value = true
  remaining.value = 0
  stopLoop()
  playSound()
}

function addLap() {
  if (!canLap.value) return
  const total = elapsed.value
  const previous = laps.value[0]?.total ?? 0
  laps.value = [{ index: laps.value.length + 1, total, split: total - previous }, ...laps.value]
}

function ensureAudio() {
  if (!soundEnabled.value) return
  try {
    audioContext ??= new AudioContext()
    if (audioContext.state === 'suspended') void audioContext.resume()
  } catch {
    audioContext = null
  }
}

function playSound() {
  if (!soundEnabled.value) return
  ensureAudio()
  const context = audioContext
  if (!context) return
  const startAt = context.currentTime + 0.05
  ;[0, 0.32, 0.64].forEach((offset, index) => {
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.value = index === 2 ? 1320 : 880
    gain.gain.setValueAtTime(0.0001, startAt + offset)
    gain.gain.exponentialRampToValueAtTime(0.2, startAt + offset + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + offset + 0.22)
    oscillator.connect(gain).connect(context.destination)
    oscillator.start(startAt + offset)
    oscillator.stop(startAt + offset + 0.25)
  })
}

onBeforeUnmount(() => {
  stopLoop()
  if (audioContext) void audioContext.close()
})
</script>

<template>
  <section
    class="rounded-lg border border-gray-200 bg-white p-5 sm:p-6 dark:border-gray-800 dark:bg-gray-900"
  >
    <div class="mx-auto max-w-md">
      <SegmentedControl v-model="mode" :options="modeOptions" />

      <div class="mt-8 text-center">
        <p
          class="font-mono text-5xl font-semibold tracking-tight tabular-nums text-gray-900 sm:text-6xl dark:text-gray-100"
          :class="{ 'text-amber-600 dark:text-amber-400': finished }"
        >
          {{ displayValue }}
        </p>
        <p v-if="finished" class="mt-2 text-sm font-medium text-amber-700 dark:text-amber-400">
          {{ t('digital.timer.finished') }}
        </p>
      </div>

      <div class="mt-7 flex items-center justify-center gap-3">
        <button
          type="button"
          class="inline-flex min-w-[112px] items-center justify-center gap-2 rounded-md bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 active:bg-indigo-800"
          :disabled="mode === 'countdown' && !running && duration === 0 && !finished"
          @click="toggle"
        >
          <Pause v-if="running" :size="16" />
          <Play v-else :size="16" />
          {{ primaryLabel }}
        </button>
        <button
          v-if="mode === 'stopwatch'"
          type="button"
          class="inline-flex items-center gap-2 rounded-md border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-40 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
          :disabled="!canLap"
          @click="addLap"
        >
          <TimerReset :size="16" />
          {{ t('digital.timer.lap') }}
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-2 rounded-md border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
          @click="reset"
        >
          <RotateCcw :size="16" />
          {{ t('digital.timer.reset') }}
        </button>
      </div>

      <div v-if="mode === 'countdown'" class="mt-8">
        <p class="text-xs font-medium text-gray-500 dark:text-gray-400">
          {{ t('digital.timer.setDuration') }}
        </p>
        <div class="mt-2 grid grid-cols-3 gap-2">
          <label class="block">
            <input
              v-model.number="hours"
              type="number"
              min="0"
              :disabled="running"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-center font-mono text-lg text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="selectAllOnFocus"
            />
            <span class="mt-1 block text-center text-xs text-gray-500 dark:text-gray-400">
              {{ t('digital.timer.hours') }}
            </span>
          </label>
          <label class="block">
            <input
              v-model.number="minutes"
              type="number"
              min="0"
              max="59"
              :disabled="running"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-center font-mono text-lg text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="selectAllOnFocus"
            />
            <span class="mt-1 block text-center text-xs text-gray-500 dark:text-gray-400">
              {{ t('digital.timer.minutes') }}
            </span>
          </label>
          <label class="block">
            <input
              v-model.number="seconds"
              type="number"
              min="0"
              max="59"
              :disabled="running"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-center font-mono text-lg text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="selectAllOnFocus"
            />
            <span class="mt-1 block text-center text-xs text-gray-500 dark:text-gray-400">
              {{ t('digital.timer.seconds') }}
            </span>
          </label>
        </div>
      </div>

      <label class="mt-6 flex items-center justify-center gap-2 text-sm text-gray-600 dark:text-gray-300">
        <ToggleSwitch v-model="soundEnabled" />
        {{ t('digital.timer.sound') }}
      </label>
    </div>

    <div v-if="mode === 'stopwatch'" class="mx-auto mt-8 max-w-md border-t border-gray-100 pt-5 dark:border-gray-800">
      <p class="text-xs font-medium text-gray-500 dark:text-gray-400">
        {{ t('digital.timer.laps') }}
      </p>
      <div v-if="laps.length" class="scrollbar-thin mt-2 max-h-[240px] space-y-1 overflow-auto">
        <div
          v-for="lap in laps"
          :key="lap.index"
          class="flex items-center justify-between gap-3 rounded-md bg-gray-50 px-3 py-1.5 text-sm dark:bg-gray-800/60"
        >
          <span class="w-16 shrink-0 text-gray-500 dark:text-gray-400">
            {{ t('digital.timer.lapIndex', { n: lap.index }) }}
          </span>
          <span class="font-mono text-gray-700 tabular-nums dark:text-gray-300">
            +{{ formatTime(lap.split) }}
          </span>
          <span class="font-mono text-gray-900 tabular-nums dark:text-gray-100">
            {{ formatTime(lap.total) }}
          </span>
        </div>
      </div>
      <p v-else class="mt-2 text-sm text-gray-500 dark:text-gray-400">
        {{ t('digital.timer.emptyLaps') }}
      </p>
    </div>
  </section>
</template>
