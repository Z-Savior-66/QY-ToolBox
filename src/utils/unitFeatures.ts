import {
  Box,
  Compass,
  Flame,
  Footprints,
  Gauge,
  HardDrive,
  PlugZap,
  Radio,
  Ruler,
  Square,
  Thermometer,
  Timer,
  Weight,
  Zap,
} from 'lucide-vue-next'
import type { Component } from 'vue'

export interface UnitFeature {
  key: string
  labelKey: string
  icon: Component
}

export const UNIT_FEATURES: UnitFeature[] = [
  { key: 'length', labelKey: 'unit.length', icon: Ruler },
  { key: 'area', labelKey: 'unit.area', icon: Square },
  { key: 'volume', labelKey: 'unit.volume', icon: Box },
  { key: 'mass', labelKey: 'unit.mass', icon: Weight },
  { key: 'temperature', labelKey: 'unit.temperature', icon: Thermometer },
  { key: 'speed', labelKey: 'unit.speed', icon: Gauge },
  { key: 'storage', labelKey: 'unit.storage', icon: HardDrive },
  { key: 'time', labelKey: 'unit.time', icon: Timer },
  { key: 'angle', labelKey: 'unit.angle', icon: Compass },
  { key: 'energy', labelKey: 'unit.energy', icon: Flame },
  { key: 'pressure', labelKey: 'unit.pressure', icon: Gauge },
  { key: 'current', labelKey: 'unit.current', icon: PlugZap },
  { key: 'pace', labelKey: 'unit.pace', icon: Footprints },
  { key: 'frequency', labelKey: 'unit.frequency', icon: Radio },
  { key: 'voltage', labelKey: 'unit.voltage', icon: Zap },
]
