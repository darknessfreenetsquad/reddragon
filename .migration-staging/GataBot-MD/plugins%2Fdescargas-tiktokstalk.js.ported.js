'use strict';

const axios = require('axios');
const config = require('../config');
const { redDragon } = require('../lib/response-style');

const TIKTOK_STALK_TIMEOUT = 20000;
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{1,64}$/;

function formatCount(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString('en-US') : String(value ?? 'Unknown');
}

function getProfileData(payload) {
  // The source's fallback provider returns this result shape.
  if (payload?.status && payload?.result && typeof payload.result === 'object') {
    const result = payload.result;
    return {
      username: result.username,
      nickname: result.nickname,
      verified: result.verified,
      followers: result.followers,
      following: result.followings,
      likes: result.likes,
      videos: result.video,
      bio: result.bio
    };
  }

  // Also accept the profile/stats structure returned by the source's primary API.
  const profile = payload?.result?.users;
  const stats = payload?.result?.stats;
  if (profile && stats) {
    return {
      username: profile.username,
      nickname: profile.nickname,
      verified: profile.verified,
      followers: stats.followerCount,
      following: stats.followingCount,
      likes: stats.heartCount,
      videos: stats.videoCount,
      bio: profile.signature
    };
  }
  return null;
}

module.exports = {
  commands: ['tiktokstalk', 'ttstalk'],

  async run(ctx) {
    const { socket, from, msg, args, prefix = '.', footer } = ctx;
    const input = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
    const username = input.replace(/^@/, '');

    if (!username) {
      await socket.sendMessage(from, {
        text: redDragon('TIKTOK PROFILE LOOKUP', [`Usage: ${prefix}tiktokstalk <username>`], footer)
      }, { quoted: msg });
      return;
    }
    if (!USERNAME_PATTERN.test(username)) {
      await socket.sendMessage(from, {
        text: redDragon('INVALID TIKTOK USERNAME', ['Use a TikTok username containing only letters, numbers, periods, underscores, or hyphens.'], footer)
      }, { quoted: msg });
      return;
    }

    const apiKey = config.APIKeys?.lol;
    if (!apiKey) {
      await socket.sendMessage(from, {
        text: redDragon('TIKTOK LOOKUP UNAVAILABLE', ['Configure LOLHUMAN_API_KEY to enable this profile lookup.'], footer)
      }, { quoted: msg });
      return;
    }

    const apiRoot = String(config.APIs?.lol || 'https://api.lolhuman.xyz').replace(/\/+$/, '');
    const endpoint = `${apiRoot}/api/stalktiktok/${encodeURIComponent(username)}`;

    try {
      const response = await axios.get(endpoint, {
        params: { apikey: apiKey },
        timeout: TIKTOK_STALK_TIMEOUT,
        maxContentLength: 2 * 1024 * 1024,
        headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' }
      });
      const profile = getProfileData(response.data);
      if (!profile) throw new Error('The profile provider returned an unsupported response.');

      const bio = String(profile.bio || 'No bio available').slice(0, 500);
      const lines = [
        `Username: @${profile.username || username}`,
        `Display name: ${profile.nickname || 'Unknown'}`,
        `Verified: ${profile.verified === true ? 'Yes' : profile.verified === false ? 'No' : 'Unknown'}`,
        `Followers: ${formatCount(profile.followers)}`,
        `Following: ${formatCount(profile.following)}`,
        `Likes: ${formatCount(profile.likes)}`,
        `Videos: ${formatCount(profile.videos)}`,
        `Bio: ${bio}`,
        `Profile: https://www.tiktok.com/@${encodeURIComponent(profile.username || username)}`
      ];
      await socket.sendMessage(from, {
        text: redDragon('TIKTOK PROFILE', lines, footer)
      }, { quoted: msg });
    } catch (error) {
      console.error('TikTok profile lookup failed:', error.message);
      await socket.sendMessage(from, {
        text: redDragon('TIKTOK LOOKUP FAILED', ['The profile could not be retrieved. The username may be unavailable, private, or unsupported; try again later.'], footer)
      }, { quoted: msg });
    }
  }
};
