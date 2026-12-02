// Number fields are text inputs: type="number" makes the browser draw increment arrows.
export const WHOLE_INPUT = { inputMode: 'numeric', pattern: '[0-9]*' } as const
export const DECIMAL_INPUT = { inputMode: 'decimal', pattern: '[0-9]*[.]?[0-9]*' } as const

export const isWhole = (text: string) => /^\d*$/.test(text)
export const isDecimal = (text: string) => /^\d*\.?\d*$/.test(text)
