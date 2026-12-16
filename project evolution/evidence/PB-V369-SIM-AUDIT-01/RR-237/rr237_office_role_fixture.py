"""RR-237 authorized socket-loopback fixture; deliberately omit selected roles."""
import hashlib
import json
import office_fixture as base

base.IMAGE_ROWS.clear()
for project in range(1001, 1041):
    base.IMAGE_ROWS[project] = []
    for ix, (role, width, height, color) in enumerate((
        ('large', 640, 420, (205, 27, 38)),
        ('small', 100, 80, (20, 167, 61)),
        ('square', 128, 128, (39, 73, 208)),
        ('rectangle', 320, 100, (217, 152, 15)),
    ), 1):
        if project == 1040 or (project, role) in ((1010, 'square'), (1020, 'large')):
            continue
        binary = base.png(width, height, ((color[0] + project) % 256, *color[1:]))
        meta = dict(role=role, managedFileId=project * 10 + ix, name=f'synthetic-{project}-{role}.png',
                    contentType='image/png', sizeBytes=len(binary), width=width, height=height)
        base.IMAGE_ROWS[project].append((meta, binary))

if __name__ == '__main__':
    with base.ThreadingHTTPServer(('127.0.0.1', base.PORT), base.Handler) as server:
        print(json.dumps({'ready': 'synthetic-only', 'fixture': 'RR-237 independent generated media',
                          'present': sum(map(len, base.IMAGE_ROWS.values())),
                          'imageDigests': {str(k): {m['role']: hashlib.sha256(b).hexdigest() for m, b in v}
                                           for k, v in base.IMAGE_ROWS.items()}}), flush=True)
        server.serve_forever()
