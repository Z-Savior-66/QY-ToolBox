import type { Component } from 'vue'
import { IMAGE_FEATURES } from './imageFeatures'
import { AUDIO_FEATURES } from './audioFeatures'
import { VIDEO_FEATURES } from './videoFeatures'
import { DOC_FEATURES } from './docFeatures'
import { CONVERT_FEATURES } from './convertFeatures'
import { EXTRACT_FEATURES } from './extractFeatures'
import { OFFICE_FEATURES } from './officeFeatures'
import { DIGITAL_FEATURES } from './digitalFeatures'
import { SECURITY_FEATURES } from './securityFeatures'
import { UNIT_FEATURES } from './unitFeatures'
import { DEV_FEATURES } from './devFeatures'

export type ToolGroup =
  | 'image'
  | 'audio'
  | 'video'
  | 'doc'
  | 'convert'
  | 'extract'
  | 'office'
  | 'digital'
  | 'security'
  | 'unit'
  | 'dev'

export interface ToolEntry {
  /** 全局唯一标识：分组/工具键 */
  id: string
  group: ToolGroup
  /** 分组内的工具键 */
  key: string
  labelKey: string
  descKey?: string
  icon: Component
  /** 中英文检索词，补充同义词与常见叫法 */
  keywords: string
}

export const GROUP_LABEL_KEYS: Record<ToolGroup, string> = {
  image: 'nav.image',
  audio: 'nav.audio',
  video: 'nav.video',
  doc: 'nav.doc',
  convert: 'nav.docConvert',
  extract: 'nav.extract',
  office: 'nav.office',
  digital: 'nav.digital',
  security: 'nav.security',
  unit: 'nav.unit',
  dev: 'nav.dev',
}

const GROUP_KEYWORDS: Record<ToolGroup, string> = {
  image: '图片 图像 image photo picture 压缩 转换 处理',
  audio: '音频 声音 audio sound 音乐 处理',
  video: '视频 video 影片 剪辑 处理',
  doc: '文档 document pdf excel 表格 文件',
  convert: '转换 convert 格式 format 互转',
  extract: '解析 下载 extract download 平台',
  office: '办公 office 文本 text 工具',
  digital: '数字 number 计算 calculate 换算',
  security: '加密 安全 security crypto hash 编码',
  unit: '单位 unit 换算 convert',
  dev: '开发 developer dev 程序员 代码 code',
}

