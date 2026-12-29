# Quarantined: `lib/mongoDB.js`

**Status:** Not ported; do not activate.

This source implements MongoDB-backed persistence, including a legacy single-document store and a V2 multi-collection store. V2 `write(data)` calls `deleteMany()` on each existing collection before inserting its replacement contents. If reinsertion is interrupted or fails, persisted records can be lost. Because this is destructive database/data-wipe behavior, the entire module is quarantined rather than adapted into runnable code.

The source also contains a V2 `lists` reference bug (`lists?.data` instead of `this.lists?.data`) and uses Mongoose callback patterns that may not match current Mongoose APIs. Any future replacement should be reviewed and designed around non-destructive, transactional/upsert-based writes with explicit backup and failure handling before use.
