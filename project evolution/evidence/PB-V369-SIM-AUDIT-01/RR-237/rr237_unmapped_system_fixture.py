"""Synthetic extra system name, restricted to the existing isolated fixture listener."""
import json
import office_fixture as base
original_rows = base.rows

def additional_label_rows(entity, config):
    rows = original_rows(entity, config)
    if entity == 'projects':
        for row in rows:
            if row['id'] == 1007:
                row['systemIds'] = list(row.get('systemIds', [])) + [9901]
                row['systemNames'] = list(row.get('systemNames', [])) + ['QA AUX SYSTEM']
    return rows

base.rows = additional_label_rows
if __name__ == '__main__':
    with base.ThreadingHTTPServer(('127.0.0.1', base.PORT), base.Handler) as server:
        print(json.dumps({'ready': 'synthetic-only', 'fixture': 'RR-237 unmapped extra label'}), flush=True)
        server.serve_forever()
