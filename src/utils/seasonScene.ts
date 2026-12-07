import type { Theme } from '@/composables/useTheme'

export type Season = 'spring' | 'summer' | 'autumn' | 'winter'

/** 北半球月份对应的季节：3-5 春、6-8 夏、9-11 秋、其余为冬 */
export function getSeasonFromMonth(month: number): Season {
  if (month >= 3 && month <= 5) return 'spring'
  if (month >= 6 && month <= 8) return 'summer'
  if (month >= 9 && month <= 11) return 'autumn'
  return 'winter'
}

type Tone = 'light' | 'dark'

interface ScenePalette {
  sky: [string, string, string]
  glow: string
  orb: string
  cloud: string
  cloudOpacity: number
  far: string
  farOpacity: number
  mid: string
  midOpacity: number
  near: string
  nearOpacity: number
  trunk: string
  leaves: [string, string, string]
  leafOpacity: number
  bird: string
  star: string
  snow?: string
}

const PALETTES: Record<Season, Record<Tone, ScenePalette>> = {
  spring: {
    light: {
      sky: ['#fff2f8', '#fdeaf3', '#f8f6f1'],
      glow: '#fecdd3',
      orb: '#fffaf8',
      cloud: '#ffffff',
      cloudOpacity: 0.72,
      far: '#f2d2e2',
      farOpacity: 0.65,
      mid: '#e3eedb',
      midOpacity: 0.85,
      near: '#d3e8d3',
      nearOpacity: 0.9,
      trunk: '#bd8f9c',
      leaves: ['#f7bcd4', '#fbd0e2', '#f9a8c6'],
      leafOpacity: 0.45,
      bird: '#b4818f',
      star: '#fbcfe8',
    },
    dark: {
      sky: ['#1a1220', '#221828', '#1b1f26'],
      glow: '#f472b6',
      orb: '#fbcfe8',
      cloud: '#2c2133',
      cloudOpacity: 0.55,
      far: '#2c2237',
      farOpacity: 0.9,
      mid: '#1e2b25',
      midOpacity: 0.95,
      near: '#16241f',
      nearOpacity: 0.95,
      trunk: '#4d3846',
      leaves: ['#f472b6', '#ec4899', '#f9a8d4'],
      leafOpacity: 0.26,
      bird: '#64748b',
      star: '#f9a8d4',
    },
  },
  summer: {
    light: {
      sky: ['#eefcff', '#e3f7f3', '#f1fbf3'],
      glow: '#fde68a',
      orb: '#fffdf2',
      cloud: '#ffffff',
      cloudOpacity: 0.7,
      far: '#cfe9e1',
      farOpacity: 0.55,
      mid: '#cdeccd',
      midOpacity: 0.85,
      near: '#b9e3bd',
      nearOpacity: 0.9,
      trunk: '#8daa92',
      leaves: ['#93d69e', '#6fc680', '#a8e0ad'],
      leafOpacity: 0.42,
      bird: '#8fa89f',
      star: '#bae6fd',
    },
    dark: {
      sky: ['#081820', '#0c2028', '#0a1c1b'],
      glow: '#fde68a',
      orb: '#fef3c7',
      cloud: '#16323a',
      cloudOpacity: 0.5,
      far: '#123037',
      farOpacity: 0.9,
      mid: '#12332a',
      midOpacity: 0.95,
      near: '#0d2821',
      nearOpacity: 0.95,
      trunk: '#3f5a4a',
      leaves: ['#34d399', '#10b981', '#6ee7b7'],
      leafOpacity: 0.24,
      bird: '#64748b',
      star: '#a7f3d0',
    },
  },
  autumn: {
    light: {
      sky: ['#fff8ee', '#ffefdb', '#fdf6ea'],
      glow: '#fdba74',
      orb: '#fff5e6',
      cloud: '#fff7ed',
      cloudOpacity: 0.78,
      far: '#f7d9ae',
      farOpacity: 0.68,
      mid: '#f0e0b8',
      midOpacity: 0.85,
      near: '#e7dfae',
      nearOpacity: 0.9,
      trunk: '#a9805a',
      leaves: ['#f6bd60', '#ef9a52', '#e07b3f'],
      leafOpacity: 0.44,
      bird: '#b08968',
      star: '#fcd34d',
    },
    dark: {
      sky: ['#1d140c', '#26190f', '#1b1712'],
      glow: '#f59e0b',
      orb: '#fbbf24',
      cloud: '#33261a',
      cloudOpacity: 0.55,
      far: '#33251a',
      farOpacity: 0.9,
      mid: '#2c2416',
      midOpacity: 0.95,
      near: '#241f13',
      nearOpacity: 0.95,
      trunk: '#5a4630',
      leaves: ['#f59e0b', '#d97706', '#fbbf24'],
      leafOpacity: 0.26,
      bird: '#78716c',
      star: '#fcd34d',
    },
  },
  winter: {
    light: {
      sky: ['#f2f8ff', '#e9f1fb', '#f5f8fc'],
      glow: '#dbeafe',
      orb: '#ffffff',
      cloud: '#ffffff',
      cloudOpacity: 0.62,
      far: '#dde8f5',
      farOpacity: 0.7,
      mid: '#e8eff7',
      midOpacity: 0.9,
      near: '#f1f6fb',
      nearOpacity: 0.95,
      trunk: '#93a9bc',
      leaves: ['#b7cfe2', '#a3c0d9', '#c6dced'],
      leafOpacity: 0.45,
      bird: '#94a3b8',
      star: '#e0f2fe',
      snow: '#ffffff',
    },
    dark: {
      sky: ['#0a1220', '#0e1a2b', '#0b1522'],
      glow: '#93c5fd',
      orb: '#e0f2fe',
      cloud: '#16263a',
      cloudOpacity: 0.55,
      far: '#162438',
      farOpacity: 0.9,
      mid: '#1a2b40',
      midOpacity: 0.95,
      near: '#23364e',
      nearOpacity: 0.95,
      trunk: '#3a5068',
      leaves: ['#2c4a63', '#355a78', '#264158'],
      leafOpacity: 0.5,
      bird: '#64748b',
      star: '#e2e8f0',
      snow: '#48627c',
    },
  },
}

