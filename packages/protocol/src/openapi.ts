// The OpenAPI document of the HTTP API. It comes from the resource definitions (resources.ts),
// so the document and the types cannot differ. `json/openapi.json` is a copy for Ruby, Python
// and other tools; a unit test checks that the copy is current.
import { ERROR_CODES } from './errors'
import {
  API_BASE,
  OPTIONAL_ATTRIBUTES,
  RESOURCES,
  RESOURCE_TYPES,
  SHARED_SCHEMAS,
  resourcePath,
} from './resources'
import type { JsonSchema, RelationshipDefinition, ResourceType } from './resources'
import { MEDIA_TYPE, PROTOCOL_VERSION, VERSION_HEADER } from './version'

export interface OpenApiDocument {
  openapi: '3.1.0'
  info: { title: string; version: string; description: string }
  paths: Record<string, Record<string, JsonSchema>>
  components: {
    schemas: Record<string, JsonSchema>
    securitySchemes: Record<string, JsonSchema>
    parameters: Record<string, JsonSchema>
  }
  security: Record<string, string[]>[]
}

const ref = (name: string): JsonSchema => ({ $ref: `#/components/schemas/${name}` })

/** `tool-call` becomes `ToolCall`. */
const pascal = (type: string) =>
  type
    .split('-')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join('')

const body = (schema: JsonSchema) => ({ content: { [MEDIA_TYPE]: { schema } } })

const identifier = (type: string): JsonSchema => ({
  type: 'object',
  required: ['type', 'id'],
  properties: { type: { const: type }, id: { type: 'string' } },
})

function relationshipSchema(definition: RelationshipDefinition): JsonSchema {
  const data = definition.many
    ? { type: 'array', items: identifier(definition.type) }
    : definition.nullable
      ? { oneOf: [identifier(definition.type), { type: 'null' }] }
      : identifier(definition.type)
  // `links.related` is the path of the related resources (ADR 0106). WarpDrive needs it.
  const links = { type: 'object', properties: { related: { type: 'string' } } }
  const schema: JsonSchema = { type: 'object', required: ['data'], properties: { data, links } }
  return definition.readOnly ? { ...schema, readOnly: true } : schema
}

function resourceSchemas(type: ResourceType): Record<string, JsonSchema> {
  const name = pascal(type)
  const definition = RESOURCES[type]
  const attributes: Record<string, JsonSchema> = definition.attributes
  const relationships: Record<string, RelationshipDefinition> = definition.relationships
  const writable = Object.keys(attributes).filter(key => attributes[key]?.['readOnly'] !== true)
  const optional: readonly string[] =
    (OPTIONAL_ATTRIBUTES as Partial<Record<ResourceType, readonly string[]>>)[type] ?? []
  return {
    [`${name}Attributes`]: {
      type: 'object',
      required: Object.keys(attributes).filter(key => !optional.includes(key)),
      properties: attributes,
    },
    [`${name}Relationships`]: {
      type: 'object',
      properties: Object.fromEntries(
        Object.entries(relationships).map(([key, value]) => [key, relationshipSchema(value)]),
      ),
    },
    [`${name}Resource`]: {
      type: 'object',
      required: ['type', 'id', 'attributes'],
      properties: {
        type: { const: type },
        id: { type: 'string' },
        attributes: ref(`${name}Attributes`),
        relationships: ref(`${name}Relationships`),
        links: { type: 'object', properties: { self: { type: 'string' } } },
      },
    },
    [`${name}Write`]: {
      description: `The body of a create or an update. The server sets the read-only fields.`,
      type: 'object',
      required: ['data'],
      properties: {
        data: {
          type: 'object',
          required: ['type'],
          properties: {
            type: { const: type },
            id: { type: 'string' },
            attributes: {
              type: 'object',
              additionalProperties: false,
              properties: Object.fromEntries(writable.map(key => [key, attributes[key]])),
            },
            relationships: ref(`${name}Relationships`),
          },
        },
      },
    },
  }
}

const ERROR_ANSWERS = {
  '400': 'The request is not valid, or no version is common to both sides.',
  '401': 'The request has no valid token.',
  '403': 'The `authorize` hook refused the request.',
  '429': 'Too many requests, or the budget is spent. Wait the seconds of `Retry-After`.',
}