const TOOL_KEYWORDS: Record<string, string> = {
  'image/image': '压缩 compress 格式转换 convert jpg png webp avif heic ico tiff 质量 尺寸',
  'image/watermark': '水印 watermark 文字 图片 透明度 位置',
  'image/color': '调色 color 亮度 brightness 对比度 contrast 饱和度 曝光 锐化 模糊',
  'image/preset': '常用尺寸 preset 裁剪 朋友圈 头像 封面 resize',
  'image/cutout': '抠图 去背景 cutout 背景色 透明 png',
  'image/aiCutout': 'AI抠图 ai cutout 主体 人像 商品 去背景 透明 matting rembg u2net',
  'image/idPhoto': '证件照 id photo 一寸 二寸 护照 签证 白底 蓝底 红底 换底色 排版 打印',
  'image/aiUpscale': 'AI放大 超分 upscale 高清 2x swin2sr 画质提升',
  'image/stitch': '拼接 stitch 长图 横拼 竖拼 merge',
  'image/restore': '修复 restore 人脸 face 老照片 模糊 gfpgan',
  'image/imageCrop': '裁剪 crop 自由裁剪 旋转 rotate 翻转 flip 镜像',
  'image/imagePrivacy': '隐私 privacy exif 打码 马赛克 mosaic 模糊 blur gps 元数据 metadata',
  'image/gif': '图片转gif gif 合成 动图 帧动画 merge',
  'image/gifCrop': 'gif 裁剪 crop 动图',
  'image/svgToPng': 'svg png 转换 栅格化 raster',
  'image/grid': '九宫格 grid 切图 3x3',
  'image/inpaint':
    '消除 擦除 涂抹 画笔 修复 inpaint erase remove object eraser telea 去水印 路人 杂物',
  'image/longSplit': '长图 切分 分割 裁剪 split slice long image 分段 zip 等分 固定高度',
  'audio/loudness': '响度 loudness lufs 标准化 normalize 音量 volume ebu r128',
  'audio/tags': 'id3 标签 tag 封面 cover 元数据 metadata mp3',
  'audio/transcribe': '语音转文字 transcribe 字幕 subtitle whisper 转录',
  'video/trim': '裁剪 trim 剪切 截取',
  'video/losslessTrim': '无损剪切 lossless trim 快速 关键帧 不重编码',
  'video/losslessMerge': '无损合并 lossless merge 拼接 快速',
  'video/frames': '抽帧 frame 截图 snapshot 导出图片',
  'video/gifToVideo': 'gif 转 视频 mp4 webm 动图 转换 无声 video convert',
  'video/subtitle': '字幕 subtitle srt vtt 烧录 压字幕 硬字幕 视频 文字',
  'video/subtitleEditor':
    '字幕 subtitle 时间轴 timeline 编辑 edit 转换 convert srt vtt ass 偏移 缩放 合并 拆分',
  'video/mute': '静音 mute 移除声音 去音轨 audio remove',
  'video/speed': '变速 speed 加速 慢放 倍速 playback',
  'doc/pdfOcr': 'pdf ocr 扫描件 文字识别 可搜索 searchable 双层',
  'doc/pdfPageNumbers': '页码 page number 编号',
  'doc/pdfCrop': 'pdf 裁剪 crop 页面',
  'doc/pdfForm': 'pdf 表单 form 填写 fill acroform',
  'doc/pdfStamp': 'pdf 盖章 stamp 印章 签名 sign',
  'doc/pdfCompare': 'pdf 比较 compare diff 对比',
  'doc/pdfRepair': 'pdf 修复 repair 损坏',
  'doc/pdfNup': 'pdf 拼版 n-up 多页 打印',
  'doc/pdfExtractImages': 'pdf 提取 图片 内嵌 位图 导出 image extract',
  'doc/pdfSignature': 'pdf 签名 sign signature 手写 电子签名 签章 日期戳 签署 esign',
  'convert/pdfToMarkdown': 'pdf markdown md 转换 标题 段落',
  'convert/ocrToWord': '扫描件 ocr 图片 转 word docx 识别 文字',
  'digital/timezone': '时区 timezone utc gmt 转换 convert 日期 时间 夏令时',
  'digital/calculator': '计算器 calculator 科学计算 表达式 函数 三角',
  'digital/timer': '倒计时 countdown 秒表 stopwatch 计时 timer 番茄钟',
  'office/screenRecord': '录屏 录制 screen record 摄像头 camera',
  'office/gzip': 'gzip 压缩 compress 解压',
  'office/tar': 'tar 打包 归档 archive',
  'office/zhConvert': '繁简 繁体 简体 转换 台湾 香港 opencc 中文',
  'office/pinyin': '拼音 pinyin 注音 汉字 首字母 声调',
  'office/mockData': '测试数据 mock faker 假数据 随机 姓名 手机号 地址 身份证 csv json',
  'security/textEncoding': '编码 encoding 字符集 charset gbk utf-8 utf-16 big5 hex base64 乱码',
  'security/rsa': 'rsa 密钥 key 公钥 私钥 pem 加密 解密 oaep pkcs1',
  'security/unicode':
    'unicode 转义 escape 编码 解码 码点 codepoint \\uXXXX \\u{XXXXX} 字符 代理对 emoji',
  'security/htmlEntity':
    'html 实体 entity entities 编解码 转义 命名实体 十进制 十六进制 &amp; &#169; &#xA9; 特殊字符',
  'security/sha3': 'sha3 sha-3 哈希 hash',
  'security/blake3': 'blake3 哈希 hash',
  'dev/jsonDiff':
    'json 对比 diff 比较 compare 差异 结构化 键顺序 高亮 路径 patch 校验',
  'dev/jsonPath':
    'jsonpath json path 查询 query 过滤 filter 筛选 提取 通配符 递归 切片 路径',
  'dev/mermaid':
    'mermaid 图表 diagram 流程图 flowchart 时序图 sequence 类图 class 状态图 state 甘特图 gantt 思维导图 mindmap svg png 导出 预览 缩放',
  'dev/jwt': 'jwt token 解析 decode 签发 sign json web token',
  'dev/jsonToCode': 'json 转 代码 typescript go 结构体 interface 类型 type struct',
  'dev/colorContrast': '颜色 对比度 contrast wcag 可访问性 accessibility 配色',
  'dev/imageBase64': '图片 base64 data uri 编码 解码 encode decode',
  'dev/httpRef': 'http 状态码 status code mime 方法 method 参考 reference',
  'dev/curl': 'curl 转 代码 fetch axios python go php 请求 request 命令',
  'dev/regex': '正则 regex 测试 test 匹配',
  'dev/uuid': 'uuid ulid 唯一 id 生成 generate',
  'dev/hmac': 'hmac 签名 sign 密钥 key',
  'dev/yamlJson': 'yaml json 转换 convert',
  'dev/xmlJson': 'xml json 转换 convert',
  'dev/tomlJson': 'toml json 转换 convert',
  'dev/sqlFormat': 'sql 格式化 format 美化 prettify',
  'dev/cron': 'cron 表达式 expression 定时 schedule',
  'dev/color': '颜色 color hex rgb hsl 转换 convert',
  'dev/urlParse': 'url 解析 parse 参数 query',
}

