export const displayText = (source: string) => source.replace(/\r\n?/gu, '\n')

function sourceOffset(source: string, displayOffset: number) {
  let index = 0
  for (let column = 0; column < displayOffset && index < source.length; column++, index++) {
    if (source[index] === '\r' && source[index + 1] === '\n') index++
  }
  return index
}

export function replaceText(source: string, start: number, end: number, replacement: string) {
  return source.slice(0, sourceOffset(source, start)) + replacement + source.slice(sourceOffset(source, end))
}

export function editDisplayedText(source: string, edited: string) {
  if (!source.includes('\r')) return edited
  const display = displayText(source)
  let start = 0, end = display.length, newEnd = edited.length
  while (start < end && start < newEnd && display[start] === edited[start]) start++
  while (start < end && start < newEnd && display[end - 1] === edited[newEnd - 1]) { end--; newEnd-- }
  return replaceText(source, start, end, edited.slice(start, newEnd))
}