const FAR_RIDGE =
  'M0 672C150 560 280 566 414 626 548 686 632 512 776 528 920 544 976 648 1114 630 1252 612 1336 516 1474 540 1612 564 1692 646 1814 620 1870 608 1900 592 1920 580L1920 1080 0 1080Z'
const MID_HILL =
  'M0 812C236 742 422 786 618 766 814 746 968 700 1168 728 1368 756 1548 704 1728 734 1816 748 1888 740 1920 726L1920 1080 0 1080Z'
const NEAR_HILL =
  'M0 952C292 874 560 918 844 898 1128 878 1384 832 1660 868 1786 884 1870 876 1920 858L1920 1080 0 1080Z'

const STAR_POINTS: [number, number][] = [
  [180, 120],
  [320, 210],
  [460, 96],
  [610, 170],
  [760, 110],
  [900, 200],
  [1080, 120],
  [1230, 210],
  [1360, 96],
  [1560, 180],
  [1700, 120],
  [1840, 220],
  [250, 320],
  [540, 300],
  [1250, 330],
  [1430, 300],
]

function starField(color: string): string {
  return STAR_POINTS.map(
    ([x, y], index) =>
      `<circle cx="${x}" cy="${y}" r="${index % 4 === 0 ? 2 : 1.3}" fill="${color}" opacity="${index % 3 === 0 ? 0.55 : 0.3}"/>`,
  ).join('')
}

function clouds(palette: ScenePalette): string {
  return `<g fill="${palette.cloud}" opacity="${palette.cloudOpacity}"><ellipse cx="380" cy="246" rx="168" ry="42"/><ellipse cx="470" cy="222" rx="118" ry="36"/><ellipse cx="292" cy="224" rx="92" ry="30"/><ellipse cx="1060" cy="158" rx="118" ry="28"/><ellipse cx="1128" cy="142" rx="82" ry="24"/><ellipse cx="1712" cy="382" rx="96" ry="24"/><ellipse cx="1766" cy="368" rx="66" ry="20"/></g>`
}

/** 圆冠阔叶树，春季为花冠、秋季为暖色树冠 */
function roundTree(x: number, baseY: number, scale: number, palette: ScenePalette): string {
  const [first, second, third] = palette.leaves
  const trunk = `<path d="M${x} ${baseY}C${x - 5 * scale} ${baseY - 38 * scale} ${x - 12 * scale} ${baseY - 66 * scale} ${x - 24 * scale} ${baseY - 96 * scale}M${x + 2 * scale} ${baseY - 50 * scale}C${x + 14 * scale} ${baseY - 70 * scale} ${x + 30 * scale} ${baseY - 84 * scale} ${x + 42 * scale} ${baseY - 98 * scale}" stroke="${palette.trunk}" stroke-width="${7 * scale}" stroke-linecap="round" fill="none"/>`
  const opacity = palette.leafOpacity
  const canopy = `<circle cx="${x - 38 * scale}" cy="${baseY - 112 * scale}" r="${32 * scale}" fill="${first}" opacity="${opacity}"/><circle cx="${x + 34 * scale}" cy="${baseY - 114 * scale}" r="${34 * scale}" fill="${second}" opacity="${opacity}"/><circle cx="${x - 14 * scale}" cy="${baseY - 146 * scale}" r="${38 * scale}" fill="${third}" opacity="${opacity}"/><circle cx="${x + 18 * scale}" cy="${baseY - 148 * scale}" r="${36 * scale}" fill="${first}" opacity="${opacity}"/><circle cx="${x + 2 * scale}" cy="${baseY - 118 * scale}" r="${36 * scale}" fill="${second}" opacity="${opacity}"/>`
  return trunk + canopy
}

