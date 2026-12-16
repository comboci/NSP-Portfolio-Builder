#!/usr/bin/env python3
"""Read-only SQLite integrity check for NSP Portfolio Builder server schema 3 and legacy native storage.

Usage: python scripts/sqlite-audit.py "/path/to/storage/portfolio.sqlite3"
Close the desktop app before running a filesystem-level database/asset backup.
"""
import argparse
import json
import sqlite3
from pathlib import Path

EXPECTED = {
    "workspace_projects", "workspace_portfolios", "workspace_pages",
    "shared_template_context", "shared_templates", "shared_styles",
    "global_template_dependencies", "asset_files", "image_files",
    "image_project_owners", "image_public_catalog", "image_usage_edges",
    "image_backup_refs", "projects", "images", "templates", "pages",
    "image_refs", "scene_entities", "scene_links", "backups",
    "named_backups", "schema_migrations", "storage_format_meta",
    "image_page_private_refs", "image_page_public_refs",
    "image_template_public_refs", "automatic_backup_asset_refs",
    "named_backup_asset_refs", "reference_migration_issues",
    "style_page_element_refs", "style_template_element_refs",
    "style_reference_issues",
    "design_scenes", "design_scene_layers", "design_scene_groups",
    "design_scene_elements", "design_scene_template_links",
    "design_scene_projection_issues",
    "workspace_write_revision",
}


# Matches the deployed server schema-3 identity, not the native migration count.
SERVER_APPLICATION_ID = 1314082896
SERVER_SCHEMA_VERSION = 3
SERVER_COLUMNS = {
    "PB_Schema": "Version AppliedAtUtc",
    "PB_Workspace": "Id Revision Payload UpdatedAtUtc UpdatedBy LastDiskOperation",
    "PB_Project": "Id Name Position UpdatedAtUtc",
    "PB_Portfolio": "ProjectId Id Name Position",
    "PB_Page": "ProjectId PortfolioId Id Title Position PagePayload PageRevision",
    "PB_Asset": "Sha256 MediaType Bytes CreatedAtUtc",
    "PB_ProjectAsset": "ProjectId AssetSha256",
    "PB_Backup": "Id Name WorkspaceRevision Payload CreatedBy CreatedAtUtc RawOnly",
}
SERVER_PRIMARY_KEYS = {
    "PB_Schema": ("Version",), "PB_Workspace": ("Id",), "PB_Project": ("Id",),
    "PB_Portfolio": ("ProjectId", "Id"), "PB_Page": ("ProjectId", "PortfolioId", "Id"),
    "PB_Asset": ("Sha256",), "PB_ProjectAsset": ("ProjectId", "AssetSha256"), "PB_Backup": ("Id",),
}
SERVER_FOREIGN_KEYS = {
    "PB_Portfolio": {("PB_Project", ("ProjectId",), ("Id",), "CASCADE")},
    "PB_Page": {("PB_Portfolio", ("ProjectId", "PortfolioId"), ("ProjectId", "Id"), "CASCADE")},
    "PB_ProjectAsset": {
        ("PB_Project", ("ProjectId",), ("Id",), "CASCADE"),
        ("PB_Asset", ("AssetSha256",), ("Sha256",), "NO ACTION"),
    },
}


