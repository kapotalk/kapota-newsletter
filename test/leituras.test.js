import { env } from "cloudflare:test";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { registrar, diaDeBrasilia, ORIGENS } from "../src/leituras.js";
import { Leituras } from "../src/index.js";
import { applyMigrations } from "./helpers/migrate.js";
import { resumo, comOrigem } from "../src/templates.js";

beforeAll(async () => {
  await applyMigrations(env);
});

beforeEach(async () => {
  await env.DB.prepare("DELETE FROM leituras").run();
  await env.DB
    .prepare("INSERT OR IGNORE INTO posts (slug, title, excerpt, url, category, date_iso, registered_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind("um-artigo", "Um artigo", "Resumo.", "https://www.klysman.com.br/blog/um-artigo/", "Se Atualize #1", "2026-12-09", "2026-12-09T10:00:00Z")
    .run();
});

const TARDE = new Date("2026-12-09T15:00:00Z");
const linha = (origem) =>
  env.DB.prepare("SELECT dia, abriu, fim FROM leituras WHERE slug = ? AND origem = ?").bind("um-artigo", origem).first();
const total = async () => (await env.DB.prepare("SELECT COUNT(*) AS n FROM leituras").first()).n;

describe("diaDeBrasilia", () => {
  it("vira o dia às 3h em UTC (meia-noite em Brasília)", () => {
    expect(diaDeBrasilia(new Date("2026-12-10T02:59:59Z"))).toBe("2026-12-09");
    expect(diaDeBrasilia(new Date("2026-12-10T03:00:00Z"))).toBe("2026-12-10");
  });
});

describe("registrar", () => {
  it("soma abriu e fim na linha do artigo, do dia e da origem", async () => {
    expect(await registrar(env, { slug: "um-artigo", tipo: "abriu", origem: "linkedin" }, TARDE)).toEqual({ ok: true });
    await registrar(env, { slug: "um-artigo", tipo: "abriu", origem: "linkedin" }, TARDE);
    await registrar(env, { slug: "um-artigo", tipo: "fim", origem: "linkedin" }, TARDE);
    await registrar(env, { slug: "um-artigo", tipo: "abriu", origem: "direto" }, TARDE);
    expect(await linha("linkedin")).toEqual({ dia: "2026-12-09", abriu: 2, fim: 1 });
    expect(await linha("direto")).toEqual({ dia: "2026-12-09", abriu: 1, fim: 0 });
  });

  it("fim sem abriu também soma", async () => {
    expect(await registrar(env, { slug: "um-artigo", tipo: "fim", origem: "busca" }, TARDE)).toEqual({ ok: true });
    expect(await linha("busca")).toEqual({ dia: "2026-12-09", abriu: 0, fim: 1 });
  });

  it("aceita todas as origens da lista", async () => {
    for (const origem of ORIGENS) expect(await registrar(env, { slug: "um-artigo", tipo: "abriu", origem }, TARDE)).toEqual({ ok: true });
    expect(await total()).toBe(11);
  });

  it("recusa tipo, origem e slug desconhecidos sem gravar nada", async () => {
    const ruins = [
      { slug: "um-artigo", tipo: "viu", origem: "linkedin" },
      { slug: "um-artigo", tipo: "abriu", origem: "orkut" },
      { slug: "outro-artigo", tipo: "abriu", origem: "linkedin" },
      { slug: "../um-artigo", tipo: "abriu", origem: "linkedin" },
      { slug: 42, tipo: "abriu", origem: "linkedin" },
      null
    ];
    for (const d of ruins) expect(await registrar(env, d, TARDE)).toEqual({ ok: false });
    expect(await total()).toBe(0);
  });
});

describe("entrypoint Leituras", () => {
  it("grava pelo mesmo caminho e só repassa slug, tipo e origem", async () => {
    // o runtime de teste não deixa construir WorkerEntrypoint; chama o método com o env (como em materiais.test.js)
    const l = { env };
    expect(await Leituras.prototype.registrar.call(l, { slug: "um-artigo", tipo: "abriu", origem: "newsletter", ip: "1.2.3.4" })).toEqual({ ok: true });
    expect(await Leituras.prototype.registrar.call(l, undefined)).toEqual({ ok: false });
    expect(await total()).toBe(1);
  });
});

describe("links do resumo semanal", () => {
  it("cada artigo leva ?origem=newsletter", () => {
    expect(comOrigem("https://www.klysman.com.br/blog/um-artigo/", "newsletter")).toBe("https://www.klysman.com.br/blog/um-artigo/?origem=newsletter");
    expect(comOrigem("https://www.klysman.com.br/blog/um-artigo/?a=1", "newsletter")).toBe("https://www.klysman.com.br/blog/um-artigo/?a=1&origem=newsletter");
    const { html } = resumo({
      posts: [{ slug: "um-artigo", title: "Um artigo", excerpt: "Resumo.", url: "https://www.klysman.com.br/blog/um-artigo/", category: "Se Atualize #1", date_iso: "2026-12-09" }],
      periodo: "07 a 13 de dezembro",
      descadastrar: "https://exemplo.test/sair"
    });
    expect(html).toContain('href="https://www.klysman.com.br/blog/um-artigo/?origem=newsletter"');
    expect(html).not.toContain('href="https://www.klysman.com.br/blog/um-artigo/"');
  });
});
