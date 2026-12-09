// Visitas e leitura até o fim dos artigos de www.klysman.com.br (09/12/2026). O Worker do site (kapota-site) repassa
// por service binding (entrypoint Leituras, src/index.js) o que o script do artigo (assets/leitura.js) mandou.
// Só soma contagens por artigo, dia e origem: nada que identifique quem leu.
export const ORIGENS = ["linkedin", "threads", "x", "instagram", "newsletter", "bio", "busca", "facebook", "site", "outros", "direto"];
const SLUG_RE = /^[a-z0-9-]{1,140}$/;
const COLUNA = { abriu: "abriu", fim: "fim" };

/** AAAA-MM-DD no horário de Brasília (UTC-3, sem horário de verão desde 2019). */
export const diaDeBrasilia = (agora = new Date()) => new Date(agora.getTime() - 3 * 3600e3).toISOString().slice(0, 10);

/** Soma 1 em abriu ou fim. Recusa (sem gravar) tipo, origem ou slug fora da lista e artigo que não está em posts. */
export async function registrar(env, dados, agora = new Date()) {
  const coluna = Object.hasOwn(COLUNA, dados?.tipo ?? "") ? COLUNA[dados.tipo] : null;
  const slug = typeof dados?.slug === "string" ? dados.slug : "";
  const origem = dados?.origem;
  if (!coluna || !SLUG_RE.test(slug) || !ORIGENS.includes(origem)) return { ok: false };
  const existe = await env.DB.prepare("SELECT 1 AS ok FROM posts WHERE slug = ?").bind(slug).first();
  if (!existe) return { ok: false };
  // a coluna vem da lista COLUNA, nunca do pedido
  await env.DB
    .prepare(
      `INSERT INTO leituras (slug, dia, origem, ${coluna}) VALUES (?, ?, ?, 1)
       ON CONFLICT(slug, dia, origem) DO UPDATE SET ${coluna} = leituras.${coluna} + 1`
    )
    .bind(slug, diaDeBrasilia(agora), origem)
    .run();
  return { ok: true };
}
