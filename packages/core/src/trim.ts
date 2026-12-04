// Tool-output trimming (ADR 0009). An output above the limit goes to the model with only its
// start, and a handle. The full output stays in an output store, and the agent reads more of
// it with the `fetch_output` tool.

/** Keeps the full outputs of the tools. The server can keep them in its database. */
export interface OutputStore {
  /** Keeps the output and gives its handle. */
  put(output: string): Promise<string> | string
  /** The output of the handle, or undefined. */
  get(handle: string): Promise<string | undefined> | string | undefined
}

/** An output store in memory. The handles are `out-1`, `out-2` and so on. */
export class MemoryOutputStore implements OutputStore {
  #outputs = new Map<string, string>()

  put(output: string): string {
    const handle = `out-${this.#outputs.size + 1}`
    this.#outputs.set(handle, output)
    return handle
  }

  get(handle: string): string | undefined {
    return this.#outputs.get(handle)
  }
}

export interface TrimOptions {
  /** The number of characters that the model gets of one output. */
  limit: number
  store: OutputStore
}

/** The name of the tool that reads more of a trimmed output. */
export const FETCH_OUTPUT_TOOL = 'fetch_output'

const more = (handle: string, offset: number) =>
  `To read more, call ${FETCH_OUTPUT_TOOL} with ${JSON.stringify({ handle, offset })}.`

export interface Trimmed {
  text: string
  trimmed: boolean
  handle: string | null
}

/** Trims an output above the limit and keeps the full output in the store. */
export async function trimOutput(text: string, options: TrimOptions): Promise<Trimmed> {
  if (text.length <= options.limit) return { text, trimmed: false, handle: null }
  const handle = await options.store.put(text)
  const notice = `[Trimmed: this is ${options.limit} of ${text.length} characters. ${more(handle, options.limit)}]`
  return { text: `${text.slice(0, options.limit)}\n${notice}`, trimmed: true, handle }
}

/** One part of a trimmed output, from `offset`, with a notice when more is left. */
export function outputSlice(
  output: string,
  handle: string,
  offset: number,
  length: number,
): string {
  const start = Math.max(0, Math.min(offset, output.length))
  const end = Math.min(output.length, start + length)
  const part = output.slice(start, end)
  if (end >= output.length) return part
  return `${part}\n[This is ${start} to ${end} of ${output.length} characters. ${more(handle, end)}]`
}
