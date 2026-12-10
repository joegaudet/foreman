// A fake CLI agent with plain stdio, for the tests. It reads the prompt from stdin (or from the
// argument after `--prompt`) and writes the answer to stdout. The first argument is the
// scenario of the agent contract suite.
const scenario = process.argv[2] ?? 'text'
const flag = process.argv.indexOf('--prompt')

async function readPrompt(): Promise<string> {
  if (flag !== -1) return process.argv[flag + 1] ?? ''
  const chunks: Buffer[] = []
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk))
  return Buffer.concat(chunks).toString('utf8')
}

const pause = () => new Promise(resolve => setTimeout(resolve, 5))

const prompt = await readPrompt()
switch (scenario) {
  case 'text':
    for (const piece of ['Hello ', 'from ', 'the agent.\n']) {
      process.stdout.write(piece)
      await pause()
    }
    break
  case 'history':
    process.stdout.write(
      prompt.includes('My name is Ada.') && prompt.includes('What is my name?')
        ? 'Your name is Ada.\n'
        : 'I do not know.\n',
    )
    break
  case 'error':
    process.stdout.write('Part of ')
    process.stderr.write('The remote agent failed.\n')
    process.exitCode = 2
    break
  case 'cancel':
    process.stdout.write('Wait')
    setInterval(() => {}, 1000)
    break
}
