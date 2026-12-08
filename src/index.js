// Curral Sync — cérebro compartilhado do app Fazenda VS Curral.
// Os celulares MANDAM os lançamentos (POST /manejo) e PUXAM o estado (GET /estado),
// assim todos trabalham juntos com os mesmos dados.
//
// Guarda em KV (binding SYNC), uma chave por fazenda: "estado:<fazenda>".
// Protege com um token simples (env.SYNC_TOKEN) — o mesmo que o usuário coloca
// na configuração do app. O token NÃO fica no código (é segredo do Cloudflare).

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
};

function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...CORS },
  });
}

function fazendaDe(url, body) {
  const f = (body && body.fazenda) || url.searchParams.get("fazenda") || "VS";
  return String(f).trim() || "VS";
}

async function carregar(env, fazenda) {
  const txt = await env.SYNC.get("estado:" + fazenda);
  if (!txt) return { iatf: {}, log: [] };
  try {
    const o = JSON.parse(txt);
    if (!o.iatf) o.iatf = {};
    if (!Array.isArray(o.log)) o.log = [];
    return o;
  } catch {
    return { iatf: {}, log: [] };
  }
}

async function salvar(env, fazenda, estado) {
  await env.SYNC.put("estado:" + fazenda, JSON.stringify(estado));
}

// Atualiza o protocolo IATF do lote conforme o tipo do manejo.
function aplicarManejo(estado, body) {
  const lote = String(body.lote || "").trim();
  const data = String(body.data || "").trim(); // yyyy-MM-dd
  if (!lote || !data) return;
  if (body.tipo === "iatf_implante") {
    estado.iatf[lote] = { implante: data, hormonio: "", inseminacao: "", ultrassom: "" };
  } else {
    const l = estado.iatf[lote] || { implante: "", hormonio: "", inseminacao: "", ultrassom: "" };
    if (body.tipo === "iatf_hormonio") l.hormonio = data;
    else if (body.tipo === "iatf_inseminacao") l.inseminacao = data;
    else if (body.tipo === "iatf_ultrassom") l.ultrassom = data;
    estado.iatf[lote] = l;
  }
}

function maisDias(dataYmd, dias) {
  const d = new Date(dataYmd + "T00:00:00");
  if (isNaN(d.getTime())) return null;
  d.setDate(d.getDate() + dias);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yy = d.getFullYear();
  return `${dd}/${mm}/${yy}`;
}

function calcularAlertas(estado) {
  const out = [];
  for (const [lote, l] of Object.entries(estado.iatf || {})) {
    if (l.implante && !l.hormonio) { const x = maisDias(l.implante, 7); if (x) out.push(`LOTE ${lote} — FAZER HORMÔNIO: ${x}`); }
    if (l.implante && !l.inseminacao) { const x = maisDias(l.implante, 8); if (x) out.push(`LOTE ${lote} — FAZER INSEMINAÇÃO: ${x}`); }
    if (l.inseminacao && !l.ultrassom) { const x = maisDias(l.inseminacao, 38); if (x) out.push(`LOTE ${lote} — FAZER ULTRASSOM: ${x}`); }
    if (l.inseminacao) { const a = maisDias(l.inseminacao, 280), b = maisDias(l.inseminacao, 290); if (a && b) out.push(`LOTE ${lote} — PARTO PREVISTO: ${a} a ${b}`); }
  }
  return out;
}

function autorizado(request, env) {
  if (!env.SYNC_TOKEN) return false; // sem token configurado, bloqueia
  const h = request.headers.get("Authorization") || "";
  const t = h.startsWith("Bearer ") ? h.slice(7).trim() : "";
  return t && t === env.SYNC_TOKEN;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

    if (url.pathname === "/" || url.pathname === "/saude") {
      return json({ ok: true, servico: "curral-sync" });
    }

    if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
    if (!autorizado(request, env)) return json({ erro: "token inválido" }, 401);

    try {
      if (request.method === "POST" && url.pathname === "/manejo") {
        let body;
        try { body = await request.json(); } catch { return json({ erro: "json inválido" }, 400); }
        const fazenda = fazendaDe(url, body);
        const estado = await carregar(env, fazenda);
        aplicarManejo(estado, body);
        estado.log.push({
          tipo: body.tipo || "", lote: String(body.lote || ""), data: String(body.data || ""),
          n: Array.isArray(body.animais) ? body.animais.length : 0, ts: new Date().toISOString(),
        });
        if (estado.log.length > 1000) estado.log = estado.log.slice(-1000);
        await salvar(env, fazenda, estado);
        return json({ ok: true, alertas: calcularAlertas(estado) });
      }

      if (request.method === "GET" && url.pathname === "/estado") {
        const fazenda = fazendaDe(url, null);
        const estado = await carregar(env, fazenda);
        return json({ ok: true, iatf: estado.iatf, alertas: calcularAlertas(estado) });
      }

      if (request.method === "GET" && url.pathname === "/alertas") {
        const fazenda = fazendaDe(url, null);
        const estado = await carregar(env, fazenda);
        return json({ ok: true, alertas: calcularAlertas(estado) });
      }

      return json({ erro: "rota não encontrada" }, 404);
    } catch (e) {
      return json({ erro: String(e && e.message || e) }, 500);
    }
  },
};
