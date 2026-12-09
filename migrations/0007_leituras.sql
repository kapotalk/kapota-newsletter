-- Visitas e leitura até o fim dos artigos de www.klysman.com.br (09/12/2026).
-- Spec: docs/2026-12-09-artigos-no-conteudo-e-visitas.md no repositório do DS kapota.
-- Só contagens por artigo, dia (horário de Brasília) e origem, nada que identifique quem leu.
CREATE TABLE leituras (
  slug TEXT NOT NULL,
  dia TEXT NOT NULL,
  origem TEXT NOT NULL,
  abriu INTEGER NOT NULL DEFAULT 0,
  fim INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (slug, dia, origem)
);
CREATE INDEX idx_leituras_dia ON leituras (dia);
