# Editor architecture and source composition

PFB-AUD-07, unified product V363 / persistence schema 3.

## Runtime contract

The native MSBuild assembler and the Node verification assembler share an explicit, fixed composition contract. The source template binds the browser version from the project Version (native) / deployment manifest (Node). The server checks that the generated version matches the compiled assembly, then binds exactly one provider metadata slot. Supported providers are SQL Server and SQLite; unknown values fail closed.

The server no longer patches business logic, event handlers, storage functions, UI labels, selection implementation or hashing code by searching JavaScript/CSS text. It still structurally externalizes the named JS/CSS blocks to content-addressed assets and verifies map descriptors, as introduced by AUD-06. Those operations preserve the exact body bytes; they are not behavior rewrites. The provider meta slot and generated release version are intentional data bindings.

## Ownership and ordering

| Source owner | Explicit dependencies / responsibilities |
|---|---|
| app-bootstrap.js | workspace-model.js fragment, model initialization and existing application state/navigation |
| editor-engine.js | editor-inspector.js and editor-pointer.js fragments, in original lexical scope/order |
| v74-storage.js | workspace-client.js then NspServerStorage adapter; owns CAS revision, queue, receipts, recovery and immutable per-operation delete scope |
| storage-bridge.js | immutable transport factory and page/full-write planning; never overrides editor functions or revisions |
| v265-repository-projects.js | repository-bridge.js scoped fragment, server ZIP transport and managed deletion |
| v137-page-first-model.js | authored My Components view, guarded navigation, component actions |
| v222-navigation-print.js | final Operations menu and existing print lifecycle |
| page-renderer.js / v228-flow-engine.js | authored selection optimization and shared HTTP-compatible SHA-256 |

Scoped fragments are allowlisted by owner and order. Missing, duplicate, reordered, nested or foreign fragments fail assembly. They are not independent ECMAScript modules yet; preserving the original closure avoids altering legacy rendering, events and model semantics. Do not copy fragment files into the runtime directory or load them individually. Use readEditorPart() from assemble-editor.cjs for source tests of a composed owner.

## Remaining debt / acceptance

The legacy classic-script global state (state, selected, tab, render, go, V13), ordered wrappers and shared editor closure are not completely eliminated. Do not introduce new implicit overrides; use explicit adapters and capture/revalidate ownership across asynchronous actions. A future module conversion must have real browser, print, ZIP, Save/Open, SQL Server/SQLite and navigation regression evidence. No schema migration, new npm dependency or deployment policy change was introduced.

Manual qualification: run the existing server and browser workflows, the editor-architecture and assembly Node tests, and native MSBuild/publish artifact parity before acceptance. A source-only result is not operational acceptance.
