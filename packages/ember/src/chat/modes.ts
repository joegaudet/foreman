// The turn modes (decision 7). The session machine holds the mode. This file says which agents
// answer a message in each mode.
import type { TurnMode } from '@foreman-ts/protocol'

/** The label of each mode, for the agent picker. */
export const MODE_LABELS: Readonly<Record<TurnMode, string>> = {
  strict: 'One agent',
  'round-robin': 'Round robin',
  moderator: 'Moderator',
  handoff: 'Handoff',
}

/**
 * The agents that answer a message, in order, from the selected agents.
 *
 * - `strict`: only the first agent.
 * - `round-robin`: each agent, in order. The session machine gives the turn to the next agent
 *   with `agentDone`.
 * - `moderator`: the first agent is the moderator. It answers, and the server can give the turn
 *   to another agent with `handOff`.
 * - `handoff`: the first agent answers, and it can give the turn to another agent.
 */
export function agentsFor(mode: TurnMode, selected: readonly string[]): string[] {
  if (mode === 'round-robin') return [...selected]
  return selected.slice(0, 1)
}
