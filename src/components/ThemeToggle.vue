<script setup lang="ts">
defineProps<{
  /** 当前是否为深色模式 */
  dark: boolean
  /** 切换提示（“切换到深色/浅色模式”） */
  label: string
}>()

defineEmits<{ toggle: [event: MouseEvent] }>()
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
      <span class="st" style="left: 1.6em; top: 1.2em"></span>
      <span class="st" style="left: 3em; top: 2.7em; animation-delay: 0.5s"></span>
      <span class="st" style="left: 2em; top: 3.3em; animation-delay: 1s"></span>
      <span class="dn-k">
        <svg class="dn-rays" viewBox="0 0 52 52" aria-hidden="true">
          <path v-for="i in 8" :key="i" d="M26 4v5" :transform="`rotate(${(i - 1) * 45} 26 26)`" />
        </svg>
        <span class="dn-mask"></span>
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
  transition: background 0.5s;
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
  transition: transform 0.6s cubic-bezier(0.5, 1.4, 0.5, 1);
}

.dn.night .dn-k {
  transform: translateX(5.4em) rotate(-30deg);
}

.dn-k::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: #fff;
  box-shadow:
    0 0 0 0.1em rgb(15 23 42 / 0.05),
    0 0.2em 0.5em rgb(15 23 42 / 0.2);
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
  transition: opacity 0.3s;
  animation: spin 8s linear infinite;
}

.dn.night .dn-rays {
  opacity: 0;
}

.dn-mask {
  position: absolute;
  left: 1.3em;
  top: -0.8em;
  width: 2.8em;
  height: 2.8em;
  border-radius: 50%;
  background: #1a1a1a;
  transform: scale(0);
  transition: transform 0.5s 0.12s;
}

.dn.night .dn-mask {
  transform: scale(1);
}

.st {
  position: absolute;
  width: 0.3em;
  height: 0.3em;
  border-radius: 50%;
  background: #fff;
  opacity: 0;
  transition: opacity 0.4s;
}

.dn.night .st {
  opacity: 1;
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
