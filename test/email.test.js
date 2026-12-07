import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendAccessCode, sendConfirmationEmail, sendMyfamCode, sendPanelNotice, sendWeeklyDigest, validaAviso } from "../src/email.js";

const env = { RESEND_API_KEY: "re_test_key" };

const POST_A = {
  title: "Post de teste",
  url: "https://kapota.com.br/blog/post-de-teste/",
  excerpt: "Um resumo.",
  category: "Pensa Nisso",
};

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ id: "abc" }), { status: 200 })));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("email", () => {
  it("sendPanelNotice manda o aviso dos painéis com o link e os parágrafos", async () => {
    const aviso = validaAviso({
      para: "dono@example.com", assunto: "Se Atualize pronto pras redes: Teste",
      texto: "X\nUm texto.\n\nThreads\nOutro texto.", link: "https://painel.kapota.com.br/painel/#calendario/ps-redes-abc"
    });
    await sendPanelNotice(env, aviso);
    expect(fetch).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(body.to).toBe("dono@example.com");
    expect(body.from).toBe("Painéis Kapota <acesso@kapota.com.br>");
    expect(body.subject).toBe("Se Atualize pronto pras redes: Teste");
    expect(body.html).toContain("https://painel.kapota.com.br/painel/#calendario/ps-redes-abc");
    expect(body.html).toContain("Um texto.");
    expect(body.html).toContain("Outro texto.");
  });

  it("validaAviso recusa email inválido, link fora do painel e texto vazio", () => {
    const ok = { para: "a@b.co", assunto: "a", texto: "b", link: "https://painel.kapota.com.br/" };
    expect(validaAviso(ok)).toEqual(ok);
    expect(() => validaAviso({ ...ok, para: "x" })).toThrow();
    expect(() => validaAviso({ ...ok, link: "https://outro.com/" })).toThrow();
    expect(() => validaAviso({ ...ok, texto: "  " })).toThrow();
    expect(() => validaAviso({ ...ok, assunto: "a".repeat(201) })).toThrow();
  });

  it("sendMyfamCode manda o código do myfam com remetente e assunto próprios", async () => {
    await sendMyfamCode(env, "pessoa@example.com", "123456", "Josilenny");
    expect(fetch).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(body.to).toBe("pessoa@example.com");
    expect(body.from).toBe("myfam <acesso@kapota.com.br>");
    expect(body.subject).toBe("123 456 é seu código do myfam");
    expect(body.html).toContain("123 456");
    expect(body.html).toContain("Oi, Josilenny.");
    expect(body.html).not.toContain("Kapota");
  });

  it("sendConfirmationEmail chama a API do Resend com o link certo", async () => {
    await sendConfirmationEmail(env, "a@example.com", "https://worker.example/confirm?token=xyz");
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers.Authorization).toBe("Bearer re_test_key");
    const body = JSON.parse(init.body);
    expect(body.to).toBe("a@example.com");
    expect(body.html).toContain("https://worker.example/confirm?token=xyz");
  });

  it("sendWeeklyDigest inclui um card por post, com link e descadastro", async () => {
    await sendWeeklyDigest(env, "b@example.com", "https://worker.example/unsubscribe?token=u1", [POST_A], "08 a 14 de setembro");
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(body.subject).toBe("Resumo da semana: 1 artigo novo");
    expect(body.html).toContain("Post de teste");
    expect(body.html).toContain("https://kapota.com.br/blog/post-de-teste/");
    expect(body.html).toContain("https://worker.example/unsubscribe?token=u1");
    expect(body.html).toContain("08 a 14 de setembro");
  });

  it("sendWeeklyDigest lista múltiplos posts e usa plural no assunto", async () => {
    const postB = { ...POST_A, title: "Segundo post", url: "https://kapota.com.br/blog/segundo/" };
    await sendWeeklyDigest(env, "b@example.com", "https://worker.example/unsubscribe?token=u1", [POST_A, postB], "08 a 14 de setembro");
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(body.subject).toBe("Resumo da semana: 2 artigos novos");
    expect(body.html).toContain("Post de teste");
    expect(body.html).toContain("Segundo post");
  });

  it("sendConfirmationEmail usa o assunto novo", async () => {
    await sendConfirmationEmail(env, "a@example.com", "https://worker.example/confirm?token=xyz");
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(body.subject).toBe("Confirma sua inscrição na Leitura de Mercado");
  });

  it("renomeia séries antigas, preservando o sufixo #N", async () => {
    const mk = (category) => ({ ...POST_A, title: "Titulo", category });
    const posts = [
      mk("Radar de Notícias #12"),
      mk("Leitura Estratégica"),
      mk("Radar da Semana #3"),
      mk("Modelo Mental"),
      mk("Frase Comentada #8"),
      mk("Bastidores"),
    ];
    await sendWeeklyDigest(env, "b@example.com", "https://worker.example/unsubscribe?token=u1", posts, "08 a 14 de novembro");
    const { html } = JSON.parse(fetch.mock.calls[0][1].body);
    expect(html).toContain("Se Atualize #12");
    expect(html).toContain("Resumo da Semana #3");
    expect(html).toContain("Nota Mental");
    expect(html).toContain("Pensa Nisso #8");
    expect(html).toContain("Bastidores");
    expect(html).not.toMatch(/Radar de Notícias|Leitura Estratégica|Radar da Semana|Modelo Mental|Frase Comentada/);
  });

  it("nenhum email contém travessão", async () => {
    await sendWeeklyDigest(env, "b@example.com", "https://worker.example/unsubscribe?token=u1", [POST_A], "08 a 14 de novembro");
    await sendConfirmationEmail(env, "a@example.com", "https://worker.example/confirm?token=xyz");
    for (const [, init] of fetch.mock.calls) {
      const { subject, html } = JSON.parse(init.body);
      expect(subject + html).not.toMatch(/[—–]/);
    }
  });

  it("lança erro se o Resend responder com falha", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("erro interno", { status: 500 })));
    await expect(
      sendConfirmationEmail(env, "a@example.com", "https://worker.example/confirm?token=xyz")
    ).rejects.toThrow(/Resend falhou/);
  });

  it("escapa caracteres HTML especiais em título, resumo e categoria", async () => {
    await sendWeeklyDigest(env, "c@example.com", "https://worker.example/unsubscribe?token=u1", [
      {
        title: "<script>alert(1)</script>",
        url: "https://kapota.com.br/blog/test/",
        excerpt: "Resumo com <tags> & \"aspas\"",
        category: "<b>Categoria</b>",
      },
    ], "08 a 14 de setembro");
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(body.html).not.toContain("<script>alert(1)</script>");
    expect(body.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(body.html).toContain("&lt;tags&gt;");
    expect(body.html).toContain("&amp;");
    expect(body.html).toContain("&quot;");
    expect(body.html).toContain("&lt;b&gt;");
    // URLs should not contain the raw unescaped attribute-breaking sequence
    expect(body.html).toContain("https://kapota.com.br/blog/test/");
  });

  it("escapa aspas em post.url pra não quebrar o atributo href", async () => {
    await sendWeeklyDigest(env, "d@example.com", "https://worker.example/unsubscribe?token=u1", [
      {
        title: "Post com URL maliciosa",
        url: 'https://kapota.com.br/blog/x" onmouseover="alert(1)',
        excerpt: "Resumo normal.",
        category: "Categoria",
      },
    ], "08 a 14 de setembro");
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(body.html).not.toContain('x" onmouseover="alert(1)');
    expect(body.html).toContain("x&quot; onmouseover=&quot;alert(1)");
  });

  it("sendAccessCode manda o código dos painéis, com o remetente de acesso", async () => {
    await sendAccessCode(env, "e@example.com", "123456", "Ana <b>");
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(body.from).toBe("Painéis Kapota <acesso@kapota.com.br>");
    expect(body.subject).toBe("123 456 é seu código pros painéis");
    expect(body.html).toContain("123 456");
    expect(body.html).toContain("Ana &lt;b&gt;");
    expect(body.html).not.toMatch(/[\u2013\u2014]/);
  });
});
