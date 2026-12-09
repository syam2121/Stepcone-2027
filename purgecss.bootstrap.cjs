// Builds src/styles/bootstrap-lite.css: Bootstrap with every rule the site never uses removed.
// Re-run after adding new Bootstrap classes:  npx purgecss --config purgecss.bootstrap.cjs
module.exports = {
  content: ['src/**/*.jsx', 'src/**/*.js', 'index.html', 'public/admin-control/*.html'],
  css: ['node_modules/bootstrap/dist/css/bootstrap.min.css'],
  output: 'src/styles/bootstrap-lite.css',
  safelist: {
    standard: [/^(show|active|collapse|collapsing|fade|disabled)$/],
    deep: [],
    greedy: [],
  },
  variables: true,
  keyframes: true,
};
