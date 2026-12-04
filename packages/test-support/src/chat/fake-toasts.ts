// A fake toast sink for tests. It has the shape of `ToastSink` of @dovetail-ts/notifications
// (and of the Joinery `toastsFor(owner)`): `message`, `success`, `warning` and `error`.

/** One toast that the fake got. */
export interface FakeToast {
  kind: 'message' | 'success' | 'warning' | 'error'
  title: string
}

export class FakeToasts {
  #shown: FakeToast[] = []

  /** The toasts, the oldest first. */
  get shown(): readonly FakeToast[] {
    return [...this.#shown]
  }

  #show(kind: FakeToast['kind'], title: string): number {
    this.#shown.push({ kind, title })
    return this.#shown.length
  }

  message = (title: string): number => this.#show('message', title)
  success = (title: string): number => this.#show('success', title)
  warning = (title: string): number => this.#show('warning', title)
  error = (title: string): number => this.#show('error', title)
}