function errorAnswers(extra: Record<string, string>) {
  const answers: Record<string, JsonSchema> = {}
  for (const [status, description] of Object.entries({ ...ERROR_ANSWERS, ...extra })) {
    answers[status] = { description, ...body(ref('ErrorDocument')) }
    if (status === '429')
      answers[status] = {
        ...answers[status],
        headers: {
          'Retry-After': {
            description: 'The number of seconds to wait before the next request.',
            schema: { type: 'integer', minimum: 0 },
          },
        },
      }
  }
  return answers
}

function resourcePaths(type: ResourceType): Record<string, Record<string, JsonSchema>> {
  const name = pascal(type)
  const one = { type: 'object', required: ['data'], properties: { data: ref(`${name}Resource`) } }
  const list = {
    type: 'object',
    required: ['data'],
    properties: { data: { type: 'array', items: ref(`${name}Resource`) } },
  }
  const id = { $ref: '#/components/parameters/id' }
  const tag = [type]
  const relationships: Record<string, RelationshipDefinition> = RESOURCES[type].relationships
  const related = Object.entries(relationships).map(([key, value]) => {
    const resource = ref(`${pascal(value.type)}Resource`)
    const data = value.many
      ? { type: 'array', items: resource }
      : { oneOf: [resource, { type: 'null' }] }
    const answer = { type: 'object', required: ['data'], properties: { data } }
    return [
      `${resourcePath(type)}/{id}/${key}`,
      {
        get: {
          operationId: `get${name}${key.charAt(0).toUpperCase()}${key.slice(1)}`,
          tags: tag,
          parameters: [id],
          responses: {
            '200': { description: `The ${key} of the ${type}.`, ...body(answer) },
            ...errorAnswers({ '404': `No ${type} has this id.` }),
          },
        },
      },
    ] as const
  })
  return {
    ...Object.fromEntries(related),
    [resourcePath(type)]: {
      get: {
        operationId: `list${name}`,
        tags: tag,
        responses: {
          '200': { description: `The ${type} resources.`, ...body(list) },
          ...errorAnswers({}),
        },
      },
      post: {
        operationId: `create${name}`,
        tags: tag,
        requestBody: { required: true, ...body(ref(`${name}Write`)) },
        responses: {
          '201': { description: `The new ${type}.`, ...body(one) },
          ...errorAnswers({
            '409':
              type === 'turn'
                ? 'A turn with this id exists, or the session is busy (`session-busy`).'
                : 'A resource with this id or name exists.',
            '415': `The body is not ${MEDIA_TYPE}.`,
            '422': 'An attribute is not valid.',
          }),
        },
      },
    },
    [`${resourcePath(type)}/{id}`]: {
      get: {
        operationId: `get${name}`,
        tags: tag,
        parameters: [id],
        responses: {
          '200': { description: `The ${type}.`, ...body(one) },
          ...errorAnswers({ '404': `No ${type} has this id.` }),
        },
      },
      patch: {
        operationId: `update${name}`,
        tags: tag,
        parameters: [id],
        requestBody: { required: true, ...body(ref(`${name}Write`)) },
        responses: {
          '200': { description: `The changed ${type}.`, ...body(one) },
          ...errorAnswers({
            '404': `No ${type} has this id.`,
            '415': `The body is not ${MEDIA_TYPE}.`,
            '422': 'An attribute is not valid.',
          }),
        },
      },
      delete: {
        operationId: `delete${name}`,
        tags: tag,
        parameters: [id],
        responses: {
          '204': { description: `The ${type} is deleted.` },
          ...errorAnswers({ '404': `No ${type} has this id.` }),
        },
      },
    },
  }
}

const one = (type: ResourceType) => ({
  type: 'object',
  required: ['data'],
  properties: { data: ref(`${pascal(type)}Resource`) },
})

const BYTES = { '*/*': { schema: { type: 'string', format: 'binary' } } }

