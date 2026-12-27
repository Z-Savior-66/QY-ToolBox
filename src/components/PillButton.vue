<script setup lang="ts">
defineProps<{
  /** 按钮提示与无障碍名称 */
  label: string
  /** 当前是否为深色模式（决定胶囊配色） */
  dark: boolean
}>()
</script>

<template>
  <button type="button" class="pill-button tap-target relative" :title="label" :aria-label="label">
    <span class="pb" :class="{ night: dark }">
      <slot />
    </span>
  </button>
</template>

<style scoped>
/* 图标胶囊按钮：与日夜/语言开关同款轨道与高度（窄屏 56px，640px 起 70px） */
.pill-button {
  font-size: 7px;
  line-height: 0;
  border-radius: 9999px;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.pb {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 8em;
  height: 4.6em;
  border-radius: 2.3em;
  background: rgb(255 255 255 / 0.6);
  box-shadow:
    inset 0 0 0 0.1em rgb(15 23 42 / 0.08),
    inset 0 0.15em 0.35em rgb(15 23 42 / 0.06);
  color: #4b5563;
  transition:
    background-color 0.25s,
    color 0.5s;
}

.pill-button:hover .pb {
  background: rgb(255 255 255 / 0.85);
}

.pb.night {
  background: #1a1a1a;
  box-shadow: inset 0 0 0 0.1em #333;
  color: #f3f4f6;
}

.pill-button:hover .pb.night {
  background: #242424;
}

@media (min-width: 640px) {
  .pb {
    width: 10em;
  }
}
</style>
