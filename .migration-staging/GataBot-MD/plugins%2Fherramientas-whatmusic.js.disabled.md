# Quarantined: `herramientas-whatmusic.js`

This public plugin identifies songs in quoted or directly supplied audio/video clips using ACRCloud. It embeds an ACRCloud access key and secret in source code. Because those credentials are exposed, this plugin is not staged as runnable code.

Before any reimplementation, revoke and rotate the exposed credentials. Then provide replacement credentials through protected configuration, never source code; adapt the media-download and reply calls to this bot's Baileys plugin context; and ensure temporary audio files are uniquely named and removed in a `finally` cleanup path.

The source's command aliases are `quemusica`, `quemusicaes`, and `whatmusic`. The plugin rejects clips longer than 20 seconds and returns the identified title, artist, album, genre, and release date.