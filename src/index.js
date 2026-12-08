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

// Atualiza o estado conforme o tipo do manejo (protocolo IATF por lote + registro de animais por chip).
function aplicarManejo(estado, body) {
  if (!estado.animais) estado.animais = {};
  const lote = String(body.lote || "").trim();
  const data = String(body.data || "").trim(); // yyyy-MM-dd
  const tipo = body.tipo || "";

  // Protocolo IATF (por lote)
  if (tipo.startsWith("iatf_") && lote && data) {
    if (tipo === "iatf_implante") {
      estado.iatf[lote] = { implante: data, hormonio: "", inseminacao: "", ultrassom: "" };
    } else {
      const l = estado.iatf[lote] || { implante: "", hormonio: "", inseminacao: "", ultrassom: "" };
      if (tipo === "iatf_hormonio") l.hormonio = data;
      else if (tipo === "iatf_inseminacao") l.inseminacao = data;
      else if (tipo === "iatf_ultrassom") l.ultrassom = data;
      estado.iatf[lote] = l;
    }
  }

  // Registro de animais por chip (entrada/saida/pesagem/contagem)
  const lista = Array.isArray(body.animais) ? body.animais : [];
  for (const a of lista) {
    const chip = a && a.chip != null ? String(a.chip).replace(/\D/g, "") : "";
    if (chip.length < 8) continue;
    const atual = estado.animais[chip] || { entrada: "", saida: "", peso: null };
    if (tipo === "entrada" || tipo === "nascimento") {
      atual.entrada = data || atual.entrada; atual.saida = "";
      if (a.peso != null) atual.peso = a.peso;
    } else if (tipo === "saida") {
      atual.saida = data || atual.saida;
    } else if (tipo === "pesagem" || tipo === "contagem") {
      if (a.peso != null) atual.peso = a.peso;
      if (!atual.entrada) atual.entrada = data;
    }
    estado.animais[chip] = atual;
  }
}

// Chips de animais ativos (entraram e nao sairam) registrados pelo app.
function chipsAtivos(estado) {
  return Object.entries(estado.animais || {})
    .filter(([, v]) => v && !v.saida)
    .map(([chip]) => chip);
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

      // Chips ativos cadastrados pelo app (entradas que ainda nao sairam)
      if (request.method === "GET" && url.pathname === "/chips") {
        const fazenda = fazendaDe(url, null);
        const estado = await carregar(env, fazenda);
        return json({ ok: true, chips: chipsAtivos(estado) });
      }

      return json({ erro: "rota não encontrada" }, 404);
    } catch (e) {
      return json({ erro: String(e && e.message || e) }, 500);
    }
  },
};
