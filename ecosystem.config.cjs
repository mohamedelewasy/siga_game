module.exports = {
  apps: [
    {
      name: 'siga',
      script: 'server.js',
      cwd: __dirname,
      // Rooms live in memory, so this must stay a single process.
      exec_mode: 'fork',
      instances: 1,
      env: {
        NODE_ENV: 'production',
        PORT: 4100,
        TRUST_PROXY: 1,
        SITE_URL: 'https://siga-xo.duckdns.org',
      },
    },
  ],
};
