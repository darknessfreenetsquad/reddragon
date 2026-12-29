# Migration blocked: `plugins/menu-menu.js`

Source: https://raw.githubusercontent.com/GataNina-Li/GataBot-MD/master/plugins/menu-menu.js

This file is a GataBot-specific comprehensive menu, not a self-contained command. It reads custom database and settings schemas, translation/runtime globals, bot identity and profile state, and media/ad assets (`gataVidMenu`, `imagen4`, `fkontak`, `gt`, `redesMenu`, among others), then sends a video-backed menu using the source framework's `conn.sendFile` interface. Those interfaces and dependencies are not part of the stated RedDragon plugin context; substituting guessed equivalents would produce a misleading or unreliable port. No runnable plugin was staged.

The source handler aliases are `menucompleto`, `allmenu`, and `?`. These overlap the common menu/help command family; if that family already exists in RedDragon, use a distinct numbered alias such as `menu2` rather than claiming generic aliases. The menu also advertises powerful operations (including broadcasts, session deletion, bot restart/update, user-data changes, and group moderation). They are only listed here, not executed. Any future implementation of those operations must be a separate reviewed feature with explicit owner/admin authorization; do not implement unbounded broadcast or destructive session/data removal as part of a menu port.

Source dependencies include GataBot-specific globals/database/assets and imports such as `moment-timezone`, `countries-and-timezones`, `libphonenumber-js`, `@vitalets/google-translate-api`, `node-fetch`, `awesome-phonenumber`, `chalk`, and the source levelling module. Several imports appear unused, but their presence does not resolve the missing runtime contract.
