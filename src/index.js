import { handleSubscribe } from "./handlers/subscribe.js";
import { handleConfirm } from "./handlers/confirm.js";
import { handleUnsubscribe } from "./handlers/unsubscribe.js";
import { handleContact } from "./handlers/contact.js";
import { handleRegisterPost } from "./handlers/registerPost.js";
import { sendPendingDigest } from "./digest.js";
import { WorkerEntrypoint } from "cloudflare:workers";
import { sendAccessCode, sendMyfamCode, sendAgroopCode, sendPanelNotice, validaAviso } from "./email.js";
import { cadastrar, acesso, evento, visita, ErroCadastro } from "./materiais.js";
import { registrar } from "./leituras.js";

// Chamado pelo servidor dos painéis (painel.kapota.com.br) por service binding.
// Não tem rota pública: só quem tem o binding consegue chamar.
export class Correio extends WorkerEntrypoint {
  async codigoDeAcesso(email, codigo, nome) {
    if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(String(codigo))) {
      throw new Error("Pedido de código inválido");
    }
    await sendAccessCode(this.env, email, String(codigo), typeof nome === "string" ? nome.slice(0, 80) : "");
    return { ok: true };
  }

  // Código de login do myfam (Worker myfam-casa-*), com o visual do myfam.
  async codigoMyfam(email, codigo, nome) {
    if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(String(codigo))) {
      throw new Error("Pedido de código inválido");
    }
    await sendMyfamCode(this.env, email, String(codigo), typeof nome === "string" ? nome.slice(0, 80) : "");
    return { ok: true };
  }

  // Código de login do Agroop (Worker agroop-app, app.agroop.com.br), com o visual do Agroop.
  async codigoAgroop(email, codigo, nome) {
    if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(String(codigo))) {
      throw new Error("Pedido de código inválido");
    }
    await sendAgroopCode(this.env, email, String(codigo), typeof nome === "string" ? nome.slice(0, 80) : "");
    return { ok: true };
  }

  // Aviso dos painéis pro dono (ex.: textos do Se Atualize prontos pras redes), com o link que abre o painel.
  async avisoDoPainel(dados) {
    await sendPanelNotice(this.env, validaAviso(dados));
    return { ok: true };
  }
}

// Chamado pelo Worker kapota-conteudos (conteudos.kapota.com.br) por service binding:
// cadastro pra liberar os materiais, aparelho liberado, quem abriu/chegou ao fim e visitas.
// Erros de validação voltam como { erro, status } (não lançam), pro conteudos repassar.
export class Materiais extends WorkerEntrypoint {
  async cadastrar(dados, contexto = {}) {
    try {
      return await cadastrar(this.env, dados, {
        ip: typeof contexto.ip === "string" ? contexto.ip : "unknown",
        segundos: typeof contexto.segundos === "number" ? contexto.segundos : null,
      });
    } catch (e) {
      if (e instanceof ErroCadastro) return { erro: e.message, status: e.status };
      throw e;
    }
  }
  async acesso(token) {
    return acesso(this.env, token);
  }
  async evento(token, dados) {
    return evento(this.env, token, dados);
  }
  async visita(material, titulo) {
    return visita(this.env, material, titulo);
  }
}

// Chamado pelo Worker kapota-site (www.klysman.com.br) por service binding: o script do artigo mandou "abriu" ou "fim".
// Só repassa slug, tipo e origem; qualquer outro campo do pedido fica de fora.
export class Leituras extends WorkerEntrypoint {
  async registrar(dados) {
    return registrar(this.env, { slug: dados?.slug, tipo: dados?.tipo, origem: dados?.origem });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/subscribe") return handleSubscribe(request, env);
    if (url.pathname === "/contact") return handleContact(request, env);
    if (url.pathname === "/confirm") return handleConfirm(request, env);
    if (url.pathname === "/unsubscribe") return handleUnsubscribe(request, env);
    if (url.pathname === "/admin/register-post") return handleRegisterPost(request, env);
    return new Response("Not found", { status: 404 });
  },

  async scheduled(event, env) {
    const result = await sendPendingDigest(env, new Date(event.scheduledTime));
    console.log(`Resumo semanal: ${JSON.stringify(result)}`);
    if (result.status === "send-failed") {
      throw new Error(`Resumo da semana ${result.weekStart} falhou pra todos os destinatários (${result.posts} posts)`);
    }
  },
};
