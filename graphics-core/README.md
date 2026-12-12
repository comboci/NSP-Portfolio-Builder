# Graphics Core source modules

The current server editor assembles its canonical authored modules from
`server/Editor/parts/scripts/nsp-graphics-core-*.js` using
`server/Editor/assemble-editor.cjs`. There is no root standalone
`index.html` in the server-only checkout. The eleven corresponding
`graphics-core/*.js` files are compatibility mirrors, not runtime entry
points. Their bytes match the authored parts except for the initial LF of
the server part. Other standalone helpers in this directory are outside the
eleven-module mirror check.

Edit the canonical server part and its matching mirror together. Keep script
IDs and order stable. Run `node scripts/verify-graphics-core-parity.cjs`
for a source-only parity check against the assembled server editor. This
does not run the application, build, deploy or prove runtime correctness.
