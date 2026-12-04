// The bytes of the attachments (ADR 0120). The `attachment` resource is in the registry; its
// content goes to an attachment store. The memory store is here. A host gives a store on a
// disk or on object storage with the same interface.

/** Where the bytes of the attachments stay. */
export interface AttachmentStore {
  get(id: string): Promise<Uint8Array<ArrayBuffer> | null>
  put(id: string, bytes: Uint8Array<ArrayBuffer>): Promise<void>
  /** False when the store does not have the content. */
  delete(id: string): Promise<boolean>
}

/** The bytes in memory, for one process. */
export class MemoryAttachmentStore implements AttachmentStore {
  readonly #files = new Map<string, Uint8Array<ArrayBuffer>>()

  async get(id: string): Promise<Uint8Array<ArrayBuffer> | null> {
    return this.#files.get(id) ?? null
  }

  async put(id: string, bytes: Uint8Array<ArrayBuffer>): Promise<void> {
    this.#files.set(id, bytes)
  }

  async delete(id: string): Promise<boolean> {
    return this.#files.delete(id)
  }
}

/** The default limit of the size of one attachment: 10 MiB. */
export const DEFAULT_MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024