/** The routes that are not the routes of a resource: stop, whoami and uploads (ADR 0101). */
function actionPaths(): OpenApiDocument['paths'] {
  const id = { $ref: '#/components/parameters/id' }
  return {
    [`${resourcePath('turn')}/{id}/stop`]: {
      post: {
        operationId: 'stopTurn',
        tags: ['turn'],
        description:
          'Stops a turn. The turn goes to `cancelled`, and each tool call of the turn that runs goes to `cancelled`. A turn that has ended does not change.',
        parameters: [id],
        responses: {
          '200': { description: 'The turn.', ...body(one('turn')) },
          ...errorAnswers({ '404': 'No turn has this id.' }),
        },
      },
    },
    [`${API_BASE}/whoami`]: {
      get: {
        operationId: 'getWhoami',
        tags: ['auth'],
        responses: {
          '200': { description: 'The principal of the token.', ...body(ref('PrincipalDocument')) },
          ...errorAnswers({}),
        },
      },
    },
    [`${resourcePath('attachment')}/{id}/content`]: {
      get: {
        operationId: 'getAttachmentContent',
        tags: ['attachment'],
        parameters: [id],
        responses: {
          '200': { description: 'The bytes of the file, with its media type.', content: BYTES },
          ...errorAnswers({ '404': 'No attachment has this id, or it has no content.' }),
        },
      },
      post: {
        operationId: 'uploadAttachment',
        tags: ['attachment'],
        description:
          'Uploads the bytes of the file. The body is the file, with any media type. The server sets `size` and `url`.',
        parameters: [id],
        requestBody: { required: true, content: BYTES },
        responses: {
          '200': {
            description: 'The attachment with its size and URL.',
            ...body(one('attachment')),
          },
          ...errorAnswers({
            '404': 'No attachment has this id.',
            '409': 'The attachment has content.',
            '422': 'The file is larger than the limit of the server.',
          }),
        },
      },
    },
  }
}

/** The OpenAPI 3.1 document of the Foreman HTTP API. */
export function openapiDocument(): OpenApiDocument {
  const schemas: Record<string, JsonSchema> = {
    ...SHARED_SCHEMAS,
    ErrorDocument: {
      type: 'object',
      required: ['errors'],
      properties: { errors: { type: 'array', minItems: 1, items: ref('ErrorObject') } },
    },
    ErrorObject: {
      type: 'object',
      required: ['status', 'code', 'title'],
      properties: {
        status: { type: 'string' },
        code: { type: 'string', enum: Object.keys(ERROR_CODES) },
        title: { type: 'string' },
        detail: { type: 'string' },
        source: {
          type: 'object',
          properties: {
            pointer: { type: 'string' },
            parameter: { type: 'string' },
            header: { type: 'string' },
          },
        },
      },
    },
    Version: {
      type: 'object',
      required: ['versions'],
      properties: { versions: { type: 'array', items: { type: 'integer', minimum: 1 } } },
    },
    PrincipalDocument: {
      description: 'The principal of the token of the request.',
      type: 'object',
      required: ['data'],
      properties: {
        data: {
          type: 'object',
          required: ['type', 'id'],
          properties: { type: { const: 'principal' }, id: { type: 'string' } },
        },
      },
    },
  }
  const paths: OpenApiDocument['paths'] = {
    [`${API_BASE}/version`]: {
      get: {
        operationId: 'getVersion',
        tags: ['version'],
        security: [],
        responses: {
          '200': {
            description: 'The protocol versions of the server.',
            content: { 'application/json': { schema: ref('Version') } },
          },
          ...errorAnswers({}),
        },
      },
    },
  }
  for (const type of RESOURCE_TYPES) {
    Object.assign(schemas, resourceSchemas(type))
    Object.assign(paths, resourcePaths(type))
  }
  Object.assign(paths, actionPaths())
  return {
    openapi: '3.1.0',
    info: {
      title: 'Foreman',
      version: String(PROTOCOL_VERSION),
      description: `The Foreman HTTP API. Each body is ${MEDIA_TYPE}. A client sends its versions in the ${VERSION_HEADER} header. See docs/protocol.md.`,
    },
    paths,
    components: {
      schemas,
      securitySchemes: { bearer: { type: 'http', scheme: 'bearer' } },
      parameters: { id: { name: 'id', in: 'path', required: true, schema: { type: 'string' } } },
    },
    security: [{ bearer: [] }],
  }
}
