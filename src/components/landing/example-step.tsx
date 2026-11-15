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

/** Compact: explanation above, code below, in one column (the landing places it beside the headline). */
export async function ExampleStep() {
  const lines = await highlight(STEP.code, STEP.path);
  const totalLines = STEP.code.split("\n").length;
  return (
    <div role="region" aria-label="An example tour step" className="min-w-0 space-y-5 rounded-2xl border border-border-strong bg-surface-1 p-5 sm:p-6">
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
  );
}
