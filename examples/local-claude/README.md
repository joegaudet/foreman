# Demo: Foreman on the local Claude Code

A Foreman dev server whose agent is the Claude Code of your computer. Claude Code uses its own
login. With a Claude Pro or Max login, the turns use the usage of that plan, and not API
credits. The guide page is
[Local Claude Code](../../docs-app/app/templates/agents/local-claude-code.md).

Use this for your own work on your own computer. A Foreman server for other users needs an API
key.

## Before you start

1. Use Node 24. It runs the `.ts` files with no build step.
2. Install Claude Code, start it with `claude`, type `/login`, and select the Claude account.
3. In the root of the repo, run `pnpm install` and `pnpm build`.

`foreman.server.ts` removes `ANTHROPIC_API_KEY` from the environment of Claude Code. So the
key in your shell does not change the login.

## Run it

In this folder:

```bash
pnpm server
```

In a second terminal, in this folder:

```bash
FOREMAN_TOKEN=dev pnpm chat
```

Or send one message:

```bash
FOREMAN_TOKEN=dev pnpm chat --message "What is the name of the package in package.json here?"
```

Claude Code works in this folder. It can read files with no question (`Read`, `Glob` and
`Grep`). Other tools follow its own permission rules.

## The files

| File                | What it does                                                         |
| ------------------- | -------------------------------------------------------------------- |
| `foreman.server.ts` | Gives a `ClaudeAgent` for each agent resource of the kind `sdk`.     |
| `foreman.config.ts` | The agent `Claude`: kind `sdk`, model `sonnet`, no provider.         |
| `package.json`      | `pnpm server` starts `foreman dev`, and `pnpm chat` starts the chat. |
