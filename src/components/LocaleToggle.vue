<script setup lang="ts">
import type { Locale } from '@/composables/useI18n'

defineProps<{
  locale: Locale
  /** 当前是否为深色模式（决定轨道配色） */
  dark: boolean
  /** 切换提示 */
  label: string
}>()

defineEmits<{ toggle: [] }>()
</script>

<template>
  <button
    type="button"
    class="lang-toggle tap-target relative"
    :aria-label="label"
    :title="label"
    @click="$emit('toggle')"
  >
    <span class="lt" :class="{ en: locale === 'en', night: dark }">
      <span class="lt-knob"></span>
      <span class="lt-opt" :class="{ active: locale === 'zh' }">中</span>
      <span class="lt-opt" :class="{ active: locale === 'en' }">EN</span>
    </span>
  </button>
</template>

<style scoped>
/* 语言开关：中 / EN 两段式，几何与日夜开关保持一致（基准 7px 时约 70 × 32px） */
.lang-toggle {
  font-size: 7px;
  line-height: 0;
  border-radius: 9999px;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.lt {
  position: relative;
  display: flex;
  width: 10em;
  height: 4.6em;
  padding: 0.5em;
  overflow: hidden;
  border-radius: 2.3em;
  background: rgb(255 255 255 / 0.6);
  box-shadow:
    inset 0 0 0 0.1em rgb(15 23 42 / 0.08),
    inset 0 0.15em 0.35em rgb(15 23 42 / 0.06);
  transition: background 0.5s;
}

.lt.night {
  background: #1a1a1a;
  box-shadow: inset 0 0 0 0.1em #333;
}

.lt-knob {
  position: absolute;
  left: 0.5em;
  top: 0.5em;
  width: 4.5em;
  height: 3.6em;
  border-radius: 1.8em;
  background: #fff;
  box-shadow:
    0 0 0 0.1em rgb(15 23 42 / 0.05),
    0 0.2em 0.5em rgb(15 23 42 / 0.2);
  transition: transform 0.6s cubic-bezier(0.5, 1.4, 0.5, 1);
}

.lt.en .lt-knob {
  transform: translateX(4.5em);
}

.lt-opt {
  position: relative;
  z-index: 1;
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
  color: #4b5563;
  transition: color 0.3s;
}

.lt.night .lt-opt {
  color: #9ca3af;
}

.lt-opt.active {
  color: #111827;
}

.lt.night .lt-opt.active {
  color: #111827;
}
</style>