function entry(
  group: ToolGroup,
  key: string,
  labelKey: string,
  icon: Component,
  descKey?: string,
): ToolEntry {
  const id = `${group}/${key}`
  return {
    id,
    group,
    key,
    labelKey,
    descKey,
    icon,
    keywords: `${id} ${key} ${GROUP_KEYWORDS[group]} ${TOOL_KEYWORDS[id] ?? ''}`,
  }
}

/** 全部可检索工具。新增工具只需在对应 Features 列表中登记 */
export const TOOL_ENTRIES: ToolEntry[] = [
  ...IMAGE_FEATURES.map((item) => entry('image', item.key, item.labelKey, item.icon)),
  ...AUDIO_FEATURES.map((item) => entry('audio', item.key, item.labelKey, item.icon, item.descKey)),
  ...VIDEO_FEATURES.map((item) => entry('video', item.key, item.labelKey, item.icon)),
  ...DOC_FEATURES.map((item) => entry('doc', item.key, item.labelKey, item.icon)),
  ...CONVERT_FEATURES.map((item) => entry('convert', item.key, item.labelKey, item.icon)),
  ...EXTRACT_FEATURES.map((item) => entry('extract', item.key, item.labelKey, item.icon)),
  ...OFFICE_FEATURES.map((item) => entry('office', item.key, item.labelKey, item.icon)),
  ...DIGITAL_FEATURES.map((item) => entry('digital', item.key, item.labelKey, item.icon)),
  ...SECURITY_FEATURES.map((item) => entry('security', item.key, item.labelKey, item.icon)),
  ...UNIT_FEATURES.map((item) => entry('unit', item.key, item.labelKey, item.icon)),
  ...DEV_FEATURES.map((item) => entry('dev', item.key, item.labelKey, item.icon)),
]

export const TOOL_ENTRY_MAP = new Map(TOOL_ENTRIES.map((item) => [item.id, item]))

/** 从深链接 hash 解析工具；格式 #/tool/<group>/<key> */
export function parseToolHash(hash: string): ToolEntry | null {
  const match = /^#\/tool\/([a-z]+)\/([A-Za-z0-9]+)$/.exec(hash)
  if (!match) return null
  return TOOL_ENTRY_MAP.get(`${match[1]}/${match[2]}`) ?? null
}

export function toolHash(group: ToolGroup, key: string): string {
  return `#/tool/${group}/${key}`
}
