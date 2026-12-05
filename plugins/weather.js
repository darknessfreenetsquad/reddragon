'use strict';

const axios = require('axios');
const { redDragon } = require('../lib/response-style');

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

function weatherDescription(code) {
  const map = {
    0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
    45: 'Fog', 48: 'Depositing rime fog',
    51: 'Light drizzle', 53: 'Moderate drizzle', 55: 'Dense drizzle',
    56: 'Light freezing drizzle', 57: 'Dense freezing drizzle',
    61: 'Slight rain', 63: 'Moderate rain', 65: 'Heavy rain',
    66: 'Light freezing rain', 67: 'Heavy freezing rain',
    71: 'Slight snow', 73: 'Moderate snow', 75: 'Heavy snow',
    77: 'Snow grains', 80: 'Slight rain showers', 81: 'Moderate rain showers',
    82: 'Violent rain showers', 85: 'Slight snow showers', 86: 'Heavy snow showers',
    95: 'Thunderstorm', 96: 'Thunderstorm with slight hail',
    99: 'Thunderstorm with heavy hail'
  };
  return map[Number(code)] || 'Unknown conditions';
}

module.exports = {
  commands: ['weather', 'forecast'],
  async run(ctx) {
    const { socket, from, msg, args, footer } = ctx;
    const place = args.join(' ').trim();
    if (!place) {
      await socket.sendMessage(from, {
        text: redDragon('WEATHER', [
          'Usage: .weather <city>',
          'Example: .weather Ulundi',
          'Example: .forecast Durban'
        ], footer)
      }, { quoted: msg });
      return;
    }

    try {
      await socket.sendMessage(from, { react: { text: '🌤️', key: msg.key } });
      const geo = await axios.get(GEOCODING_URL, {
        params: { name: place, count: 1, language: 'en', format: 'json' },
        timeout: 12000
      });
      const location = geo.data?.results?.[0];
      if (!location) throw new Error('Location not found. Try a nearby city or use its full name.');

      const forecast = await axios.get(FORECAST_URL, {
        params: {
          latitude: location.latitude,
          longitude: location.longitude,
          current: 'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,precipitation',
          daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max',
          forecast_days: 1,
          timezone: 'auto'
        },
        timeout: 15000
      });
      const current = forecast.data?.current;
      const daily = forecast.data?.daily;
      if (!current || !daily) throw new Error('Weather provider returned an incomplete response.');

      const locationName = [location.name, location.admin1, location.country]
        .filter(Boolean).join(', ');
      const lines = [
        locationName,
        weatherDescription(current.weather_code),
        `Temperature: ${current.temperature_2m}°C (feels like ${current.apparent_temperature}°C)`,
        `Humidity: ${current.relative_humidity_2m}%`,
        `Wind: ${current.wind_speed_10m} km/h`,
        `Rain now: ${current.precipitation} mm`,
        `Today: ${daily.temperature_2m_min?.[0]}°C to ${daily.temperature_2m_max?.[0]}°C`,
        `Rain chance today: ${daily.precipitation_probability_max?.[0] ?? 'N/A'}%`,
        'Source: Open-Meteo'
      ];
      await socket.sendMessage(from, {
        text: redDragon('WEATHER REPORT', lines, footer)
      }, { quoted: msg });
    } catch (error) {
      const detail = error.response?.status
        ? `Weather provider returned HTTP ${error.response.status}.`
        : (error.code === 'ECONNABORTED' ? 'Weather provider timed out. Try again shortly.' : error.message);
      await socket.sendMessage(from, {
        text: redDragon('WEATHER ERROR', [detail, 'Try: .weather Durban'], footer)
      }, { quoted: msg });
    }
  }
};
