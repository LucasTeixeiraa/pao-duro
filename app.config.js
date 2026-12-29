/**
 * Completa o `app.json`. O endereço da versão web fica numa subpasta
 * (`/pao-duro` no GitHub Pages), só no build web: no Android, um `baseUrl` mudaria as rotas dos
 * links `budgetcontrol://`.
 */
module.exports = ({ config }) => {
  const baseUrl = process.env.PAODURO_WEB_BASE;
  return baseUrl ? { ...config, experiments: { ...config.experiments, baseUrl } } : config;
};
