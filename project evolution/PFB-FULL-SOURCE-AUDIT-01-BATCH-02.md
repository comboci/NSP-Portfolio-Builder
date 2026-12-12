# PFB-FULL-SOURCE-AUDIT-01 / Batch 02 — Asset integrity (SOURCE CANDIDATE)

Baseline: `9501e32bd0728b76609d2dc02ca3c684acc9cae7`. Version remains V363.

- Direct asset upload validates the exact project identity under the database transaction before physical persistence, using explicit binary comparison on both providers (SQL Server also compares byte lengths).
- Direct and inline writes now share the same metadata registration and immutable-file SHA-256/length verification. A damaged pre-existing file is never silently accepted or overwritten. A transaction rejection does not add a project-asset relation.
- Direct GET validates the registered length and SHA-256, then serves the verified stream itself (range support retained), instead of reopening the path. A missing or corrupt registered file is reported as unavailable; an unknown digest remains not found.
- Added SQL/SQLite API regressions for missing and case-mismatched owner, byte-identical repeat upload, verified normal/range read, same-length corruption, rollback of association and restoration of fixture bytes. The existing test fixture is isolated; these tests have not been executed.
- Limitations: direct GET now hashes the file before returning it; benchmark this I/O cost. File system and relational transactions are not one atomic resource: a valid immutable file can remain after a DB commit failure, and normal inline compaction can still precede CAS. Safe reference-aware orphan reconciliation/retention, upload decoding, storage quotas, and reference-only workspace payloads remain open. No automatic file deletion or database schema change. No Build, Publish, Actions, operational database, or IIS activity.
