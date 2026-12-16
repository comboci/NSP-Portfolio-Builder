# RR-370 — ordinary durable SQLite operation receipts

Two independent exact V420 Kestrel processes used separate real SQLite clones from the same disposable synthetic seed. Each ran 512 ordinary sequential workspace-title saves with distinct operation IDs, and replayed eight exact prior successful requests after two normal process restarts. No parallel writes, malformed requests, deletion, cleanup, or retention policy changes. The initial lab setup with a VACUUM output in the wrong journal mode correctly refused health; both measured runs first set WAL on their separate clones.

| Run | Stage | Receipt rows | Table+PK pages (KiB) | Main DB (KiB) | HTTP write p50/p95 (ms) | HTTP workspace p50/p95 (ms) |
|---|---:|---:|---:|---:|---:|---:|
| A | 32 | 32 | 16 | 152 | 23.54/114.26 | 14.61/38.01 |
| A | 128 | 128 | 36 | 152 | 19.12/47.81 | 6.72/12.31 |
| A | 256 | 256 | 64 | 176 | 24.39/50.54 | 6.75/9.19 |
| A | 512 | 512 | 108 | 220 | 12.95/27.52 | 3.22/9.94 |
| B | 32 | 32 | 16 | 152 | 14.95/21.95 | 6.51/8.39 |
| B | 128 | 128 | 36 | 152 | 16.10/27.84 | 6.74/8.63 |
| B | 256 | 256 | 64 | 176 | 18.18/33.06 | 7.77/8.95 |
| B | 512 | 512 | 112 | 224 | 16.23/27.18 | 3.25/4.42 |

Both start at live revision 1187 with zero receipts and end at 1699 and 512 receipts. Replays after restarts return the original committed revision (including 1188) without a second mutation, verified by unchanged SQLite revision, workspace payload digest and ledger counts. Direct lookups use the operation-ID index. In both runs the WAL length was zero at sampled, idle points; this says nothing about transient WAL during a transaction or with concurrent readers. The per-run JSON contains startup and first-workspace samples, which are too few and affected by cache/worker state; no startup speedup, performance SLA, or unbounded/production extrapolation is claimed.

Source review: PortfolioSqlStore.cs lines 181–204 checks receipts under the same transaction and requires both original base revision and exact payload hash; lines 292–304 writes the receipt and commits workspace atomically. No pruning policy was exercised or proposed; exact restart retries remain verified. All operations were nonvisual HTTP/SQLite measurements.
