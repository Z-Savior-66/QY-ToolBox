/** 单位转换的界面文案（工具名称仍由 useI18n 维护） */
export const unitZh = {
  'unit.common.from': '从',
  'unit.common.to': '到',
  'unit.common.swap': '交换单位',
  'unit.common.allUnits': '全部单位',
  'unit.common.value': '数值',
  'unit.common.invalid': '请输入有效数字',
  'unit.common.empty': '输入数值后自动换算',
  'unit.common.hint': '输入任意一侧的数值即可实时换算，结果按 10 位有效数字显示',
}

export type UnitMessageKey = keyof typeof unitZh

export const unitEn: Record<UnitMessageKey, string> = {
  'unit.common.from': 'From',
  'unit.common.to': 'To',
  'unit.common.swap': 'Swap units',
  'unit.common.allUnits': 'All units',
  'unit.common.value': 'Value',
  'unit.common.invalid': 'Please enter a valid number',
  'unit.common.empty': 'Enter a value to convert',
  'unit.common.hint':
    'Type in either field to convert instantly; results are shown to 10 significant digits',
}
