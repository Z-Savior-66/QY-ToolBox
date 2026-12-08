<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { CheckCircle2, Lightbulb, LoaderCircle, Send } from 'lucide-vue-next'
import { useI18n } from '@/composables/useI18n'
import { hasFeedbackService, sendFeedback } from '@/utils/feedback'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const { t, locale } = useI18n()

// 站点为纯静态托管：优先由 Worker 转发邮件，未配置时回退到 GitHub Issue
const GITHUB_ISSUE_URL = 'https://github.com/Z-Savior-66/QY-ToolBox/issues/new'
const useEmail = hasFeedbackService()

const message = ref('')
const contact = ref('')
const sent = ref(false)
const sentVia = ref<'email' | 'github'>('github')
const sending = ref(false)
const error = ref('')
const issueUrl = ref('')
const honeypot = ref('')
const messageRef = ref<HTMLTextAreaElement | null>(null)

/** 联系邮箱完全可选，仅在填写时校验 */
const CONTACT_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const description = computed(() =>
  useEmail ? t('feedback.description') : t('feedback.githubDescription'),
)
const submitLabel = computed(() => {
  if (sending.value) return t('feedback.sending')
  return useEmail ? t('feedback.emailSubmit') : t('feedback.githubSubmit')
})

let bodyLocked = false
let previousBodyOverflow = ''

function setBodyLock(locked: boolean) {
  if (locked === bodyLocked) return
  if (locked) {
    previousBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  } else {
    document.body.style.overflow = previousBodyOverflow
  }
  bodyLocked = locked
}

function close() {
  emit('close')
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.open) close()
}

watch(
  () => props.open,
  async (open) => {
    setBodyLock(open)
    if (open) {
      sent.value = false
      sentVia.value = 'github'
      sending.value = false
      error.value = ''
      issueUrl.value = ''
      contact.value = ''
      honeypot.value = ''
      await nextTick()
      messageRef.value?.focus()
    }
  },
)

onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  setBodyLock(false)
})

/** 把建议预填到 GitHub Issue，避免公开联系邮箱 */
function buildGithubIssueUrl(text: string): string {
  // 中文经 URL 编码后体积约为三倍，限制正文长度避免超过 GitHub 的查询串上限
  const maxBody = 600
  const bodyText = text.length > maxBody ? `${text.slice(0, maxBody)}…` : text
  const params = new URLSearchParams({
    title: locale.value === 'en' ? 'Toolbox feedback' : '工具箱建议',
    body: bodyText,
  })
  return `${GITHUB_ISSUE_URL}?${params.toString()}`
}

const githubIssueLink = computed(() => buildGithubIssueUrl(message.value.trim()))

/** 通过临时链接打开外部页面，比 window.open 更不容易被弹窗拦截 */
function openExternal(url: string) {
  const link = document.createElement('a')
  link.href = url
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  document.body.appendChild(link)
  link.click()
  link.remove()
}

function openGitHubIssue(text: string) {
  const url = buildGithubIssueUrl(text)
  issueUrl.value = url
  openExternal(url)
  sentVia.value = 'github'
  sent.value = true
  message.value = ''
}

function validate(text: string): boolean {
  if (!text) {
    error.value = t('feedback.empty')
    return false
  }
  if (text.length > 1000) {
    error.value = t('feedback.tooLong')
    return false
  }
  error.value = ''
  return true
}

async function submit() {
  const text = message.value.trim()
  if (!validate(text)) return
  if (!useEmail) {
    openGitHubIssue(text)
    return
  }
  const contactValue = contact.value.trim()
  if (contactValue && !CONTACT_PATTERN.test(contactValue)) {
    error.value = t('feedback.contactInvalid')
    return
  }
  sending.value = true
  try {
    await sendFeedback({
      message: text,
      locale: locale.value,
      contact: contactValue,
      honeypot: honeypot.value,
    })
    sentVia.value = 'email'
    sent.value = true
    message.value = ''
    contact.value = ''
    honeypot.value = ''
  } catch {
    error.value = t('feedback.sendFailed')
  } finally {
    sending.value = false
  }
}

