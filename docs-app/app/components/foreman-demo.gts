// The live demo of the site (decision 28, ADR 0075). The chat runs in the page on a
// `LocalConnection`. By default, `ReplayProvider` plays recorded answers, so the demo needs no
// network and no key. The visitor can select a live source and give a key, or sign in with
// OpenRouter. The key stays in the memory of the page. The voice button uses the speech
// recognition of the browser, and the livery menu applies each example livery. The scene menu
// shows multi-agent turns, history operations, a gen-UI part and an approval with a form step
// (ADR 0180). The scenes run on `LocalConnection` too, except the gen-UI scene, which plays a
// recorded session (ADR 0184).
// The demo uses the Joinery components, so it loads their tokens and style sheet.
import '@ember-joinery/ember/tokens.css'
import '@ember-joinery/ember/joinery.css'
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import type Owner from '@ember/owner'
import { Button, Input, NativeSelect, Toaster } from '@ember-joinery/ember'
import {
  Chat,
  ChatSession,
  Launcher,
  Livery,
  LocalConnection,
  VoiceButton,
} from '@foreman-ts/ember'
import type { ChatAgent } from '@foreman-ts/ember'
import { LoopAgent } from '@foreman-ts/core'
import type { Agent, Tool } from '@foreman-ts/core'
import { ReplayProvider } from '@foreman-ts/evals'
import { defaultLivery, exampleLiveries, resolvePersona } from '@foreman-ts/livery'
import type { Livery as LiveryFile } from '@foreman-ts/livery'
import { VoiceSession, webSpeechRecognition, webSpeechSynthesis } from '@foreman-ts/voice'
import type { SpeechToText, TextToSpeech } from '@foreman-ts/voice'
import {
  LIVE_SOURCES,
  defaultModel,
  liveProvider,
  newCodeVerifier,
  openRouterKey,
  openRouterSignInUrl,
  sourceName,
} from '../demo/live.ts'
import type { DemoSource } from '../demo/live.ts'
import {
  DEMO_MODEL,
  DEMO_PROMPTS,
  WEATHER_TOOL,
  demoWeather,
  recordingFor,
} from '../demo/recordings.ts'
import { RecordedConnection } from '../demo/recorded-connection.ts'
import { SCENE_SESSION, recordedScenes } from '../demo/scenes.ts'
import type { Scene, SceneId } from '../demo/scenes.ts'

/** The id of the agent of the demo. The persona of the livery gives its name. */
const AGENT = 'demo-agent'
/** The pace of the replay: a wait before each recorded chunk. */
const PACE_MS = 120
/** Where the page keeps the PKCE verifier while the visitor signs in. Never the key. */
const VERIFIER_KEY = 'foreman-demo-openrouter-verifier'

const LIVERIES: readonly LiveryFile[] = [defaultLivery, ...Object.values(exampleLiveries)]

const INSTRUCTIONS =
  'You are the agent of the Foreman demo. Answer in short sentences. Use the weather tool for weather.'

const WEATHER: Tool = {
  ...WEATHER_TOOL,
  approval: 'auto',
  run: args => demoWeather(String(args['city'] ?? '')),
}

export interface ForemanDemoSignature {
  Args: {
    /** The wait before each recorded chunk, in ms. Tests give 0. Default 120. */
    paceMs?: number
    /** The speech to text. Default: the speech recognition of the browser, when it has one. */
    speech?: SpeechToText
  }
  Element: HTMLDivElement
}

/** The speech recognition of the browser, or null when the browser has none. */
function browserSpeech(): SpeechToText | null {
  if (typeof window === 'undefined') return null
  return 'SpeechRecognition' in window || 'webkitSpeechRecognition' in window
    ? webSpeechRecognition()
    : null
}

/** The speech synthesis of the browser, or undefined when the browser has none. */
function browserVoice(): TextToSpeech | undefined {
  return typeof speechSynthesis === 'undefined' ? undefined : webSpeechSynthesis()
}

/** Reads a value of the session storage. It gives null when the storage is off. */
function stored(key: string): string | null {
  try {
    return sessionStorage.getItem(key)
  } catch {
    return null
  }
}

