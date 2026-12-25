# CLAUDE.md

Project guidance for Claude Code.

## Project context

cobracket hosts and manages tournaments of any format, from the web or from chat (MCP). Direction: `docs/vision.md`. Domain glossary: `CONTEXT.md` — use its terms in code, docs, and commits. Decisions: `docs/adr/`. Current spec: `docs/specs/mvp.md`.

<!-- solid2-agent-kit:solid-rules:start -->
<!-- Managed by solid2-agent-kit v0.31.0. Do not edit inside this block; run `solid2-kit sync` to update. -->

# Solid 2.0 — not React, not Solid 1.x

This project uses Solid 2.0 (`solid-js` 2.x). The JSX looks like React but the
execution model is different: **a component function runs exactly once, at mount**. Updates
flow from signals/stores directly to the JSX expressions that read them. Components never
re-render. Solid 2.0 is also **incompatible with Solid 1.x** — treat all Solid 1.x knowledge
(pre-2.0 tutorials, blog posts, Stack Overflow answers) as wrong for this codebase.

Before writing non-trivial Solid code, read the `solid-2` skill
(`.cursor/skills/solid-2/SKILL.md` for Cursor, `.claude/skills/solid-2/SKILL.md` for
Claude Code) for full patterns, decision tables, and official documentation URLs.

## Hard rules (React reflexes to unlearn)

1. **Never destructure props.** `function C({ name })` and `const { name } = props` read the
   prop getter once at setup and kill reactivity. Keep `props.x` and read it inside JSX, a
   memo, or an effect compute function. Defaults go at the read site: `props.x ?? fallback`.
   Rest props: `omit(props, "label", "value")` (or a predicate: `omit(props, (k) => k.startsWith("data-"))`),
   never `const rest = { ...props }` (a snapshot). `merge` / `omit` return read-only live
   views — assigning onto them is a silent no-op; `{ ...merged }` gives an own object that
   never updates again. <!-- upstream:merge-omit-readonly -->
   JSX `{...rest}` is fine once `rest` is a reactive proxy. Rule of thumb: the string `props.`
   must never appear at component-body top level *as a read* (`const x = props.x`); nested
   functions (`() => props.x`, `omit(props, ...)`, `children(() => props.children)`) are fine.
   Mechanically enforced by `solid2-kit check` — run it after editing TSX.
2. **Never read reactive values at component-body top level.** The body runs once, untracked;
   `const v = count()` there is a frozen snapshot (Solid reports `[STRICT_READ_UNTRACKED]`
   in dev, naming the component). Carry the accessor
   (the function itself) into JSX and call it there. Do not silence the report by
   wrapping the read in `untrack()` — the snapshot stays frozen; move the read to
   where its value is used.
3. Signals are read by **calling** them: `{count()}` in JSX, not `{count}`.
4. **Derived state is a function, not state + effect.** `const full = () => a() + b()`.
   Never write "a signal plus an effect that syncs it". That includes **reset**: to clear
   a signal when another reactive value changes, use a writable derivation —
   `createSignal(() => { source(); return initial; })` (re-runs when `source()` changes;
   the setter still works) — never a `createEffect` whose apply calls the setter. A write
   lands at once; on the next source change the function re-runs receiving the write as
   `prev` (a store receives it as the draft), so a function that ignores `prev` resets on
   every source change — including a write staged in the same update — while one that
   honors `prev` can keep the local value. <!-- upstream:derived-write-prev --> The
   derivation also moves the `source()` read to the read site, under its boundaries.
   (React needs `useState(props.x)` plus a `previousX` comparison reset for the same
   derive-override-reset behavior.)
   Mechanically enforced by `solid2-kit check` (effects whose apply only writes a local
   signal). Use `createMemo` only for expensive
   computations, multiple consumers, or an equality boundary. When several writes can land
   before a flush, use the setter updater (`setCount((c) => c + 1)`); `setCount(count() + 1)`
   reads the last *committed* value and drops the other staged writes. To store a *function*
   in a signal, wrap it: `setHandler(() => myHandler)` — `setHandler(myHandler)` treats it
   as an updater. The initial value too: `createSignal(() => myHandler)` —
   `createSignal(myHandler)` is the derived form (it calls `myHandler` and stores the result).
5. `class`, not `className`; `for`, not `htmlFor`. `class` accepts strings, conditional
    objects, and nested arrays: `class={["btn", { active: selected() }]}`. Put *conditional*
    names in an object — `class={`btn ${on() ? "on" : ""}`}`, `clsx(...)`, and
    `.filter(Boolean).join(" ")` all work but rebuild the whole string, so Solid cannot
    add/remove one token. `style` objects use CSS property names
    (`"background-color"`, not `backgroundColor`) and numbers do NOT auto-append `px`
    (`width: `${n}px``).
6. **`onInput` for per-keystroke handling.** Solid's `onChange` is the native change event
    (fires on blur/commit), not React's per-keystroke `onChange`. Handlers receive native DOM
    events and run untracked — reading a signal inside a handler always gives the current
    value (stale closures cannot happen; `useCallback` equivalents are unnecessary).
    Checkboxes/radios use `checked={...}`, not `value`. Read fields with
    `event.currentTarget` (the element that owns the handler), not `event.target`
    (a nested child). Never pass a setter as the handler (`onClick={setCount}`) —
    that writes the event object; wrap it: `onClick={() => setCount((c) => c + 1)}`.
    Only `on` + uppercase binds an event: lowercase `onclick` is a plain attribute
    (dev warns `[LOWERCASE_EVENT_ATTRIBUTE]`), not a handler, and the 1.x `on:click`
    namespace is a compile error on a native element since 2.0.0-rc.17.
    <!-- upstream:lowercase-event-attribute -->
    Debounce at the handler (`onInput={debounce(...)}`), never as an effect copying
    one signal into another.
