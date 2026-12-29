# Quarantined plugin: adult video commands

- **Source:** `plugins/comandos+18-adult-vid.js`
- **Kind:** CommonJS Baileys bot plugin (source is ESM)
- **Observed aliases:** `pornovid`, `nsfwvid`, `pornovid2`, `nsfwvid2`, `pornovidlesbi`, `nsfwvidlesbi`, `pornovidgay`, `nsfwvidgay`, `pornovidbisexual`, `nsfwvidbisexual`, `pornovidrandom`, `nsfwvidrandom`
- **Purpose:** Selects and sends externally hosted adult video URLs, with categories for general, lesbian, gay, bisexual, and random videos. Source marks the handler premium-only and checks a group NSFW toggle and optional time window.
- **Disposition:** Do not load or activate. This note replaces runnable code.

The source contains large hard-coded lists of explicit-media URLs hosted by a third-party file host. Their current content, consent/age status, and distribution rights cannot be verified from the plugin. The source has no reliable age-verification mechanism; a premium flag and optional group toggle/time window do not establish that all recipients are adults. It also relies on legacy globals, `moment-timezone`, `node-fetch`, and a legacy `sendFile` API, none of which can safely be assumed compatible with the target loader/context. For these reasons, no runnable adaptation or media URL list was staged.

A repository search found no existing `pornovid`/`nsfwvid` command tokens in the target project, so no numbered alias is suggested and no duplicate command family was identified. This is a content-distribution feature, not a high-impact moderation/admin action. Reconsider only with an explicit, robust adult-access policy, verified/authorized content sources, and a compatible sending API.