/** A recorded scene with its session. */
interface SceneSession {
  scene: Scene
  session: ChatSession
}

export default class ForemanDemo extends Component<ForemanDemoSignature> {
  @tracked liveryName = defaultLivery.name
  @tracked sceneId: SceneId = 'chat'
  @tracked source: DemoSource = 'replay'
  /** The key of the visitor. It stays in this object, and goes only to the provider. */
  @tracked apiKey = ''
  @tracked model = ''
  @tracked signInError: string | null = null

  readonly connection: LocalConnection
  readonly session: ChatSession
  readonly voice: VoiceSession | null
  readonly scenes: readonly Scene[]
  /** The sessions of the recorded scenes. A scene starts when the visitor selects it. */
  readonly #sceneSessions = new Map<SceneId, SceneSession>()

  constructor(owner: Owner, args: ForemanDemoSignature['Args']) {
    super(owner, args)
    this.scenes = recordedScenes(args.paceMs ?? PACE_MS)
    this.connection = new LocalConnection({
      session: 'demo',
      agent: AGENT,
      user: 'visitor',
      agentFor: text => this.agentFor(text),
    })
    this.session = ChatSession.for(this, {
      id: 'demo',
      user: { id: 'visitor', name: 'Visitor' },
      connection: this.connection,
      agents: [this.agentOf(defaultLivery)],
    })
    const speech = args.speech ?? browserSpeech()
    this.voice =
      speech === null
        ? null
        : new VoiceSession({
            stt: speech,
            // Tests give their own speech to text, and the page does not speak in a test.
            ...(args.speech === undefined && { tts: browserVoice() }),
            onTranscript: text => this.askAndWait(text),
          })
    void this.finishSignIn()
  }

  /** The scene and the session of a recorded scene, or null in the chat scene. */
  @tracked recorded: SceneSession | null = null

  /** The session of a recorded scene. It starts the first time the visitor selects it. */
  sceneSession(scene: Scene): SceneSession {
    let entry = this.#sceneSessions.get(scene.id)
    if (entry === undefined) {
      const connection =
        scene.recording === undefined
          ? new LocalConnection({
              session: SCENE_SESSION,
              agent: scene.agents[0]?.id ?? AGENT,
              user: 'visitor',
              agentFor: scene.agentFor,
            })
          : new RecordedConnection({
              session: SCENE_SESSION,
              recording: scene.recording,
              paceMs: this.args.paceMs ?? PACE_MS,
            })
      const session = ChatSession.for(this, {
        id: SCENE_SESSION,
        user: { id: 'visitor', name: 'Visitor' },
        connection,
        agents: scene.agents,
        ...(scene.selected !== undefined && { selected: scene.selected }),
      })
      if (scene.mode !== undefined) void session.setMode(scene.mode)
      entry = { scene, session }
      this.#sceneSessions.set(scene.id, entry)
    }
    return entry
  }

  /** The session that the chat shows: one list, so the chat renders again for a new scene. */
  get shown(): ChatSession[] {
    return [this.recorded?.session ?? this.session]
  }

  get isChatScene(): boolean {
    return this.sceneId === 'chat'
  }

  get isAgentsScene(): boolean {
    return this.sceneId === 'agents'
  }

  get livery(): LiveryFile {
    return LIVERIES.find(livery => livery.name === this.liveryName) ?? defaultLivery
  }

  get liveries(): readonly LiveryFile[] {
    return LIVERIES
  }

  get sources() {
    return LIVE_SOURCES
  }

  get prompts(): readonly string[] {
    return this.recorded?.scene.prompts ?? DEMO_PROMPTS.map(entry => entry.prompt)
  }

  get activeSession(): ChatSession {
    return this.recorded?.session ?? this.session
  }

  get isLive(): boolean {
    return this.isChatScene && this.source !== 'replay'
  }

  get isOpenRouter(): boolean {
    return this.source === 'openrouter'
  }

  get hasKey(): boolean {
    return this.apiKey.trim() !== ''
  }

  get modelHint(): string {
    return defaultModel(this.source)
  }

