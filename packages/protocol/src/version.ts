// Version negotiation. A client sends the versions it supports in the `Foreman-Version`
// header (and in the Dovetail join). The server answers with the highest version that both
// sides support, or with the `unsupported-version` error.

/** The version of the protocol that this package describes. */
export const PROTOCOL_VERSION = 1

/** The versions that this package can read. */
export const SUPPORTED_VERSIONS: readonly number[] = Object.freeze([PROTOCOL_VERSION])

/** The media type of each request and answer body: JSON:API. */
export const MEDIA_TYPE = 'application/vnd.api+json'

/** The header that holds the versions of the client, as `2, 1`. */
export const VERSION_HEADER = 'Foreman-Version'

/** The highest version in both lists, or null when the lists have no version in common. */
export function negotiateVersion(
  client: readonly number[],
  server: readonly number[] = SUPPORTED_VERSIONS,
): number | null {
  const common = client.filter(version => server.includes(version))
  return common.length === 0 ? null : Math.max(...common)
}

/**
 * The versions of a `Foreman-Version` header. With no header, the current version. Null when
 * the header is not a list of whole numbers, 1 or more.
 */
export function parseVersionHeader(header: string | null | undefined): number[] | null {
  if (header === undefined || header === null) return [PROTOCOL_VERSION]
  const parts = header.split(',').map(part => part.trim())
  if (parts.some(part => !/^[1-9]\d{0,5}$/.test(part))) return null
  return parts.map(Number)
}
