// Runtime configuration for Sylvia-IoT GUI
// Modify this file for different deployment environments.
// No rebuild is required after changes.
window.config = {
  auth: {
    baseUrl: 'http://localhost:1080/auth',
    clientId: 'public',
    redirectUri: 'http://localhost:9000/#/auth/callback',
    scopes: [],
    // Show the Developer toggle in the profile. It must match the auth server's `auth.selfDev`.
    selfDev: false,
  },
  coremgr: {
    baseUrl: 'http://localhost:1080/coremgr',
  },
  data: {
    baseUrl: 'http://localhost:1080/data',
  },
  router: {
    baseUrl: 'http://localhost:1080/router',
  },
  // External plugins: URLs to ES module JS files with a default plugin export.
  // Example: plugins: ['/js/plugins/my-plugin.js', 'https://cdn.example.com/plugin.js']
  // plugins: [],
}