  /** Where the answers come from, in one line. */
  get status(): string {
    if (!this.isChatScene) return 'Replay: a recorded session. No network and no key.'
    if (!this.isLive) return 'Replay: recorded answers. No network and no key.'
    const name = sourceName(this.source)
    if (!this.hasKey) {
      return this.isOpenRouter
        ? 'Live: add a key or sign in. The key stays in this page.'
        : 'Live: add a key. The key stays in this page.'
    }
    return `Live: ${name} answers. The key goes only to ${name}, from this page.`
  }

  /** The chat agent of a livery: the name and the accent of its first persona. */
  agentOf(livery: LiveryFile): ChatAgent {
    const persona = resolvePersona(livery, livery.personas?.[0]?.agent ?? AGENT)
    return {
      id: AGENT,
      name: persona.name,
      persona: {
        name: persona.name,
        accent: persona.accent,
        ...(persona.avatar !== undefined && { avatar: persona.avatar }),
      },
    }
  }

  /** The agent of a new message: a replay, or the live source with the key of the visitor. */
  agentFor(text: string): Agent {
    if (this.isLive && this.hasKey) {
      return new LoopAgent({
        name: AGENT,
        provider: liveProvider(this.source, this.apiKey.trim()),
        model: this.model.trim() || defaultModel(this.source),
        instructions: INSTRUCTIONS,
        tools: [WEATHER],
        maxTokens: 512,
      })
    }
    return new LoopAgent({
      name: AGENT,
      provider: new ReplayProvider(recordingFor(text), {
        chunkDelayMs: this.args.paceMs ?? PACE_MS,
      }),
      model: DEMO_MODEL,
      instructions: INSTRUCTIONS,
      tools: [WEATHER],
    })
  }

  /** Sends a spoken message, waits for the answer, and gives its text to speak. */
  async askAndWait(text: string): Promise<string | null> {
    await this.session.send(text)
    await this.connection.settled()
    return this.connection.lastAnswer || null
  }

  ask = (prompt: string): void => {
    void this.activeSession.send(prompt)
  }

  chooseScene = (id: string): void => {
    const scene = this.scenes.find(candidate => candidate.id === id)
    this.recorded = scene === undefined ? null : this.sceneSession(scene)
    this.sceneId = scene?.id ?? 'chat'
  }

  chooseLivery = (name: string): void => {
    this.liveryName = name
    this.session.agents = [this.agentOf(this.livery)]
  }

  chooseSource = (source: string): void => {
    this.source = source as DemoSource
    this.signInError = null
  }

  setKey = (key: string): void => {
    this.apiKey = key
  }

  setModel = (model: string): void => {
    this.model = model
  }

  /** Goes to the OpenRouter sign-in page. OpenRouter sends the visitor back with a code. */
  signIn = async (): Promise<void> => {
    const verifier = newCodeVerifier()
    try {
      sessionStorage.setItem(VERIFIER_KEY, verifier)
    } catch {
      this.signInError = 'This browser blocks the session storage, so the sign-in cannot work.'
      return
    }
    const callback = `${location.origin}${location.pathname}`
    // The site shows the demo in a frame. OpenRouter does not open in a frame, so the sign-in
    // takes the whole tab, and comes back to the demo page.
    window.open(await openRouterSignInUrl(callback, verifier), '_top')
  }

  /** After the sign-in: changes the code in the URL for a key. */
  async finishSignIn(): Promise<void> {
    if (typeof location === 'undefined') return
    const code = new URLSearchParams(location.search).get('code')
    const verifier = stored(VERIFIER_KEY)
    if (code === null || verifier === null) return
    try {
      sessionStorage.removeItem(VERIFIER_KEY)
      history.replaceState(null, '', location.pathname)
      this.apiKey = await openRouterKey(code, verifier)
      this.source = 'openrouter'
    } catch (error) {
      this.signInError = error instanceof Error ? error.message : String(error)
    }
  }

