# Quarantined source plugin: `plugins/comandos+18-adult.js`

**Status:** Quarantined — do not load or activate.

This source defines Spanish/English aliases for retrieving and sending explicit adult/NSFW images and GIFs. It includes `pornololi` and `nsfwloli`, which request a sexualized “loli” category that could depict minors. The source provides no reliable age verification or safeguarding; its group `modohorny` toggle and optional time window are not an adequate substitute. For that reason, none of this command family has been ported as runnable code.

The source also depends on legacy globals and APIs absent from the requested target context (`global.db`, `lenguajeGB`, `wm`, `redesMenu`, `img16`, `fkontak`, category arrays and `conn.sendFile`/`conn.getFile`). Several media-send calls pass inconsistent or invalid arguments (including `res` instead of the fetched image URL in the trap handler, and a null media payload in GIF branches). It fetches content from third-party APIs and raw repositories, including a source-embedded API-key URL. A compatible, controlled source and an independently enforced adult-only policy would be required before considering any safe subset.

No active local plugin text matched these aliases during the collision check. There are no moderation/admin actions to gate in this source; the group NSFW toggle/time condition is not an admin authorization check.

## Source command aliases

`pornololi`, `nsfwloli`, `pornopies`, `nsfwfoot`, `pornoass`, `nsfwass`, `pornobdsm`, `nsfwbdsm`, `pornocum`, `nsfwcum`, `pornoero`, `nsfwero`, `pornodominar`, `nsfwfemdom`, `pornoglass`, `nsfwglass`, `pornochica`, `nsfwgirl`, `pornohentai`, `nsfwhentai`, `pornorgia`, `nsfworgy`, `pornotetas`, `nsfwboobs`, `pornobooty`, `nsfwbooty`, `pornoecchi`, `nsfwecchi`, `pornofurro`, `nsfwfurry`, `pornotrapito`, `nsfwtrap`, `pornolesbiana`, `nsfwlesbian`, `pornobragas`, `nsfwpanties`, `pornopene`, `nsfwpenis`, `porno`, `porn`, `pornorandom`, `pornrandom`, `pornopechos`, `nsfwbreasts`, `pornoyaoi`, `nsfwyaoi`, `pornoyaoi2`, `nsfwyaoi2`, `pornoyuri`, `nsfwyuri`, `pornoyuri2`, `nsfwyuri2`, `pornodarling`, `nsfwdarling`, `pornodragonmaid`, `nsfwdragonmaid`, `pornokonosuba`, `nsfwkonosuba`, `pornopokemon`, `nsfwpokemon`, `pornotoloveru`, `nsfwtoloveru`, `pornouzaki`, `nsfwuzaki`, `pornopack`, `nsfwpack`, `pornopackchica`, `nsfwpackgirl`, `pornopackchico`, `nsfwpackmen`.

## Dependencies and external behavior observed

- npm/library imports: `axios`, `node-fetch`, `moment-timezone`, relative `../lib/sticker.js`, and `module-gatadios`.
- Legacy bot globals and database keys listed above; assorted global arrays such as `darling`, `dragonmaid`, `konosuba`, `pokemon`, `toloveru`, `uzaki`, `pack`, `packgirl`, and `packmen`.
- External media/data hosts include raw GitHub JSON URLs, `api-fgmods.ddns.net`, `api.waifu.pics`, `purrbot.site`, and Imgur links.

No active plugins, libraries, or package metadata were modified. This note is staging-only.