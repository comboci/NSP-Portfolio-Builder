# V354 editor source split — behavior-preserving checkpoint

Baseline: `a6b89b706464ae1627caa218279bf9a4a9baac06` (Browser V354 / Server 0.4.10). This is source modularization only; the ten requested V355 review items are deliberately deferred until owner runtime acceptance.

- The former 11,293,508-byte template is replaced by a 14,782-byte ordered HTML skeleton and 139 named script, style and data modules in `server/Editor/parts/`. The two large map blocks refer to the existing canonical vector JSON files in `docs/map-sources`; no duplicate map payload is committed. Original inline tag attributes, ordering, scopes, and whitespace are preserved. The existing V354 server overlay and its patch anchors remain untouched.
- The native `EditorAssembly.targets` task assembles `EditorSource/index.html` under the SDK intermediate directory before `AssignTargetPaths`, without launching Node, an extra build, restore, or application process. Unchanged output bytes retain their timestamp. Only the assembled runtime HTML is linked for output and publish; the source modules are not runtime downloads. `assemble-editor.cjs` implements the same include contract for source checks and authoring tools.
- `prepare-iran-map.cjs` now refreshes the canonical map data and the designated authored modules without rewriting the skeleton. Source, publish and native-item verification scripts resolve the assembled template. The old tray test expected a Convert To item already removed before V354; its assertion now checks the actual V354 Refresh action and absence of that old item. No production behavior was changed to satisfy the test.

## Source parity evidence

Original Git blob: `c703640d1477914946a2c48ec943c481bb70f83f`.
Original and Node-assembled HTML SHA-256: `27b5ab1ede9b1c1e312d6c3ae9ed12314b345dc5826a50d529bf5b6d05bff0fc` (11,293,508 bytes). The original ZIP template matched the Git blob; the Node assembly was compared byte-for-byte. Canonical vector Git blobs and all 139 module Git blob hashes plus the skeleton were checked against the source split. This is a source-level equivalence check, not a runtime acceptance claim.

Reproduce the checkpoint:

```sh
node server/Editor/assemble-editor.cjs --expect-sha256 27b5ab1ede9b1c1e312d6c3ae9ed12314b345dc5826a50d529bf5b6d05bff0fc
node scripts/static-check.cjs --browser
node scripts/verify-native-build-policy.cjs
node --test server/Editor/*.test.cjs scripts/verify-publish-artifacts.test.cjs
```

The exact baseline hash is a checkpoint reference, not a permanent requirement for future intentional editor changes. Native .NET 10 task compilation, publish byte comparison, Windows/GWD runtime and database acceptance remain owner tests. Verify that the produced `EditorSource/index.html` has the baseline hash and that V354 launches with existing page editing, data contexts, components, maps, project save/reopen and export unchanged. Do not begin V355 behavior changes until this checkpoint is accepted.