7. **Lists use `<For>`**, never `{list().map(...)}` in reactive JSX and never `key` props (only `@solidjs/meta` tags take `key`, as the tag's identity).
    `{todos().map((t) => <Row todo={t} />)}` *renders*, then recreates every row on each
    update. Row identity: default = item reference; `keyed={(item) => item.id}` = key function
    (child receives item as an accessor); `keyed={false}` = positional. **Rows from
    server/refetched data (fresh object references on every update — fetch results,
    subscription payloads) must use a key function on a stable id**, or every update
    recreates every row (dev + attribution flags the rebuilds as `[UNSTABLE_LIST_IDENTITY]`).
    Usually better still: load them into a function-form store (rule 20), whose proxies keep
    identity per id, and keep default keying. Reference keying is for local arrays whose item identities are
    stable (e.g. store rows). Match the child signature to the mode: default item is the
    **raw** value (`todo.title`); `keyed={(t) => t.id}` / `keyed={false}` pass an
    **accessor** (`todo().title`). Mixing those still “runs” (you render a function, or
    throw). Empty lists: `fallback` on `<For>`, not a `.length` branch around it.
    Sliding windows: `<Repeat from={from()} count={n}>`, not `list.slice(from, from+n)`
    fed to `<For>` (that rebuilds the window array every time).
8. **Effects have two phases**: `createEffect(compute, apply)`. All reactive reads go in
    `compute`; its return value feeds `apply`, which does imperative work and may return a
    cleanup. `apply` returns a cleanup function or nothing — **write it with a block body**:
    `(t) => { document.title = t; }`, never `(t) => (document.title = t)` or
    `(v) => setX(v)` (an assignment or setter returns its value; dev throws
    `invalid cleanup value`, production fails on the next run, and either halts the whole
    reactive system). An `apply` that only calls a local setter is still rule 4 with a
    block body — make it a derivation. Register an effect's cleanup by returning it
    from `apply` — `onCleanup` there never runs (`[NO_OWNER_CLEANUP]`).
    Single-argument `createEffect(fn)` is an error in Solid 2. Do not substitute
    `createTrackedEffect` for that — it is `@deprecated` since 2.0.0-rc.9 (kept only for
    1.x migration) <!-- upstream:tracked-effect-deprecated -->. Skip the initial run with `{ defer: true }`. Effects never compare: `apply`
    runs on every re-run of `compute`, equal value or not — read a `createMemo` in
    `compute` when equal results should skip the work. Most React `useEffect` code should not become an effect at all — see the skill.
9. **Stores update by mutating a draft**: `setStore(draft => { draft.user.name = "Ada" })`.
   Never rebuild with spreads — that destroys property-level subscriptions. The return
   form is for shapes where mutation is awkward — most commonly removal
   (`setTodos((t) => t.filter(...))` is fine; survivors keep identity). Replacing an
   array with a fresh tree replaces rows by index — that is the identity loss; use
   `reconcile` or the derived form (dev + attribution flags the store-level waste as
   `[IMMUTABLE_UPDATE_IN_STORE]`). Stores are
   **property reads** (`todos.length`, `todo.title`), not accessors — never `todos()`.
   The setter takes only a function: `setState("a", v)` and the 1.x shallow merge
   `setState({ a: 1 })` throw `fn is not a function`, and an object *returned* from the
   callback replaces the whole store (keys it omits are deleted).
   The store itself is read-only: `todos.push(x)`, `state.count++`, or
   `todo.done = !todo.done` outside a setter is **ignored** (no throw, TypeScript
   accepts it; dev warns `[STORE_WRITE_OUTSIDE_SETTER]` once per store and key since
   2.0.0-rc.17, production stays silent) <!-- upstream:store-write-outside-setter --> —
   every write goes through the setter's draft.
   `Map`, `Set`, and `Date` are stored as-is, not proxied: `draft.selected.add(id)`
   changes the object but notifies nobody. Model sets as `Record<id, true>` (or an
   array), or assign a new instance in the setter (`draft.tags = new Set([...draft.tags, t])`).
   A value — or a whole class — that a store must not proxy is marked with
   `markRaw(...)` from `solid-js`, and the store then serves it as-is.
   <!-- upstream:mark-raw-store -->
   The setter callback is a **synchronous** transaction: `setStore(async (draft) => …)`
   throws `[ASYNC_STORE_SETTER]` in dev (writes after the first `await` were silently
   lost before) <!-- upstream:async-store-setter-throws -->. `await` first, then call the setter (inside an `action`, `yield` first).
   Mechanically enforced by `solid2-kit check`. A store setter called at
   component-body top level is a write in an owned scope (`[REACTIVE_WRITE_IN_OWNED_SCOPE]`,
   same as a signal setter) <!-- upstream:store-write-owned-scope --> — seed the initial shape through the `createStore` argument.
   A store write is staged like a signal write (rule 13): reading the store right
   after the setter returns the pre-write value until the write commits at flush —
   do not read-your-write synchronously, and do not "fix" it by writing the store
   directly. <!-- upstream:store-write-flush-visibility -->
10. **Async data is an async computation**: `createMemo(async () => ...)` (or
    `createMemo(() => fetchUser(id()))`) read under `<Loading>` / `<Errored>`.
    **Fetch high, block low** — creating/reading are like sync; consuming (await)
    and blocking (the boundary) are independent. Create the memo early, wrap only
    the read with `<Loading>`. Do not glue the boundary to the memo, and do not
    retarget intermediate props to `Promise<User>` / `Accessor<User>` — types stay
    `User`. Nested trees do not suspend: they fetch in parallel; a real waterfall
    looks like `fetchB(a().id)`. JSX component props are lazy (passing isn't reading):
    `<Child user={user()} />` then `{props.user.name}` under the child's
    `<Loading>` is the colorless form. `const u = user()` at the parent *is* a
    read and throws/snapshots there. Pass the memo itself only when the child
    must `refresh()` that source — type that prop `SourceAccessor<User>` (`Accessor<User>`
    is TS2345 at `refresh`) — `isPending(() => props.user)` works on the
    value. Read every reactive input **before the first
    `await`** — post-`await` reads do not subscribe (dev reports `[UNTRACKED_READ_AFTER_AWAIT]`
    on V8 engines), and in production the computation can
    sit pending with no retry. No `useEffect` + `setState` fetching, no `createResource`.
    `<Loading>` wraps the data slot, not page chrome. After first paint it keeps content
    during refetch (`isPending` for the indicator). Add `on={id()}` (a tracked *read*, not
    the accessor `on={id}`) only when that change of subject should show the fallback again.
    `on` is a dependency list, not a compared key: its value is irrelevant, a change to
    anything it reads re-arms the boundary (several inputs: `on={[a(), b()]}`), and the
    fallback lands with the frame of the change that caused it. <!-- upstream:loading-on-dependency-list -->
    It can never show while the same data is also read outside the boundary (dev reports
    `[LOADING_ON_OUTSIDE_HOLD]`) — move that read under the boundary so one hold owns the
    data; that is how one slow panel stops holding the page. Do not start `fetch` (or any request) at component-body top
    level — that runs once at mount and is not a reactive source. Do not `try/catch` `NotReadyError` around a read, and do not
    use `loadingValue` / `seedLoadingValue` as the default first-flight UI — those skip
    `<Loading>`. `{latest(() => x())}` is a preview, not the visible answer, and not a
    null-safe probe: `latest(user)` before the first value throws `NotReadyError` in every
    scope (event handlers included) — it never returns `undefined` for an unsettled source. <!-- upstream:latest-throws-unsettled -->
    Default navigation holds: keep `selectedId()` so highlight and content stay
    consistent; `latest(selectedId)` only when the highlight should move first.
    Pair `class={{ pending: isPending(selectedId) }}` with a short CSS
    `transition-delay` so fast swaps do not flash. Inputs feeding a request bind
    `value={latest(query)}` so keystrokes show while the write is held.
    `isPending` is a per-expression question, not a global spinner: ask it of the
    async source, a derived prop (`isPending(() => props.story)`), or the write
    (`isPending(selectedId)`), even when the fetch lives in a child. It is
    the *refetch* indicator after a settled answer exists — do not use it as the
    first-load spinner (`<Loading>` owns that). Pass the accessor: `isPending(user)`,
    not `isPending(user())` (that evaluates the read before `isPending` runs).
    Granularity is the expression (`isPending(() => item.quantity)` with
    `affects(item, "quantity")`). A hold with no feedback at all is `[SILENT_HOLD]`
    under attribution — always pair a held write with one of these questions, an
    optimistic value, or `affects()`. When a change touches stores, lists, async,
    actions, or effects, run the skill's development loop before finishing: dev console
    free of `[CODE]` findings, then an attribution session (`/__solid/diagnostics`
    `begin` → interact → `whyDidRun` / `costs` → `end`, or `isDev`-guarded
    `attribution.enable({ log: false })`). `vite dev` is always the dev build;
    `solid({ observe: true })` is the production-observability opt-in, not a dev step.
    "Prop with local edits" = writable derivation:
    `createSignal(() => props.value)` or `createStore(() => props.value, fallback)`.
    `createOptimistic` is for an in-flight mutation, not a local editing session.
11. Context: the context object is the provider — `<MyContext value={{ theme, setTheme }}>`
    (no `.Provider`). Pass accessors/setters/stores through context, never snapshot values.
    `createContext<T>()` without a default throws when read outside a provider (good) — use
    that for any reactive payload. `createContext("light")` is only for a primitive static
    fallback; a dummy default on a store/signal context *runs* and then silently no-ops
    without a provider. `undefined` means *not provided*: `createContext(undefined)` is
    the default-less form, and `<Ctx value={undefined}>` counts as no provider (the read
    throws). An optional value is `createContext<T | null>(null)` and `value={null}`.
    <!-- upstream:context-undefined-unprovided --> **Shared state lives in a provider, including app-wide state**
    (theme, session, cart, locale): a factory such as `createCart()` called by a provider
    component placed at the root of `App`, read through `createContext<T>()` (no default)
    and a `useCart()` hook. Module scope is for constants and the `createContext` call itself —
    never `export const [session, setSession] = createStore(...)`. Module state has no
    owner, and under `ssr: true` one module instance serves every request, so one
    visitor's state renders into another's HTML (`[SERVER_WRITE]`); a module-level
    store derived from a server function throws `Cannot call server function outside
    of a request` at import. A client-only build happens to work, until the day SSR is
    turned on.
12. Refs: `let el!: HTMLDivElement` + `ref={el}` or `ref={(node) => (el = node)}`, or forward
    `props.ref`. Compose with arrays: `ref={[props.ref, (node) => (el = node)]}`. No
    `useRef`/`.current`. Ref callbacks run untracked and **without an owner**, before the
    element is attached (`el.isConnected` is `false`; measure or focus in `onSettled`);
    their return values are ignored. Do not create effects or register cleanup inside a ref
    callback. For reusable directives, create owned primitives (`onSettled`) in a
    factory and return only the element callback. Component setup/teardown is
    `onSettled(() => { ...; return cleanup })` — `onCleanup` is for custom
    primitives and captured owners, not component bodies. Each `onSettled`
    registers a **single** fire (reads inside are untracked); ongoing
    imperative work is `createEffect`, created in the component body — not inside
    the callback. The `onSettled` callback is a restricted scope: `onCleanup`
    (`[CLEANUP_IN_FORBIDDEN_SCOPE]`), creating a memo or effect
    (`[PRIMITIVE_IN_FORBIDDEN_SCOPE]`), and `flush()` all throw there in dev and halt
    the reactive system; a pending async read there warns `[PENDING_ASYNC_FORBIDDEN_SCOPE]`
    <!-- upstream:pending-async-forbidden-scope --> (nothing re-runs the callback when the answer lands). A 1.x `onMount(() => { …; onCleanup(…) })` becomes
    `onSettled(() => { const id = setInterval(tick, 1000); return () => clearInterval(id); })`.
    Writing a signal inside `onCleanup` is a write in an owned scope and throws
    `[REACTIVE_WRITE_IN_OWNED_SCOPE]` in dev; write from a cleanup *returned* by an
    effect `apply` / `onSettled` instead, or create the signal with
    `{ ownedWrite: true }` when the write is genuinely internal state.
    <!-- upstream:oncleanup-write-owned-scope -->
13. **Writes are staged** and commit on the next microtask. Event handlers need nothing
    special; tests and imperative integration code must call `flush()` before observing
    updated *synchronous* state or DOM. Waiting on an async memo is
    `await resolve(() => value())` (or Testing Library async queries), not `flush()`.
    Never call `flush()` inside an `action`, an `onSettled` callback (throws in dev), or an
    effect callback (a no-op, `[FLUSH_IN_EFFECT_CALLBACK]`). Never create a memo, effect,
    or root inside an effect callback either — it throws in dev
    (`[PRIMITIVE_IN_EFFECT_CALLBACK]`, `runWithOwner(null, …)` included); create it in the
    body or compute phase, or under `runWithOwner(owner, …)` with an owner captured in
    the body. <!-- upstream:primitive-in-effect-callback --> That owner must not be an
    ancestor of the code currently running — creating a computation there warns
    `[RUN_WITH_ANCESTOR_OWNER]` in dev (it is not disposed with the running code and
    shifts hydration ids); make a dedicated scope up front
    (`const scope = createRoot(() => getOwner())`) and run the lazy work under it.
    <!-- upstream:run-with-ancestor-owner -->
14. Do not port these React tools — they have no Solid equivalent because the problems they
    solve don't exist: `useCallback`, `React.memo`, `forwardRef`, `useSyncExternalStore`,
    dependency arrays, `startTransition`/`useTransition` (updates are held and coordinated
    automatically; use `isPending` for indicators). The one with a counterpart is
    `useDeferredValue`: `createDeferred(() => filter(rows(), query()))` is an async memo
    whose value may lag its inputs but never leads them — the UI stays interactive while an
    expensive derivation catches up, and `isPending(deferred)` reports the catch-up. It is
    a Solid 2.0 API, unrelated to the 1.x `createDeferred(source, { timeoutMs })`.
    <!-- upstream:create-deferred-export -->
15. **Components return once.** Never early-return or conditionally return based on reactive
    values — the branch is chosen once at setup and frozen forever. Put conditionals inside
    JSX (`<Show>`, ternary, `<Switch>`/`<Match>`). Early returns on genuinely non-reactive
    values (build-time config, missing env) are fine. `<Switch>` is first-wins: later
    truthy `<Match>`es are skipped, not “all matching branches”.
16. Plain text is ordinary JSX children (`<p>{message()}</p>`); `textContent` is for an
    element whose entire content is one text value, never together with children. Use
    `innerHTML` only for trusted or sanitized markup — never interpolate user input into it, never React's
    `dangerouslySetInnerHTML`, and never combine `innerHTML` with JSX children (they fight
    over the same contents).
17. **Never narrow a reactive read with a non-null assertion** (`error()!.message`,
    `user()!`). Use `<Show when={value()}>` with a function child — it passes a
    **narrowed accessor**, so no `!` is needed:
    `<Show when={error()}>{(err) => <p>{err().message}</p>}</Show>`. For non-reactive
    zero-arg calls, use an explicit guard variable instead of `!`.
    Do not add `keyed` by default (the React `key` reflex) — default `Show`/`Match`
    keep children mounted; `keyed` remounts when identity changes.
    Mechanically enforced by `solid2-kit check`. Do not hand-lower an eligible
    `<Show>` to a ternary for performance either: production compiles it to a
    conditional itself (the compiler's `lowerShow` option, default `!dev`; dev keeps
    the component and its diagnostics). <!-- upstream:lower-show-compiler -->
18. **Never hand-roll async UI state.** No `[loading, setLoading]` signals, no
    `data() === undefined` readiness branches, no `{ data, error }` signal pairs from
    integration layers. Model async as a computation (return a promise or async iterable
    from a memo/store) and let the framework own the states: first load = `<Loading>`
    fallback; refetch indicator = `isPending()`; errors = thrown into the graph and caught
    by `<Errored>`; speculative value = `latest()`. `<Errored>` is graph status, not a
    terminal React ErrorBoundary: it heals when the source succeeds again (refresh,
    live reconnect, input change). `reset` retries the collected *sources*, not a UI
    remount. `<Errored>` catches failing *reads* and renders, never a mutation: an
    error that escapes an `action` discards its optimistic writes and rejects the
    promise the call returned — no boundary sees it, and uncaught it is an unhandled
    rejection with the UI silently reverted. Catch expected failures inside the action
    (per-row: an errors map the projection folds in, which survives the optimistic
    overlay; otherwise a toast), and `.catch` the call in the handler for the rest.
    Error monitoring is a hook, not a side effect in the fallback: the boundary-caught
    failures no global handler sees reach `configureClientErrors({ onError })` from
    `solid-js` (or per root: `render(() => <App />, root, undefined, { onError })` — options
    are the 4th argument, the 3rd is `init` — and `hydrate(fn, root, { onError })`) and `configureServerErrors({ onError })`
    from `@solidjs/web` — do not call `captureException` inside `<Errored fallback>`.
    The server hook's return value replaces the sanitized error on the wire: return
    nothing or a reference id, never the error itself (message/stack/secrets would
    reach the browser). Failures outside render and server functions (middleware,
    request setup) reach it via `reportRequestFailure(error, event)` as
    `kind: "request"`. <!-- upstream:report-request-failure -->
    Making a client store "real" is additive: same setters, wrap mutations in
    `action`, swap in the **function form** `createOptimisticStore(() => api.list(), [])`
    (with `refresh` after the `yield`) and a file of server functions — do
    not rewrite `App.tsx` with loading/error branches.
    No request counters or `AbortController`s for dedup/cancellation — superseded
    answers drop automatically. Throw unusable responses; never `{ success: false }`
    result objects checked at every read.
    Mechanically enforced by `solid2-kit check` (loading-signal naming, zero-arg-call undefined checks).
19. **Refetch is `refresh(source)`** — rarely needed, but when it is, never fake it with a
    counter/version signal read inside the computation. Input-driven refetch is automatic
    (tracked inputs re-run the computation) and subscriptions push. Legit uses: after a
    mutation inside an `action`, and explicit reload buttons. Pair with `affects(source)`
    when the reload should present as pending — a bare `refresh()` re-asks quietly.
    On a derived store, `refresh(store)` re-runs the derivation (`fn`); refreshing a
    plain signal accessor is a no-op. `refresh` returns a promise for the target's next
    settled state (`await refresh(user)`, or `yield refresh(x)` inside an action).
    Polling is `onSettled(() => { const t = setInterval(() => refresh(stats), 30_000); return () => clearInterval(t); })`.
    Two components that each create the same memo make two requests (no automatic
    dedup) — create it once and pass it down or through context (router: `query`).
    These are three different APIs: core `refresh(source)` reruns a reactive source;
    router `revalidate(getUser.key)` invalidates the query cache; server-function
    `return reload({ revalidate: "todos" })` asks the integration to refresh cached
    data. Do not mix them.
20. **External collections flow into stores through reconciliation.** First choice:
    function-form `createStore(() => source, fallback)` / `createProjection` (reconcile
    automatically, keyed by `"id"`). Manual merge: `setStore(reconcile(fresh, "id"))` or
    apply `reconcile(fresh, "id")(draft.slot)` inside a draft setter — applying it
    returns `undefined`, so do not chain or read a result from it.
    <!-- upstream:store-write-flush-visibility --> Plain wholesale
    assignment (`draft.todos = fresh`) renders correctly but notifies every subscriber
    under the path and destroys row identity — same class of problem as unkeyed `<For>`.
    `createProjection` returns the store itself, not a tuple (`const [rows] = createProjection(…)`
    type-checks and yields row 0). `reconcile` onto a single-object store whose `id`
    changes throws in dev (`Cannot reconcile states with different identity`) — switch records
    with the function form (`createStore(() => getUser(id()), seed)`) or a returned object.
21. **Solid inputs do not rewind the DOM.** `value={v()}` writes only when `v` changes; a
    React-style controlled input that ignores invalid keystrokes silently breaks. To reject
    input, write back explicitly:
    `onInput={(e) => { if (valid(e.currentTarget.value)) setV(e.currentTarget.value); else e.currentTarget.value = v(); }}`.
    The converse is the committed-value binding: `value={props.name} onChange={commit}`
    with no per-keystroke write re-applies `props.name` whenever anything that binding's
    template reads changes, wiping text the user typed but had not committed — dev reports
    `[UNCOMMITTED_INPUT_OVERWRITTEN]` since 2.0.0-rc.17
    <!-- upstream:uncommitted-input-overwritten -->. Bind a draft signal written from
    `onInput` (`createSignal(() => props.name)` resets it when the prop changes), use
    `defaultValue` for an uncontrolled field, or write the next value back explicitly;
    `equals: false` on the bound signal is no way to reject input — a source firing with an
    equal value is one of the causes the warning names, so it only adds re-writes.
22. Miscellaneous defaults: SSR-stable element ids come from `createUniqueId()` (never
    `Math.random()` or hardcoded duplicates); pass store data to `structuredClone` /
    `postMessage` / logs via `snapshot(store)` (proxies fail or leak reactivity) — a
    view, not a copy: unchanged subtrees are the store's own objects, so mutating it (a
    library's `arr.sort()`) silently changes the store; copy with `structuredClone(snapshot(store))`; render
    modals/tooltips/overlays through `<Portal>` from `@solidjs/web`; mutations whose writes
    cross an async gap default to `action` + `createOptimistic`/`createOptimisticStore` —
    the sync mutation *is* the prediction (an overlay, discarded on settle). Durable data
    therefore lives in the function form (`createOptimisticStore(() => api.list(), [])`,
    or one that reads a separate `createStore`); the value form
    `createOptimisticStore([])` / `createOptimistic(false)` is a pure overlay with no
    durable layer — action writes vanish on settle (a saved row disappears) and writes
    outside an action do not stick <!-- upstream:optimistic-value-overlay --> — so use it only for in-flight flags. Write the
    body as a generator (`function*` / `async function*`) suspending on `yield`, never a
    plain `async` function (`solid2-kit check` flags that). After a bare `await`, put a
    bare `yield` before the next write **and** before anything that creates a reader
    (`yield until(...)`, `latest()`, a memo/effect) — `until(...)`'s argument is evaluated
    in the post-`await` continuation, outside the transaction; put
    `pending` on the record rather than a second copy of state. Do not snapshot
    and restore, disable optimistic rows until ack, mutex rapid clicks, or freeze
    unrelated writes because one action is in flight; failed-action replay is
    optional. Confirmations that arrive on another channel wait with `yield until(predicate,
    { timeout })` — the predicate reads authoritative state, so the overlay cannot satisfy it.
    That covers fire-and-forget sends **and** request/response mutations whose result is
    read through a `live()` source: `live()` takes no part in revalidation or single-flight,
    so after `yield save()` alone the overlay drops before the stream echoes the write and
    the old value flashes back. Follow it with `yield until(...)`, not `refresh(liveStore)`
    (that re-runs the derivation — the stream closes and the source reconnects — so each
    mutation costs a reconnect, and the flash remains whenever the new connection's first
    value predates the write). Skip `until` only for reactive clients (e.g. Convex)
    whose subscriptions already carry the write when the mutation resolves. Compiler: `"jsxImportSource": "@solidjs/web"` (not `"solid-js"`);
    Vite plugin is `@solidjs/vite-plugin` (not `vite-plugin-solid`) — run `solid2-kit doctor`
    after touching `package.json` / tsconfig / root configs; it fails on React and Solid 1.x
    wiring. Server vs browser:
    `isServer` / `isDev` from `@solidjs/web`, or `clientOnly(() => import("./Widget"))` for
    browser-only components — never `typeof window` as the SSR boundary. `isServer` picks
    code paths, never markup: a JSX branch on it (or on `Date.now()` / `Math.random()`) is
    a hydration mismatch. On the server the component body and memo/effect *computes*
    run; effect `apply`, `onSettled`, and handlers do not. A `clientOnly` placeholder is
    its `fallback` prop (`<Chart fallback={<Skeleton />} />`, rendered by SSR), not a
    `<Loading>` around it; named exports take `{ export: "Chart" }`. Default
    `clientOnly` starts loading at declaration; `{ lazy: true }` defers until first
    render. `NoHydration` / `Hydration` split hydration *ownership*; they do not choose
    visible content — `clientOnly` is for components that must never run on the server.
    A single browser-only *value* takes `ssrSource` on the memo/signal/derived store
    (`"client"` skips the server value and computes after hydration, e.g. `localStorage`,
    or server data mixed with the window size; `"hybrid"` adopts the serialized value and
    then continues an async-iterable source on the client — for a sync or promise compute
    it is identical to `"server"`, no re-run <!-- upstream:ssr-source-hybrid-stream -->) — do not split a component via `clientOnly` for one value. An
    `onSettled` fill-in remains a valid alternative.
    Pass a **function** to `render` / `hydrate` / `renderToString` / `renderToStream`
    (`render(() => <App />, root)`), never `render(<App />, root)`. `hydrate` when the
    container already holds SSR HTML; `render` for an empty mount. Client mode (the
    `@solidjs/vite-plugin` default) mounts with `render()` into an empty body — there is
    **no server HTML and no hydration mismatch**, so React's mismatch defenses
    ("server-safe" initial values adopted after mount, two-pass rendering) are unnecessary
    and can clobber persisted state; read `localStorage` / `matchMedia` directly when
    creating the signal. `renderToString`
    emits `<Loading>` fallbacks; async or lazy-route trees need
    `await renderToStream(() => <App />)` (one consumer: `pipe` / `pipeTo` / `readable`).
    When the app owns the document, emit `<HydrationScript />` once before app markup;
    extra roots get a distinct `renderId`. Import `GET` from
    `@solidjs/web/server-functions`, never `@solidjs/start`. `httpStatus` /
    `httpHeader` are scope *declarations* (call them bare in a component or
    fallback body), not event-time mutations. `JSON.stringify(store)`
    / `structuredClone(store)` without `snapshot(store)` can throw or leak proxies. Async SSR
    without `<Loading>` *works* but blocks the HTML shell until every read settles — wrap
    reads, or stream with `renderToStream`. A read that must be in the first HTML (SEO,
    link previews) takes `{ deferStream: true }` on its memo; keep the boundary. `pipe` / `pipeTo` / `readable` each consume
    a stream render — use exactly one. `createRoot` is for tests, libraries, and
    non-render entry points; inside a component let `render` / the component owner
    own the scope (a root created under an owner is disposed with it — detach on purpose
    with `runWithOwner(null, () => createRoot(...))`). Async reads inside `<Portal>` start on the client — hoist the
    read above the portal. Navigation-shaped updates (a setter, then async computeds holding previous values)
    do not need core `action` — reach for it only when writes happen *after* async work.
    Invoke actions from handlers, not from memos or effects.
23. **Composition.** Pass `props.children` through when you only render them. Inspect or
    iterate children with `children(() => props.children)` (then `.toArray()`), never a
    setup-time snapshot. Code-split with `lazy(() => import("./X"))` under `<Loading>` —
    not `React.lazy` / `<Suspense>`. Named exports: `lazy(() => import("./pages"), { export: "About" })`
    — `lazy(() => import("./pages").then((m) => ({ default: m.About })))` hydrates wrong
    because the named export is not a call-site literal. Select a component from reactive
    state with `dynamic(() => ...)` from `@solidjs/web`
    (stable identity); `<Dynamic component={...}>` is deprecated (`@deprecated` in the
    types since 2.0.0-rc.9, still shipped in 2.0) <!-- upstream:dynamic-deprecated -->. If the project has `@solidjs/router`, routes are `createRouter({ routes })`
    at module scope — not JSX `<Route>` / `<A>` / `<HashRouter>`. That package's `formAction` /
    `query` are URL-addressable POST forms and a read cache — not core `action` /
    `refresh` from `solid-js` (router `action` / `Action` are deprecated aliases of
    `formAction` / `FormAction` since 2.0.0-next.41, with a dev warning; `useAction` is
    deprecated with no replacement, below) <!-- upstream:router-action-deprecated -->.
    Router mutations: `<form action={save} method="post">`
    (POST only; `.with(id)` binds args into the URL). Validate on the server
    (`throw respond({ issues }, { status: 400 })`); inline errors from `useSubmissions`,
    pending via `form[aria-busy]` CSS. Keep server functions in `src/data/`, not under
    `src/routes` (a `.ts` file there is an API route). Outside a form, call the server
    function (or a core `action`) directly — single flight is the router's: a mounted router
    applies any server function's `revalidate` keys, `redirect()` / `reload()` and
    flight data on every call, so `useAction` wrappers are unnecessary. Every POST
    server-function call is a mutation to it: with no `revalidate` keys the server
    re-collects the current page's reads and the client revalidates every query; a POST
    that changed nothing returns `respond(value, { revalidate: "" })`, reads go through
    `query()` (which switches the function to GET) or `GET(fn)`, and
    `createRouter({ routes, singleFlight: false })` opts the whole app out
    <!-- upstream:router-post-mutation -->. Params arrive decoded (`/users/%E7%8C%AB`
    gives `params.id === "猫"`; `Router.paths` encodes on the way out); `useInRouter()`
    tells a component whether a router is mounted. Cache
    reads: `query(fn, "name")` then `createMemo(() => getUser(id()))`; after a mutation
    `revalidate(getUser.key)`. Do not wrap mutations in `query` (an undeclared server
    function becomes GET). `Router.paths` is not the current location (`useLocation` /
    `useParams`); search params via `useSearchParams` (merging setter; typed with a route
    `search` schema + path node). A route `preload` *starts* reads and returns nothing —
    `preload: ({ params }) => void getProduct(params.id)` (wrap the route in `defineRoute`
    to type `params`) — and the page reads the same query in a memo:
    `createMemo(() => getProduct(props.params.id))`. `props.data` is whatever `preload`
    returned when the route first matched: it does not follow param changes (and an async
    `preload` makes it a Promise), so return a value only for data that stays fixed while
    the route is matched. Link warming is opt-in: route code and `preload` run ahead of
    the click only with a strategy — `createRouter({ routes, preloadLinks: intentPreload() })`
    for hover/focus/touch (none by default; a boolean `preloadLinks` is TS2322 and preloads
    nothing). Opt a link out with the string `preload="false"` — `preload={false}` removes
    the attribute and opts nothing out.
    <!-- upstream:preload-links-opt-in --> One router instance —
    Solid Router does not support nested `<Router>` / nested `createRouter`.
    In-app navigation is `useNavigate` or `<a href={Router.paths...}>`, not
    `window.location` / `history.pushState`. Link state needs no component code:
    `aria-current` (same path and same query) and `data-active` (path prefix, the
    root exact-only) are automatic; `data-pending` is opt-in via
    `createRouter({ links: pendingLinks })`. Style them in CSS — nav highlighting on
    `data-active` (a nav link to `/products` loses `aria-current` on
    `/products?page=2`); `useLinkState` /
    `useIsRouting` in JSX — never hand-rolled `location.pathname` comparisons.
    <!-- upstream:pending-links-opt-in --> Trusted identity is
    `getRequestEvent()`, never a caller-supplied user id. Unscripted (no-JS) POST
    forms use a router `formAction` over a `(form: FormData)` server function (the post
    arrives as one `FormData`; other signatures make `action={save}` TS2322) —
    `<form action={save} method="post">` — not the
    function's `.url` and not a hand-built `/_server/` path: a bare `"use server"`
    function has no typed `.url` (TS2339). `.url` is typed only on `GET()` / `live()`
    references, for `method="get"` search forms. Client history adapters do not select the SSR URL — pass
    `<Router url={request.url}>` (or rely on the request event). Secrets belong in
    `virtual:env/server`, never the `client` env map / `import.meta.env`. Document head is
    `<Title>` / `<Meta>` from `@solidjs/meta` with **no** `MetaProvider`. A static
    `<title>` in the document shell is the fallback; do not hardcode other tags
    (`<meta name="description">`) that Solid Meta should manage.
    Success metadata is `return respond(value, { status: 201, headers })` from a
    `"use server"` function, not `Response.json` — a raw `Response` is HTTP-handler control
    flow; scripted callers should receive the value. A *returned* `respond()` resolves the
    call whatever its status, so a failure is `throw respond(body, { status: 400 })`. Production sanitizes every thrown value that
    crosses the wire — server-function throws **and** SSR render errors (an `<Errored>`
    fallback printing `err().message` shows `"Internal Server Error"` in a production
    server render) <!-- upstream:ssr-error-sanitized --> — so intentional client-facing failures are `markSafeError(...)` or
    `throw respond(body, { status })`. Reads are function calls too (`await getUser(id)`
    on a `GET()`-declared read; the method mirrors the operation). `redirect()` /
    `reload()` are signals for an integration: Solid Router's `formAction` / `query`, the
    no-JS form post, and (since router 2.0.0-next.41) the mounted router's single-flight
    hook on any direct server-function call apply them. Without a mounted router a direct
    caller — a core `action`, a handler, a plain memo — never gets your data: it receives
    the raw `Response` as the resolved value (typed as your data, no navigation); with one,
    the hook navigates and the call resolves to `null`. So guards `throw redirect("/sign-in")`
    only in a routed app; without the router, `throw respond(null, { status: 401 })`
    (the call rejects) or return a value and navigate in the caller. `redirect()` /
    `respond()` take `revalidate` like `reload()`. Cache GET reads with
    `Cache-Control` on that response (the default is `no-store`), not a hand-rolled
    Solid cache. HTTP does not enforce TypeScript —
    validate inside the function; do not invent tRPC / RPC type-gen.
    Locals only the `"use server"` body reads (db, secrets) stay off the client.
    Do not add an API-route file just to wrap a database call — `"use server"`
    is the RPC. During SSR the call is in-process (no HTTP). After a mutation, `reload` /
    `revalidate` / single-flight — never a client `fetch` or an `onSettled` /
    `hydrate` refetch to "refresh the page". In-flight Promises serialize as
    Promises; `live()` embeds the first value in HTML and continues the stream on
    the client. Do not delay `renderToStream` for visual order (`<Reveal>` owns
    display). Do not write subscribe/unsubscribe in the component around `live()`.
    When the app has a server bundle (`ssr` or server functions), production is
    `handleRequest(request)` from the built `dist/server/server.js` (or its
    Fetchable `fetch`); platform Vite plugins adopt that handler. Node: set
    `start: { node: true }` and run `node dist/server/node.js` (serves `dist/client`,
    reads `PORT` / `HOST`; its exported `listener` mounts in an existing Express /
    Fastify server) — `server.js` is only the handler module. Client-only start mode is static `dist/client` —
    there is no handler to wrap. Request middleware is
    `start: { middleware: "./src/middleware.ts" }`, not Express `app.use`: default export
    `(event, next) => Response` (`StartMiddleware`), request at `event.request`, `next()`
    with no arguments <!-- upstream:start-middleware-event -->. Do not return
    components from `"use server"` unless the project already enabled the
    experimental `serverFunctions.components` flag. Server-function arguments are JSON:
    send `Date` / `Map` / `Set` as ISO strings / arrays (they throw otherwise; one `File` /
    `Blob` / `FormData` argument travels natively). `enableRichArguments()` from
    `@solidjs/web/server-functions/rich-args` (at `src/App.tsx` module scope) lifts that
    (its import builds cleanly since 2.0.0-rc.10 — a `resolve.dedupe: ["@solidjs/web"]`
    workaround left from rc.9 is no longer needed) <!-- upstream:rich-args-vite-build https://github.com/solidjs/solid/issues/3627 -->. Declare live reads as `live(fn)` —
    it implies `GET` since 2.0.0-rc.17 (`live(GET(fn))` is the same declaration, `live()`
    outermost) <!-- upstream:live-implies-get -->; an undeclared async iterable still producing while a document
    renders is `[SSR_UNDECLARED_LIVE_SOURCE]` in dev. A plain `async function*` server function is an event stream on
    one connection (no reconnect when it drops); `live()` is one value that changes over
    time and reconnects. `live()` connection state is
    `source.onstatus` (`"connected"` / `"reconnecting"` / `"closed"`), never a
    field in the yielded value. Sibling `<Loading>` reveal order is `<Reveal>`
    (`collapsed` suppresses tail skeletons under sequential order).

## Official lint: eslint-plugin-solid (Solid 2.0 config) alongside this kit

`eslint-plugin-solid` now supports Solid 2.0: use the `v2` (or `v2-strict`) config —
`import solid from "eslint-plugin-solid/configs/v2"` — which sets
`settings: { solid: { version: 2 } }` and enables the Solid 2 rules
(`solid/removed-api`, `solid/no-single-arg-create-effect`,
`solid/no-store-mutation-outside-setter`, `solid/no-write-in-pure-computation`, the
server-function rules). <!-- upstream:eslint-plugin-solid-v2 --> Pin the minor
(`"eslint-plugin-solid": "~0.20.1"`; pre-1.0, minor releases may change rules/configs —
`^0.20.1` is the same range and equally fine; `doctor` floors the version, it does
not cap the range).
The `recommended` / `typescript` configs carry no version setting and still analyze
Solid 1.x — on Solid 2 code they misread two-phase `createEffect`, writable
derivations (`createSignal(fn)`), and draft setters, so never wire those here;
`solid2-kit doctor` flags a lint config with no v2 preset and no
`settings.solid.version: 2`, and floors the plugin version. With Oxlint there is no
preset to import: add the plugin to `jsPlugins`, enable individual `solid/*` rules,
and set `"settings": { "solid": { "version": 2 } }` (ESLint itself is an optional
peer, so Oxlint needs no ESLint install). <!-- upstream:eslint-plugin-solid-v2 -->

The plugin and this kit are complements, not substitutes. The plugin is an AST
analyzer (scope-aware reactivity/import checks, autofixes); `solid2-kit check` is the
mechanical pattern gate over the source directory (default `src/`) and `doctor`
covers project wiring; Solid's dev diagnostics / attribution cover runtime behavior
neither static tool can see. Keep all of them: a finding from any layer is an error
to fix, not a reason to disable another layer.

| Lint rule | In the v2 config | Kit coverage |
|---|---|---|
| `solid/no-destructure` | enabled | rule 1 + `solid2-kit check` |
| `solid/reactivity` | enabled (version-aware) | rules 2–3 (+ Solid 2 dev-mode warnings) |
| `solid/components-return-once` | enabled | rule 15 |
| `solid/no-react-specific-props` | enabled | rule 5 + `solid2-kit check` |
| `solid/no-react-deps` | off — dependency arrays are not a Solid 2 form | rule 8 + `solid2-kit check` react-hook check |
| `solid/prefer-for` | enabled — `{list().map}` still renders | rule 7 + `solid2-kit check` |
| `solid/prefer-show` | off — narrowing default, not a lint error | rule 17 + `solid2-kit check` |
| `solid/no-innerhtml` | enabled | rule 16 |
| `solid/style-prop` | enabled | rule 5 + `solid2-kit check` |
| `solid/imports` | enabled (version-aware paths) | banned-API table + `solid2-kit check` |
| `solid/event-handlers` | enabled (version-aware) | rule 6 |
| `solid/jsx-no-undef`, `solid/jsx-no-duplicate-props` | enabled | project typecheck |
| `solid/prefer-classlist` | off — `classList` removed (a compile error since 2.0.0-rc.17) | `solid2-kit check` bans `classList` |
| `solid/no-unknown-namespaces` | enabled (version-aware) — `on:`/`use:`/`attr:` removed in 2.0 (`prop:` remains); compile errors on native elements since 2.0.0-rc.17 <!-- upstream:removed-attribute-compile-error --> | banned-API table + `solid2-kit check` |
| `solid/no-proxy-apis` | off — Solid 2 requires Proxy | not carried |

## Banned Solid 1.x APIs (Solid 2 replacements)

| Never write (Solid 1.x) | Write instead (Solid 2) |
|---|---|
| `import ... from "solid-js/store"` or `"solid-js/web"` | stores/`merge`/`omit` from `"solid-js"`; `render`/`hydrate`/`Portal`/`Dynamic` from `"@solidjs/web"` |
| `import type { JSX } from "solid-js"` | `solid-js` exports no `JSX` namespace: markup types are `JSX.Element` from `"@solidjs/web"` (with `JSX.IntrinsicElements`, `JSX.CSSProperties`) or `Element` from `"solid-js"` — import the latter as `type Element as SolidElement` where the DOM `Element` is also used, or it shadows it <!-- upstream:jsx-namespace-absent --> |
| `createResource` | async `createMemo` + `<Loading>`/`<Errored>`; `refresh()`, `latest()`, `isPending()` |
| `createEffect(fn)` (one arg — dev throws `[MISSING_EFFECT_FN]` <!-- upstream:missing-effect-fn -->), `on(...)`, `createTrackedEffect` (deprecated in 2.0) <!-- upstream:tracked-effect-deprecated --> | `createEffect(compute, apply)`; deps belong in `compute`; one-time DOM work is `onSettled` |
| `onMount` | `onSettled(() => { ...; return cleanup })` — return the cleanup; `onCleanup`, memo/effect creation, and `flush()` throw inside the callback |
| `batch(...)` | delete it — writes auto-batch; `flush()` only to observe synchronously |
| `<Suspense>`, `<ErrorBoundary>`, `<SuspenseList>` | `<Loading>`, `<Errored>` (fallback gets an error *accessor*), `<Reveal>` |
| `<Index>` | `<For keyed={false}>` |
| `<Ctx.Provider value={...}>` | `<Ctx value={...}>` |
| `setState("a", "b", value)` path setters, `setState({ a })` merges, `produce(...)` | draft setter: `setState(draft => { ... })` (the others throw `fn is not a function`) |
| `mergeProps` / `splitProps` / `unwrap` | `merge` / `omit` / `snapshot` |
| `classList={...}` | `class` object/array form |
| `createMutable`, `modifyMutable` | `createStore` + draft setters (direct writes to the store are ignored; dev warns `[STORE_WRITE_OUTSIDE_SETTER]`) |
| `createComputed`, `createSelector` | `createMemo`, `createProjection` |
| `createDeferred(source, { timeoutMs })` (1.x: a signal that lags by idle time) | `createDeferred(fn)` (2.0: an async memo that may lag its inputs but never leads them; `isPending(deferred)` while it catches up) <!-- upstream:create-deferred-export --> |
| `startTransition`, `useTransition` | automatic held updates + `isPending` |
| `onError` / `catchError` | `<Errored>` or effect bundle `{ effect, error }` |
| `from(...)` / `observable(...)` (the solid-js helpers) | inbound: `from(source)` — the same name in 2.0, but it returns an AsyncIterable for a computation (`createMemo(() => from(source))`), not a signal <!-- upstream:from-source-adapts -->; outbound: split effect |
| `createDynamic(...)`, `<Dynamic component={...}>` (deprecated in 2.0) <!-- upstream:dynamic-deprecated --> | `dynamic(source)` from `@solidjs/web` — `dynamicComponent(source)` from `solid-js` when the source only answers with a component <!-- upstream:dynamic-component-export --> |
| `renderToStringAsync(...)` | `await renderToStream(() => <App />)` (one consumer: `pipe` / `pipeTo` / `readable`) |
| `clearDelegatedEvents` | delete — delegated listeners are scoped to each render root |
| `vite-plugin-solid` / `jsxImportSource: "solid-js"` | `@solidjs/vite-plugin` / `"jsxImportSource": "@solidjs/web"` |
| JSX `<Route>` / `<A>` / `<HashRouter>` / `<Navigate>` / `<FileRoutes>` | `createRouter({ routes })`, `fileRoutes(pageRoutes)` (`fileRoutes` from `@solidjs/router/fs`, `pageRoutes` from `virtual:file-routes`), plain `<a href={Router.paths...}>`, `hashHistory()`; link state via automatic `aria-current` / `data-active` + CSS and opt-in `data-pending` (`links: pendingLinks`), or `useLinkState` in JSX <!-- upstream:pending-links-opt-in --> |
| `useCurrentMatches`, `MemoryRouter` / `createMemoryHistory`, `redirect` / `reload` from `@solidjs/router`, `indexArray` | `useRouteMatches`, `createRouter({ routes, history: memoryHistory("/x") })`, `redirect` / `reload` from `@solidjs/web`, `mapArray(list, fn, { keyed: false })` |
| `createAsync` / `createAsyncStore` / `useSubmission` / router `json()` / `cache()` | `createMemo(() => getUser(id()))`, `useSubmissions`, `respond()` from `@solidjs/web`, `query` |
| `import ... from "@solidjs/start"` / `vinxi` / `h3` / `"use client"` | `GET` from `@solidjs/web/server-functions`; Solid has no `"use client"` |
| `render(<App />, root)` | `render(() => <App />, root)` (same for `hydrate` / `renderToString` / `renderToStream`) |
| `<MetaProvider>` | no provider — render `<Title>` / `<Meta>` / `<Link>` from `@solidjs/meta` anywhere |
| `use:directive`, `on:`/`oncapture:`, `attr:`/`bool:`, `/*@once*/` (the namespaces are compile errors on native elements since 2.0.0-rc.17 <!-- upstream:removed-attribute-compile-error -->; also lowercase `onclick`-style attributes — plain attributes, not events <!-- upstream:lowercase-event-attribute -->) | `ref` callbacks, camelCase `on`-capitalized event props, standard attributes, keep values reactive; `prop:` remains for DOM properties (`prop:indeterminate`, objects/arrays on custom elements — plain props are attributes and stringify) |
| `resource.loading` / `resource.error` | `<Loading>` boundary / `<Errored>` boundary |

When unsure about any API, verify against the official Solid 2.0 docs — fetchable URLs are
listed in `references/official-docs.md` next to the `solid-2` skill. Do not guess from
Solid 1.x or React memory.

`createOwner` is not public API either: since 2.0.0-rc.21 it is typed only through
`solid-js/internal` (a runtime export kept for the renderers) <!-- upstream:create-owner-internal --> — host a
scope with `createRoot()`, pass its `dispose` around as a plain function, and re-enter
with `runWithOwner(owner, …)`.

`createRenderEffect` exists in Solid 2 but is not a default. `storePath`
(the 1.x path-setter migration helper) is no longer exported from `solid-js` as of
2.0.0-rc.9 — convert path setters to draft setters instead of importing it from
`@solidjs/signals`. <!-- upstream:store-path-removed -->

<!-- solid2-agent-kit:solid-rules:end -->

<!-- fallow:agent-install v1 claude-import:start -->
@AGENTS.md
<!-- fallow:agent-install v1 claude-import:end -->
