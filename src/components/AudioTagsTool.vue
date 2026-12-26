<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { saveAs } from 'file-saver'
import { Download, ImagePlus, LoaderCircle, Music4, Save, Trash2 } from 'lucide-vue-next'
import AudioDropZone from '@/components/AudioDropZone.vue'
import { useI18n } from '@/composables/useI18n'
import { formatBytes, getBaseName, getFileExt } from '@/utils/format'
import { readAudioTags, writeMp3Tags, type AudioTagInfo } from '@/utils/audioTags'
import { selectAllOnFocus } from '@/utils/office/common'
const { t } = useI18n()

const file = ref<File | null>(null)
const tags = ref<AudioTagInfo>({
  title: '',
  artist: '',
  album: '',
  year: '',
  genre: '',
  cover: null,
})
const oldCoverUrl = ref<string | null>(null)
const newCover = ref<File | null>(null)
const newCoverUrl = ref<string | null>(null)
const coverInputRef = ref<HTMLInputElement | null>(null)
const loading = ref(false)
const busy = ref(false)
const errorText = ref('')
const resultBlob = ref<Blob | null>(null)
const resultUrl = ref<string | null>(null)
const resultName = ref('')
const resultSize = ref(0)

const previewCoverUrl = computed(() => newCoverUrl.value ?? oldCoverUrl.value)
const isMp3 = (input: File) =>
  /mpeg|mp3/i.test(input.type) || getFileExt(input.name).toLowerCase() === 'mp3'

function clearResult() {
  if (resultUrl.value) URL.revokeObjectURL(resultUrl.value)
  resultBlob.value = null
  resultUrl.value = null
  resultName.value = ''
  resultSize.value = 0
}

function clearCoverUrls() {
  if (oldCoverUrl.value) URL.revokeObjectURL(oldCoverUrl.value)
  oldCoverUrl.value = null
  if (newCoverUrl.value) URL.revokeObjectURL(newCoverUrl.value)
  newCoverUrl.value = null
  newCover.value = null
}

function clearFile() {
  if (busy.value) return
  clearCoverUrls()
  file.value = null
  tags.value = { title: '', artist: '', album: '', year: '', genre: '', cover: null }
  loading.value = false
  errorText.value = ''
  clearResult()
}

async function addFiles(files: File[] | FileList) {
  const input = Array.from(files)[0]
  if (!input || busy.value) return
  if (!isMp3(input)) {
    errorText.value = t('audio.tagsMp3Only')
    return
  }
  clearFile()
  file.value = input
  loading.value = true
  try {
    const info = await readAudioTags(input)
    tags.value = info
    if (info.cover) oldCoverUrl.value = URL.createObjectURL(info.cover)
  } catch {
    errorText.value = t('audio.tagsReadFailed')
  } finally {
    loading.value = false
  }
}

defineExpose({ addFiles })

function openCoverPicker() {
  if (!busy.value) coverInputRef.value?.click()
}

function onCoverPicked(event: Event) {
  const input = event.target as HTMLInputElement
  const picked = input.files?.[0]
  input.value = ''
  if (!picked) return
  if (newCoverUrl.value) URL.revokeObjectURL(newCoverUrl.value)
  newCover.value = picked
  newCoverUrl.value = URL.createObjectURL(picked)
}

function removeCover() {
  if (newCoverUrl.value) URL.revokeObjectURL(newCoverUrl.value)
  newCoverUrl.value = null
  newCover.value = null
  if (oldCoverUrl.value) URL.revokeObjectURL(oldCoverUrl.value)
  oldCoverUrl.value = null
  tags.value.cover = null
}

async function save() {
  const input = file.value
  if (!input || busy.value) return
  busy.value = true
  errorText.value = ''
  clearResult()
  try {
    const blob = await writeMp3Tags(
      input,
      {
        title: tags.value.title,
        artist: tags.value.artist,
        album: tags.value.album,
        year: tags.value.year,
        genre: tags.value.genre,
      },
      newCover.value,
    )
    resultBlob.value = blob
    resultUrl.value = URL.createObjectURL(blob)
    resultName.value = `${getBaseName(input.name)}-标签.mp3`
    resultSize.value = blob.size
  } catch {
    errorText.value = t('audio.tagsFailed')
  } finally {
    busy.value = false
  }
}

function download() {
  if (resultBlob.value) saveAs(resultBlob.value, resultName.value)
}

onBeforeUnmount(() => {
  clearCoverUrls()
  clearResult()
})
</script>

