const express = require('express');
const fs = require('fs');
const path = require('path');

// Keep transient media away from a potentially quota-limited system /tmp.
const customTemp = path.join(process.cwd(), 'temp');
fs.mkdirSync(customTemp, { recursive: true });
process.env.TMPDIR = customTemp;
process.env.TEMP = customTemp;
process.env.TMP = customTemp;

const TEMP_MAX_AGE_MS = 3 * 60 * 60 * 1000;
const tempCleanupTimer = setInterval(() => {
    fs.readdir(customTemp, (readError, files) => {
        if (readError) return;
        for (const file of files) {
            const filePath = path.join(customTemp, file);
            fs.stat(filePath, (statError, stats) => {
                if (!statError && stats.isFile() && Date.now() - stats.mtimeMs > TEMP_MAX_AGE_MS) {
                    fs.unlink(filePath, () => {});
                }
            });
        }
    });
}, TEMP_MAX_AGE_MS);
tempCleanupTimer.unref();

const app = express();
// Render, Railway, Heroku and most panels inject PORT at runtime.
const PORT = Number(process.env.PORT) || 1312;
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
    throw new Error(`Invalid PORT value: ${process.env.PORT}`);
}
const DASHBOARD_ONLY = process.env.RED_DASHBOARD_ONLY === '1';
const code = require('./pair');
const { loadPlugins } = require('./plugin-loader');
const { listImageThemes, getActiveImageTheme } = require('./lib/image-themes');

const COMMAND_GROUPS = [
    { name: 'Downloaders', icon: '⬇️', commands: ['download', 'movie', 'movies', 'fb', 'facebook', 'instagram', 'ig', 'tiktok', 'tt', 'twitter', 'tw', 'ytdl', 'ytvideo', 'ytv1'] },
    { name: 'Music & Audio', icon: '🎵', commands: ['play', 'music', 'audius', 'soundcloud', 'jamendo', 'spotify', 'applemusic', 'songsearch', 'findsong', 'trending', 'audiomacktrending', 'ceenaija'] },
    { name: 'Anime', icon: '🎬', commands: ['anime', 'waifu', 'crunchyroll'] },
    { name: 'AI', icon: '🧠', commands: ['ai', 'ask', 'aiimage', 'aivideo'] },
    { name: 'Pakidev API Tools', icon: '🔌', commands: ['paki', 'pakidev', 'pakihelp'] },
    { name: 'Tools', icon: '🔧', commands: ['img', 'fullpp', 'fullppgroup', 'groupfullpp', 'weather', 'google', 'translate', 'calc', 'short', 'jid', 'sticker', 'pair', 'converctor', 'converter', 'to-url', 'to-doc', 'to-music', 'to-sticker', 'tgstickers', 'update'] },
    { name: 'Fun & Games', icon: '😄', commands: ['truth', 'dare', 'rps'] },
    { name: 'Group', icon: '👥', commands: ['add', 'kick', 'kickall', 'groupstatus', 'mute', 'open', 'adddescription', 'addstgroup', 'addstchannel'] },
    { name: 'Bot Info', icon: '📊', commands: ['alive', 'ping', 'profile', 'stats', 'setting', 'auto', 'mode', 'wtype', 'imagetheme', 'setimage', 'statusview'] },
    { name: 'Owner', icon: '👑', commands: ['owner', 'broadcast', 'admin', 'newsletter', 'deleteme'] }
];

app.disable('x-powered-by');

// Allow the separate Vercel website to call this bot API.
// Set WEB_ORIGIN to a comma-separated list of exact website origins.
const allowedWebOrigins = new Set(
    (process.env.WEB_ORIGIN || 'https://reddragonrsa.com,https://www.reddragonrsa.com')
        .split(',')
        .map(origin => origin.trim().replace(/\/$/, ''))
        .filter(Boolean)
);
app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedWebOrigins.has(origin.replace(/\/$/, ''))) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
});

// Lightweight process health check for hosting-panel monitors.
app.get('/healthz', (req, res) => {
    const activeSessions = code.getActiveSessions().length;
    res.set('Cache-Control', 'no-store').json({
        status: 'ok',
        service: 'red-mini-bot',
        process: 'running',
        whatsapp: activeSessions > 0 ? 'connected' : 'not-connected',
        activeSessions,
        uptime: process.uptime(),
        timestamp: new Date().toISOString()
    });
});
app.use(express.json({ limit: '16kb' }));
app.use(express.urlencoded({ extended: false, limit: '16kb' }));
if (DASHBOARD_ONLY) {
    // Viewing the dashboard must never create or restore a WhatsApp session.
    app.use('/code', (req, res, next) => {
        res.status(503).json({
            error: 'WhatsApp lifecycle is disabled in dashboard-only mode',
            dashboardOnly: true
        });
    });
}
app.use('/code', code);

