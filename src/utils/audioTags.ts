/** MP3 标签读取与写入（ID3v2） */

export interface AudioTagInfo {
  title: string
  artist: string
  album: string
  year: string
  genre: string
  cover: Blob | null
}

export interface AudioTagInput {
  title: string
  artist: string
  album: string
  year: string
  genre: string
}

export const EMPTY_AUDIO_TAGS: AudioTagInfo = {
  title: '',
  artist: '',
  album: '',
  year: '',
  genre: '',
  cover: null,
}

export async function readAudioTags(file: Blob): Promise<AudioTagInfo> {
  const { parseBlob } = await import('music-metadata-browser')
  const metadata = await parseBlob(file, { duration: false })
  const common = metadata.common
  const picture = common.picture?.[0]
  return {
    title: common.title ?? '',
    artist: common.artist ?? '',
    album: common.album ?? '',
    year: common.year ? String(common.year) : '',
    genre: common.genre?.[0] ?? '',
    cover: picture
      ? new Blob([picture.data], { type: picture.format || 'image/jpeg' })
      : null,
  }
}

export async function writeMp3Tags(
  file: Blob,
  tags: AudioTagInput,
  cover: File | null,
): Promise<Blob> {
  const { ID3Writer } = await import('browser-id3-writer')
  const writer = new ID3Writer(await file.arrayBuffer())
  if (tags.title) writer.setFrame('TIT2', tags.title)
  if (tags.artist) writer.setFrame('TPE1', [tags.artist])
  if (tags.album) writer.setFrame('TALB', tags.album)
  if (tags.genre) writer.setFrame('TCON', [tags.genre])
  const year = Number(tags.year)
  if (tags.year && Number.isFinite(year)) writer.setFrame('TYER', year)
  if (cover) {
    writer.setFrame('APIC', {
      type: 3,
      data: await cover.arrayBuffer(),
      description: '',
    })
  }
  const tagged = writer.addTag()
  return new Blob([tagged], { type: 'audio/mpeg' })
}
