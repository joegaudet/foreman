// The snapshots of the machines (ADR 0124). The runtime keeps the snapshot of each machine
// after each event, so a new process restores the machines with `restoreMachine` after a
// restart. The memory store is here. A host gives a durable store with the same interface.
import type { MachineSnapshot } from '@switchyard-ts/core'

/** Where the snapshots of the machines stay. The key is `<machine>:<id>`. */
export interface SnapshotStore {
  get(key: string): Promise<MachineSnapshot | null>
  put(key: string, snapshot: MachineSnapshot): Promise<void>
  delete(key: string): Promise<void>
}

/** The snapshots in memory, for one process, or for tests of a restart. */
export class MemorySnapshotStore implements SnapshotStore {
  readonly #snapshots = new Map<string, string>()

  async get(key: string): Promise<MachineSnapshot | null> {
    const text = this.#snapshots.get(key)
    if (text === undefined) return null
    const snapshot: MachineSnapshot = JSON.parse(text)
    return snapshot
  }

  /** It keeps the JSON text, as a durable store does. */
  async put(key: string, snapshot: MachineSnapshot): Promise<void> {
    this.#snapshots.set(key, JSON.stringify(snapshot))
  }

  async delete(key: string): Promise<void> {
    this.#snapshots.delete(key)
  }
}