/** 冬季雪松 */
function pineTree(x: number, baseY: number, scale: number, palette: ScenePalette): string {
  const snow = palette.snow ?? '#ffffff'
  const opacity = Math.min(palette.leafOpacity + 0.12, 0.85)
  return `<rect x="${x - 5 * scale}" y="${baseY - 34 * scale}" width="${10 * scale}" height="${38 * scale}" fill="${palette.trunk}" opacity="0.85"/><path d="M${x} ${baseY - 186 * scale}L${x - 40 * scale} ${baseY - 96 * scale}L${x + 40 * scale} ${baseY - 96 * scale}Z" fill="${palette.leaves[0]}" opacity="${opacity}"/><path d="M${x} ${baseY - 140 * scale}L${x - 52 * scale} ${baseY - 44 * scale}L${x + 52 * scale} ${baseY - 44 * scale}Z" fill="${palette.leaves[1]}" opacity="${opacity}"/><path d="M${x - 2 * scale} ${baseY - 178 * scale}L${x - 24 * scale} ${baseY - 126 * scale}L${x + 12 * scale} ${baseY - 130 * scale}Z" fill="${snow}" opacity="0.8"/><path d="M${x - 8 * scale} ${baseY - 128 * scale}L${x - 36 * scale} ${baseY - 72 * scale}L${x + 16 * scale} ${baseY - 78 * scale}Z" fill="${snow}" opacity="0.65"/>`
}

function buildSvg(season: Season, tone: Tone): string {
  const palette = PALETTES[season][tone]
  const isWinter = season === 'winter'
  const treeAt = isWinter ? pineTree : roundTree
  const trees =
    treeAt(1006, 742, 0.62, palette) +
    treeAt(1536, 736, 0.95, palette) +
    treeAt(1664, 722, 1.12, palette) +
    treeAt(1784, 754, 0.82, palette) +
    treeAt(318, 768, 0.78, palette)
  const birds = `<g fill="none" stroke="${palette.bird}" stroke-width="3.2" stroke-linecap="round" opacity="${tone === 'dark' ? 0.5 : 0.6}"><path d="M700 320c9-9 17-9 26 0 9-9 17-9 26 0"/><path d="M838 262c7-7 14-7 21 0 7-7 14-7 21 0"/><path d="M922 342c6-6 12-6 18 0 6-6 12-6 18 0"/></g>`
  const stars = tone === 'dark' ? starField(palette.star) : ''

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${palette.sky[0]}"/><stop offset="0.58" stop-color="${palette.sky[1]}"/><stop offset="1" stop-color="${palette.sky[2]}"/></linearGradient><radialGradient id="glow"><stop offset="0" stop-color="${palette.glow}" stop-opacity="0.75"/><stop offset="0.45" stop-color="${palette.glow}" stop-opacity="0.28"/><stop offset="1" stop-color="${palette.glow}" stop-opacity="0"/></radialGradient><linearGradient id="mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${palette.sky[2]}" stop-opacity="0"/><stop offset="0.55" stop-color="${palette.sky[2]}" stop-opacity="${tone === 'dark' ? 0.22 : 0.5}"/><stop offset="1" stop-color="${palette.sky[2]}" stop-opacity="0"/></linearGradient></defs><rect width="1920" height="1080" fill="url(#sky)"/>${stars}<circle cx="1780" cy="200" r="330" fill="url(#glow)"/><circle cx="1780" cy="200" r="88" fill="${palette.orb}" opacity="0.92"/>${clouds(palette)}${birds}<path d="${FAR_RIDGE}" fill="${palette.far}" opacity="${palette.farOpacity}"/><rect x="0" y="560" width="1920" height="340" fill="url(#mist)"/><path d="${MID_HILL}" fill="${palette.mid}" opacity="${palette.midOpacity}"/><path d="${NEAR_HILL}" fill="${palette.near}" opacity="${palette.nearOpacity}"/>${trees}</svg>`
}

export function buildSeasonScene(season: Season, theme: Theme): string {
  const svg = buildSvg(season, theme === 'dark' ? 'dark' : 'light')
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
