'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

function number(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString('en-US') : 'Unknown';
}

module.exports = {
  commands: ['tiktokstalk', 'ttstalk'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const username = String(args[0] || '').replace(/^@/, '').trim();
    if (!username || !/^[A-Za-z0-9._]{2,24}$/.test(username)) {
      await socket.sendMessage(from, { text: redDragon('TIKTOK PROFILE', ['Usage: .tiktokstalk <username>', 'Example: .tiktokstalk username'], footer) }, { quoted: msg });
      return;
    }
    try {
      const { data } = await axios.get('https://www.tikwm.com/api/user/info', {
        params: { unique_id: username },
        timeout: 25000,
        headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' }
      });
      const user = data?.data?.user || data?.user || data?.data?.userInfo?.user;
      const stats = data?.data?.stats || data?.stats || data?.data?.userInfo?.stats;
      if ((data?.code !== 0 && data?.code !== 200 && data?.status !== true) || !user) {
        throw new Error(data?.msg || 'TikTok profile was not found or is unavailable.');
      }
      const displayName = user.nickname || user.nick_name || username;
      const avatar = user.avatarLarger || user.avatar_larger || user.avatarMedium || user.avatar;
      const lines = [
        'Username: @' + (user.uniqueId || user.unique_id || username),
        'Name: ' + displayName,
        'Verified: ' + (user.verified ? 'Yes' : 'No'),
        'Followers: ' + number(stats?.followerCount ?? stats?.follower_count),
        'Following: ' + number(stats?.followingCount ?? stats?.following_count),
        'Likes: ' + number(stats?.heartCount ?? stats?.heart_count),
        'Videos: ' + number(stats?.videoCount ?? stats?.video_count),
        '',
        'Bio: ' + String(user.signature || user.bio || 'No bio').slice(0, 500)
      ];
      const caption = redDragon('TIKTOK PROFILE', lines, footer);
      if (avatar && /^https?:\/\//i.test(avatar)) {
        await socket.sendMessage(from, { image: { url: avatar }, caption }, { quoted: msg });
      } else {
        await socket.sendMessage(from, { text: caption }, { quoted: msg });
      }
    } catch (error) {
      await socket.sendMessage(from, { text: redDragon('TIKTOK PROFILE ERROR', [error.message || 'Profile lookup failed.'], footer) }, { quoted: msg });
    }
  }
};