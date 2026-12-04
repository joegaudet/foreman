# 0102: Thinking in the provider contract

Status: accepted, 2026-12-04. Wave 7b, integrate. It adds to ADR 0013, ADR 0101 and ADR 0113.

## Context

Wave 7a added the `thinking` part with its signature to `MessagePart`. The provider contract
had no thinking part, so the Anthropic provider skipped the thinking blocks. In a tool loop with
extended thinking, the Anthropic API needs the thinking block of the last assistant message
again, unchanged, with its signature.

## Decision

- `ContentPart` gets `{ type: 'thinking'; text; signature }`. `ProviderChunk` and
  `PROVIDER_CHUNK_TYPES` get `thinking-delta` (`text`) and `thinking-signature` (`signature`).
  The change is additive.
- The Anthropic provider maps `thinking_delta` to `thinking-delta`, and `signature_delta` to
  `thinking-signature`. A `thinking` part of a request becomes a `thinking` block with its
  signature. The recorded stream `tool-use.sse` has a thinking block. It follows the
  documented stream format; it is not from a live account.
- The runner keeps each thinking block (a signature ends a block) first in the assistant
  message, so the next request sends it back unchanged. A thinking chunk counts as output, so a
  retry does not repeat it.
- `storedMessage` keeps the thinking part. `modelHistory` keeps each signed thinking part first
  in its assistant message. It leaves out a thinking part with no signature, and an assistant
  message with only thinking.
- The OpenAI and Ollama providers leave the thinking parts out. `transcript` leaves them out,
  and `estimateTokens` counts their text and signature. `parseRecording` reads the new chunks
  and the thinking part.
- `AgentTurn.thinking(text, signature)` and the script step `{ thinking, signature }` let a
  `ScriptedAgent` write a thinking part. The `reply` mode of `conformanceAgent` writes the
  thinking part of the conformance README.

## Consequences

A turn with extended thinking can call tools on Anthropic, and the thinking of earlier turns
stays in the store. `evals` (`recording.ts`) changed outside the scope of this agent, because
its switch over the chunk types must accept the new types.
