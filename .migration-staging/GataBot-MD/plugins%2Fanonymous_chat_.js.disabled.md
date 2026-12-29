# Migration blocked: anonymous chat relay

**Source:** `plugins/anonymous_chat_.js` from `GataNina-Li/GataBot-MD` (the specified `master` URL).

This file is a passive `before` middleware hook, not a command plugin. For private-chat messages, it looks up an existing `CHATTING` room in `this.anonymous`, skips messages matching `next`, `leave`, or `start`, and forwards each other message to the other room participant using `m.copyNForward`.

The target loader requires `{ commands: string[], async run(ctx) }` and invokes command plugins; the provided context does not expose a message-wide `before` hook or the source room registry/room lifecycle. A command-only rewrite cannot safely preserve automatic relay behavior, and inventing room creation, membership, or storage would be unsafe and incompatible. Therefore no runnable plugin was staged. Port only after the target supplies an authorized anonymous-room manager and a properly gated private-message middleware that restricts forwarding to verified room members.

**Safety note:** Relaying users' private messages is privacy-sensitive. Preserve strict room membership checks and do not forward messages outside an active, explicitly established anonymous session.