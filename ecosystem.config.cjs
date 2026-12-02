module.exports = {
  apps: [{
    name: 'red-dragon',
    script: 'index.js',
    instances: 1,
    exec_mode: 'fork',
    autorestart: true,
    watch: false,
    max_memory_restart: '650M',
    min_uptime: '10s',
    max_restarts: 30,
    restart_delay: 5000,
    exp_backoff_restart_delay: 100,
    kill_timeout: 10000,
    listen_timeout: 15000,
    env: {
      NODE_ENV: 'production',
      PORT: process.env.PORT || 1312
    }
  }]
};
