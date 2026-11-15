import { CodePane } from "@/components/code-pane";
import { InlineText } from "@/components/inline-text";
import { highlight } from "@/web/highlight";

/**
 * Static example of one tour step for the landing (ticket 10). The markup follows the tour page
 * (path as heading, "Role in the project", "Why read it now", a labelled scrollable code region)
 * and the text goes through the same `InlineText`. The code goes through the tour page's `CodePane`,
 * highlighted on the server by Shiki (ticket 12 swapped the static block). Data is hard-coded, never fetched.
 */
const STEP = {
  path: "src/vanilla.ts",
  role: "Defines the store that everything else in the library builds on: the state, the list of listeners, and `setState`, `getState` and `subscribe`.",
  why: "Read this before `src/react.ts`. The React hook only subscribes to this store, so once you know how it notifies listeners the rest is thin.",
  githubUrl: "https://github.com/pmndrs/zustand/blob/main/src/vanilla.ts",
  code: `const createStoreImpl = (createState) => {
  let state
  const listeners = new Set()

  const setState = (partial, replace) => {
    const nextState =
      typeof partial === 'function' ? partial(state) : partial
    if (!Object.is(nextState, state)) {
      const previousState = state
      state =
        replace ?? (typeof nextState !== 'object' || nextState === null)
          ? nextState
          : Object.assign({}, state, nextState)
      listeners.forEach((listener) => listener(state, previousState))
    }
  }

  const getState = () => state

  const subscribe = (listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  const api = { setState, getState, subscribe }
  state = createState(setState, getState, api)
  return api
}

export const createStore = (createState) =>
  createState ? createStoreImpl(createState) : createStoreImpl`,
};

/**
 * Compact: explanation above, code below. Drawn as an app-frame (design.md, elevation level 2): a
 * glass shell with 6 px of padding around an inner panel, so the real step reads as a screen in a
 * device. The frame's header row repeats what the tour page's bar would say for this step.
 */
export async function ExampleStep() {
  const lines = await highlight(STEP.code, STEP.path);
  const totalLines = STEP.code.split("\n").length;
  return (
    <div role="region" aria-label="An example tour step" className="app-frame min-w-0">
      <div className="overflow-hidden rounded-[0.8rem] border border-border bg-surface-1">
        <div className="flex items-center gap-2.5 border-b border-border px-4 py-2.5 font-mono text-[0.8rem] text-muted-foreground">
          <span aria-hidden="true" className="size-2 rounded-full bg-primary shadow-[0_0_10px_var(--primary)]" />
          <span>pmndrs/zustand</span>
          <span className="ml-auto">Step 2 of 8</span>
        </div>
        <div className="min-w-0 space-y-4 p-4 sm:p-5">
          <h2 className="sr-only">An example tour step</h2>
          <h3 className="break-words font-mono text-xl font-semibold">{STEP.path}</h3>
          <div className="space-y-1">
            <h4 className="font-semibold">Role in the project</h4>
            <p className="max-w-[65ch]">
              <InlineText text={STEP.role} />
            </p>
          </div>
          <div className="space-y-1">
            <h4 className="font-semibold">Why read it now</h4>
            <p className="max-w-[65ch]">
              <InlineText text={STEP.why} />
            </p>
          </div>
          <CodePane path={STEP.path} lines={lines} totalLines={totalLines} truncated={false} githubUrl={STEP.githubUrl} compact />
          <p>
            <a href={STEP.githubUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">
              View <span className="font-mono">{STEP.path}</span> on GitHub<span className="sr-only"> (opens in a new tab)</span>
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
