// @foreman-ts/agent-sdk: Foreman agents on agent SDKs. Each SDK has its own subpath, so an app
// loads only the SDK that it uses (the SDKs are optional peer dependencies):
//
// - `@foreman-ts/agent-sdk/claude`: the Claude Agent SDK.
// - `@foreman-ts/agent-sdk/ai`: Vercel AI SDK agents.
// - `@foreman-ts/agent-sdk/langgraph`: LangGraph, through the LangGraph SDK.
// - `@foreman-ts/agent-sdk/openai-agents`: the OpenAI Agents SDK.
export { lastUserText, promptOf } from './shared'
