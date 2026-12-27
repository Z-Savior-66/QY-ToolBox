<script setup lang="ts">
import { useId } from 'vue'

defineProps<{
  /** 当前是否为深色模式 */
  dark: boolean
  /** 切换提示（“切换到深色/浅色模式”） */
  label: string
}>()

defineEmits<{ toggle: [event: MouseEvent] }>()

const maskId = `dn-moon-mask-${useId()}`
</script>

<template>
  <button
    type="button"
    class="dn-toggle tap-target relative"
    role="switch"
    :aria-checked="dark"
    :aria-label="label"
    :title="label"
    @click="$emit('toggle', $event)"
  >
    <span class="dn" :class="{ night: dark }">
      <span class="st dn-motion" style="left: 1.6em; top: 1.2em"></span>
      <span class="st dn-motion" style="left: 3em; top: 2.7em; animation-delay: 0.5s"></span>
      <span class="st dn-motion" style="left: 2em; top: 3.3em; animation-delay: 1s"></span>
      <span class="dn-k dn-motion">
        <svg class="dn-rays dn-motion" viewBox="0 0 52 52" aria-hidden="true">
          <path v-for="i in 8" :key="i" d="M26 4v5" :transform="`rotate(${(i - 1) * 45} 26 26)`" />
        </svg>
        <svg class="dn-orb" viewBox="0 0 36 36" aria-hidden="true">
          <defs>
            <mask :id="maskId">
              <rect width="36" height="36" fill="#fff" />
              <circle class="dn-cutout dn-motion" cx="31.5" cy="14.5" r="14" fill="#000" />
            </mask>
          </defs>
          <circle cx="18" cy="18" r="18" fill="#fff" :mask="`url(#${maskId})`" />
        </svg>
      </span>
    </span>
  </button>
</template>

<style scoped>
/* 日夜切换开关：几何按 1em = 原尺寸 10px 换算，基准 7px 时约 70 × 32px */
.dn-toggle {
  font-size: 7px;
  line-height: 0;
  border-radius: 9999px;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.dn {
  position: relative;
  display: block;
  width: 10em;
  height: 4.6em;
  overflow: hidden;
  border-radius: 2.3em;
  background: rgb(255 255 255 / 0.6);
  box-shadow:
    inset 0 0 0 0.1em rgb(15 23 42 / 0.08),
    inset 0 0.15em 0.35em rgb(15 23 42 / 0.06);
  /* 降级模式（无 View Transitions）下与语言开关 LocaleToggle 保持一致；View Transitions 期间由 html.theme-switching 同步随页面切色 */
  transition:
    background 0.5s ease,
    box-shadow 0.5s ease;
}

.dn.night {
  background: #1a1a1a;
  box-shadow: inset 0 0 0 0.1em #333;
}

.dn-k {
  position: absolute;
  left: 0.5em;
  top: 0.5em;
  width: 3.6em;
  height: 3.6em;
  /* 滑块曲线与时长和语言开关 LocaleToggle 完全一致 */
  transition: transform 0.6s cubic-bezier(0.5, 1.4, 0.5, 1);
}

.dn.night .dn-k {
  transform: translateX(5.4em) rotate(-30deg);
}

.dn-orb {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  filter: drop-shadow(0 0 0.14em rgb(15 23 42 / 0.16));
}

.dn.night .dn-orb {
  filter: none;
}

/* 使用真透明 SVG 遮罩挖出月牙，避免实心黑圆在浅色轨道上显露或合成层切换导致闪白 */
.dn-cutout {
  transform: translate(18px, -6px);
  transition: transform 0.5s ease-out;
}

.dn.night .dn-cutout {
  transform: translate(0, 0);
  transition: transform 0.48s 0.1s ease-out;
}

.dn-rays {
  position: absolute;
  left: -0.8em;
  top: -0.8em;
  width: 5.2em;
  height: 5.2em;
  stroke: #d97706;
  stroke-width: 0.25em;
  stroke-linecap: round;
  opacity: 1;
  transition: opacity 0.45s 0.12s ease-out;
  animation: spin 8s linear infinite;
}

.dn.night .dn-rays {
  opacity: 0;
  transition: opacity 0.3s ease-out;
}

.st {
  position: absolute;
  width: 0.3em;
  height: 0.3em;
  border-radius: 50%;
  background: #fff;
  opacity: 0;
  transition: opacity 0.3s ease-out;
}

.dn.night .st {
  opacity: 1;
  transition: opacity 0.4s 0.15s ease-out;
  animation: twinkle 1.6s infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes twinkle {
  50% {
    opacity: 0.25;
  }
}
</style>
