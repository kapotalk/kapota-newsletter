import { resumo, confirmacao, acessoPainel, acessoMyfam, acessoAgroop, avisoPainel } from "./templates.js";

const FROM = "Klysman Kley <novidades@kapota.com.br>";

async function sendEmail(env, { to, subject, html, from = FROM }) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to, subject, html }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Resend falhou (${res.status}): ${body}`);
  }
  return res.json();
}

const SERIES = {
  "Radar de Notícias": "Se Atualize",
  "Leitura Estratégica": "Se Atualize",
  "Radar da Semana": "Resumo da Semana",
  "Modelo Mental": "Nota Mental",
  "Frase Comentada": "Pensa Nisso",
};

// Mapeia nome antigo de série pro novo, preservando sufixo " #N".
export function renameCategory(category) {
  if (typeof category !== "string") return category;
  const m = category.trim().match(/^(.*?)(\s+#\d+)?$/);
  const base = m[1];
  return SERIES[base] ? SERIES[base] + (m[2] ?? "") : category;
}

export async function sendConfirmationEmail(env, email, confirmUrl) {
  const { assunto, html } = confirmacao({ confirmar: confirmUrl });
  return sendEmail(env, { to: email, subject: assunto, html });
}

export async function sendWeeklyDigest(env, email, unsubscribeUrl, posts, weekLabel) {
  const mapped = posts.map((p) => ({ ...p, category: renameCategory(p.category) }));
  const { assunto, html } = resumo({ posts: mapped, periodo: weekLabel, descadastrar: unsubscribeUrl });
  return sendEmail(env, { to: email, subject: assunto, html });
}

// Código de login dos painéis; pedido pelo servidor dos painéis via service binding (ver Correio em index.js).
export async function sendAccessCode(env, email, codigo, nome) {
  const { assunto, html } = acessoPainel({ codigo, nome });
  return sendEmail(env, { to: email, subject: assunto, html, from: "Painéis Kapota <acesso@kapota.com.br>" });
}

// Código de login do myfam (app da família); pedido pelo Worker do myfam via service binding (Correio.codigoMyfam).
export async function sendMyfamCode(env, email, codigo, nome) {
  const { assunto, html } = acessoMyfam({ codigo, nome });
  return sendEmail(env, { to: email, subject: assunto, html, from: "myfam <acesso@kapota.com.br>" });
}

export async function sendAgroopCode(env, email, codigo, nome) {
  const { assunto, html } = acessoAgroop({ codigo, nome });
  return sendEmail(env, { to: email, subject: assunto, html, from: "Agroop <acesso@kapota.com.br>" });
}

// Aviso dos painéis pro dono; pedido pelo servidor dos painéis via service binding (Correio.avisoDoPainel em index.js).
const LINK_PAINEL = /^https:\/\/painel\.kapota\.com\.br\/\S{0,500}$/;
export function validaAviso(d) {
  const o = d && typeof d === "object" ? d : {};
  const para = String(o.para || ""), assunto = String(o.assunto || "").trim(), texto = String(o.texto || "").trim(), link = String(o.link || "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(para) || !assunto || assunto.length > 200 || !texto || texto.length > 8000 || !LINK_PAINEL.test(link)) {
    throw new Error("Pedido de aviso inválido");
  }
  return { para, assunto, texto, link };
}
export async function sendPanelNotice(env, aviso) {
  const { assunto, html } = avisoPainel(aviso);
  return sendEmail(env, { to: aviso.para, subject: assunto, html, from: "Painéis Kapota <acesso@kapota.com.br>" });
}
