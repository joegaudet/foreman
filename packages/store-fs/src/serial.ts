/** Runs the actions one after the other, in the order of the calls. */
export function serial(): <T>(action: () => Promise<T>) => Promise<T> {
  let tail: Promise<unknown> = Promise.resolve()
  return action => {
    const run = tail.then(action, action)
    tail = run.catch(() => undefined)
    return run
  }
}
