// The host auth hooks (ADR 0009, docs/protocol.md section 4). `authenticate` gives the
// principal of a token. `authorize(principal, action, resource)` decides each request and each
// Dovetail join and write. The optional Benchdog adapter implements `authorize`.
import type { ResourceType } from '@foreman-ts/protocol'

/** The user or the service that makes a request. */
export interface Principal {
  id: string
  /** The id of the API key of the token, when the token is an API key. It has its own bucket. */
  apiKey?: string
  /** More data of the host, as roles. Foreman does not read it. */
  data?: Record<string, unknown>
}

/** What a principal does to a resource. */
export const ACTIONS = ['list', 'read', 'create', 'update', 'delete', 'join', 'send'] as const
export type Action = (typeof ACTIONS)[number]

/** The resource of an action: a type, and the id for one resource. */
export interface ActionResource {
  type: ResourceType
  id?: string
}

/** Gives the principal of a bearer token, or null to refuse the token. */
export type Authenticate = (token: string) => Principal | null | Promise<Principal | null>

/** True to allow the action. False gives 403 (`forbidden`). */
export type Authorize = (
  principal: Principal,
  action: Action,
  resource: ActionResource,
) => boolean | Promise<boolean>

/** The token of an `Authorization: Bearer <token>` header, or null. */
export function bearerToken(header: string | null | undefined): string | null {
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header ?? '')
  return match?.[1] ?? null
}
