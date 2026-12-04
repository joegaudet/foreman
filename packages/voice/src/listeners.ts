// A small set of listeners, for the adapters.
export class Listeners<T> {
  #set = new Set<(value: T) => void>()

  add(listener: (value: T) => void): () => void {
    this.#set.add(listener)
    return () => this.#set.delete(listener)
  }

  emit(value: T): void {
    for (const listener of [...this.#set]) listener(value)
  }

  clear(): void {
    this.#set.clear()
  }
}
