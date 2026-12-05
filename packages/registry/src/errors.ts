// The error of a resource operation. It has a code of the protocol, so a server can send it as
// a JSON:API error document (`errorDocument` in @foreman-ts/protocol).
import { errorDocument } from '@foreman-ts/protocol'
import type { ErrorCode, ErrorDocument } from '@foreman-ts/protocol'

export class ResourceError extends Error {
  override readonly name = 'ResourceError'

  constructor(
    readonly code: ErrorCode,
    message: string,
    /** The JSON pointer of the wrong field of the request, as `/data/attributes/mode`. */
    readonly pointer?: string,
  ) {
    super(message)
  }

  /** The JSON:API error document of this error. */
  toDocument(): ErrorDocument {
    return errorDocument(
      this.code,
      this.message,
      this.pointer === undefined ? undefined : { pointer: this.pointer },
    )
  }
}