function onGithubFallbackClick(event: MouseEvent) {
  if (sending.value) {
    event.preventDefault()
    return
  }
  const text = message.value.trim()
  if (!text) {
    event.preventDefault()
    error.value = t('feedback.empty')
    return
  }
  if (text.length > 1000) {
    event.preventDefault()
    error.value = t('feedback.tooLong')
    return
  }
  error.value = ''
}
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition duration-100 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="open"
        class="fixed inset-0 z-[80] flex items-center justify-center bg-gray-950/50 p-4"
        @click.self="close"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="feedback-title"
          class="max-h-[calc(100vh-2rem)] w-full max-w-md overflow-y-auto rounded-xl border border-gray-200 bg-white p-5 shadow-xl dark:border-gray-700 dark:bg-gray-900"
        >
          <div class="flex min-w-0 items-start gap-2.5">
            <span
              class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-300"
            >
              <Lightbulb :size="18" />
            </span>
            <div class="min-w-0">
              <h2
                id="feedback-title"
                class="text-base font-semibold text-gray-900 dark:text-gray-100"
              >
                {{ t('feedback.title') }}
              </h2>
              <p class="mt-0.5 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
                {{ description }}
              </p>
            </div>
          </div>

          <div
            v-if="sent"
            class="flex flex-col items-center px-2 py-8 text-center"
          >
            <CheckCircle2 :size="36" class="text-emerald-500 dark:text-emerald-400" />
            <p class="mt-3 text-sm font-medium text-gray-800 dark:text-gray-200">
              {{ sentVia === 'email' ? t('feedback.emailSuccess') : t('feedback.githubSuccess') }}
            </p>
            <a
              v-if="sentVia === 'github' && issueUrl"
              :href="issueUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="mt-3 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              {{ t('feedback.githubLink') }}
            </a>
            <button
              type="button"
              class="mt-5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
              @click="close"
            >
              {{ t('feedback.close') }}
            </button>
          </div>

          <form v-else class="mt-4 space-y-3" novalidate @submit.prevent="submit">
            <div>
              <label
                for="feedback-message"
                class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                {{ t('feedback.messageLabel') }}
              </label>
              <textarea
                id="feedback-message"
                ref="messageRef"
                v-model="message"
                rows="5"
                maxlength="1000"
                :disabled="sending"
                :placeholder="t('feedback.messagePlaceholder')"
                class="block w-full resize-y rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:placeholder:text-gray-500"
              ></textarea>
              <div class="mt-1 text-right text-xs text-gray-500 dark:text-gray-400">
                <span class="tabular-nums">{{ message.length }}/1000</span>
              </div>
            </div>

            <div v-if="useEmail">
              <label
                for="feedback-contact"
                class="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                {{ t('feedback.contactLabel') }}
              </label>
              <input
                id="feedback-contact"
                v-model="contact"
                type="email"
                autocomplete="email"
                :disabled="sending"
                :placeholder="t('feedback.contactPlaceholder')"
                class="block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:placeholder:text-gray-500"
              />
            </div>

            <input
              v-model="honeypot"
              type="text"
              name="website"
              tabindex="-1"
              autocomplete="off"
              class="hidden"
              aria-hidden="true"
            />

            <p
              v-if="error"
              role="alert"
              class="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300"
            >
              {{ error }}
            </p>

            <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
              <a
                v-if="useEmail"
                :href="githubIssueLink"
                target="_blank"
                rel="noopener noreferrer"
                class="text-xs text-indigo-600 hover:underline dark:text-indigo-400"
                @click="onGithubFallbackClick"
              >
                {{ t('feedback.githubFallback') }}
              </a>
              <div class="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  class="rounded-md px-3 py-2 text-sm font-medium text-gray-500 transition hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200"
                  @click="close"
                >
                  {{ t('feedback.cancel') }}
                </button>
                <button
                  type="submit"
                  :disabled="!message.trim() || sending"
                  class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50"
                >
                  <LoaderCircle v-if="sending" :size="14" class="animate-spin" />
                  <Send v-else :size="14" />
                  {{ submitLabel }}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
