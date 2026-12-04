// Reads the lines of a stream one at a time, on request. `chat` asks for a line at the prompt,
// and also in the middle of a turn when an approval waits.
import { createInterface } from 'node:readline'

export interface LineReader {
  /** The next line, or null at the end of the input. */
  next(): Promise<string | null>
  close(): void
}

export function lineReader(input: NodeJS.ReadableStream): LineReader {
  const lines: string[] = []
  const waiting: ((line: string | null) => void)[] = []
  let ended = false
  const readline = createInterface({ input, terminal: false, crlfDelay: Infinity })
  readline.on('line', line => {
    const take = waiting.shift()
    if (take === undefined) lines.push(line)
    else take(line)
  })
  readline.on('close', () => {
    ended = true
    for (const take of waiting.splice(0)) take(null)
  })
  return {
    next() {
      const line = lines.shift()
      if (line !== undefined) return Promise.resolve(line)
      if (ended) return Promise.resolve(null)
      return new Promise(resolve => waiting.push(resolve))
    },
    close() {
      readline.close()
    },
  }
}