<template>
  <div class="space-y-5">
    <AudioDropZone v-if="!file" :disabled="busy" @file="addFiles([$event])" />

    <section
      v-if="file"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="mb-4 flex items-baseline justify-between gap-3">
        <p class="max-w-md truncate text-sm font-medium text-gray-900 dark:text-gray-100">
          {{ file.name }} · {{ formatBytes(file.size) }}
        </p>
        <button
          type="button"
          class="clear-btn"
          :disabled="busy"
          @click="clearFile"
        >
          {{ t('audio.clearFile') }}
        </button>
      </div>

      <div class="flex flex-wrap items-start gap-4">
        <div class="shrink-0">
          <div
            class="flex h-24 w-24 items-center justify-center overflow-hidden rounded-md border border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-gray-800"
          >
            <img
              v-if="previewCoverUrl"
              :src="previewCoverUrl"
              alt=""
              class="h-full w-full object-cover"
            />
            <Music4 v-else :size="28" class="text-gray-400 dark:text-gray-500" />
          </div>
          <div class="mt-2 flex items-center gap-1">
            <button
              type="button"
              class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-indigo-600 transition hover:bg-indigo-50 disabled:opacity-50 dark:text-indigo-400 dark:hover:bg-indigo-950/40"
              :disabled="busy"
              @click="openCoverPicker"
            >
              <ImagePlus :size="13" />
              {{ t('audio.tagsCover') }}
            </button>
            <button
              v-if="previewCoverUrl"
              type="button"
              class="rounded-md p-1 text-gray-400 transition hover:bg-gray-200 hover:text-red-600 disabled:opacity-50 dark:hover:bg-gray-700 dark:hover:text-red-400"
              :disabled="busy"
              :aria-label="t('audio.tagsRemoveCover')"
              :title="t('audio.tagsRemoveCover')"
              @click="removeCover"
            >
              <Trash2 :size="14" />
            </button>
          </div>
          <input
            ref="coverInputRef"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            class="hidden"
            @change="onCoverPicked"
          />
        </div>

        <div class="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
          <label class="block sm:col-span-2">
            <span class="mb-1 block text-xs text-gray-500 dark:text-gray-400">
              {{ t('audio.tagsTitle') }}
            </span>
            <input
              v-model="tags.title"
              type="text"
              :disabled="busy || loading"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="selectAllOnFocus"
            />
          </label>
          <label class="block">
            <span class="mb-1 block text-xs text-gray-500 dark:text-gray-400">
              {{ t('audio.tagsArtist') }}
            </span>
            <input
              v-model="tags.artist"
              type="text"
              :disabled="busy || loading"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="selectAllOnFocus"
            />
          </label>
          <label class="block">
            <span class="mb-1 block text-xs text-gray-500 dark:text-gray-400">
              {{ t('audio.tagsAlbum') }}
            </span>
            <input
              v-model="tags.album"
              type="text"
              :disabled="busy || loading"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="selectAllOnFocus"
            />
          </label>
          <label class="block">
            <span class="mb-1 block text-xs text-gray-500 dark:text-gray-400">
              {{ t('audio.tagsYear') }}
            </span>
            <input
              v-model="tags.year"
              type="number"
              min="0"
              :disabled="busy || loading"
              @focus="($event.target as HTMLInputElement).select()"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            />
          </label>
          <label class="block">
            <span class="mb-1 block text-xs text-gray-500 dark:text-gray-400">
              {{ t('audio.tagsGenre') }}
            </span>
            <input
              v-model="tags.genre"
              type="text"
              :disabled="busy || loading"
              class="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              @focus="selectAllOnFocus"
            />
          </label>
        </div>
      </div>

      <div class="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div class="min-w-0 flex-1 space-y-1">
          <p v-if="loading" class="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
            <LoaderCircle :size="14" class="animate-spin" />
            {{ t('audio.tagsLoading') }}
          </p>
          <p v-if="errorText" class="text-sm text-red-700 dark:text-red-400">{{ errorText }}</p>
        </div>
        <button
          type="button"
          :disabled="busy || loading"
          class="ml-auto inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          @click="save"
        >
          <LoaderCircle v-if="busy" :size="14" class="animate-spin" />
          <Save v-else :size="14" />
          {{ busy ? t('audio.tagsSaving') : t('audio.tagsSave') }}
        </button>
      </div>
    </section>

    <section
      v-if="resultUrl && !busy"
      class="rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">
          {{ t('audio.tagsResult') }}
        </h2>
        <button type="button" class="clear-btn" @click="clearResult">
          {{ t('common.clearResult') }}
        </button>
      </div>
      <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
        {{ resultName }} · {{ formatBytes(resultSize) }}
      </p>
      <div class="mt-4 flex justify-end">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
          @click="download"
        >
          <Download :size="14" />
          {{ t('audio.download') }}
        </button>
      </div>
    </section>
  </div>
</template>
