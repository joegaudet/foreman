import { MEDIA_TYPE, VERSION_HEADER } from '@foreman-ts/protocol'
import type { SkillAttributes } from '@foreman-ts/protocol'

interface Row {
  id: string
  attributes: SkillAttributes
  updatedAt: string
}

/**
 * A small JSON:API registry of skills in memory, behind a `fetch` function. It checks the
 * media type and the version header, sets `version`, and gives pages of `pageSize` skills.
 */
export function fakeRegistry(options: { pageSize?: number; updatedAtMeta?: boolean } = {}) {
  const rows = new Map<string, Row>()
  const requests: string[] = []
  let next = 1
  const pageSize = options.pageSize ?? 100
  const json = (status: number, body?: unknown) =>
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { 'content-type': MEDIA_TYPE },
    })
  const resource = (row: Row) => ({
    type: 'skill',
    id: row.id,
    attributes: row.attributes,
    relationships: { livery: { data: null } },
    ...(options.updatedAtMeta === false ? {} : { meta: { updatedAt: row.updatedAt } }),
  })
  const error = (status: number, title: string) =>
    json(status, { errors: [{ status: String(status), code: 'invalid', title }] })

  const fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input))
    const method = init?.method ?? 'GET'
    const headers = new Headers(init?.headers)
    requests.push(`${method} ${url.pathname}${url.search}`)
    if (headers.get('accept') !== MEDIA_TYPE) return error(406, 'Accept')
    if (headers.get(VERSION_HEADER) !== '1') return error(400, 'Version')
    if (headers.get('authorization') === 'Bearer bad') return error(401, 'Not signed in')
    const match = /^\/api\/foreman\/skills(?:\/([^/]+))?$/.exec(url.pathname)
    if (!match) return error(404, 'No route')
    const id = match[1]
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    if (body !== undefined && headers.get('content-type') !== MEDIA_TYPE) return error(415, 'Type')
    if (!id && method === 'GET') {
      const all = [...rows.values()]
      const offset = Number(url.searchParams.get('page[offset]') ?? 0)
      const page = all.slice(offset, offset + pageSize)
      const more = offset + pageSize < all.length
      return json(200, {
        data: page.map(resource),
        links: more
          ? { next: `${url.origin}${url.pathname}?page[offset]=${offset + pageSize}` }
          : {},
      })
    }
    if (!id && method === 'POST') {
      const sent = body.data.attributes as Record<string, unknown>
      if (sent['version'] !== undefined) return error(422, 'version is read-only')
      const attributes = sent as unknown as Omit<SkillAttributes, 'version' | 'enabled'> & {
        enabled?: boolean
      }
      if ([...rows.values()].some(row => row.attributes.name === attributes.name)) {
        return error(409, 'The name exists')
      }
      const row: Row = {
        id: `s${next++}`,
        attributes: { enabled: true, ...attributes, version: 1 },
        updatedAt: new Date().toISOString(),
      }
      rows.set(row.id, row)
      return json(201, { data: resource(row) })
    }
    const row = id ? rows.get(id) : undefined
    if (!row) return error(404, 'No skill')
    if (method === 'GET') return json(200, { data: resource(row) })
    if (method === 'PATCH') {
      const attributes = body.data.attributes as Partial<SkillAttributes>
      row.attributes = { ...row.attributes, ...attributes, version: row.attributes.version + 1 }
      row.updatedAt = new Date().toISOString()
      return json(200, { data: resource(row) })
    }
    if (method === 'DELETE') {
      rows.delete(row.id)
      return json(204)
    }
    return error(405, 'Method')
  }
  return { fetch, rows, requests }
}
