// The records of the API and the store that keeps them. A record is a JSON:API resource object.
// The store is pluggable (ADR 0025): the memory store is here; a SQL store can come later.
import type {
  AgentAttributes,
  ApprovalAttributes,
  AttachmentAttributes,
  BudgetAttributes,
  HookAttributes,
  LiveryAttributes,
  McpServerAttributes,
  MessageAttributes,
  ProviderAttributes,
  ResourceObject,
  ResourceType,
  RuleAttributes,
  SessionAttributes,
  SkillAttributes,
  ToolAttributes,
  ToolCallAttributes,
  TurnAttributes,
} from '@foreman-ts/protocol'

/** The attributes of each resource type. */
export interface AttributesOf {
  session: SessionAttributes
  turn: TurnAttributes
  message: MessageAttributes
  'tool-call': ToolCallAttributes
  tool: ToolAttributes
  rule: RuleAttributes
  skill: SkillAttributes
  agent: AgentAttributes
  provider: ProviderAttributes
  'mcp-server': McpServerAttributes
  hook: HookAttributes
  livery: LiveryAttributes
  approval: ApprovalAttributes
  budget: BudgetAttributes
  attachment: AttachmentAttributes
}

/** One stored resource of type `T`. */
export type RecordOf<T extends ResourceType> = ResourceObject<T, AttributesOf[T]>

/** A record of any type. */
export type AnyRecord = { [T in ResourceType]: RecordOf<T> }[ResourceType]

/** The relationships of a record of type `T`. */
export type RelationshipsOf<T extends ResourceType> = NonNullable<RecordOf<T>['relationships']>

/**
 * A filter of a list: the id of the related resource for each to-one relationship. As
 * `{ session: 's1' }` for the turns of one session.
 */
export type RelationshipFilter = Record<string, string>

/** Where the records stay. Each method gives copies, so a caller cannot change the store. */
export interface RecordStore {
  list<T extends ResourceType>(type: T): Promise<RecordOf<T>[]>
  get<T extends ResourceType>(type: T, id: string): Promise<RecordOf<T> | null>
  /** Adds the record, or replaces the record with the same type and id. */
  put<T extends ResourceType>(record: RecordOf<T>): Promise<void>
  /** Removes a record. False when no record has this id. */
  delete(type: ResourceType, id: string): Promise<boolean>
}

type Maps = { [T in ResourceType]: Map<string, RecordOf<T>> }

/** A store in memory, for tests, development and a single process. */
export class MemoryRecordStore implements RecordStore {
  readonly #maps: Maps = {
    session: new Map(),
    turn: new Map(),
    message: new Map(),
    'tool-call': new Map(),
    tool: new Map(),
    rule: new Map(),
    skill: new Map(),
    agent: new Map(),
    provider: new Map(),
    'mcp-server': new Map(),
    hook: new Map(),
    livery: new Map(),
    approval: new Map(),
    budget: new Map(),
    attachment: new Map(),
  }

  async list<T extends ResourceType>(type: T): Promise<RecordOf<T>[]> {
    const map: Maps[T] = this.#maps[type]
    return [...map.values()].map(record => structuredClone(record))
  }

  async get<T extends ResourceType>(type: T, id: string): Promise<RecordOf<T> | null> {
    const map: Maps[T] = this.#maps[type]
    const record = map.get(id)
    return record === undefined ? null : structuredClone(record)
  }

  async put<T extends ResourceType>(record: RecordOf<T>): Promise<void> {
    const map: Maps[T] = this.#maps[record.type]
    map.set(record.id, structuredClone(record))
  }

  async delete(type: ResourceType, id: string): Promise<boolean> {
    return this.#maps[type].delete(id)
  }
}
