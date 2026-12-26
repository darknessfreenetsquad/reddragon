'use strict';
const HOST = process.env.NETFLIX_RAPIDAPI_HOST || 'netflix54.p.rapidapi.com';
const BASE = 'https://' + HOST;
function clean(v, n = 220) { return String(v || '').replace(/[\r\n]+/g, ' ').trim().slice(0, n); }
async function api(path) {
  const key = process.env.RAPIDAPI_KEY;
  if (!key) throw new Error('RAPIDAPI_KEY is missing from the panel environment.');
  const response = await fetch(BASE + '/' + path, {
    headers: { 'x-rapidapi-key': key, 'x-rapidapi-host': HOST },
    signal: AbortSignal.timeout(15000)
  });
  let data;
  try { data = await response.json(); } catch (_) { throw new Error('Provider returned an invalid response.'); }
  if (!response.ok) throw new Error('RapidAPI HTTP ' + response.status + ': ' + clean(data.message || data.error, 160));
  return data;
}
function nameOf(item) { return clean(item && item.jawSummary && item.jawSummary.title || item && item.title || 'Untitled', 100); }
function typeOf(type) { return type === 'show' ? '📺 TV series' : type === 'movie' ? '🎬 Movie' : '🎬 ' + clean(type || 'Title', 30); }
async function search(query, limit) {
  const qs = new URLSearchParams({ query, offset: '0', limit: String(limit), lang: 'en' });
  const data = await api('search/?' + qs.toString());
  return Array.isArray(data.titles) ? data.titles : [];
}
module.exports = {
  commands: ['netflix'],
  async run(ctx) {
    const { socket, from, msg, args = [], footer = '' } = ctx;
    const action = String(args[0] || '').toLowerCase();
    const query = args.slice(1).join(' ').trim();
    const send = text => socket.sendMessage(from, { text }, { quoted: msg });
    if (!action) return send([
      '🎬 *RED XMD NETFLIX*', '',
      '• .netflix search <title>  Search movies and series',
      '• .netflix info <title>  View synopsis, cast and rating',
      '• .netflix episodes <show>  List episodes',
      '', 'Catalogue information only. No streaming or downloads.', footer
    ].filter(Boolean).join('\n'));
    if (!['search', 'info', 'episodes'].includes(action)) return send('Use .netflix search, .netflix info, or .netflix episodes.');
    if (!query) return send('Enter a title. Example: .netflix ' + action + ' Stranger Things');
    try {
      if (msg.key) await socket.sendMessage(from, { react: { text: '🎬', key: msg.key } }).catch(() => {});
      const items = await search(query, action === 'search' ? 10 : 3);
      if (!items.length) return send('No Netflix catalogue results found for *' + clean(query, 100) + '*.');
      if (action === 'search') {
        const lines = ['🔎 *NETFLIX SEARCH: ' + clean(query, 80) + '*'];
        for (const item of items.slice(0, 8)) {
          const s = item.summary || {}, j = item.jawSummary || {};
          const genres = Array.isArray(j.genres) ? j.genres.map(x => clean(x.name, 35)).filter(Boolean).slice(0, 4).join(', ') : '';
          const rating = clean(j.maturity && j.maturity.rating && j.maturity.rating.value, 20);
          lines.push('', (s.type === 'show' ? '📺 ' : '🎬 ') + '*' + nameOf(item) + '*',
            typeOf(s.type) + (rating ? ' | ' + rating : ''), genres ? '🎭 ' + genres : '', s.id ? '🆔 ' + clean(s.id, 40) : '');
        }
        lines.push('', 'Catalogue metadata only. No video playback or downloads.', footer);
        return send(lines.filter(Boolean).join('\n'));
      }
      const item = items[0], s = item.summary || {}, j = item.jawSummary || {}, title = nameOf(item);
      if (action === 'info') {
        const synopsis = clean(j.contextualSynopsis && j.contextualSynopsis.text, 650) || 'No synopsis available.';
        const genres = Array.isArray(j.genres) ? j.genres.map(x => clean(x.name, 40)).filter(Boolean).join(', ') : 'Not listed';
        const cast = Array.isArray(j.cast) ? j.cast.slice(0, 8).map(x => clean(x.name, 45)).filter(Boolean).join(', ') : 'Not listed';
        const creators = Array.isArray(j.creators) ? j.creators.map(x => clean(x.name, 45)).filter(Boolean).join(', ') : '';
        const directors = Array.isArray(j.directors) ? j.directors.map(x => clean(x.name, 45)).filter(Boolean).join(', ') : '';
        const maturity = j.maturity && j.maturity.rating || {};
        return send([
          '🎬 *NETFLIX TITLE INFO*', (s.type === 'show' ? '📺 ' : '🎬 ') + '*' + title + '*',
          typeOf(s.type) + ' | Rating: ' + clean(maturity.value, 20 || 'Not listed'),
          '', '*Synopsis*', synopsis, '', '*Genres:* ' + genres,
          creators ? '*Creators:* ' + creators : '', directors ? '*Directors:* ' + directors : '',
          '*Cast:* ' + cast, maturity.specificRatingReason ? '*Maturity note:* ' + clean(maturity.specificRatingReason, 160) : '',
          s.id ? '*Catalogue ID:* ' + clean(s.id, 40) : '',
          '', 'Catalogue metadata only. No video playback or downloads.', footer
        ].filter(Boolean).join('\n'));
      }
      if (s.type !== 'show') return send('*' + title + '* is listed as a movie, so it has no episode list.');
      if (!s.id) return send('The provider did not return a catalogue ID for this series.');
      const qs = new URLSearchParams({ ids: String(s.id), offset: '0', limit: '30', lang: 'en' });
      const data = await api('season/episodes/?' + qs.toString());
      const seasons = Array.isArray(data) ? data : [];
      const episodes = seasons.flatMap(x => Array.isArray(x.episodes) ? x.episodes : []);
      if (!episodes.length) return send('No episode information is available for *' + title + '*.');
      const lines = ['📺 *' + title + ' | EPISODES*'];
      let current = null;
      for (const ep of episodes.slice(0, 30)) {
        const season = ep.season || 'Unknown';
        if (season !== current) { current = season; lines.push('', '📂 *Season ' + clean(season, 12) + '*'); }
        lines.push('• ' + clean(ep.episode || '?', 8) + '. *' + clean(ep.title || 'Untitled episode', 100) + '*' +
          (ep.runtime ? ' (' + clean(ep.runtime, 8) + ' min)' : ''));
      }
      lines.push('', 'Showing up to 30 episodes.', footer);
      return send(lines.filter(Boolean).join('\n'));
    } catch (error) {
      console.error('[NETFLIX] Request failed:', error.message);
      return send('⚠️ *NETFLIX REQUEST FAILED*\n' + clean(error.message, 220) +
        '\nCheck the RapidAPI subscription, RAPIDAPI_KEY and NETFLIX_RAPIDAPI_HOST panel variables.');
    }
  }
};
