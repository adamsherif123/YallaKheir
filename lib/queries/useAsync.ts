import { useEffect, useRef, useState, type DependencyList } from 'react';

// A minimal loading/error/success state machine shared by every screen's
// data fetch — deliberately distinct `error` and `success-with-empty-data`
// states, since the whole point of Session 9's empty states is that an
// empty cloud DB must look intentional, not indistinguishable from a
// fetch that actually failed.
export type AsyncState<T> =
  | { status: 'loading' }
  | { status: 'error'; error: string }
  | { status: 'success'; data: T };

function sameDeps(a: DependencyList, b: DependencyList): boolean {
  return a.length === b.length && a.every((value, i) => Object.is(value, b[i]));
}

// Query-layer functions THROW on a Supabase error (rather than swallowing
// it into an empty array/null) specifically so this hook can tell "no
// rows" apart from "the fetch failed" — see any lib/queries/*.ts function
// for the throw.
//
// "loading" is derived at render time by comparing the current deps
// against the deps that produced the last stored result, rather than by
// calling setState('loading') synchronously at the top of the effect —
// the latter is flagged by react-hooks/set-state-in-effect (an extra,
// avoidable render pass on every dep change). The effect body below only
// ever calls setState from its async .then/.catch callbacks, never
// synchronously.
export function useAsync<T>(fn: () => Promise<T>, deps: DependencyList): AsyncState<T> {
  const [result, setResult] = useState<{ deps: DependencyList; state: AsyncState<T> } | null>(null);
  // fn is intentionally not a dependency — callers pass a fresh closure on
  // every render, and re-running the fetch is driven entirely by `deps`.
  // Refs can't be written during render (react-hooks/refs), so the ref is
  // synced in its own effect below rather than inline — effects run in
  // declaration order after each commit, so this always updates fnRef
  // before the fetch effect further down reads it in that same commit.
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });

  useEffect(() => {
    let cancelled = false;
    fnRef
      .current()
      .then((data) => {
        if (!cancelled) setResult({ deps, state: { status: 'success', data } });
      })
      .catch((err) => {
        if (!cancelled) {
          setResult({ deps, state: { status: 'error', error: err instanceof Error ? err.message : String(err) } });
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  if (!result || !sameDeps(result.deps, deps)) {
    return { status: 'loading' };
  }
  return result.state;
}