def audit_server(conn: sqlite3.Connection, present: set, application_id: int) -> dict:
    version = conn.execute("PRAGMA user_version").fetchone()[0]
    missing = sorted(SERVER_COLUMNS.keys() - present)
    missing_columns, missing_primary_keys, missing_relationships = {}, [], []
    for table in sorted(SERVER_COLUMNS.keys() & present):
        table_info = conn.execute(f'PRAGMA table_info("{table}")').fetchall()
        columns = {row[1] for row in table_info}
        primary_key = tuple(row[1] for row in sorted(table_info, key=lambda row: row[5]) if row[5])
        if primary_key != SERVER_PRIMARY_KEYS[table]:
            missing_primary_keys.append(table)
        absent = sorted(set(SERVER_COLUMNS[table].split()) - columns)
        if absent:
            missing_columns[table] = absent
        if table in SERVER_FOREIGN_KEYS:
            groups = {}
            for row in conn.execute(f'PRAGMA foreign_key_list("{table}")'):
                groups.setdefault(row[0], []).append(row)
            relationships = set()
            for group in groups.values():
                group.sort(key=lambda row: row[1])
                relationships.add((group[0][2], tuple(row[3] for row in group),
                                      tuple(row[4] for row in group), group[0][6]))
            if not SERVER_FOREIGN_KEYS[table] <= relationships:
                missing_relationships.append(table)
    errors = []
    if application_id != SERVER_APPLICATION_ID:
        errors.append("Unexpected server application_id")
    if version != SERVER_SCHEMA_VERSION:
        errors.append("Unsupported server user_version")
    report = {
        "database_kind": "portfolio_server_sqlite",
        "application_id": application_id,
        "sqlite_schema_version": version,
        "integrity_check": conn.execute("PRAGMA integrity_check").fetchone()[0],
        "foreign_key_violations": conn.execute("PRAGMA foreign_key_check").fetchall(),
        "missing_tables": missing,
        "missing_columns": missing_columns,
        "tables_missing_required_primary_keys": missing_primary_keys,
        "tables_missing_required_foreign_keys": missing_relationships,
        "schema_errors": errors,
    }
    if not missing and not missing_columns:
        schema_versions = [row[0] for row in conn.execute("SELECT Version FROM PB_Schema ORDER BY Version")]
        report["schema_migrations"] = schema_versions
        if schema_versions != list(range(1, SERVER_SCHEMA_VERSION + 1)):
            errors.append("Unexpected server schema migration ledger")
        report["counts"] = {
            table: conn.execute(f'SELECT COUNT(*) FROM "{table}"').fetchone()[0]
            for table in sorted(SERVER_COLUMNS)
        }
    report["ok"] = (report["integrity_check"] == "ok" and not report["foreign_key_violations"]
                    and not (missing or missing_columns or missing_primary_keys or missing_relationships or errors))
    return report


