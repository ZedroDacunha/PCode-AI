export function quantity(value: number, unit: 'arquivo' | 'linha' | 'ocorrência') {
  return `${value} ${unit}${value === 1 ? '' : 's'}`
}

export function countLines(text: string) {
  return text ? text.replace(/\n$/, '').split('\n').length : 0
}