app.get('/status', (req, res) => res.sendFile(path.join(__dirname, 'status.html')));
app.get('/pair', (req, res) => res.sendFile(path.join(__dirname, 'main.html')));

app.get('/api/status', async (req, res) => {
    const sessions = code.getActiveSessions();
    const database = await code.checkDatabase();
    res.set('Cache-Control', 'no-store').json({
        status: 'online',
        botName: process.env.BOT_NAME || 'Red Mini',
        newsletter: process.env.NEWSLETTER_JID || '120363427119111004@newsletter',
        uptime: process.uptime(),
        activeSessions: sessions.length,
        // Do not expose complete phone numbers on the public status endpoint.
        sessions: sessions.map(number => '*'.repeat(Math.max(0, number.length - 4)) + number.slice(-4)),
        database,
        timestamp: new Date().toISOString()
    });
});

app.get('/api/catalog', (req, res) => {
    const plugins = loadPlugins();
    const available = new Set(plugins.keys());
    available.delete('musicaudio');
    available.delete('musicdoc');
    const groups = COMMAND_GROUPS.map(group => ({
        name: group.name,
        icon: group.icon,
        commands: group.commands.filter(command => available.has(command))
    })).filter(group => group.commands.length);
    const assigned = new Set(groups.flatMap(group => group.commands));
    const remaining = [...available].filter(command => command !== 'menu' && !assigned.has(command)).sort();
    if (remaining.length) groups.push({ name: 'Other loaded commands', icon: '🧩', commands: remaining });

    res.set('Cache-Control', 'no-store').json({
        activeTheme: getActiveImageTheme()?.name || 'Redragon',
        themes: listImageThemes().map(name => {
            const theme = require('./lib/image-themes').getImageTheme(name);
            return { name, menu: theme.menu, ping: theme.ping, welcome: theme.welcome };
        }),
        groups,
        pluginCount: new Set(plugins.values()).size,
        commandCount: [...available].filter(command => command !== 'menu').length
    });
});

app.get('/', (req, res) => res.redirect('/status'));

if (require.main === module) {
    const server = app.listen(PORT, '0.0.0.0', () => {
        console.log(`Red Mini listening on port ${PORT}`);
        if (process.send) process.send({ type: 'bot-ready' });

        // The parent supervisor uses this heartbeat to detect a wedged event loop,
        // not merely a process that is still alive.
        if (process.send) {
            process.send({ type: 'bot-heartbeat', at: Date.now() });
            const heartbeat = setInterval(() => {
                try { process.send({ type: 'bot-heartbeat', at: Date.now() }); } catch (_) {}
            }, 20000);
            heartbeat.unref?.();
            process.once('SIGTERM', () => clearInterval(heartbeat));
            process.once('SIGINT', () => clearInterval(heartbeat));
        }

        if (process.env.RED_DASHBOARD_ONLY !== '1') {
            const restoreSessions = async (attempt = 1) => {
                try {
                    await code.startSavedSessions();
                } catch (err) {
                    const waitMs = Math.min(300000, 5000 * (2 ** Math.min(attempt - 1, 6)));
                    console.error(`Could not restore saved sessions (attempt ${attempt}); retrying in ${Math.round(waitMs / 1000)}s:`, err.message);
                    const timer = setTimeout(() => restoreSessions(attempt + 1), waitMs);
                    timer.unref?.();
                }
            };
            restoreSessions().catch(err => console.error('Session restoration failed:', err.message));
        } else {
            console.log('Dashboard-only mode: WhatsApp session restoration disabled.');
        }
    });

    let shuttingDown = false;
    const shutdown = async signal => {
        if (shuttingDown) return;
        shuttingDown = true;
        console.log(`Received ${signal}; closing HTTP and WhatsApp sessions cleanly...`);
        const forceExit = setTimeout(() => {
            console.error('Graceful shutdown timed out; exiting for supervisor restart.');
            process.exit(1);
        }, 15000);
        try {
            const closed = new Promise(resolve => server.close(resolve));
            await code.shutdownAllSessions();
            await closed;
            clearTimeout(forceExit);
            process.exit(0);
        } catch (error) {
            console.error('Shutdown error:', error.message);
            process.exit(1);
        }
    };

    process.once('SIGTERM', () => shutdown('SIGTERM'));
    process.once('SIGINT', () => shutdown('SIGINT'));
    process.on('uncaughtException', error => {
        console.error('Uncaught exception; supervisor will restart the bot:', error);
        process.exit(1);
    });
    process.on('unhandledRejection', reason => {
        console.error('Unhandled promise rejection; supervisor will restart the bot:', reason);
        process.exit(1);
    });
}

module.exports = app;
