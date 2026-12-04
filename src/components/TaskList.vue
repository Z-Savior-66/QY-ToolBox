<script setup lang="ts">
import type { ImageTask, ProcessSettings } from '@/types'
import TaskItem from './TaskItem.vue'

defineProps<{
  tasks: ImageTask[]
  settings: ProcessSettings
  disabled?: boolean
}>()

const emit = defineEmits<{
  (e: 'remove', id: string): void
  (e: 'retry', id: string): void
  (e: 'download', task: ImageTask): void
  (e: 'preview', task: ImageTask): void
}>()
</script>

<template>
  <div v-if="tasks.length" class="space-y-3">
    <TaskItem
      v-for="task in tasks"
      :key="task.id"
      :task="task"
      :settings="settings"
      :disabled="disabled"
      @remove="emit('remove', $event)"
      @retry="emit('retry', $event)"
      @download="emit('download', $event)"
      @preview="emit('preview', $event)"
    />
  </div>
</template>