  <template>
    <div
      class='foreman-demo'
      data-test-foreman-demo
      data-mode={{this.source}}
      data-scene={{this.sceneId}}
      ...attributes
    >
      <Toaster />
      <div class='foreman-demo-controls'>
        <label class='foreman-demo-field'>
          <span>Scene</span>
          <NativeSelect
            @size='sm'
            @value={{this.sceneId}}
            @onValueChange={{this.chooseScene}}
            as |s|
          >
            <s.Option @value='chat'>Chat</s.Option>
            {{#each this.scenes as |scene|}}
              <s.Option @value={{scene.id}}>{{scene.name}}</s.Option>
            {{/each}}
          </NativeSelect>
        </label>
        <label class='foreman-demo-field'>
          <span>Livery</span>
          <NativeSelect
            @size='sm'
            @value={{this.liveryName}}
            @onValueChange={{this.chooseLivery}}
            as |s|
          >
            {{#each this.liveries as |livery|}}
              <s.Option @value={{livery.name}}>{{livery.name}}</s.Option>
            {{/each}}
          </NativeSelect>
        </label>
        {{#if this.isChatScene}}
          <label class='foreman-demo-field'>
            <span>Answers</span>
            <NativeSelect
              @size='sm'
              @value={{this.source}}
              @onValueChange={{this.chooseSource}}
              as |s|
            >
              <s.Option @value='replay'>Replay</s.Option>
              {{#each this.sources as |entry|}}
                <s.Option @value={{entry.source}}>{{entry.name}}</s.Option>
              {{/each}}
            </NativeSelect>
          </label>
        {{/if}}
        {{#if this.isLive}}
          <label class='foreman-demo-field'>
            <span>API key</span>
            <Input
              type='password'
              autocomplete='off'
              @value={{this.apiKey}}
              @onValueChange={{this.setKey}}
            />
          </label>
          <label class='foreman-demo-field'>
            <span>Model</span>
            <Input
              placeholder={{this.modelHint}}
              @value={{this.model}}
              @onValueChange={{this.setModel}}
            />
          </label>
          {{#if this.isOpenRouter}}
            <Button @variant='outline' @size='sm' {{on 'click' this.signIn}}>
              Sign in with OpenRouter
            </Button>
          {{/if}}
        {{/if}}
      </div>
      <p class='foreman-demo-status' role='status' data-test-demo-status>{{this.status}}</p>
      {{#if this.signInError}}
        <p class='foreman-demo-error' role='alert'>{{this.signInError}}</p>
      {{/if}}

      <Livery @livery={{this.livery}} class='foreman-demo-livery' as |l|>
        <Launcher @options={{l.launcher}} @mode='inline' @header={{l.persona.name}}>
          {{#each this.shown key='@identity' as |session|}}
            <Chat @session={{session}} as |c|>
              <div class='foreman-chat-main'>
                {{#if this.isAgentsScene}}
                  <c.AgentPicker />
                {{/if}}
                <c.Thread />
                {{#if c.streamError}}
                  <p class='foreman-demo-error' role='alert'>{{c.streamError.message}}</p>
                {{/if}}
                {{#if c.commandError}}
                  <p class='foreman-demo-error' role='alert'>{{c.commandError}}</p>
                {{/if}}
                <c.TurnBar />
                <c.Composer>
                  <:actions>
                    {{#if this.isChatScene}}
                      {{#if this.voice}}
                        <VoiceButton @session={{this.voice}} @mode='toggle' />
                      {{/if}}
                    {{/if}}
                  </:actions>
                </c.Composer>
              </div>
            </Chat>
          {{/each}}
        </Launcher>
      </Livery>

      <div class='foreman-demo-prompts' aria-label='Recorded prompts' role='group'>
        {{#each this.prompts as |prompt|}}
          <Button
            @variant='secondary'
            @size='sm'
            disabled={{this.activeSession.agentsHoldTurn}}
            data-test-demo-prompt
            {{on 'click' (fn this.ask prompt)}}
          >{{prompt}}</Button>
        {{/each}}
      </div>
      {{#unless this.voice}}
        <p class='foreman-demo-note'>This browser has no speech recognition, so the voice button
          does not show.</p>
      {{/unless}}
    </div>
  </template>
}