def audit(db_path: Path) -> dict:
    if not db_path.is_file():
        raise FileNotFoundError(db_path)
    # Never create or change an existing user database during inspection.
    conn = sqlite3.connect(db_path.resolve().as_uri() + "?mode=ro", uri=True)
    try:
        conn.execute("PRAGMA query_only=ON")
        present = {row[0] for row in conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table'"
        )}
        application_id = conn.execute("PRAGMA application_id").fetchone()[0]
        if application_id == SERVER_APPLICATION_ID or present.intersection(SERVER_COLUMNS):
            return audit_server(conn, present, application_id)
        missing = sorted(EXPECTED - present)
        report = {
            "sqlite_schema_version": conn.execute("PRAGMA user_version").fetchone()[0],
            "integrity_check": conn.execute("PRAGMA integrity_check").fetchone()[0],
            "foreign_key_violations": conn.execute(
                "PRAGMA foreign_key_check"
            ).fetchall(),
            "missing_tables": missing,
        }
        legacy_identity = {"storage_format_meta", "workspace_projects", "workspace_write_revision"}
        if not present.intersection(legacy_identity):
            report["database_kind"] = "unrecognized_sqlite"
        if not missing:
            report["counts"] = {table: conn.execute(
                f'SELECT COUNT(*) FROM "{table}"'
            ).fetchone()[0] for table in sorted(EXPECTED)}
            report["orphan_backup_image_refs"] = conn.execute(
                """
                SELECT COUNT(*) FROM image_backup_refs r
                WHERE (r.backup_kind='automatic'
                   AND NOT EXISTS (SELECT 1 FROM backups b WHERE b.id=r.backup_id))
                   OR (r.backup_kind='named'
                   AND NOT EXISTS (SELECT 1 FROM named_backups b WHERE b.id=r.backup_id))
                   OR r.backup_kind NOT IN ('automatic','named')
                """
            ).fetchone()[0]
            # The canonical payloads are in workspace_pages/shared_templates.
            # A missing projection indicates an incomplete N-05 upgrade/save.
            report["pages_without_scene_projection"] = conn.execute(
                """
                SELECT COUNT(*) FROM workspace_pages p
                WHERE NOT EXISTS (
                    SELECT 1 FROM design_scenes s
                    WHERE s.owner_kind='page'
                      AND s.project_id=p.project_id
                      AND s.portfolio_id=p.portfolio_id AND s.page_id=p.id
                )
                """
            ).fetchone()[0]
            report["templates_without_scene_projection"] = conn.execute(
                """
                SELECT COUNT(*) FROM shared_templates t
                WHERE NOT EXISTS (
                    SELECT 1 FROM design_scenes s
                    WHERE s.owner_kind='template'
                      AND s.template_kind=t.kind AND s.template_id=t.id
                )
                """
            ).fetchone()[0]
            report["historical_scene_projection_issues"] = conn.execute(
                "SELECT COUNT(*) FROM design_scene_projection_issues"
            ).fetchone()[0]
            report["workspace_revision"] = conn.execute(
                "SELECT revision FROM workspace_write_revision WHERE id=1"
            ).fetchone()[0]
            report["pages_with_invalid_revision"] = conn.execute(
                "SELECT COUNT(*) FROM workspace_pages WHERE revision < 0"
            ).fetchone()[0]
            report["style_reference_migration_issues"] = conn.execute(
                "SELECT COUNT(*) FROM style_reference_issues"
            ).fetchone()[0]
            # Historical entries are diagnostic, not automatically a current FK error.
            report["orphan_usage_assets"] = conn.execute(
                """
                SELECT COUNT(*) FROM image_usage_edges e
                WHERE NOT EXISTS (SELECT 1 FROM asset_files f WHERE f.hash=e.asset_hash)
                """
            ).fetchone()[0]
            # The migration ledger preserves unresolved pre-V116 relationships.
            # This is historical evidence; current graph checks are independent.
            report["historical_migration_issues"] = conn.execute(
                "SELECT COUNT(*) FROM reference_migration_issues"
            ).fetchone()[0]
            report["unmapped_legacy_backup_refs"] = conn.execute(
                """
                SELECT COUNT(*) FROM image_backup_refs e
                WHERE NOT EXISTS (
                    SELECT 1 FROM automatic_backup_asset_refs r
                    WHERE e.backup_kind='automatic' AND e.backup_id=r.backup_id
                      AND e.asset_hash=r.asset_hash
                ) AND NOT EXISTS (
                    SELECT 1 FROM named_backup_asset_refs r
                    WHERE e.backup_kind='named' AND e.backup_id=r.backup_id
                      AND e.asset_hash=r.asset_hash
                )
                """
            ).fetchone()[0]
            report["unmapped_legacy_image_usage"] = conn.execute(
                """
                SELECT COUNT(*) FROM image_usage_edges e
                WHERE NOT EXISTS (
                    SELECT 1 FROM image_page_private_refs r
                    WHERE e.owner_kind='page' AND e.scope_id=r.project_id
                      AND e.owner_id=r.portfolio_id || '/' || r.page_id
                      AND e.image_id=r.image_id AND e.asset_hash=r.asset_hash
                ) AND NOT EXISTS (
                    SELECT 1 FROM image_page_public_refs r
                    WHERE e.owner_kind='page' AND e.scope_id=r.project_id
                      AND e.owner_id=r.portfolio_id || '/' || r.page_id
                      AND e.image_id=r.image_id AND e.asset_hash=r.asset_hash
                ) AND NOT EXISTS (
                    SELECT 1 FROM image_template_public_refs r
                    WHERE e.scope_id='@global' AND e.owner_kind=r.template_kind
                      AND e.owner_id=r.template_id
                      AND e.image_id=r.image_id AND e.asset_hash=r.asset_hash
                )
                """
            ).fetchone()[0]
        report["ok"] = (
            report["integrity_check"] == "ok"
            and not report["foreign_key_violations"]
            and not missing
            and report.get("orphan_backup_image_refs", 0) == 0
            and report.get("orphan_usage_assets", 0) == 0
            and report.get("unmapped_legacy_backup_refs", 0) == 0
            and report.get("unmapped_legacy_image_usage", 0) == 0
            and report.get("pages_without_scene_projection", 0) == 0
            and report.get("templates_without_scene_projection", 0) == 0
            and report.get("pages_with_invalid_revision", 0) == 0
        )
        return report
    finally:
        conn.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("database", type=Path, help="Path to portfolio.sqlite3")
    args = parser.parse_args()
    try:
        result = audit(args.database)
        print(json.dumps(result, indent=2, ensure_ascii=False))
    except (OSError, sqlite3.Error) as exc:
        parser.exit(2, f"SQLite audit failed: {exc}\n")
    raise SystemExit(0 if result["ok"] else 1)
