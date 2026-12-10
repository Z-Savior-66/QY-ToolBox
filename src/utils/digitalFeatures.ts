import {
  Binary,
  Calculator,
  Calendar,
  Clock,
  FileText,
  Globe,
  Hash,
  Percent,
  Timer,
  Type,
} from 'lucide-vue-next'
import type { Component } from 'vue'

export interface DigitalFeature {
  key: string
  labelKey: string
  icon: Component
}

export const DIGITAL_FEATURES: DigitalFeature[] = [
  { key: 'timestamp', labelKey: 'digital.timestamp', icon: Clock },
  { key: 'timezone', labelKey: 'digital.timezone', icon: Globe },
  { key: 'dateCalc', labelKey: 'digital.dateCalc', icon: Calendar },
  { key: 'calculator', labelKey: 'digital.calculator', icon: Calculator },
  { key: 'timer', labelKey: 'digital.timer', icon: Timer },
  { key: 'radix', labelKey: 'digital.radix', icon: Binary },
  { key: 'random', labelKey: 'digital.random', icon: Hash },
  { key: 'percent', labelKey: 'digital.percent', icon: Percent },
  { key: 'rmbUpper', labelKey: 'digital.rmbUpper', icon: Type },
  { key: 'radixToText', labelKey: 'digital.radixToText', icon: FileText },
  { key: 'textToRadix', labelKey: 'digital.textToRadix', icon: Binary },
]
