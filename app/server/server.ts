import { createApp, lakebase, server } from '@databricks/appkit';
import { prepararBanco, type Banco } from './db';
import { perguntarGenieOne } from './genieOne';
import { gerarSugestoes } from './sugestoes';
import { carregarEmbaixadores, criarRotas, datasDoAmbiente, lerConfig } from './rotas';

process.on('unhandledRejection', (e) => console.error('[app] erro sem tratamento:', e instanceof Error ? e.message : e));

createApp({
  plugins: [
    lakebase({ pool: { max: 10 } }),
    server(),
  ],
  onPluginsReady(appkit) {
    const db = appkit.lakebase as unknown as Banco;
    appkit.server.extend((app) => {
      // Genie One (MCP on the Unity Gateway) runs with the person's token (user_api_scopes: ai-gateway): each question is the person's own use.
      app.use('/api', criarRotas({ db, config: lerConfig(), datas: datasDoAmbiente(), perguntar: (t, chave, p, c, aoPassos) => perguntarGenieOne(t, chave, p, c, { aoPassos }), sugerir: (t, p, r) => gerarSugestoes(t, p, r) }));
    });
    // The tables are prepared in the background with retries; the API answers 503 until they are ready.
    void prepararBanco(db).then(() => carregarEmbaixadores(db)).catch((e) => console.error('[banco]', e));
    setInterval(() => { void carregarEmbaixadores(db).catch(() => {}); }, 60_000).unref();
  },
}).catch(console.error);
