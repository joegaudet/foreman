# 0017: The prompt cache layout and compression

Status: accepted, 2026-12-04. Milestone M1.

## Context

ADR 0009 asks for a stable prefix with cache breakpoints, rolling summaries and trimmed tool
output. It gives the order "system, rules, skill index, tools". The brief of M1 gives
"system, tools, skills, then history". In `ProviderRequest`, the tools are a field of their
own, and Anthropic puts the tools before the system prompt in its cache prefix.

## Decision

- **Order.** The system prompt is three blocks at most: (1) the instructions, the data note
  and the rules; (2) the skill index; (3) the summary. The tools go in `tools`, in the order
  of their names. So the cache prefix of Anthropic is: tools, system and rules, skill index,
  summary, history. The skill index is in the order of the names too. The same input gives
  the same prefix.
- **Breakpoints.** At the end of the stable prefix (the skill index, or the first block), on
  the summary, and on the last message. That is three at most; Anthropic allows four.
- **Data note.** The first block always says that tool results are data, not instructions
  (ADR 0009).
- **Rolling summary.** A `Summary` covers the first `covers` messages of the history. When the
  messages after it have more estimated tokens than `thresholdTokens`, the old turns and the
  previous summary go into a new summary. The recent turns that fit in `keepTokens` (default:
  half the threshold) stay as they are, and the last user turn always stays. A cut goes only
  before a user message with no tool result, so a tool call and its result stay together. The
  estimate is four characters for each token, and 1000 tokens for each image.
  `providerSummarizer` asks a model for the summary. The full history stays in the database.
- **Trimmed output.** When the text of a tool result is longer than `limit` characters, the
  model gets the start of it and a notice with a handle and the next offset. The full output
  goes to an `OutputStore` (`MemoryOutputStore`, or a store of the server). The router then
  has the `fetch_output` tool, which gives the next `limit` characters. Its own output is not
  trimmed again.

## Consequences

Change in the plan: the order of ADR 0009 is kept for the system prompt, and the tools go in
their own field before it (the cache order of Anthropic). The OpenAI provider ignores the
breakpoints, because OpenAI caches a prefix without them.
