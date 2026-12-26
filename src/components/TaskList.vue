<script setup lang="ts">
import type { ImageTask } from '@/types'
import TaskItem from './TaskItem.vue'

defineProps<{
  tasks: ImageTask[]
  disabled?: boolean
  /** 队列工具的流转来源标识，传入后已完成任务可「发送到…」 */
  handoffSource?: string | null
}>()

const emit = defineEmits<{
  (e: 'remove', id: string): void
  (e: 'retry', id: string): void
  (e: 'download', task: ImageTask): void
  (e: 'preview', task: ImageTask): void
}>()
</script>

<template>
  <TransitionGroup
    v-if="tasks.length"
    appear
    tag="div"
    class="relative space-y-3"
    appear-active-class="transition duration-200 ease-out"
    appear-from-class="-translate-y-1 opacity-0"
    appear-to-class="translate-y-0 opacity-100"
    enter-active-class="transition duration-200 ease-out"
    enter-from-class="-translate-y-1 opacity-0"
    enter-to-class="translate-y-0 opacity-100"
    leave-active-class="absolute inset-x-0 transition duration-150 ease-in"
    leave-from-class="opacity-100"
    leave-to-class="-translate-x-2 opacity-0"
    move-class="transition-transform duration-200"
  >
    <TaskItem
      v-for="task in tasks"
      :key="task.id"
      :task="task"
      :disabled="disabled"
      :handoff-source="handoffSource"
      @remove="emit('remove', $event)"
      @retry="emit('retry', $event)"
      @download="emit('download', $event)"
      @preview="emit('preview', $event)"
    />
  </TransitionGroup>
</template>
