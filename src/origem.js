// Endereço do site e as páginas que chamam o /subscribe e o /contact pelo navegador (CORS).
// O site saiu do kapota.com.br pro www.klysman.com.br em 03/12/2026 (o kapota.com.br faz 301 pra lá).
// O endereço antigo continua na lista pra quem ainda está com uma página dele aberta.
export const SITE = "https://www.klysman.com.br";
const PERMITIDAS = new Set([SITE, "https://kapota.com.br"]);

/** Cabeçalhos de CORS desta requisição: devolve a origem dela quando é uma das permitidas. */
export function cors(request) {
  const origem = request.headers.get("Origin");
  return { "Access-Control-Allow-Origin": PERMITIDAS.has(origem) ? origem : SITE, Vary: "Origin" };
}
