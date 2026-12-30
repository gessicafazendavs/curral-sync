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

function html(s) {
  return new Response(s, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", ...CORS } });
}

// Pagina do "Curral" dentro do sistema — espelha o menu do app e mostra os dados que ele mandou.
const PAGINA = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>CURRAL — Fazenda VS</title>
<style>
:root{--green:#214f39;--pale:#e9f0e5;--line:#d9e1d6;--red:#923428;--muted:#526359}
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:#192e27;background:#f5f6ef;text-transform:uppercase}
input[type=password],input[type=email],input[type=url]{text-transform:none}
header{background:var(--green);color:#fff;padding:14px 18px;font-weight:700;letter-spacing:.02em}
.tabs{display:flex;flex-wrap:wrap;gap:6px;padding:12px 14px;background:#fff;border-bottom:1px solid var(--line)}
.tab{border:1px solid var(--line);background:#fff;border-radius:8px;padding:8px 12px;font-size:14px;font-weight:600;cursor:pointer;color:var(--muted)}
.tab.on{background:var(--green);color:#fff;border-color:var(--green)}
.wrap{padding:16px 14px;max-width:1100px;margin:auto}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:16px}
.card{background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px}
.card span{color:var(--muted);font-size:13px}.card strong{display:block;font-size:24px;margin-top:4px}
.cards.mini{grid-template-columns:repeat(auto-fit,minmax(88px,max-content));gap:6px;margin-bottom:10px}
.cards.mini .card{padding:6px 10px}
.cards.mini .card span{font-size:11px}
.cards.mini .card strong{font-size:16px;margin-top:2px}
.filtros{display:flex;flex-wrap:wrap;gap:6px;align-items:end;margin:8px 0}
.filtros label{display:grid;font-size:12px;gap:2px}
.filtros input{padding:6px;border:1px solid var(--line);border-radius:6px}
table{width:100%;border-collapse:collapse;background:#fff;font-size:14px;border:1px solid var(--line)}
th,td{padding:9px 11px;border-top:1px solid var(--line);text-align:left}th{background:var(--pale);color:var(--green)}
.iatf th,.iatf td{padding:5px 7px;white-space:nowrap}
.iatf th:nth-child(n+2):nth-child(-n+9),.iatf td:nth-child(n+2):nth-child(-n+9){text-align:center}
.neg{color:var(--red)}.empty{color:var(--muted);padding:16px;text-align:center}
.al{background:#fff3e0;border:1px solid #e0a96d;border-radius:10px;padding:10px 12px;margin-bottom:8px;color:#8a4b00;font-weight:600}
.upd{color:var(--muted);font-size:12px;padding:0 14px 18px;max-width:1100px;margin:auto}
.layout{display:grid;grid-template-columns:210px minmax(0,1fr);align-items:start}
.side{background:var(--green);color:#fff;padding:14px 10px;display:flex;flex-direction:column;gap:6px;min-height:70vh}
.side .voltar{color:#fff;font-weight:700;text-decoration:none;display:block;padding:8px;border-bottom:1px solid rgba(255,255,255,.35);margin-bottom:6px;font-size:13px}
.sidemenu{display:flex;flex-direction:column;gap:6px}
.sidemenu .tab{display:block;width:100%;text-align:left;background:rgba(255,255,255,.1);color:#fff;border:1px solid rgba(255,255,255,.28);border-radius:8px;padding:10px 12px;cursor:pointer}
.sidemenu .tab.on{background:#fff;color:var(--green);border-color:#fff}
main{min-width:0}
main .tabs{border-top:none}
@media(max-width:640px){.layout{grid-template-columns:1fr}.side{min-height:0}}
</style></head><body>
<header style="display:flex;align-items:center;justify-content:space-between;gap:10px"><span>CURRAL — FAZENDA VS</span><button onclick="apagarTudo()" style="background:var(--red);color:#fff;border:0;border-radius:8px;padding:8px 12px;font-weight:700;cursor:pointer;text-transform:uppercase">APAGAR TUDO</button></header>
<div class="tabs" id="tabs"></div>
<div class="wrap" id="conteudo"><p class="empty">Carregando…</p></div>
<div class="upd" id="upd"></div>
<script>
var D={iatf:{},log:[],animais:{},cadastros:[],saidas:[],alertas:[]};
function apagarTudo(){
  var t=(prompt("Para APAGAR TODOS os lançamentos do curral, digite o TOKEN DE SINCRONIZAÇÃO:")||"").trim();
  if(!t)return;
  if(!confirm("Tem certeza? Isso apaga TODOS os lançamentos do curral e NÃO tem como desfazer."))return;
  fetch("/curral/zerar"+location.search,{method:"POST",headers:{"Authorization":"Bearer "+t}}).then(function(r){return r.json();}).then(function(j){if(j&&j.ok){alert("Curral zerado. Começando do zero.");carregar();}else{alert("Falha: "+((j&&j.erro)||"token inválido"));}}).catch(function(){alert("Falha ao apagar.");});
}
var MENUS=[["entrada","ENTRADA"],["saida","SAÍDA"],["nascimento","NASCIMENTO"],["pesagem","PESAGEM DE ROTINA"],["contagem","CONTAGEM PARA INDEA"],["contagemsimples","CONTAGEM SIMPLES"],["manejo","MANEJO"],["estoque","TOTAL DE ANIMAIS"],["gmd","GMD"]];
var MENUS_BOT=[["cadastros","CADASTROS"],["iatf","IATF"],["confinamento","CONFINAMENTO"],["embrioes","EMBRIÕES"]];
function voltarSistemas(e){if(e)e.preventDefault();if(history.length>1)history.back();else location.href="https://fazenda-vs.gessicafazendavs.workers.dev";}
var atual=((/[?&]tab=([a-z]+)/.exec(location.search)||[])[1])||"entrada";
var SEM_EXCLUIR=/[?&]semexcluir=1/.test(location.search);
function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}
function dt(s){if(!s)return"—";var p=String(s).split("-");return p.length===3?p[2]+"/"+p[1]+"/"+p[0]:s;}
function kg(v){if(v==null||v==="")return"—";var n=Number(v);var t=(isNaN(n)?v:n)+" kg";return n<0?'<span class="neg">'+t+'</span>':t;}
function animaisArr(){return Object.keys(D.animais||{}).map(function(c){var a=D.animais[c];return {chip:c,entrada:a.entrada,saida:a.saida,peso:a.peso,codigo:a.codigo,obs:a.obs,motivo:a.motivo,responsavel:a.responsavel,comprador:a.comprador,raca:a.raca,sexo:a.sexo,nasc:a.nasc,idade:a.idade,pesagens:a.pesagens,fornecedor:a.fornecedor};});}
function gmdCalc(a,de,ate){var ps=((a&&a.pesagens)||[]).filter(function(x){return x&&x.p!=null&&x.d;});if(de)ps=ps.filter(function(x){return x.d>=de;});if(ate)ps=ps.filter(function(x){return x.d<=ate;});if(ps.length<2)return null;ps=ps.slice().sort(function(x,y){return (x.d||"").localeCompare(y.d||"");});var f=ps[0],l=ps[ps.length-1];var d1=new Date(String(f.d)+"T00:00:00"),d2=new Date(String(l.d)+"T00:00:00");if(isNaN(d1.getTime())||isNaN(d2.getTime()))return null;var dias=Math.round((d2-d1)/86400000);if(dias<=0)return null;var p1=Number(f.p),p2=Number(l.p);return {primeiro:p1,ultimo:p2,ganho:p2-p1,dias:dias,gmd:(p2-p1)/dias};}
function faixaIdade(ymd){if(!ymd)return"—";var d=new Date(String(ymd)+"T00:00:00");if(isNaN(d.getTime()))return"—";var now=new Date();var m=(now.getFullYear()-d.getFullYear())*12+(now.getMonth()-d.getMonth());if(now.getDate()<d.getDate())m--;if(m<0)m=0;if(m<=4)return"0 a 4 meses";if(m<=12)return"5 a 12 meses";if(m<=24)return"13 a 24 meses";if(m<=36)return"25 a 36 meses";return"acima de 36 meses";}
var FAIXAS=["0 a 4 meses","5 a 12 meses","13 a 24 meses","25 a 36 meses","acima de 36 meses"];
function cardsFaixa(arr){var fd={};FAIXAS.forEach(function(f){fd[f]=0;});arr.forEach(function(a){var f=faixaIdade(a.nasc);if(fd[f]!=null)fd[f]++;});return cardsMini(FAIXAS.map(function(f){return [f,fd[f]];}));}
var FAIXAS_CURTO=["0 a 4","5 a 12","13 a 24","25 a 36","+36"];
function tabelaFaixaSexo(arr){var c={"MACHO":{},"FÊMEA":{},"TOTAL":{}};["MACHO","FÊMEA","TOTAL"].forEach(function(s){FAIXAS.forEach(function(f){c[s][f]=0;});c[s].T=0;});arr.forEach(function(a){var f=faixaIdade(a.nasc);if(FAIXAS.indexOf(f)<0)return;var s=(a.sexo==="FÊMEA")?"FÊMEA":(a.sexo==="MACHO"?"MACHO":null);if(!s)return;c[s][f]++;c[s].T++;c.TOTAL[f]++;c.TOTAL.T++;});var cols=["SEXO"].concat(FAIXAS_CURTO).concat(["TOTAL"]);var linhas=["MACHO","FÊMEA","TOTAL"].map(function(s){return [s].concat(FAIXAS.map(function(f){return c[s][f];})).concat([c[s].T]);});return tabela(cols,linhas);}
function filtroCodigo(arr){var q=(window.__buscaCodigo||"").trim();if(!q)return arr;return arr.filter(function(a){return String(a.codigo||"").indexOf(q)>=0;});}
function numCodigo(c){var n=parseInt(String(c||"").replace(/\D/g,""),10);return isNaN(n)?-1:n;}
function agruparCodigo(arr,campoData){var m={};arr.forEach(function(a){var c=a.codigo||"(sem código)";if(!m[c])m[c]={codigo:c,data:"",qtde:0,total:0,motivo:"",responsavel:"",comprador:"",raca:""};m[c].qtde++;var p=parseFloat(String(a.peso).replace(",","."));if(!isNaN(p)&&p>0)m[c].total+=p;var d=a[campoData]||"";if(d>m[c].data)m[c].data=d;if(!m[c].motivo&&a.motivo)m[c].motivo=a.motivo;if(!m[c].responsavel&&a.responsavel)m[c].responsavel=a.responsavel;if(!m[c].comprador&&a.comprador)m[c].comprador=a.comprador;if(!m[c].raca&&a.raca)m[c].raca=a.raca;});var g=Object.keys(m).map(function(k){return m[k];});g.sort(function(x,y){var dn=numCodigo(y.codigo)-numCodigo(x.codigo);if(dn!==0)return dn;return (y.data||"").localeCompare(x.data||"");});return g;}
function tabela(cols,linhas){if(!linhas.length)return '<p class="empty">Nada lançado pelo app ainda.</p>';var h="<table><tr>";for(var i=0;i<cols.length;i++)h+="<th>"+cols[i]+"</th>";h+="</tr>";for(var j=0;j<linhas.length;j++){h+="<tr>";for(var k=0;k<linhas[j].length;k++)h+="<td>"+linhas[j][k]+"</td>";h+="</tr>";}return h+"</table>";}
function logDe(tipo){return (D.log||[]).filter(function(e){return e.tipo===tipo;}).slice().reverse();}
function cards(arr){var h='<div class="cards">';for(var i=0;i<arr.length;i++)h+='<div class="card"><span>'+arr[i][0]+'</span><strong>'+arr[i][1]+'</strong></div>';return h+'</div>';}
function cardsMini(arr){var h='<div class="cards mini">';for(var i=0;i<arr.length;i++)h+='<div class="card"><span>'+arr[i][0]+'</span><strong>'+arr[i][1]+'</strong></div>';return h+'</div>';}
function campoFiltro(id,label,val){return '<label>'+label+'<input id="'+id+'" value="'+esc(val||"")+'" oninput="aplicarFiltros()" placeholder="filtrar" style="width:112px"></label>';}
function selSituacao(){var s=(window.__filtros&&window.__filtros.situacao)||"Ativos";var ops=["Ativos","Inativos","Todos"];var o="";for(var i=0;i<ops.length;i++)o+='<option'+(ops[i]===s?" selected":"")+'>'+ops[i]+'</option>';return '<label>Situação<select id="fSituacao" onchange="aplicarFiltros()" style="padding:6px">'+o+'</select></label>';}
function filtrosBar(comSituacao){var f=window.__filtros||{};var de=(f.de!=null?f.de:(localStorage.getItem("filtroDe")||""));var hoje=new Date().toISOString().slice(0,10);var ate=(f.ate!=null&&f.ate!==""?f.ate:hoje);return '<div class="filtros">'+campoFiltro("fCodigo","Código",f.codigo)+campoFiltro("fMotivo","Motivo",f.motivo)+campoFiltro("fComprador","Comprador",f.comprador)+campoFiltro("fRaca","Raça",f.raca)+campoFiltro("fResp","Responsável",f.responsavel)+'<label>De<input type="date" id="fDe" value="'+esc(de)+'" oninput="aplicarFiltros()"></label><label>Até<input type="date" id="fAte" value="'+esc(ate)+'" oninput="aplicarFiltros()"></label>'+(comSituacao?selSituacao():"")+'</div>';}
function aplicarFiltros(){var tb=document.querySelector("#conteudo table");if(!tb)return;var rows=tb.querySelectorAll("tr");if(!rows.length)return;var ths=rows[0].querySelectorAll("th");var idx={};for(var k=0;k<ths.length;k++)idx[(ths[k].textContent||"").trim().toUpperCase()]=k;if(idx["COMPRADOR"]==null&&idx["CLIENTE"]!=null)idx["COMPRADOR"]=idx["CLIENTE"];function gv(id){var e=document.getElementById(id);return e?(e.value||"").trim().toUpperCase():"";}var fc=gv("fCodigo"),fm=gv("fMotivo"),fco=gv("fComprador"),fr=gv("fRaca"),fre=gv("fResp");var de=document.getElementById("fDe"),ate=document.getElementById("fAte");de=de?de.value:"";ate=ate?ate.value:"";if(document.getElementById("fDe"))localStorage.setItem("filtroDe",de);var fsit=(document.getElementById("fSituacao")||{}).value||"";window.__filtros={codigo:fc,motivo:fm,comprador:fco,raca:fr,responsavel:fre,de:de,ate:ate,situacao:fsit};function cel(row,nome){var i=idx[nome];return i==null?"":((row.children[i]&&row.children[i].textContent)||"").toUpperCase();}function dataRow(row){var i=idx["DATA"];if(i==null)return null;var t=((row.children[i]&&row.children[i].textContent)||"").trim();var p=t.split("/");return (p.length===3&&p[2].length===4)?(p[2]+"-"+p[1]+"-"+p[0]):null;}var nBase=0,nVis=0,qtdeBase=0,ativoBase=0,inativoBase=0;var qi=idx["QTDE"],si=idx["SITUAÇÃO"];for(var r=1;r<rows.length;r++){var row=rows[r];var base=true;if(fc&&cel(row,"CÓDIGO").indexOf(fc)<0)base=false;if(base&&fm&&cel(row,"MOTIVO").indexOf(fm)<0)base=false;if(base&&fco&&cel(row,"COMPRADOR").indexOf(fco)<0)base=false;if(base&&fr&&cel(row,"RAÇA").indexOf(fr)<0)base=false;if(base&&fre&&cel(row,"RESPONSÁVEL").indexOf(fre)<0)base=false;if(base&&(de||ate)){var d=dataRow(row);if(d){if(de&&d<de)base=false;if(ate&&d>ate)base=false;}}var sv=si!=null?cel(row,"SITUAÇÃO").trim():"";if(base){nBase++;if(qi!=null){var v=parseInt((row.children[qi]&&row.children[qi].textContent)||"0",10);if(!isNaN(v))qtdeBase+=v;}if(sv==="ATIVO")ativoBase++;else if(sv==="INATIVO")inativoBase++;}var vis=base;if(vis&&fsit&&fsit!=="Todos"&&si!=null){if(fsit==="Ativos"&&sv!=="ATIVO")vis=false;if(fsit==="Inativos"&&sv!=="INATIVO")vis=false;}if(vis)nVis++;row.style.display=vis?"":"none";}var cds=document.querySelectorAll("#conteudo .cards .card");for(var c=0;c<cds.length;c++){var lab=((cds[c].querySelector("span")||{}).textContent||"").trim().toUpperCase();var st=cds[c].querySelector("strong");if(!st)continue;if(lab.indexOf("ANIMAIS ATIVOS")>=0)st.textContent=(qi!=null?qtdeBase:nBase);else if(lab==="ATIVOS")st.textContent=(si!=null?ativoBase:nBase);else if(lab.indexOf("INATIVOS")>=0)st.textContent=(si!=null?inativoBase:0);else if(lab==="TOTAL")st.textContent=(si!=null?nVis:nBase);else if(lab==="LOTES"||lab==="LANÇAMENTOS"||lab==="SAÍDAS"||lab==="PESADOS")st.textContent=nBase;}}
function buscaBox(){return '<div style="margin:8px 0"><input placeholder="Buscar por código e tecla Enter" value="'+esc(window.__buscaCodigo||"")+'" onchange="window.__buscaCodigo=this.value;render();" style="padding:8px;width:220px">'+(window.__buscaCodigo?' <button onclick="limparBusca()">limpar</button>':'')+'</div>';}
function limparBusca(){window.__buscaCodigo="";render();}
function formCadastro(){var tipos=["COMPRADOR","VENDEDOR","FORNECEDOR","RAÇA","OUTROS"];var ed=window.__editData||{};var resp=window.__editId?(ed.responsavel||""):(localStorage.getItem("cadResp")||"");var opts="";for(var i=0;i<tipos.length;i++){var sel=(ed.tipo===tipos[i])?" selected":"";opts+='<option value="'+tipos[i]+'"'+sel+'>'+tipos[i]+'</option>';}return '<div style="background:#fff;border:1px solid #ddd;border-radius:10px;padding:12px;margin:8px 0;display:grid;gap:8px;max-width:520px"><strong>'+(window.__editId?"Editar cadastro":"Novo cadastro")+'</strong><select id="cadTipo" style="padding:8px">'+opts+'</select><input id="cadNome" placeholder="Nome" value="'+esc(ed.nome||"")+'" style="padding:8px"><input id="cadDoc" placeholder="CPF / CNPJ" value="'+esc(ed.documento||"")+'" style="padding:8px"><input id="cadTel" placeholder="Telefone" value="'+esc(ed.telefone||"")+'" style="padding:8px"><input id="cadObs" placeholder="Observação" value="'+esc(ed.obs||"")+'" style="padding:8px"><input id="cadResp" placeholder="Responsável (seu nome)" value="'+esc(resp)+'" style="padding:8px"><button onclick="salvarCadastro()" style="padding:10px;background:#2E7D32;color:#fff;border:0;border-radius:8px;font-weight:700">'+(window.__editId?"Atualizar":"Salvar cadastro")+'</button>'+(window.__editId?'<button onclick="cancelarEdicao()" style="padding:8px">Cancelar edição</button>':'')+'<span id="cadMsg"></span></div>';}
function cancelarEdicao(){window.__editId=null;window.__editData=null;render();}
function buscaCadastroBox(){return '<input id="buscaCad" oninput="filtrarCadastros(this.value)" placeholder="Pesquisar cadastro (nome)..." style="padding:8px;width:260px;margin:8px 0">';}
function filtrarCadastros(q){q=(q||"").trim().toUpperCase();var tb=document.querySelector("#conteudo table");if(!tb)return;var rows=tb.querySelectorAll("tr");for(var i=1;i<rows.length;i++){var txt=(rows[i].textContent||"").toUpperCase();rows[i].style.display=(!q||txt.indexOf(q)>=0)?"":"none";}}
function editCadastro(id){var lista=D.cadastros||[];var c=null;for(var i=0;i<lista.length;i++){if((lista[i].ts||lista[i].id)===id){c=lista[i];break;}}if(!c)return;window.__editId=id;window.__editData=c;render();window.scrollTo(0,0);}
function salvarCadastro(){var nome=(document.getElementById("cadNome").value||"").trim();var msg=document.getElementById("cadMsg");if(!nome){msg.textContent="Digite o nome.";return;}var resp=(document.getElementById("cadResp").value||"").trim();localStorage.setItem("cadResp",resp);var b={id:window.__editId||"",tipo:document.getElementById("cadTipo").value,nome:nome,documento:(document.getElementById("cadDoc").value||"").trim(),telefone:(document.getElementById("cadTel").value||"").trim(),obs:(document.getElementById("cadObs").value||"").trim(),responsavel:resp};msg.textContent="Salvando...";fetch("/curral/cadastro"+location.search,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(b)}).then(function(r){return r.json();}).then(function(j){if(j&&j.ok){window.__editId=null;window.__editData=null;carregar();}else{msg.textContent="Falha ao salvar.";}}).catch(function(){msg.textContent="Falha ao salvar.";});}
function relatorioLog(tipo){var ev=filtroCodigo(logDe(tipo));ev.sort(function(x,y){var dn=numCodigo(y.codigo)-numCodigo(x.codigo);if(dn!==0)return dn;return (y.data||"").localeCompare(x.data||"");});var fe=(window.__loteEdit&&window.__loteEdit.fonte===tipo)?formEditLote():"";return fe+filtrosBar()+cardsMini([["Lançamentos",ev.length]])+tabela(["Código","Data","Motivo","Responsável","Qtde","Peso total","Ações"],ev.map(function(e){return [esc(e.codigo||""),dt(e.data),esc(e.motivo||""),esc(e.responsavel||""),e.n,kg(e.pesoTotal||0),acoesLote(tipo,e.ts)];}));}
function acoesLote(fonte,key){var k=fonte+"|"+key;return '<span style="white-space:nowrap"><button data-lote-edit="'+esc(k)+'" style="padding:3px 8px;margin-right:4px;border:1px solid var(--line);border-radius:6px;background:#fff;cursor:pointer">Editar</button><button data-lote-del="'+esc(k)+'" style="padding:3px 8px;border:0;border-radius:6px;background:var(--red);color:#fff;cursor:pointer">Excluir</button><button data-lote-rel="'+esc(k)+'" title="BAIXAR O RELATÓRIO DESTE LOTE EM EXCEL" style="padding:3px 8px;margin-left:4px;border:0;border-radius:6px;background:var(--green);color:#fff;cursor:pointer;font-weight:700">EXCEL</button></span>';}
function acharLote(fonte,key){if(fonte==="entrada")return (D.entradasLotes||[]).filter(function(l){return String(l.codigo)===key;})[0];if(fonte==="saida")return (D.saidasLotes||[]).filter(function(l){return String(l.codigo)===key;})[0];if(fonte==="nascimento")return (D.nascimentosLotes||[]).filter(function(l){return String(l.codigo)===key;})[0];return (D.log||[]).filter(function(e){return e.tipo===fonte&&e.ts===key;})[0];}
function editarLote(fonte,key){var r=acharLote(fonte,key);if(!r){alert("Lote não encontrado.");return;}window.__loteEdit={fonte:fonte,key:key,rec:r,animais:null,comprador:r.comprador||"",motivo:r.motivo||""};if(fonte==="pesagem"||fonte==="contagem"||fonte==="contagemsimples"||fonte==="manejo"){render();window.scrollTo(0,0);return;}var qs=location.search||"?fazenda=VS";fetch("/curral/lote-animais"+qs+"&fonte="+encodeURIComponent(fonte)+"&codigo="+encodeURIComponent(key)).then(function(x){return x.json();}).then(function(j){window.__loteEdit.animais=(j&&j.animais)||[];window.__loteEdit.semChip=(j&&j.semChip)||[];if(j&&j.comprador!=null)window.__loteEdit.comprador=j.comprador;if(j&&j.motivo!=null)window.__loteEdit.motivo=j.motivo;render();window.scrollTo(0,0);}).catch(function(){window.__loteEdit.animais=[];render();window.scrollTo(0,0);});}
function cancelarLote(){window.__loteEdit=null;render();}
function sincPesos(){var e=window.__loteEdit;if(!e)return;if(e.animais)for(var i=0;i<e.animais.length;i++){var el=document.getElementById("pz_"+i);if(el){var v=(el.value||"").trim();e.animais[i].peso=(v===""?null:(parseFloat(v.replace(",","."))||0));}}var cp=document.getElementById("edComprador");if(cp)e.comprador=cp.value;var m=document.getElementById("edMotivo");if(m)e.motivo=m.value;}
function excluirChip(i){var e=window.__loteEdit;if(!e||!e.animais)return;sincPesos();e.animais.splice(i,1);render();}
function excluirLote(fonte,key){var r=acharLote(fonte,key);var nome=r?(" (código "+(r.codigo||"")+", "+dt(r.data)+")"):"";if(!confirm("EXCLUIR este lote"+nome+"? NÃO tem como desfazer."))return;fetch("/curral/lote-apagar"+location.search,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({fonte:fonte,key:key})}).then(function(r){return r.json();}).then(function(j){if(j&&j.ok){if(window.__loteEdit&&window.__loteEdit.key===key)window.__loteEdit=null;carregar();}else alert("Falha ao excluir.");}).catch(function(){alert("Falha ao excluir.");});}
function formEditLote(){var e=window.__loteEdit;if(!e)return "";var r=e.rec;var isLog=(e.fonte==="pesagem"||e.fonte==="contagem"||e.fonte==="contagemsimples");var semChips=(isLog||e.fonte==="manejo");var h='<div style="background:#fff;border:2px solid var(--green);border-radius:10px;padding:12px;margin:8px 0;display:grid;gap:8px;max-width:640px"><strong>EDITAR LOTE — CÓDIGO '+esc(r.codigo||"")+'</strong>';h+='<label style="display:grid;font-size:12px;gap:2px">Data (dd/mm/aaaa)<input id="edData" value="'+esc(dt(r.data))+'" style="padding:8px"></label>';if(!semChips&&e.fonte!=="nascimento")h+='<label style="display:grid;font-size:12px;gap:2px">Motivo<input id="edMotivo" value="'+esc(e.motivo||"")+'" style="padding:8px"></label>';if(e.fonte==="entrada"||e.fonte==="saida")h+='<label style="display:grid;font-size:12px;gap:2px">'+(e.fonte==="saida"?"Comprador (cliente)":"Fornecedor")+'<input id="edComprador" value="'+esc(e.comprador||"")+'" style="padding:8px"></label>';if(semChips){h+='<label style="display:grid;font-size:12px;gap:2px">Quantidade<input id="edQtd" type="number" value="'+esc(isLog?(r.n||0):(r.qtd||0))+'" style="padding:8px"></label>';}else{var an=e.animais;if(an==null){h+='<div class="empty">Carregando chips…</div>';}else{h+='<div style="font-size:12px;color:var(--muted)">CHIPS DO LOTE ('+an.length+') — edite o peso ou exclua um por um</div><div style="max-height:340px;overflow:auto;border:1px solid var(--line);border-radius:8px"><table style="margin:0"><tr><th>#</th><th>Chip</th><th>Peso (kg)</th><th>Ação</th></tr>';for(var i=0;i<an.length;i++){var _pz=an[i].peso;if(_pz==null||_pz===""){var _am=(D.animais||{})[an[i].chip];if(_am&&_am.peso!=null&&_am.peso!=="")_pz=_am.peso;}h+='<tr><td>'+(i+1)+'</td><td>'+esc(an[i].chip)+'</td><td><input id="pz_'+i+'" type="number" step="0.001" value="'+esc(_pz==null?"":_pz)+'" style="width:96px;padding:4px"></td><td><button data-chip-del="'+i+'" style="background:var(--red);color:#fff;border:0;border-radius:6px;padding:3px 8px;cursor:pointer">Excluir</button></td></tr>';}h+='</table></div>';if(e.semChip&&e.semChip.length){var _ps=0;for(var _q=0;_q<e.semChip.length;_q++){var _pv=Number(e.semChip[_q]);if(!isNaN(_pv))_ps+=_pv;}h+='<div style="font-size:13px;font-weight:700;color:var(--green);border:1px solid var(--line);border-radius:8px;padding:8px">ANIMAIS SEM CHIP: '+e.semChip.length+' — PESO '+slKg(_ps)+' (CONTINUAM NO LOTE)</div>';}}}h+='<div><button onclick="salvarLote()" style="padding:9px 14px;background:var(--green);color:#fff;border:0;border-radius:8px;font-weight:700;cursor:pointer">Salvar</button> <button onclick="cancelarLote()" style="padding:9px 14px;cursor:pointer">Cancelar</button> <span id="edMsg"></span></div></div>';return h;}
function salvarLote(){var e=window.__loteEdit;if(!e)return;var dataBR=(document.getElementById("edData").value||"").trim();var pp=dataBR.split("/");var dataYmd=(pp.length===3)?(pp[2]+"-"+("0"+pp[1]).slice(-2)+"-"+("0"+pp[0]).slice(-2)):dataBR;var campos={data:dataYmd};var m=document.getElementById("edMotivo");if(m)campos.motivo=m.value;var cp=document.getElementById("edComprador");if(cp)campos.comprador=cp.value;if(e.fonte==="pesagem"||e.fonte==="contagem"||e.fonte==="contagemsimples"||e.fonte==="manejo"){campos.qtd=parseInt(document.getElementById("edQtd").value||"0",10);}else{sincPesos();campos.animais=e.animais||[];}var msg=document.getElementById("edMsg");if(msg)msg.textContent="Salvando...";fetch("/curral/lote-salvar"+location.search,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({fonte:e.fonte,key:e.key,campos:campos})}).then(function(r){return r.json();}).then(function(j){if(j&&j.ok){window.__loteEdit=null;carregar();}else{if(msg)msg.textContent="Falha ao salvar.";}}).catch(function(){if(msg)msg.textContent="Falha ao salvar.";});}
function _brToYmd(v){v=(v||"").trim();var p=v.split("/");return (p.length===3)?(p[2]+"-"+("0"+p[1]).slice(-2)+"-"+("0"+p[0]).slice(-2)):v;}
function _addDias(ymd,n){if(!ymd)return "";var p=String(ymd).split("-");if(p.length!==3)return "";var d=new Date(Date.UTC(+p[0],+p[1]-1,+p[2]));if(isNaN(d.getTime()))return "";d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function celIatf(feito,previsto){if(feito)return '<span style="color:var(--green);font-weight:700">'+dt(feito)+'</span>';if(previsto)return '<span style="color:var(--red);font-weight:700">'+dt(previsto)+'</span>';return '<span style="color:var(--red)">—</span>';}
function celHormonio(x,previsto){var base=celIatf(x.hormonio,previsto);var ini=x.hormonioInicio||"";var fim=x.hormonioFim||"";if(ini||fim){base+='<div style="font-size:11px;color:var(--muted)">'+(ini||"?")+' - '+(fim||"?")+'</div>';}return base;}
function numPrenha(n){n=Number(n)||0;return n>0?'<span style="color:var(--green);font-weight:700">'+n+'</span>':'0';}
function numVazia(n){n=Number(n)||0;return n>0?'<span style="color:var(--red);font-weight:700">'+n+'</span>':'0';}
function partoTexto(insem){if(!insem)return "";var a=_addDias(insem,280),b=_addDias(insem,290);return (a&&b)?(dt(a)+' a '+dt(b)):"";}
function celParto(insem){var t=partoTexto(insem);return t?('<span style="color:var(--green);font-weight:700">'+t+'</span>'):'<span style="color:var(--muted)">—</span>';}
function mesNome(ym){var M=["JANEIRO","FEVEREIRO","MARÇO","ABRIL","MAIO","JUNHO","JULHO","AGOSTO","SETEMBRO","OUTUBRO","NOVEMBRO","DEZEMBRO"];var p=String(ym).split("-");return (M[(+p[1])-1]||"?")+" DE "+p[0];}
function plaquinhaPasto(mm){return '<span style="display:inline-block;white-space:nowrap;background:var(--green);color:#fff;font-weight:700;padding:5px 14px;border-radius:7px;border:2px solid #0a3d23;letter-spacing:1px;box-shadow:0 2px 4px rgba(0,0,0,.25)">VS '+mm+'</span>';}
function qtdeIatf(L){var x=(D.iatf||{})[L]||{};if(Array.isArray(x.animais)&&x.animais.length)return x.animais.length;var m=0;(D.log||[]).forEach(function(e){if(e&&String(e.tipo||"").indexOf("iatf_")===0&&String(e.lote||"")===String(L)){var n=Number(e.n)||0;if(n>m)m=n;}});return m;}
function editarIatf(lote){var x=(D.iatf||{})[lote];if(!x){alert("Lote não encontrado.");return;}window.__iatfEdit={lote:lote,implante:x.implante||"",hormonio:x.hormonio||"",inseminacao:x.inseminacao||"",ultrassom:x.ultrassom||""};render();window.scrollTo(0,0);}
function cancelarIatf(){window.__iatfEdit=null;render();}
function salvarIatf(){var e=window.__iatfEdit;if(!e)return;var campos={implante:_brToYmd(document.getElementById("itImp").value),hormonio:_brToYmd(document.getElementById("itHor").value),inseminacao:_brToYmd(document.getElementById("itIns").value),ultrassom:_brToYmd(document.getElementById("itUlt").value)};var msg=document.getElementById("itMsg");if(msg)msg.textContent="Salvando...";fetch("/curral/iatf-salvar"+location.search,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({lote:e.lote,campos:campos})}).then(function(r){return r.json();}).then(function(j){if(j&&j.ok){window.__iatfEdit=null;carregar();}else{if(msg)msg.textContent="Falha ao salvar.";}}).catch(function(){if(msg)msg.textContent="Falha ao salvar.";});}
function excluirIatf(lote){if(!confirm("Excluir o lote "+lote+" do IATF? Não dá pra desfazer."))return;fetch("/curral/iatf-apagar"+location.search,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({lote:lote})}).then(function(r){return r.json();}).then(function(j){if(j&&j.ok){carregar();}else{alert("Falha ao excluir.");}}).catch(function(){alert("Falha ao excluir.");});}
function formEditIatf(){var e=window.__iatfEdit;if(!e)return "";function row(lbl,id,val){return '<label style="display:grid;font-size:12px;gap:2px">'+lbl+' (dd/mm/aaaa)<input id="'+id+'" value="'+esc(dt(val))+'" placeholder="dd/mm/aaaa" style="padding:8px"></label>';}return '<div onclick="if(event.target===this)cancelarIatf()" style="position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;z-index:9999;padding:16px;overflow:auto"><div style="background:#fff;border:2px solid var(--green);border-radius:10px;padding:14px;margin:8px 0;display:grid;gap:8px;max-width:560px;width:94%;max-height:90vh;overflow:auto"><strong>EDITAR LOTE '+esc(e.lote)+'</strong>'+row("IMPLANTE","itImp",e.implante)+row("HORMÔNIO","itHor",e.hormonio)+row("INSEMINAÇÃO","itIns",e.inseminacao)+row("ULTRASSOM","itUlt",e.ultrassom)+blocoAnimaisIatf(e.lote)+'<div><button onclick="salvarIatf()" style="padding:9px 14px;background:var(--green);color:#fff;border:0;border-radius:8px;font-weight:700;cursor:pointer">SALVAR</button> <button onclick="cancelarIatf()" style="padding:9px 14px;cursor:pointer">CANCELAR</button> <span id="itMsg"></span></div></div></div>';}
function blocoAnimaisIatf(lote){var x=(D.iatf||{})[lote]||{};var ch=(x.animais||[]);var h='<div style="border-top:1px solid var(--line);padding-top:8px;margin-top:2px"><div style="font-size:12px;color:var(--muted)">ANIMAIS DO LOTE ('+ch.length+')</div>';if(ch.length){h+='<div style="max-height:240px;overflow:auto;border:1px solid var(--line);border-radius:8px;margin-top:4px"><table style="margin:0"><tr><th>#</th><th>CHIP</th></tr>';for(var i=0;i<ch.length;i++)h+='<tr><td>'+(i+1)+'</td><td>'+esc(ch[i])+'</td></tr>';h+='</table></div><div style="margin-top:6px"><button data-lote-xls="'+esc(lote)+'" style="padding:8px 12px;background:var(--green);color:#fff;border:0;border-radius:8px;font-weight:700;cursor:pointer">BAIXAR EXCEL DESTE LOTE</button></div>';}else{h+='<div style="font-size:12px;color:var(--muted);margin-top:4px">Ainda sem chips guardados neste lote. Os próximos envios do celular já vêm com os chips.</div>';}return h+'</div>';}
function baixarLoteExcel(lote){var x=(D.iatf||{})[lote]||{};var ch=(x.animais||[]);var rows='<tr><th>LOTE</th><th>#</th><th>CHIP</th><th>IMPLANTE</th><th>HORMÔNIO</th><th>INSEMINAÇÃO</th><th>ULTRASSOM</th></tr>';for(var i=0;i<ch.length;i++)rows+='<tr><td>'+esc(lote)+'</td><td>'+(i+1)+'</td><td>'+esc(ch[i])+'</td><td>'+esc(dt(x.implante))+'</td><td>'+esc(dt(x.hormonio))+'</td><td>'+esc(dt(x.inseminacao))+'</td><td>'+esc(dt(x.ultrassom))+'</td></tr>';var html='<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="UTF-8"></head><body><table border="1">'+rows+'</table></body></html>';var blob=new Blob(["﻿"+html],{type:"application/vnd.ms-excel"});var a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="lote-"+lote+"-vs.xls";document.body.appendChild(a);a.click();setTimeout(function(){document.body.removeChild(a);URL.revokeObjectURL(a.href);},0);}
function baixarIatfExcel(){var lotes=Object.keys(D.iatf||{}).sort(function(a,b){return numCodigo(b)-numCodigo(a)||String(b).localeCompare(String(a));});var rows='<tr><th>LOTE</th><th>QTDE</th><th>IMPLANTE</th><th>HORMÔNIO</th><th>INSEMINAÇÃO</th><th>ULTRASSOM</th><th>PRENHAS</th><th>VAZIAS</th><th>VAI PARIR</th><th>HORM INÍCIO</th><th>HORM FIM</th></tr>';for(var i=0;i<lotes.length;i++){var x=D.iatf[lotes[i]];rows+='<tr><td>'+esc(lotes[i])+'</td><td>'+qtdeIatf(lotes[i])+'</td><td>'+esc(dt(x.implante))+'</td><td>'+esc(dt(x.hormonio))+'</td><td>'+esc(dt(x.inseminacao))+'</td><td>'+esc(dt(x.ultrassom))+'</td><td>'+(x.prenhas||0)+'</td><td>'+(x.vazias||0)+'</td><td>'+esc(partoTexto(x.inseminacao))+'</td><td>'+esc(x.hormonioInicio||"")+'</td><td>'+esc(x.hormonioFim||"")+'</td></tr>';}var html='<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="UTF-8"></head><body><table border="1">'+rows+'</table></body></html>';var blob=new Blob(["﻿"+html],{type:"application/vnd.ms-excel"});var a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="iatf-vs.xls";document.body.appendChild(a);a.click();setTimeout(function(){document.body.removeChild(a);URL.revokeObjectURL(a.href);},0);}
function gmdHoje(){return new Date().toISOString().slice(0,10);}
function gmdState(){if(!window.__gmdF)window.__gmdF={faixa:"",sexo:"",chip:"",codigo:"",raca:"",fornecedor:"",de:"",ate:gmdHoje()};return window.__gmdF;}
function gmdAplicar(){var f=gmdState();function v(id){var e=document.getElementById(id);return e?(e.value||""):"";}f.faixa=v("gf_faixa");f.sexo=v("gf_sexo");f.chip=v("gf_chip").trim();f.codigo=v("gf_cod").trim();f.raca=v("gf_raca").trim();f.fornecedor=v("gf_forn").trim();f.de=v("gf_de");f.ate=v("gf_ate");render();}
function gmdFiltrosBar(){var f=gmdState();function opt(val,txt,cur){return '<option value="'+esc(val)+'"'+(cur===val?" selected":"")+'>'+txt+'</option>';}var fo=opt("","TODAS AS IDADES",f.faixa);for(var i=0;i<FAIXAS.length;i++)fo+=opt(FAIXAS[i],FAIXAS[i].toUpperCase(),f.faixa);var so=opt("","TODOS",f.sexo)+opt("MACHO","MACHO",f.sexo)+opt("FÊMEA","FÊMEA",f.sexo);return '<div class="filtros">'+'<label>Idade<select id="gf_faixa" onchange="gmdAplicar()" style="padding:6px">'+fo+'</select></label>'+'<label>Sexo<select id="gf_sexo" onchange="gmdAplicar()" style="padding:6px">'+so+'</select></label>'+'<label>Chip<input id="gf_chip" value="'+esc(f.chip)+'" onchange="gmdAplicar()" placeholder="chip" style="width:140px"></label>'+'<label>Código<input id="gf_cod" value="'+esc(f.codigo)+'" onchange="gmdAplicar()" placeholder="código" style="width:80px"></label>'+'<label>Raça<input id="gf_raca" value="'+esc(f.raca)+'" onchange="gmdAplicar()" placeholder="raça" style="width:100px"></label>'+'<label>Fornecedor<input id="gf_forn" value="'+esc(f.fornecedor)+'" onchange="gmdAplicar()" placeholder="fornecedor" style="width:150px"></label>'+'<label>De<input type="date" id="gf_de" value="'+esc(f.de)+'" onchange="gmdAplicar()"></label>'+'<label>Até<input type="date" id="gf_ate" value="'+esc(f.ate)+'" onchange="gmdAplicar()"></label>'+'<label>&nbsp;<button onclick="window.__gmdF=null;render();" style="padding:7px 10px;border:1px solid var(--line);border-radius:6px;background:#fff;cursor:pointer">Limpar</button></label>'+'</div>';}
function gmdFiltra(a,f){if(f.faixa&&faixaIdade(a.nasc)!==f.faixa)return false;if(f.sexo&&a.sexo!==f.sexo)return false;if(f.chip&&String(a.chip||"").indexOf(f.chip)<0)return false;if(f.codigo&&String(a.codigo||"").toUpperCase().indexOf(f.codigo.toUpperCase())<0)return false;if(f.raca&&String(a.raca||"").toUpperCase().indexOf(f.raca.toUpperCase())<0)return false;if(f.fornecedor&&String(a.fornecedor||"").toUpperCase().indexOf(f.fornecedor.toUpperCase())<0)return false;return true;}
/* DAR SAIDA PELO COMPUTADOR: a mesma saida do app (so chip ATIVO, cliente obrigatorio), digitando o numero do chip. */
var SD=null;
function sdHoje(){var d=new Date();return d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2);}
function sdDig(s){return String(s==null?"":s).replace(/[^0-9]/g,"");}
function sdNum(v){v=String(v==null?"":v).trim().replace(",",".");if(v==="")return null;return /^[0-9]+([.][0-9]+)?$/.test(v)?parseFloat(v):NaN;}
function sdPesoOk(p){return p===null||(!isNaN(p)&&p>0&&p<=3000);}
function sdPl(n,um,varios){return n+" "+(n===1?um:varios);}
function sdKg(n){return String(Math.round(n*10)/10).replace(".",",");}
function sdPesoTxt(v){if(v==null||v===""||isNaN(Number(v)))return "—";return esc(sdKg(Number(v)))+" kg";}
function sdChave(){return "saidaRascunho:"+((((/[?&]fazenda=([^&]+)/.exec(location.search)||[])[1])||"VS").toUpperCase());}
function sdClientes(){var o=[],v={};(D.cadastros||[]).forEach(function(c){var t=String((c&&c.tipo)||"").trim().toUpperCase();var n=String((c&&c.nome)||"").trim();if(t==="CLIENTE"&&n&&!v[n.toUpperCase()]){v[n.toUpperCase()]=1;o.push(n);}});o.sort(function(a,b){return a.localeCompare(b);});return o;}
function sdMotivos(){var m={};(D.saidasLotes||[]).forEach(function(l){var t=String((l&&l.motivo)||"").trim().toUpperCase();if(t)m[t]=(m[t]||0)+1;});var o=Object.keys(m).sort(function(a,b){return (m[b]-m[a])||a.localeCompare(b);});if(!o.length)o=["VENDA","MORTE"];return o;}
function sdProximo(){var mx=0,us={};["entradasLotes","saidasLotes","nascimentosLotes"].forEach(function(k){(D[k]||[]).forEach(function(l){var c=String(l&&l.codigo!=null?l.codigo:"").trim();us[c]=1;if(/^[0-9]{1,6}$/.test(c)){var n=parseInt(c,10);if(n>mx)mx=n;}});});var p=mx+1;while(us[String(p)])p++;return String(p);}
function sdBotao(){return '<button onclick="saidaAbrir()" style="align-self:center;padding:10px 16px;background:var(--green);color:#fff;border:0;border-radius:8px;font-weight:700;font-size:14px;cursor:pointer;white-space:nowrap">DAR SAÍDA</button>';}
function sdCards(arr){var h=cardsMini(arr);var i=h.lastIndexOf("</div>");return i<0?(h+sdBotao()):(h.slice(0,i)+sdBotao()+h.slice(i));}
var SD_USUARIO="";
function sdRespGuardado(){try{return localStorage.getItem("saidaRespNome")||"";}catch(e){return "";}}
function sdRespAtual(){return SD_USUARIO||String((SD&&SD.responsavel)||"").trim().toUpperCase();}
function sdRespAplicar(){var el=document.getElementById("sdResp");if(!el||!SD||!SD_USUARIO)return;SD.responsavel=SD_USUARIO;el.value=SD_USUARIO;el.readOnly=true;el.style.background="#eef1ec";}
function sdNovoEstado(){return {data:sdHoje(),motivo:"",motivoOutro:"",comprador:"",responsavel:(SD_USUARIO||sdRespGuardado()),obs:"",animais:[],enviando:false};}
function sdGuardar(){if(!SD)return;try{if(SD.animais.length){localStorage.setItem(sdChave(),JSON.stringify({data:SD.data,motivo:SD.motivo,motivoOutro:SD.motivoOutro,comprador:SD.comprador,obs:SD.obs,animais:SD.animais.map(function(a){return {chip:a.chip,peso:a.peso};})}));}else{localStorage.removeItem(sdChave());}}catch(e){}}
function sdRascunho(){try{var j=JSON.parse(localStorage.getItem(sdChave())||"null");if(j&&Array.isArray(j.animais)&&j.animais.length)return j;}catch(e){}return null;}
function sdDetalhe(chip){var r=(D.animais||{})[chip]||{};var p=[];if(r.sexo)p.push(String(r.sexo));if(r.raca)p.push(String(r.raca));var id=r.nasc?faixaIdade(r.nasc):(r.idade||"");if(id&&id!=="—")p.push(String(id));return p.join(" • ");}
function sdMsg(tipo,linhas){var m=document.getElementById("sdMsg");if(!m)return;if(!linhas||!linhas.length){m.setAttribute("style","display:none");m.innerHTML="";return;}var st="display:block;border-radius:10px;padding:12px 14px;font-weight:700;text-align:center;";if(tipo==="feito")st+="background:#2E7D32;color:#fff;font-size:22px;border:2px solid #1B5E20";else if(tipo==="ok")st+="background:#eef6ee;color:var(--green);font-size:17px;border:2px solid var(--green)";else st+="background:#fbeeec;color:var(--red);font-size:19px;border:2px solid var(--red)";m.setAttribute("style",st);var h="";for(var i=0;i<linhas.length;i++)h+=(i?"<br>":"")+((i===0&&tipo==="erro")?"⚠ ":"")+esc(linhas[i]);m.innerHTML=h;}
function sdConf(html){var c=document.getElementById("sdConf");if(SD)SD.pronto=null;if(!c)return;if(!html){c.setAttribute("style","display:none");c.innerHTML="";return;}c.setAttribute("style","display:block;border:2px solid var(--green);background:#f3f8f1;border-radius:10px;padding:12px 14px");c.innerHTML=html;}
function sdBtSim(fn,txt){return '<button onclick="'+fn+'()" style="padding:11px 20px;background:var(--green);color:#fff;border:0;border-radius:8px;font-weight:700;font-size:16px;cursor:pointer;margin-right:8px">'+txt+'</button>';}
function sdBtNao(txt){return '<button onclick="sdConf(null)" style="padding:10px 16px;border:1px solid var(--line);border-radius:8px;background:#fff;cursor:pointer;font-weight:700">'+txt+'</button>';}
function sdMarkup(){var cl=sdClientes(),mo=sdMotivos();var oc='<option value="">— ESCOLHA O CLIENTE —</option>';for(var i=0;i<cl.length;i++)oc+='<option value="'+esc(cl[i])+'"'+(SD.comprador===cl[i]?" selected":"")+'>'+esc(cl[i])+'</option>';var om='<option value="">— ESCOLHA O MOTIVO —</option>';for(var j=0;j<mo.length;j++)om+='<option value="'+esc(mo[j])+'"'+(SD.motivo===mo[j]?" selected":"")+'>'+esc(mo[j])+'</option>';om+='<option value="__outro"'+(SD.motivo==="__outro"?" selected":"")+'>OUTRO MOTIVO (DIGITAR)</option>';var lb="display:grid;font-size:12px;gap:2px;font-weight:600;color:var(--muted)";var inp="padding:8px;border:1px solid var(--line);border-radius:6px;font-size:15px;text-transform:uppercase;background:#fff;color:#192e27;min-width:0";var h='<div id="sdCaixa" style="background:#fff;border:2px solid var(--green);border-radius:12px;padding:14px;display:grid;gap:10px;width:100%;max-width:900px;margin:4px 0">';h+='<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><strong style="font-size:18px;color:var(--green)">DAR SAÍDA — LOTE <span id="sdCod">'+esc(sdProximo())+'</span></strong><button onclick="saidaFechar()" style="padding:7px 12px;border:1px solid var(--line);border-radius:8px;background:#fff;cursor:pointer;font-weight:700">FECHAR</button></div>';h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px">';h+='<label style="'+lb+'">DATA<input type="date" id="sdData" value="'+esc(SD.data)+'" oninput="sdCampo()" style="'+inp+'"></label>';h+='<label style="'+lb+'">MOTIVO<select id="sdMotivo" onchange="sdCampo()" style="'+inp+'">'+om+'</select></label>';h+='<label id="sdOutroBox" style="'+lb+(SD.motivo==="__outro"?"":";display:none")+'">QUAL MOTIVO<input id="sdMotivoOutro" value="'+esc(SD.motivoOutro)+'" oninput="sdCampo()" maxlength="60" autocomplete="off" style="'+inp+'"></label>';h+='<label style="'+lb+'">CLIENTE<select id="sdCliente" onchange="sdCampo()" style="'+inp+'">'+oc+'</select></label>';h+='<label style="'+lb+'">RESPONSÁVEL<input id="sdResp" value="'+esc(SD.responsavel)+'" oninput="sdCampo()" maxlength="60" autocomplete="off"'+(SD_USUARIO?' readonly':'')+' style="'+inp+(SD_USUARIO?';background:#eef1ec':'')+'"></label>';h+='<label style="'+lb+'">OBSERVAÇÃO (OPCIONAL)<input id="sdObs" value="'+esc(SD.obs)+'" oninput="sdCampo()" maxlength="200" autocomplete="off" style="'+inp+'"></label>';h+='</div>';if(!cl.length)h+='<div style="color:var(--red);font-weight:700">NENHUM CLIENTE CADASTRADO. CADASTRE O CLIENTE ANTES DE DAR SAÍDA.</div>';h+='<div style="border-top:1px solid var(--line);padding-top:10px;display:flex;flex-wrap:wrap;gap:8px;align-items:end">';h+='<label style="'+lb+';flex:1 1 280px">NÚMERO DO CHIP<input id="sdChip" inputmode="numeric" autocomplete="off" placeholder="DIGITE O CHIP E TECLE ENTER" onkeydown="sdTecla(event)" onpaste="sdColar(event)" style="'+inp+';font-size:20px;font-weight:700;letter-spacing:1px"></label>';h+='<label style="'+lb+';flex:0 1 170px">PESO KG (OPCIONAL)<input id="sdPeso" inputmode="decimal" autocomplete="off" onkeydown="sdTecla(event)" style="'+inp+';font-size:20px"></label>';h+='<button onclick="sdAdicionar()" style="padding:12px 18px;background:var(--green);color:#fff;border:0;border-radius:8px;font-weight:700;font-size:15px;cursor:pointer">ADICIONAR</button>';h+='</div>';h+='<div id="sdMsg" style="display:none"></div>';h+='<div id="sdResumo" style="font-weight:700;color:var(--green)"></div>';h+='<div id="sdLista"></div>';h+='<div id="sdConf" style="display:none"></div>';h+='<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><button id="sdEnviar" onclick="sdEnviar()" style="padding:12px 22px;background:var(--green);color:#fff;border:0;border-radius:8px;font-weight:700;font-size:16px;cursor:pointer">ENVIAR SAÍDA</button><button onclick="sdLimpar()" style="padding:10px 14px;border:1px solid var(--line);border-radius:8px;background:#fff;cursor:pointer;font-weight:700">LIMPAR LISTA</button></div>';return h+'</div>';}
function saidaAbrir(){if(document.getElementById("sdFundo"))return;SD=sdNovoEstado();var aviso=null,rasc=sdRascunho();if(rasc){SD.data=rasc.data||SD.data;SD.motivo=rasc.motivo||"";SD.motivoOutro=rasc.motivoOutro||"";SD.comprador=rasc.comprador||"";SD.obs=rasc.obs||"";var fora=0;rasc.animais.forEach(function(a){var c=sdDig(a&&a.chip);var r=(D.animais||{})[c];if(c&&r&&!r.saida&&!SD.animais.some(function(x){return x.chip===c;}))SD.animais.push({chip:c,peso:(a.peso==null?"":String(a.peso))});else fora++;});aviso=["RASCUNHO RECUPERADO: "+sdPl(SD.animais.length,"ANIMAL","ANIMAIS")+" NA LISTA","CONFIRA A DATA E OS DADOS ANTES DE ENVIAR"];if(fora)aviso.push(fora===1?"1 CHIP SAIU DA LISTA PORQUE NÃO ESTÁ MAIS ATIVO":(fora+" CHIPS SAÍRAM DA LISTA PORQUE NÃO ESTÃO MAIS ATIVOS"));}var f=document.createElement("div");f.id="sdFundo";f.setAttribute("style","position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;z-index:9999;padding:12px;overflow:auto");f.innerHTML=sdMarkup();document.body.appendChild(f);sdLista();if(aviso)sdMsg("ok",aviso);sdGuardar();var c=document.getElementById("sdChip");if(c)c.focus();}
function saidaFechar(){if(SD&&SD.enviando)return;var f=document.getElementById("sdFundo");if(f&&f.parentNode)f.parentNode.removeChild(f);SD=null;}
function sdCampo(){if(!SD)return;sdConf(null);function v(id){var e=document.getElementById(id);return e?e.value:"";}SD.data=v("sdData");SD.motivo=v("sdMotivo");SD.motivoOutro=v("sdMotivoOutro");SD.comprador=v("sdCliente");SD.responsavel=(SD_USUARIO||v("sdResp"));SD.obs=v("sdObs");var ob=document.getElementById("sdOutroBox");if(ob)ob.style.display=(SD.motivo==="__outro"?"grid":"none");if(!SD_USUARIO){try{localStorage.setItem("saidaRespNome",String(SD.responsavel||"").trim().toUpperCase());}catch(e){}}sdGuardar();}
function sdTecla(ev){if(ev&&ev.key==="Enter"){ev.preventDefault();sdAdicionar();}}
function sdColar(ev){var t="";try{t=String((ev.clipboardData||window.clipboardData).getData("text")||"");}catch(e){}var nums=t.split(/[^0-9]+/).filter(function(x){return x.length>=8;});if(nums.length>1){ev.preventDefault();sdVarios(nums);}}
function sdTestar(chip){if(SD.animais.some(function(a){return a.chip===chip;}))return ["CHIP JÁ NO LOTE",chip];var r=Object.prototype.hasOwnProperty.call(D.animais||{},chip)?D.animais[chip]:null;if(!r)return ["CHIP NÃO REGISTRADO","ANIMAL NÃO ESTÁ ATIVO",chip];if(r.saida)return ["CHIP NÃO REGISTRADO","ANIMAL NÃO ESTÁ ATIVO (JÁ DEU SAÍDA EM "+dt(r.saida)+")",chip];return null;}
function sdAdicionar(){if(!SD||SD.enviando)return;sdCampo();var ce=document.getElementById("sdChip"),pe=document.getElementById("sdPeso");if(!ce||!pe)return;var chip=sdDig(ce.value);if(!chip){sdMsg("erro",["DIGITE O NÚMERO DO CHIP"]);ce.focus();return;}if(!SD.comprador){sdMsg("erro",["MARQUE O CLIENTE","ANTES DE LANÇAR OS CHIPS"]);return;}var p=sdNum(pe.value);if(!sdPesoOk(p)){sdMsg("erro",["PESO INVÁLIDO","CORRIJA OU DEIXE EM BRANCO"]);pe.focus();pe.select();return;}var e=sdTestar(chip);if(e){sdMsg("erro",e);ce.focus();ce.select();return;}SD.animais.push({chip:chip,peso:(p===null?"":String(p).replace(".",","))});ce.value="";pe.value="";sdGuardar();sdLista();var d=sdDetalhe(chip);sdMsg("ok",["CHIP SALVO ✓",chip+(d?(" — "+d):"")]);ce.focus();}
function sdVarios(nums){if(!SD||SD.enviando)return;sdCampo();if(!SD.comprador){sdMsg("erro",["MARQUE O CLIENTE","ANTES DE LANÇAR OS CHIPS"]);return;}var ok=0,rec=[];nums.forEach(function(n){var chip=sdDig(n);var e=sdTestar(chip);if(e)rec.push(chip+" — "+e[0]);else{SD.animais.push({chip:chip,peso:""});ok++;}});sdGuardar();sdLista();var ce=document.getElementById("sdChip");if(ce){ce.value="";ce.focus();}if(!rec.length){sdMsg("ok",[sdPl(ok,"CHIP ADICIONADO","CHIPS ADICIONADOS")+" ✓"]);return;}var linhas=[sdPl(rec.length,"CHIP RECUSADO","CHIPS RECUSADOS"),sdPl(ok,"ADICIONADO","ADICIONADOS")];rec.slice(0,12).forEach(function(x){linhas.push(x);});if(rec.length>12)linhas.push("E MAIS "+(rec.length-12)+"...");sdMsg("erro",linhas);}
function sdResumo(){var res=document.getElementById("sdResumo");if(!res||!SD)return;var tot=0,np=0;SD.animais.forEach(function(a){var p=sdNum(a.peso);if(p!==null&&!isNaN(p)&&p>0){tot+=p;np++;}});res.textContent="ANIMAIS: "+SD.animais.length+(np?("   •   PESO TOTAL: "+sdKg(tot)+" KG   •   MÉDIO: "+sdKg(tot/np)+" KG"):"");}
function sdLista(){var box=document.getElementById("sdLista");if(!box||!SD)return;sdResumo();if(!SD.animais.length){box.innerHTML='<p class="empty" style="margin:0">NENHUM CHIP NA LISTA AINDA.</p>';return;}var h='<div style="max-height:44vh;overflow:auto;border:1px solid var(--line);border-radius:8px"><table style="margin:0;border:0"><tr><th>#</th><th>CHIP</th><th>SEXO</th><th>RAÇA</th><th>IDADE</th><th>CÓD. ENTRADA</th><th>ÚLTIMO PESO</th><th>PESO SAÍDA (KG)</th><th></th></tr>';for(var i=SD.animais.length-1;i>=0;i--){var a=SD.animais[i];var r=(D.animais||{})[a.chip]||{};var id=r.nasc?faixaIdade(r.nasc):esc(r.idade||"—");h+='<tr'+(a.erro?' style="background:#fbeeec"':'')+'><td>'+(i+1)+'</td><td style="font-weight:700;letter-spacing:.5px;white-space:nowrap">'+esc(a.chip)+'</td><td>'+esc(r.sexo||"")+'</td><td>'+esc(r.raca||"")+'</td><td style="white-space:nowrap">'+id+'</td><td>'+esc(r.codigo||"")+'</td><td style="white-space:nowrap">'+sdPesoTxt(r.peso)+'</td><td><input value="'+esc(a.peso)+'" inputmode="decimal" autocomplete="off" oninput="sdPesoLinha('+i+',this.value)" style="width:92px;padding:5px;border:1px solid var(--line);border-radius:6px"></td><td><button onclick="sdTirar('+i+')" style="background:var(--red);color:#fff;border:0;border-radius:6px;padding:4px 9px;cursor:pointer;font-weight:700">TIRAR</button></td></tr>';}box.innerHTML=h+'</table></div>';}
function sdPesoLinha(i,v){if(!SD||!SD.animais[i])return;sdConf(null);SD.animais[i].peso=String(v==null?"":v).trim();SD.animais[i].erro=0;sdGuardar();sdResumo();}
function sdTirar(i){if(!SD||SD.enviando||!SD.animais[i])return;sdConf(null);SD.animais.splice(i,1);sdGuardar();sdLista();sdMsg(null);var ce=document.getElementById("sdChip");if(ce)ce.focus();}
function sdLimpar(){if(!SD||SD.enviando||!SD.animais.length)return;sdMsg(null);sdConf('<div style="font-weight:700;font-size:16px;color:var(--red);margin-bottom:8px">APAGAR '+(SD.animais.length===1?"O ANIMAL":("OS "+SD.animais.length+" ANIMAIS"))+' DA LISTA?</div>'+sdBtSim("sdLimparAgora","SIM, APAGAR")+sdBtNao("NÃO"));}
function sdLimparAgora(){if(!SD||SD.enviando)return;sdConf(null);SD.animais=[];sdGuardar();sdLista();sdMsg(null);var ce=document.getElementById("sdChip");if(ce)ce.focus();}
function sdEnviar(){if(!SD||SD.enviando)return;sdCampo();var motivo=String((SD.motivo==="__outro"?SD.motivoOutro:SD.motivo)||"").trim().toUpperCase();var resp=sdRespAtual();if(!SD.animais.length){sdMsg("erro",["NENHUM ANIMAL NO LOTE"]);return;}if(!SD.data){sdMsg("erro",["ESCOLHA A DATA"]);return;}if(!motivo){sdMsg("erro",["ESCOLHA O MOTIVO"]);return;}if(!SD.comprador){sdMsg("erro",["MARQUE O CLIENTE"]);return;}if(!resp){sdMsg("erro",["ESCREVA O RESPONSÁVEL"]);var re=document.getElementById("sdResp");if(re)re.focus();return;}var lista=[],ruim=0;SD.animais.forEach(function(a){var p=sdNum(a.peso);if(!sdPesoOk(p)){ruim++;a.erro=1;}else a.erro=0;var o={chip:a.chip};if(p!==null&&!isNaN(p))o.peso=p;lista.push(o);});if(ruim){sdLista();sdMsg("erro",["PESO INVÁLIDO EM "+sdPl(ruim,"ANIMAL","ANIMAIS"),"CORRIJA OU DEIXE EM BRANCO"]);return;}var env={data:SD.data,motivo:motivo,comprador:SD.comprador,responsavel:resp,observacao:String(SD.obs||"").trim().toUpperCase(),animais:lista};sdLista();sdMsg(null);sdConf('<div style="font-weight:700;font-size:18px;color:var(--green)">CONFIRMA A SAÍDA DE '+sdPl(lista.length,"ANIMAL","ANIMAIS")+'?</div><div style="margin:6px 0;font-size:15px">DATA: <b>'+esc(dt(env.data))+'</b> &nbsp;•&nbsp; MOTIVO: <b>'+esc(env.motivo)+'</b> &nbsp;•&nbsp; CLIENTE: <b>'+esc(env.comprador)+'</b> &nbsp;•&nbsp; RESPONSÁVEL: <b>'+esc(env.responsavel)+'</b></div><div style="color:var(--red);font-weight:700;margin-bottom:10px">OS ANIMAIS SAEM DO REBANHO (FICAM INATIVOS).</div>'+sdBtSim("sdEnviarAgora","SIM, ENVIAR")+sdBtNao("NÃO, VOLTAR"));SD.pronto=env;var cf=document.getElementById("sdConf");if(cf&&cf.scrollIntoView)cf.scrollIntoView({block:"nearest"});}
function sdEnviarAgora(){if(!SD||SD.enviando||!SD.pronto)return;var env=SD.pronto,lista=env.animais;sdConf(null);SD.enviando=true;var bt=document.getElementById("sdEnviar");if(bt){bt.disabled=true;bt.textContent="ENVIANDO...";}function solta(){if(SD)SD.enviando=false;var b2=document.getElementById("sdEnviar");if(b2){b2.disabled=false;b2.textContent="ENVIAR SAÍDA";}}fetch("/curral/saida-nova"+location.search,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(env)}).then(function(r){return r.json();}).then(function(j){solta();if(!SD)return;if(j&&j.ok){try{localStorage.removeItem(sdChave());}catch(e){}(D.saidasLotes=D.saidasLotes||[]).push({codigo:j.codigo,data:env.data,motivo:env.motivo,qtd:j.n,comprador:env.comprador,responsavel:env.responsavel});lista.forEach(function(a){var r=(D.animais||{})[a.chip];if(r)r.saida=env.data;});SD.animais=[];SD.obs="";var o=document.getElementById("sdObs");if(o)o.value="";var cd=document.getElementById("sdCod");if(cd)cd.textContent=sdProximo();sdLista();sdMsg("feito",["✔ ENVIADO E SALVO",sdPl(j.n,"ANIMAL","ANIMAIS")+" — LOTE "+j.codigo]);render();carregar();}else{var ch=(j&&j.chips)||[];if(ch.length){SD.animais.forEach(function(a){a.erro=(ch.indexOf(a.chip)>=0)?1:0;});sdLista();}var det=(j&&j.detalhes)||ch;sdMsg("erro",[String((j&&j.erro)||"FALHA AO ENVIAR")].concat(det.slice(0,12)).concat(["NADA FOI GRAVADO NESTE ENVIO. A LISTA CONTINUA AQUI."]));carregar();}}).catch(function(){solta();sdMsg("erro",["NÃO DEU PARA CONFIRMAR O ENVIO","FECHE E CONFIRA NA LISTA DE SAÍDA SE O LOTE ENTROU","SE NÃO ENTROU, ABRA DE NOVO E ENVIE (A LISTA FICA GUARDADA)"]);carregar();});}
document.addEventListener("keydown",function(ev){if(ev&&ev.key==="Escape"&&document.getElementById("sdFundo"))saidaFechar();});
window.addEventListener("message",function(e){if(!e||e.origin!=="https://fazenda-vs.gessicafazendavs.workers.dev"||!e.data||typeof e.data.curralUsuario!=="string")return;SD_USUARIO=e.data.curralUsuario.trim().toUpperCase().slice(0,60);sdRespAplicar();});
/* RELATORIO DO LOTE EM EXCEL (botao EXCEL de cada linha das abas): numero do chip, peso (se tiver) e data de cada animal. */
var REL_NOMES={entrada:"ENTRADA",saida:"SAÍDA",nascimento:"NASCIMENTO",pesagem:"PESAGEM DE ROTINA",contagem:"CONTAGEM PARA INDEA",contagemsimples:"CONTAGEM SIMPLES",manejo:"MANEJO"};
function relNum(v){if(v==null||v==="")return null;var n=Number(String(v).replace(",","."));return (isNaN(n)||n<=0)?null:n;}
function relKg(n){return n==null?"":String(Math.round(n*100)/100).replace(".",",");}
function relPesoDoDia(chip,data){var a=(D.animais||{})[chip];var ps=(a&&a.pesagens)||[];for(var i=0;i<ps.length;i++){if(ps[i]&&ps[i].d===data){var n=relNum(ps[i].p);if(n!=null)return n;}}return null;}
function relDoDia(data){var out=[];if(!data)return out;Object.keys(D.animais||{}).forEach(function(c){var p=relPesoDoDia(c,data);if(p!=null)out.push({chip:c,peso:p});});return out;}
function relAchar(fonte,key){if(fonte==="manejo")return (D.manejosLotes||[]).filter(function(l){return String(l.codigo)===key;})[0];return acharLote(fonte,key);}
function relArq(s){s=String(s==null?"":s);try{s=s.normalize("NFD").replace(new RegExp("["+String.fromCharCode(768)+"-"+String.fromCharCode(879)+"]","g"),"");}catch(e){}s=s.replace(/[^a-zA-Z0-9]+/g,"-").toLowerCase();while(s.charAt(0)==="-")s=s.slice(1);while(s.length&&s.charAt(s.length-1)==="-")s=s.slice(0,-1);return s||"x";}
function relAviso(t){var m=document.getElementById("relMsg");if(!m){m=document.createElement("div");m.id="relMsg";m.setAttribute("style","position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:9998;background:#fbeeec;color:var(--red);border:2px solid var(--red);border-radius:10px;padding:10px 16px;font-weight:700;max-width:92%");document.body.appendChild(m);}m.textContent=t;m.style.display="block";clearTimeout(window.__relT);window.__relT=setTimeout(function(){m.style.display="none";},6000);}
function relBaixar(fonte,key){var r=relAchar(fonte,key);if(!r){relAviso("LOTE NÃO ENCONTRADO");return;}if(fonte==="manejo"){relGerar(fonte,r,relDoDia(r.data),[],null);return;}var qs=location.search||"?fazenda=VS";fetch("/curral/lote-animais"+qs+"&fonte="+encodeURIComponent(fonte)+"&codigo="+encodeURIComponent(key)).then(function(x){return x.json();}).then(function(j){if(!j||!j.ok){relAviso("NÃO DEU PARA BUSCAR OS ANIMAIS DESTE LOTE");return;}relGerar(fonte,r,j.animais||[],j.semChip||[],j);}).catch(function(){relAviso("NÃO DEU PARA BUSCAR OS ANIMAIS DESTE LOTE. CONFIRA A INTERNET E TENTE DE NOVO");});}
function relGerar(fonte,r,animais,semChip,j){var nome=REL_NOMES[fonte]||String(fonte).toUpperCase();var isLog=(fonte==="pesagem"||fonte==="contagem"||fonte==="contagemsimples");var data=String((j&&j.data)||r.data||"");var motivo=String((j&&j.motivo!=null?j.motivo:r.motivo)||"");var parceiro=String((j&&j.comprador!=null?j.comprador:r.comprador)||"");var resp=String(r.responsavel||"");var qtd=isLog?(Number(r.n)||0):(Number(r.qtd)||0);
var TXT=" style='mso-number-format:"+'"'+String.fromCharCode(92)+'@"'+"' sdnum='1033;0;@'";
function td(v){return "<td>"+esc(v==null?"":v)+"</td>";}
function tdT(v){return "<td"+TXT+">"+esc(v==null?"":v)+"</td>";}
function tdN(n,tag){tag=tag||"td";return n==null?("<"+tag+"></"+tag+">"):("<"+tag+" x:num='"+n+"' sdval='"+n+"' sdnum='1033;'>"+relKg(n)+"</"+tag+">");}
var linhas="",n=0,soma=0,comPeso=0;
(animais||[]).forEach(function(a){var chip=String((a&&a.chip)||"");var c=(D.animais||{})[chip]||{};var p=relNum(a&&a.peso);if(p==null&&fonte!=="contagemsimples")p=relPesoDoDia(chip,data);if(p!=null){soma+=p;comPeso++;}n++;var id=c.nasc?faixaIdade(c.nasc):String(c.idade||"");if(id==="—")id="";linhas+="<tr>"+td(n)+tdT(chip)+tdN(p)+tdT(dt(data))+td(c.sexo||"")+td(c.raca||"")+td(id)+"</tr>";});
(semChip||[]).forEach(function(v){var p=relNum(v);if(p!=null){soma+=p;comPeso++;}n++;linhas+="<tr>"+td(n)+td("SEM CHIP")+tdN(p)+tdT(dt(data))+td("")+td("")+td("")+"</tr>";});
soma=Math.round(soma*100)/100;
var cab=["FAZENDA VS — CURRAL","RELATÓRIO: "+nome+" — LOTE "+(r.codigo||""),"DATA: "+dt(data)];
if(motivo)cab.push("MOTIVO: "+motivo);
if(parceiro&&(fonte==="saida"||fonte==="entrada"))cab.push((fonte==="saida"?"CLIENTE: ":"FORNECEDOR: ")+parceiro);
if(resp)cab.push("RESPONSÁVEL: "+resp);
cab.push("QUANTIDADE DO LOTE: "+qtd+"   •   ANIMAIS NESTA LISTA: "+n+((semChip&&semChip.length)?("   •   SEM CHIP: "+semChip.length):""));
cab.push("PESO TOTAL: "+(comPeso?(relKg(soma)+" KG"):"—")+((comPeso&&comPeso<n)?("   •   SEM PESO: "+(n-comPeso)):""));
if(fonte==="manejo"){var mesmos=(D.manejosLotes||[]).filter(function(l){return l.data===r.data;});var sq=0;mesmos.forEach(function(l){sq+=Number(l.qtd)||0;});cab.push("ATENÇÃO: O SISTEMA GUARDA AS PESAGENS POR DIA, NÃO POR MANEJO. ESTA LISTA TRAZ AS PESAGENS GUARDADAS EM "+dt(data)+(mesmos.length>1?(" ("+mesmos.length+" MANEJOS NESSE DIA, "+sq+" ANIMAIS NO TOTAL)"):""));}
if(isLog&&j&&j.semLista)cab.push("ATENÇÃO: ESTE LOTE FOI ENVIADO ANTES DE O SISTEMA GUARDAR A LISTA DE ANIMAIS. SÓ TEM A QUANTIDADE.");
var h='<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="UTF-8"></head><body><table border="1">';
for(var i=0;i<cab.length;i++)h+='<tr><td colspan="7" style="font-weight:bold'+(i<2?";font-size:14pt":"")+'">'+esc(cab[i])+'</td></tr>';
h+='<tr><th>#</th><th>CHIP</th><th>PESO (KG)</th><th>DATA</th><th>SEXO</th><th>RAÇA</th><th>IDADE (HOJE)</th></tr>'+linhas;
h+='<tr><th colspan="2">TOTAL: '+n+(n===1?" ANIMAL":" ANIMAIS")+'</th>'+tdN(comPeso?soma:null,"th")+'<th colspan="4"></th></tr></table></body></html>';
var blob=new Blob([String.fromCharCode(65279)+h],{type:"application/vnd.ms-excel"});var el=document.createElement("a");el.href=URL.createObjectURL(blob);el.download="curral-"+relArq(nome)+"-lote-"+relArq(r.codigo)+"-"+relArq(dt(data))+".xls";document.body.appendChild(el);el.click();setTimeout(function(){document.body.removeChild(el);URL.revokeObjectURL(el.href);},0);}
/* ABA SAIDA: motivo (em vermelho quando falta), peso total do lote e quantos animais vieram SEM CHIP (lotes do tablet). */
function slMotivo(l){var m=String((l&&l.motivo)||"").trim();return m?esc(m):'<span class="neg" style="font-weight:700">SEM MOTIVO</span>';}
function slKg(v){var n=Number(v);if(isNaN(n))return "—";var t;try{t=n.toLocaleString("pt-BR",{maximumFractionDigits:1});}catch(e){t=String(Math.round(n*10)/10).replace(".",",");}return t+" kg";}
function slPeso(l){if(!l||l.pesoTotal==null||l.pesoTotal==="")return "—";var f=Number(l.semPeso)||0;return slKg(l.pesoTotal)+(f>0?' <span style="font-size:11px;color:var(--muted)">('+f+' SEM PESO)</span>':"");}
function slSemChip(l){var n=Number(l&&l.semChip)||0;return n>0?("<b>"+n+"</b>"):"—";}
function render(){
 var _soLeitura=(atual==="iatf"||atual==="confinamento"||atual==="embrioes"||atual==="prenhas");
 var _hd=document.querySelector("header");if(_hd)_hd.style.display=_soLeitura?"none":"";
 var _tpTabs=document.getElementById("tabs");if(_tpTabs)_tpTabs.style.display=_soLeitura?"none":"";
 var t=document.getElementById("tabs");t.innerHTML="";
 MENUS.forEach(function(m){var b=document.createElement("button");b.className="tab"+(m[0]===atual?" on":"");b.textContent=m[1];b.onclick=function(){atual=m[0];render();};t.appendChild(b);});
 var tb=document.getElementById("tabsbot");if(tb){tb.innerHTML="";MENUS_BOT.forEach(function(m){var b=document.createElement("button");b.className="tab"+(m[0]===atual?" on":"");b.textContent=m[1];b.onclick=function(){atual=m[0];render();window.scrollTo(0,0);};tb.appendChild(b);});}
 var c=document.getElementById("conteudo");var an=animaisArr();var h="";
 if(atual==="entrada"){var EL=(D.entradasLotes||[]);if(EL.length){var elf=EL.slice().sort(function(x,y){return (y.data||"").localeCompare(x.data||"")||(numCodigo(y.codigo)-numCodigo(x.codigo));});var totQ=EL.reduce(function(s,l){return s+(Number(l.qtd)||0);},0);h=(window.__loteEdit&&window.__loteEdit.fonte==="entrada"?formEditLote():"")+filtrosBar()+cardsMini([["Lotes",EL.length],["Animais",totQ]])+tabela(["Código","Data","Motivo","Qtde","Ações"],elf.map(function(l){return [esc(l.codigo),dt(l.data),esc(l.motivo||""),(Number(l.qtd)||0),acoesLote("entrada",String(l.codigo))];}));}else{var at=filtroCodigo(an.filter(function(a){return a.entrada&&!a.saida;}));var ge=agruparCodigo(at,"entrada");h=filtrosBar()+cardsMini([["Animais ativos",at.length],["Lotes",ge.length]])+tabela(["Código","Data","Motivo","Comprador","Raça","Responsável","Qtde","Peso total"],ge.map(function(g){return [esc(g.codigo),dt(g.data),esc(g.motivo||""),esc(g.comprador||""),esc(g.raca||""),esc(g.responsavel||""),g.qtde,kg(g.total)];}));}}
 else if(atual==="saida"){var SL=(D.saidasLotes||[]);if(SL.length){var slf=SL.slice().sort(function(x,y){return (y.data||"").localeCompare(x.data||"")||(numCodigo(y.codigo)-numCodigo(x.codigo));});var totS=SL.reduce(function(s,l){return s+(Number(l.qtd)||0);},0);h=(window.__loteEdit&&window.__loteEdit.fonte==="saida"?formEditLote():"")+filtrosBar()+sdCards([["Lotes",SL.length],["Animais",totS]])+tabela(["Código","Data","Motivo","Cliente","Responsável","Qtde","Peso total","Sem chip","Ações"],slf.map(function(l){return [esc(l.codigo),dt(l.data),slMotivo(l),esc(l.comprador||""),esc(l.responsavel||""),(Number(l.qtd)||0),slPeso(l),slSemChip(l),acoesLote("saida",String(l.codigo))];}));}else{var sa=filtroCodigo(an.filter(function(a){return a.saida;}));var gs=agruparCodigo(sa,"saida");h=filtrosBar()+sdCards([["Saídas",sa.length],["Lotes",gs.length]])+tabela(["Código","Data","Comprador","Responsável","Qtde","Peso total"],gs.map(function(g){return [esc(g.codigo),dt(g.data),esc(g.comprador||""),esc(g.responsavel||""),g.qtde,kg(g.total)];}));}}
 else if(atual==="nascimento"){var NL=(D.nascimentosLotes||[]);if(NL.length){var nlf=NL.slice().sort(function(x,y){return (y.data||"").localeCompare(x.data||"")||(numCodigo(y.codigo)-numCodigo(x.codigo));});var totN=NL.reduce(function(s,l){return s+(Number(l.qtd)||0);},0);h=(window.__loteEdit&&window.__loteEdit.fonte==="nascimento"?formEditLote():"")+filtrosBar()+cardsMini([["Lotes",NL.length],["Nascidos",totN]])+tabela(["Código","Data","Qtde","Ações"],nlf.map(function(l){return [esc(l.codigo),dt(l.data),(Number(l.qtd)||0),acoesLote("nascimento",String(l.codigo))];}));}else{var en=filtroCodigo(logDe("nascimento"));en.sort(function(x,y){var dn=numCodigo(y.codigo)-numCodigo(x.codigo);if(dn!==0)return dn;return (y.data||"").localeCompare(x.data||"");});h=filtrosBar()+cardsMini([["Lançamentos",en.length]])+tabela(["Código","Data","Raça","Responsável","Qtde","Peso total"],en.map(function(e){return [esc(e.codigo||""),dt(e.data),esc(e.raca||""),esc(e.responsavel||""),e.n,kg(e.pesoTotal||0)];}));}}
 else if(atual==="pesagem"){h=relatorioLog("pesagem");}
 else if(atual==="contagem"){h=relatorioLog("contagem");}
 else if(atual==="contagemsimples"){h=relatorioLog("contagemsimples");}
 else if(atual==="iatf"){var lotes=Object.keys(D.iatf||{}).sort(function(a,b){return numCodigo(b)-numCodigo(a)||String(b).localeCompare(String(a));});h=(window.__iatfEdit?formEditIatf():"")+'<div style="margin:6px 0"><button onclick="baixarIatfExcel()" style="padding:9px 14px;background:var(--green);color:#fff;border:0;border-radius:8px;font-weight:700;cursor:pointer">BAIXAR EXCEL</button></div>'+'<div class="iatf">'+tabela(["LOTE","QTDE","IMPLANTE","HORMÔNIO","INSEMINAÇÃO","ULTRASSOM","PRENHAS","VAZIAS","VAI PARIR","AÇÕES"],lotes.map(function(L){var x=D.iatf[L];var hP=x.implante?_addDias(x.implante,7):"";var iP=(x.hormonio||hP)?_addDias(x.hormonio||hP,2):"";var uP=(x.inseminacao||iP)?_addDias(x.inseminacao||iP,38):"";return [esc(L),qtdeIatf(L),celIatf(x.implante,""),celHormonio(x,hP),celIatf(x.inseminacao,iP),celIatf(x.ultrassom,uP),numPrenha(x.prenhas),numVazia(x.vazias),celParto(x.inseminacao||iP),'<button data-iatf-edit="'+esc(L)+'" style="background:var(--green);color:#fff;border:0;border-radius:6px;padding:4px 9px;cursor:pointer;margin-right:4px">EDITAR</button>'+(SEM_EXCLUIR?'':'<button data-iatf-del="'+esc(L)+'" style="background:var(--red);color:#fff;border:0;border-radius:6px;padding:4px 9px;cursor:pointer">EXCLUIR</button>')];}))+'</div>';}
 else if(atual==="prenhas"){var meses={};for(var L in (D.iatf||{})){var x=D.iatf[L];if(!x)continue;var insem=x.inseminacao;var pr=Number(x.prenhas)||0;if(!insem||pr<=0)continue;var mid=_addDias(insem,290);if(!mid)continue;var ym=mid.slice(0,7);meses[ym]=(meses[ym]||0)+pr;}var chaves=Object.keys(meses).sort();h='<h3 style="margin:8px 0">PRENHAS — PREVISÃO DE NASCIMENTOS POR MÊS</h3>';if(!chaves.length){h+='<div style="padding:12px;color:var(--muted)">AINDA NÃO HÁ PRENHAS CONFIRMADAS. FAÇA O ULTRASSOM PARA MARCAR PRENHA/VAZIA.</div>';}else{var totP=0;chaves.forEach(function(k){totP+=meses[k];});h+=tabela(["MÊS","PASTO","VÃO NASCER"],chaves.map(function(ym){return [mesNome(ym),plaquinhaPasto(ym.slice(5,7)),String(meses[ym])];}).concat([["TOTAL","",String(totP)]]));}}
 else if(atual==="cadastros"){var cad=(D.cadastros||[]).slice().reverse();h=formCadastro()+cards([["Cadastros",cad.length]])+buscaCadastroBox()+tabela(["Tipo","Nome","CPF/CNPJ","Telefone","Obs","Responsável","Ação"],cad.map(function(e){return [esc(e.tipo||""),esc(e.nome||""),esc(e.documento||""),esc(e.telefone||""),esc(e.obs||""),esc(e.responsavel||""),'<button data-edit="'+esc(e.ts||e.id||"")+'">Editar</button>'];}));}
 else if(atual==="estoque"){var ativos=animaisArr().filter(function(a){return !a.saida;}).map(function(a){return {sit:"ATIVO",codigo:a.codigo,chip:a.chip,motivo:a.motivo,comprador:a.comprador,raca:a.raca,sexo:a.sexo,nasc:a.nasc,data:a.entrada,saida:"",peso:a.peso};});var inativos=animaisArr().filter(function(a){return a.saida;}).map(function(a){return {sit:"INATIVO",codigo:a.codigo,chip:a.chip,motivo:a.motivo,comprador:a.comprador,raca:a.raca,sexo:a.sexo,nasc:a.nasc,data:a.entrada,saida:a.saida,peso:a.peso};});var vst={};inativos.forEach(function(x){vst[x.chip]=1;});(D.saidas||[]).forEach(function(s){if(!vst[s.chip]){inativos.push({sit:"INATIVO",codigo:s.codigo,chip:s.chip,motivo:s.motivo,comprador:s.comprador,raca:s.raca,data:s.data,saida:s.data,peso:s.peso});vst[s.chip]=1;}});var todos=ativos.concat(inativos);todos.sort(function(x,y){var dn=numCodigo(y.codigo)-numCodigo(x.codigo);if(dn!==0)return dn;return (y.data||"").localeCompare(x.data||"");});h=filtrosBar(false)+cardsMini([["Ativos",ativos.length],["Inativos (vendidos)",inativos.length],["Total",todos.length]])+'<div style="margin:2px 0 4px;font-size:12px;color:var(--muted)">FAIXA ETÁRIA DOS ATIVOS (HOJE) — MACHOS E FÊMEAS</div>'+tabelaFaixaSexo(ativos)+'<div style="height:12px"></div>'+'<div class="filtros" style="margin:0 0 12px">'+selSituacao()+'</div>'+tabela(["Código","Situação","Chip","Sexo","Raça","Idade","Motivo","Comprador","Data","Saída","Peso"],todos.map(function(a){return [esc(a.codigo||""),a.sit,esc(a.chip),esc(a.sexo||""),esc(a.raca||""),faixaIdade(a.nasc),esc(a.motivo||""),esc(a.comprador||""),dt(a.data),dt(a.saida),kg(a.peso)];}));}
 else if(atual==="manejo"){var ML=(D.manejosLotes||[]);var mlf=ML.slice().sort(function(x,y){return (y.data||"").localeCompare(x.data||"")||(numCodigo(y.codigo)-numCodigo(x.codigo));});var totM=ML.reduce(function(s,l){return s+(Number(l.qtd)||0);},0);h=(window.__loteEdit&&window.__loteEdit.fonte==="manejo"?formEditLote():"")+filtrosBar()+cardsMini([["Manejos",ML.length],["Pesagens",totM]])+tabela(["Código","Data","Qtde","Ações"],mlf.map(function(l){return [esc(l.codigo),dt(l.data),(Number(l.qtd)||0),acoesLote("manejo",String(l.codigo))];}));}
 else if(atual==="gmd"){var gf=gmdState();var base=animaisArr().filter(function(a){return !a.saida && gmdFiltra(a,gf);});var G={MACHO:[],"FÊMEA":[]};base.forEach(function(a){var r=gmdCalc(a,gf.de,gf.ate);if(!r)return;var s=(a.sexo==="FÊMEA")?"FÊMEA":(a.sexo==="MACHO"?"MACHO":null);if(s)G[s].push(r);});function resumo(arr){if(!arr.length)return null;var n=arr.length,sp=0,su=0,sg=0,sd=0,sq=0;arr.forEach(function(x){sp+=x.primeiro;su+=x.ultimo;sg+=x.ganho;sd+=x.dias;sq+=x.gmd;});return {n:n,pri:sp/n,ult:su/n,ganho:sg/n,dias:Math.round(sd/n),gmd:(sd>0?sg/sd:0)};}function kgf(v){var t=(Math.round(v*10)/10)+" kg";return v<0?'<span class="neg">'+t+'</span>':t;}function gmdf(v){var t=(Math.round(v*1000)/1000).toFixed(3)+" kg/dia";return v<0?'<span class="neg">'+t+'</span>':t;}function linha(lbl,r){return r?[lbl,r.n,kgf(r.pri),kgf(r.ult),kgf(r.ganho),r.dias,gmdf(r.gmd)]:[lbl,0,"—","—","—","—","—"];}var rm=resumo(G.MACHO),rf=resumo(G["FÊMEA"]),rt=resumo(G.MACHO.concat(G["FÊMEA"]));var temFiltro=(gf.faixa||gf.sexo||gf.chip||gf.codigo||gf.raca||gf.fornecedor||gf.de||(gf.ate&&gf.ate!==gmdHoje()));var aviso=rt?"":(temFiltro?'<p class="empty">Nenhum animal com esse filtro. (O código é o de ENTRADA; saídas não entram no GMD. Use o botão Limpar pra zerar os filtros.)</p>':'<p class="empty">Ainda não há pesagens suficientes (cada animal precisa de pelo menos 2 pesagens com data).</p>');h=gmdFiltrosBar()+'<div style="font-size:12px;color:var(--muted);margin:4px 0">GANHO MÉDIO DIÁRIO (GMD) = (ÚLTIMO PESO − PRIMEIRO PESO) ÷ DIAS — ANIMAIS ATIVOS</div>'+aviso+tabela(["Sexo","Nº animais","1º peso méd.","Últ. peso méd.","Ganho méd.","Dias méd.","GMD médio"],[linha("MACHO",rm),linha("FÊMEA",rf),linha("TOTAL",rt)]);}
 else if(atual==="confinamento"){h='<p class="empty">Confinamento — em breve.</p>';}
 else if(atual==="embrioes"){h='<p class="empty">EMBRIÕES — EM CONSTRUÇÃO.</p>';}
 c.innerHTML=h;
 try{aplicarFiltros();}catch(e){}
}
function carregar(){fetch("/curral/dados"+location.search).then(function(r){return r.json();}).then(function(j){if(j&&j.ok){D=j;document.getElementById("upd").textContent="Atualizado agora • dados do app (curral-sync)";var ae=document.activeElement;var digitando=ae&&/^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName);if(!digitando)render();}}).catch(function(){});}
document.addEventListener("click",function(ev){var t=ev.target;if(t&&t.getAttribute){var id=t.getAttribute("data-edit");if(id)editCadastro(id);var le=t.getAttribute("data-lote-edit");if(le){var a=le.split("|");editarLote(a[0],a.slice(1).join("|"));}var ld=t.getAttribute("data-lote-del");if(ld){var b=ld.split("|");excluirLote(b[0],b.slice(1).join("|"));}var cd=t.getAttribute("data-chip-del");if(cd!=null&&cd!=="")excluirChip(parseInt(cd,10));var ie=t.getAttribute("data-iatf-edit");if(ie)editarIatf(ie);var idl=t.getAttribute("data-iatf-del");if(idl)excluirIatf(idl);var lx=t.getAttribute("data-lote-xls");if(lx)baixarLoteExcel(lx);var lr=t.getAttribute("data-lote-rel");if(lr){var c2=lr.split("|");relBaixar(c2[0],c2.slice(1).join("|"));}}});
window.addEventListener("message",function(e){if(e&&e.data&&e.data.curralTab){atual=e.data.curralTab;window.__loteEdit=null;render();}});
carregar();setInterval(carregar,5000);
</script></body></html>`;

function fazendaDe(url, body) {
  const f = (body && body.fazenda) || url.searchParams.get("fazenda") || "VS";
  return (String(f).trim() || "VS").toUpperCase();
}

// Resumo de um lote SEM a lista de animais (pro /curral/dados ficar leve).
function loteResumo(l) {
  return { codigo: l.codigo, data: l.data, motivo: l.motivo, qtd: l.qtd, comprador: l.comprador || "" };
}
// Resumo de um lote de SAIDA pra aba SAIDA: alem do basico, o responsavel, o peso total (animais com chip + sem chip),
// quantos animais do lote estao sem peso e quantos vieram SEM CHIP (lote mandado pelo tablet).
function loteResumoSaida(l) {
  const r = loteResumo(l);
  const comChip = Array.isArray(l.animais) ? l.animais : [];
  const semChip = Array.isArray(l.semChip) ? l.semChip : [];
  let soma = 0, comPeso = 0;
  const conta = (v) => { const p = Number(v); if (v != null && v !== "" && isFinite(p) && p > 0) { soma += p; comPeso++; } };
  for (const a of comChip) conta(a && a.peso);
  for (const p of semChip) conta(p);
  r.responsavel = l.responsavel || "";
  r.pesoTotal = comPeso ? Math.round(soma * 1000) / 1000 : null;
  r.semPeso = Math.max(0, (Number(l.qtd) || 0) - comPeso);
  r.semChip = semChip.length;
  r.origem = l.origem || "";
  return r;
}
// Motivos de SAIDA ja usados (os mais usados primeiro): a mesma lista que o DAR SAIDA do computador oferece; vai pro tablet.
function motivosSaida(estado) {
  const m = {};
  for (const l of (Array.isArray(estado.saidasLotes) ? estado.saidasLotes : [])) {
    const t = String((l && l.motivo) || "").trim().toUpperCase();
    if (t) m[t] = (m[t] || 0) + 1;
  }
  const o = Object.keys(m).sort((a, b) => (m[b] - m[a]) || a.localeCompare(b));
  return o.length ? o : ["VENDA", "MORTE"];
}
// Normaliza a lista de animais de um lote: {chip, peso}.
function normalizaAnimais(arr) {
  return (Array.isArray(arr) ? arr : []).map((a) => ({
    chip: String(a && a.chip != null ? a.chip : "").replace(/\D/g, ""),
    peso: (a && a.peso != null && a.peso !== "") ? (Number(a.peso) || 0) : null,
  })).filter((a) => a.chip);
}
const CAMPO_LISTA = { entrada: "entradasLotes", saida: "saidasLotes", nascimento: "nascimentosLotes", manejo: "manejosLotes" };

async function carregar(env, fazenda) {
  const txt = await env.SYNC.get("estado:" + fazenda);
  if (!txt) return { iatf: {}, log: [] };
  try {
    const o = JSON.parse(txt);
    if (!o.iatf) o.iatf = {};
    if (!Array.isArray(o.log)) o.log = [];
    if (!Array.isArray(o.saidas)) o.saidas = [];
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
    const chipsEnvio = (Array.isArray(body.animais) ? body.animais : [])
      .map((a) => (a && a.chip != null ? String(a.chip).replace(/\D/g, "") : ""))
      .filter((c) => c.length >= 8);
    if (tipo === "iatf_implante") {
      const prev = estado.iatf[lote] || {};
      estado.iatf[lote] = { implante: data, hormonio: "", inseminacao: "", ultrassom: "", animais: Array.isArray(prev.animais) ? prev.animais : [] };
    } else {
      const l = estado.iatf[lote] || { implante: "", hormonio: "", inseminacao: "", ultrassom: "" };
      if (tipo === "iatf_hormonio") { l.hormonio = data; if (body.horaInicio) l.hormonioInicio = String(body.horaInicio); if (body.horaFim) l.hormonioFim = String(body.horaFim); }
      else if (tipo === "iatf_inseminacao") l.inseminacao = data;
      else if (tipo === "iatf_ultrassom") l.ultrassom = data;
      estado.iatf[lote] = l;
    }
    // Acumula os chips do lote (sem repetir), pro relatorio por lote.
    const L = estado.iatf[lote];
    const set = new Set(Array.isArray(L.animais) ? L.animais : []);
    for (const c of chipsEnvio) set.add(c);
    L.animais = Array.from(set);
  }

  // Historico de ultrassom por chip (pra regra de descarte: 3x vazia em 9 meses)
  if (tipo === "iatf_ultrassom") {
    if (!estado.ultra) estado.ultra = {};
    for (const a of (Array.isArray(body.animais) ? body.animais : [])) {
      const chip = a && a.chip != null ? String(a.chip).replace(/\D/g, "") : "";
      if (chip.length < 8) continue;
      const r = String(a.resultado || "").toLowerCase().indexOf("vazia") >= 0 ? "vazia" : "prenha";
      const h = estado.ultra[chip] || [];
      h.push({ d: data, r });
      if (h.length > 12) h.splice(0, h.length - 12);
      estado.ultra[chip] = h;
    }
  }

  // Registro de animais por chip (entrada/saida/pesagem/contagem)
  const motivoEntrada = body.motivo ? String(body.motivo) : "";
  const codigoLote = body.codigo ? String(body.codigo) : "";
  const obsLote = body.observacao ? String(body.observacao) : "";
  const respLote = body.responsavel ? String(body.responsavel) : "";
  const compradorLote = body.comprador ? String(body.comprador) : "";
  const racaLote = body.raca ? String(body.raca) : "";
  const lista = Array.isArray(body.animais) ? body.animais : [];
  for (const a of lista) {
    const chip = a && a.chip != null ? String(a.chip).replace(/\D/g, "") : "";
    if (chip.length < 8) continue;
    const atual = estado.animais[chip] || { entrada: "", saida: "", peso: null };
    if (tipo === "entrada" || tipo === "nascimento") {
      atual.entrada = data || atual.entrada; atual.saida = "";
      if (a.peso != null) atual.peso = a.peso;
      if (a.sexo) atual.sexo = a.sexo;
      if (a.idade) atual.idade = a.idade;
      atual.motivo = tipo === "nascimento" ? "NASCIMENTO" : (motivoEntrada || atual.motivo || "COMPRA");
    } else if (tipo === "saida") {
      atual.saida = data || atual.saida;
      if (!Array.isArray(estado.saidas)) estado.saidas = [];
      estado.saidas.push({
        chip: chip, data: atual.saida,
        codigo: codigoLote || atual.codigo || "",
        comprador: compradorLote || atual.comprador || "",
        responsavel: respLote || atual.responsavel || "",
        raca: atual.raca || "", motivo: atual.motivo || "",
        peso: (a.peso != null ? a.peso : atual.peso),
      });
      if (estado.saidas.length > 5000) estado.saidas = estado.saidas.slice(-5000);
    } else if (tipo === "pesagem" || tipo === "contagem" || tipo === "contagemsimples") {
      // So vale peso MAIOR QUE ZERO: a CONTAGEM SIMPLES nao tem balanca e manda 0, que nao pode apagar o peso do animal.
      if (pesoMaiorQueZero(a.peso)) atual.peso = a.peso;
      if (!atual.entrada) atual.entrada = data;
    }
    // PESAGEM DE ROTINA e CONTAGENS so conferem o animal: nao mudam o cadastro dele (codigo do lote de entrada,
    // observacao, responsavel, cliente). Os dados do lote ficam no registro do lote, com a lista dos animais.
    if (tipo !== "pesagem" && tipo !== "contagem" && tipo !== "contagemsimples") {
      if (codigoLote) atual.codigo = codigoLote;
      if (obsLote) atual.obs = obsLote;
      if (respLote) atual.responsavel = respLote;
      if (compradorLote) atual.comprador = compradorLote;
    }
    const racaAnimal = a && a.raca ? String(a.raca) : "";
    if (racaAnimal || racaLote) atual.raca = racaAnimal || racaLote;
    if (a && a.peso != null && a.peso !== "") {
      const pnum = parseFloat(String(a.peso).replace(",", "."));
      if (!isNaN(pnum) && pnum > 0) {   // pesagem de 0 kg nao existe (contagem sem balanca): nao entra no historico
        const dd = String(data || "");
        if (!Array.isArray(atual.pesagens)) atual.pesagens = [];
        if (dd && !atual.pesagens.some(function (x) { return x.d === dd; })) {
          atual.pesagens.push({ d: dd, p: pnum });
          if (atual.pesagens.length > 60) atual.pesagens = atual.pesagens.slice(-60);
        }
      }
    }
    estado.animais[chip] = atual;
  }
}

// Proximo codigo de lote de movimentacao. ENTRADA, SAIDA e NASCIMENTO usam a MESMA sequencia (herdada do GerBov):
// maior numero ja usado nessas tres listas + 1. Os manejos (pesagens) tem numeracao propria e nao entram na conta.
function proximoCodigoMovimento(estado) {
  let maior = 0;
  const usados = new Set();
  for (const campo of ["entradasLotes", "saidasLotes", "nascimentosLotes"]) {
    for (const l of (Array.isArray(estado[campo]) ? estado[campo] : [])) {
      const c = String(l && l.codigo != null ? l.codigo : "").trim();
      usados.add(c);
      if (/^\d{1,6}$/.test(c)) { const n = parseInt(c, 10); if (n > maior) maior = n; }
    }
  }
  let prox = maior + 1;
  while (usados.has(String(prox))) prox++;
  return String(prox);
}

// SAIDA lancada pelo COMPUTADOR (botao DAR SAIDA da tela do Curral): a mesma baixa que o app faz
// (manejo "saida"), so que com o chip digitado. Confere TUDO antes de gravar: se faltar campo ou se
// algum chip nao estiver ATIVO, devolve o erro e NAO muda nada no estado.
// Alem da baixa do animal, cria o lote na lista de SAIDA (pra aparecer na tela) e guarda como o animal
// estava antes (antesSaida), pra dar pra desfazer depois se for preciso.
function registrarSaidaComputador(estado, body) {
  const up = (v, max) => String(v == null ? "" : v).trim().toUpperCase().slice(0, max);
  const data = String((body && body.data) || "").trim();
  const motivo = up(body && body.motivo, 60);
  const compradorIn = up(body && body.comprador, 120);
  const responsavel = up(body && body.responsavel, 60);
  const observacao = up(body && body.observacao, 200);

  let dataOk = /^\d{4}-\d{2}-\d{2}$/.test(data);
  if (dataOk) { const d = new Date(data + "T00:00:00Z"); dataOk = !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === data; }
  if (!dataOk) return { erro: "DATA INVÁLIDA" };
  if (!motivo) return { erro: "ESCOLHA O MOTIVO" };
  if (!compradorIn) return { erro: "MARQUE O CLIENTE" };
  if (!responsavel) return { erro: "ESCREVA O RESPONSÁVEL" };
  // Cliente: so vale o que esta cadastrado como CLIENTE (a mesma lista que o app oferece na saida).
  const cad = (Array.isArray(estado.cadastros) ? estado.cadastros : []).filter((c) =>
    c && String(c.tipo || "").trim().toUpperCase() === "CLIENTE" && String(c.nome || "").trim().toUpperCase() === compradorIn)[0];
  if (!cad) return { erro: "CLIENTE NÃO CADASTRADO" };
  const comprador = String(cad.nome).trim();

  const lista = Array.isArray(body && body.animais) ? body.animais : [];
  if (!lista.length) return { erro: "NENHUM ANIMAL NO LOTE" };
  if (lista.length > 2000) return { erro: "LOTE GRANDE DEMAIS (MÁXIMO 2000 ANIMAIS)" };

  const registro = estado.animais || {};
  const vistos = new Set();
  const repetidos = [], inativos = [], detalhes = [], pesoRuim = [], limpos = [];
  for (const a of lista) {
    const chip = String(a && a.chip != null ? a.chip : "").replace(/\D/g, "");
    if (vistos.has(chip)) { repetidos.push(chip); continue; }
    vistos.add(chip);
    const reg = Object.prototype.hasOwnProperty.call(registro, chip) ? registro[chip] : null;
    // So chip ATIVO: ja cadastrado e sem saida (a mesma regra do app: CHIP NAO REGISTRADO).
    if (chip.length < 8 || !reg || reg.saida) {
      inativos.push(chip);
      detalhes.push(chip + (reg && reg.saida
        ? " — JÁ DEU SAÍDA EM " + String(reg.saida).split("-").reverse().join("/") + (reg.saidaLote ? " (LOTE " + reg.saidaLote + ")" : "")
        : " — NÃO REGISTRADO"));
      continue;
    }
    let peso = null;
    if (a.peso != null && a.peso !== "") {
      peso = typeof a.peso === "number" ? a.peso : parseFloat(String(a.peso).trim().replace(",", "."));
      if (!isFinite(peso) || peso <= 0 || peso > 3000) { pesoRuim.push(chip); continue; }
    }
    limpos.push(peso == null ? { chip } : { chip, peso });
  }
  if (repetidos.length) return { erro: "CHIP REPETIDO NO LOTE", chips: repetidos };
  if (inativos.length) return { erro: "CHIP NÃO REGISTRADO — ANIMAL NÃO ESTÁ ATIVO", chips: inativos, detalhes };
  if (pesoRuim.length) return { erro: "PESO INVÁLIDO", chips: pesoRuim };

  // Daqui pra baixo grava.
  const codigo = proximoCodigoMovimento(estado);
  const antes = {};
  for (const a of limpos) {
    const r = registro[a.chip];
    antes[a.chip] = { codigo: r.codigo || "", comprador: r.comprador || "", responsavel: r.responsavel || "", obs: r.obs || "" };
  }
  // A mesma baixa do app: marca a saida do animal, registra em "saidas" e a pesagem (se tiver peso).
  aplicarManejo(estado, { tipo: "saida", data, codigo, motivo, observacao, responsavel, comprador, animais: limpos });
  for (const a of limpos) {
    const r = estado.animais[a.chip];
    r.saidaLote = codigo;
    r.antesSaida = antes[a.chip];
  }
  const pesoTotal = limpos.reduce((s, a) => s + (a.peso != null ? a.peso : 0), 0);
  const ts = new Date().toISOString();
  if (!Array.isArray(estado.log)) estado.log = [];
  estado.log.push({
    tipo: "saida", lote: "", data, codigo, motivo, responsavel, comprador, raca: "",
    pesoTotal, n: limpos.length, ts, origem: "computador",
  });
  if (estado.log.length > 1000) estado.log = estado.log.slice(-1000);
  if (!Array.isArray(estado.saidasLotes)) estado.saidasLotes = [];
  estado.saidasLotes.push({
    codigo, data, motivo, qtd: limpos.length, comprador,
    animais: limpos.map((a) => ({ chip: a.chip, peso: a.peso != null ? a.peso : null })),
    responsavel, obs: observacao, origem: "computador", ts,
  });
  return { ok: true, codigo, n: limpos.length, pesoTotal };
}

// Separa os animais de uma SAIDA do aplicativo: COM chip (chip + peso) e SEM chip (so o peso de cada um).
function separarAnimaisSaida(lista) {
  const comChip = [], semChip = [];
  for (const a of (Array.isArray(lista) ? lista : [])) {
    const chip = String(a && a.chip != null ? a.chip : "").replace(/\D/g, "");
    const p = parseFloat(String(a && a.peso).replace(",", "."));
    if (chip.length >= 8) comChip.push({ chip, peso: isNaN(p) ? null : p });
    else semChip.push(isNaN(p) ? 0 : p);
  }
  return { comChip, semChip };
}

// SAIDA mandada pelo APLICATIVO (tablet), ANTES da baixa: escolhe o numero do lote (o do servidor), separa os animais
// com chip dos sem chip e guarda como cada animal com chip estava (pra dar pra desfazer depois, igual ao DAR SAIDA).
function prepararSaidaApp(estado, body) {
  const { comChip, semChip } = separarAnimaisSaida(body.animais);
  const antes = {};
  for (const a of comChip) {
    const r = estado.animais && Object.prototype.hasOwnProperty.call(estado.animais, a.chip) ? estado.animais[a.chip] : null;
    if (r && !Object.prototype.hasOwnProperty.call(antes, a.chip)) {
      antes[a.chip] = { codigo: r.codigo || "", comprador: r.comprador || "", responsavel: r.responsavel || "", obs: r.obs || "" };
    }
  }
  return {
    codigo: proximoCodigoMovimento(estado),
    codigoApp: String(body.codigo == null ? "" : body.codigo).trim().slice(0, 20),
    comChip, semChip, antes,
  };
}

// SAIDA do aplicativo, DEPOIS da baixa (aplicarManejo): cria o LOTE na lista de SAIDA, com data, motivo, cliente,
// responsavel, os animais COM chip e o peso de cada animal SEM chip. A quantidade conta os dois.
function gravarLoteSaidaApp(estado, s, body, ts, envioId) {
  for (const a of s.comChip) {
    const r = estado.animais && estado.animais[a.chip];
    if (!r) continue;
    r.saidaLote = s.codigo;
    if (s.antes[a.chip]) r.antesSaida = s.antes[a.chip];
  }
  if (!Array.isArray(estado.saidasLotes)) estado.saidasLotes = [];
  const lote = {
    codigo: s.codigo, data: String(body.data || "").trim(),
    motivo: String(body.motivo || "").trim().toUpperCase().slice(0, 60),
    qtd: s.comChip.length + s.semChip.length,
    comprador: String(body.comprador || "").trim().slice(0, 120),
    animais: s.comChip, semChip: s.semChip,
    responsavel: String(body.responsavel || "").trim().toUpperCase().slice(0, 60),
    obs: String(body.observacao || "").trim().toUpperCase().slice(0, 200),
    origem: "tablet", ts,
  };
  if (s.codigoApp) lote.codigoApp = s.codigoApp;
  if (envioId) lote.envioId = envioId;
  estado.saidasLotes.push(lote);
}

// Quando o CLIENTE de um lote de SAIDA e trocado (EDITAR), os animais que sairam NESSE lote passam a mostrar o cliente
// novo. So mexe em quem esta com a saida marcada nesse lote; lotes antigos importados (sem essa marca) nao mudam.
function aplicarClienteNosAnimaisDoLote(estado, l) {
  const cod = String(l.codigo);
  const doLote = (chip) => {
    const r = estado.animais && Object.prototype.hasOwnProperty.call(estado.animais, chip) ? estado.animais[chip] : null;
    return r && r.saida && String(r.saidaLote == null ? "" : r.saidaLote) === cod ? r : null;
  };
  const chips = new Set();
  for (const a of (Array.isArray(l.animais) ? l.animais : [])) {
    const r = a && a.chip ? doLote(a.chip) : null;
    if (r) { r.comprador = l.comprador; chips.add(a.chip); }
  }
  for (const s of (Array.isArray(estado.saidas) ? estado.saidas : [])) {
    if (s && chips.has(s.chip) && String(s.codigo == null ? "" : s.codigo) === cod) s.comprador = l.comprador;
  }
}

function pesoMaiorQueZero(v) {
  const p = parseFloat(String(v).replace(",", "."));
  return !isNaN(p) && p > 0;
}
// Lista dos animais de um lote de PESAGEM DE ROTINA ou de CONTAGEM, pra guardar no registro: chip e peso (vazio se nao tem).
function listaDoLote(lista) {
  const out = [];
  for (const a of (Array.isArray(lista) ? lista : [])) {
    const chip = String(a && a.chip != null ? a.chip : "").replace(/\D/g, "");
    if (!chip) continue;
    const p = parseFloat(String(a && a.peso).replace(",", "."));
    out.push({ chip, peso: !isNaN(p) && p > 0 ? p : null });
    if (out.length >= 5000) break;
  }
  return out;
}
// O registro vai pra tela SEM a lista de animais do lote (pode ser grande); "lista" diz quantos animais estao guardados.
function logSemLista(e) {
  if (!e || !Array.isArray(e.animais)) return e;
  const o = Object.assign({}, e);
  delete o.animais;
  o.lista = e.animais.length;
  return o;
}

// Chips de animais ativos (entraram e nao sairam) registrados pelo app.
function chipsAtivos(estado) {
  return Object.entries(estado.animais || {})
    .filter(([, v]) => v && !v.saida)
    .map(([chip]) => chip);
}

function chipsComSaida(estado) {
  return Object.entries(estado.animais || {})
    .filter(([, v]) => v && v.saida)
    .map(([chip]) => chip);
}

// Quantas vezes o chip deu "vazia" nos ultimos N meses (regra de descarte).
function vaziasRecentes(estado, chip, meses) {
  const c = String(chip || "").replace(/\D/g, "");
  const h = (estado.ultra && estado.ultra[c]) || [];
  const lim = new Date(); lim.setMonth(lim.getMonth() - meses);
  const datas = [];
  for (const e of h) {
    if (!e || e.r !== "vazia") continue;
    const d = new Date(String(e.d) + "T00:00:00");
    if (!isNaN(d.getTime()) && d >= lim) datas.push(e.d);
  }
  return { n: datas.length, datas };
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
  return out; // AVISOS DESLIGADOS A PEDIDO (estavam esquisitos); logica preservada abaixo para reativar depois
  for (const [lote, l] of Object.entries(estado.iatf || {})) {
    if (l.implante && !l.hormonio) { const x = maisDias(l.implante, 7); if (x) out.push(`LOTE ${lote} — FAZER HORMÔNIO: ${x}`); }
    if (l.implante && !l.inseminacao) { const x = maisDias(l.implante, 8); if (x) out.push(`LOTE ${lote} — FAZER INSEMINAÇÃO: ${x}`); }
    if (!l.implante && l.hormonio && !l.inseminacao) { const x = maisDias(l.hormonio, 1); if (x) out.push(`LOTE ${lote} — FAZER INSEMINAÇÃO: ${x}`); }
    if (l.inseminacao && !l.ultrassom) { const x = maisDias(l.inseminacao, 38); if (x) out.push(`LOTE ${lote} — FAZER ULTRASSOM: ${x}`); }
    if (l.inseminacao) { const a = maisDias(l.inseminacao, 280), b = maisDias(l.inseminacao, 290); if (a && b) { const pasto = b.split("/")[1] || ""; out.push(`LOTE ${lote} — PARTO PREVISTO: ${a} a ${b} — LEVAR PRO PASTO ${pasto}`); } }
  }
  return out;
}

function autorizado(request, env) {
  if (!env.SYNC_TOKEN) return false; // sem token configurado, bloqueia
  const h = request.headers.get("Authorization") || "";
  const t = h.startsWith("Bearer ") ? h.slice(7).trim() : "";
  return t && t === env.SYNC_TOKEN;
}

// ===== ACERTO CURRAL x GERBOV (pedido de 29/12/2026): CONFERENCIA, so leitura =====
// Responde SO com contagens, codigos de lote e sim/nao (este programa e aberto: nenhum chip, nome ou peso aparece na resposta).
// O pedido (listas de chips do GerBov) vem junto na chamada e so vale se for exatamente o preparado (confere pelo resumo sha-256).
const GERBOV_PEDIDO_SHA = "282bc845c863c7af7ec6dc19f32b8773d86e6fab7ac236726247a30c0079e965";
async function gerbovPedidoOk(texto) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("") === GERBOV_PEDIDO_SHA;
}
function gerbovConfere(estado, pedido) {
  const animais = estado.animais || {};
  const tem = (chip) => Object.prototype.hasOwnProperty.call(animais, chip);
  const listas = { entrada: "entradasLotes", saida: "saidasLotes", nascimento: "nascimentosLotes", manejo: "manejosLotes" };
  const arr = (v) => (Array.isArray(v) ? v : []);
  const conta = (o, k) => { o[k] = (o[k] || 0) + 1; };
  const out = { ok: true, modo: "conferir" };
  // ---------- visao geral ----------
  const chips = Object.keys(animais);
  let ativos = 0, comSaida = 0, comSaidaLote = 0, semEntrada = 0, semCodigo = 0, comPesagens = 0, totalPesagens = 0, comNasc = 0, comSexo = 0;
  const tamanhos = {}, racas = {}, sexos = {}, motivos = {};
  for (const c of chips) {
    const a = animais[c] || {};
    if (a.saida) comSaida++; else ativos++;
    if (a.saidaLote != null && a.saidaLote !== "") comSaidaLote++;
    if (!a.entrada) semEntrada++;
    if (a.codigo == null || a.codigo === "") semCodigo++;
    if (arr(a.pesagens).length) { comPesagens++; totalPesagens += a.pesagens.length; }
    if (a.nasc) comNasc++;
    if (a.sexo) comSexo++;
    conta(tamanhos, String(c.length)); conta(racas, String(a.raca || "(vazio)").toUpperCase()); conta(sexos, String(a.sexo || "(vazio)").toUpperCase()); conta(motivos, String(a.motivo || "(vazio)").toUpperCase());
  }
  out.geral = { animais: chips.length, ativos, comSaida, comSaidaLote, semEntrada, semCodigo, comPesagens, totalPesagens, comNasc, comSexo, tamanhosDeChip: tamanhos, racas, sexos, motivos,
    saidasAvulsas: arr(estado.saidas).length, registros: arr(estado.log).length, cadastros: arr(estado.cadastros).length, camposDoEstado: Object.keys(estado).sort() };
  // ---------- as listas de lotes ----------
  out.listas = {};
  const ondeChip = { entrada: {}, saida: {}, nascimento: {} };
  for (const [fonte, campo] of Object.entries(listas)) {
    const ls = arr(estado[campo]);
    let somaQtd = 0, somaLista = 0, semLista = 0, diferentes = 0, comSemChip = 0, repetidos = 0, zerados = [];
    const codigos = {};
    for (const l of ls) {
      const q = Number(l.qtd) || 0, n = arr(l.animais).length + arr(l.semChip).length;
      somaQtd += q; somaLista += n;
      if (!Array.isArray(l.animais)) semLista++;
      if (q !== n) diferentes++;
      if (arr(l.semChip).length) comSemChip++;
      if (q === 0) zerados.push(String(l.codigo));
      if (codigos[String(l.codigo)]) repetidos++; codigos[String(l.codigo)] = 1;
      if (ondeChip[fonte]) for (const a of arr(l.animais)) { const c = String(a && a.chip || ""); if (c) (ondeChip[fonte][c] = ondeChip[fonte][c] || []).push(String(l.codigo)); }
    }
    const nums = Object.keys(codigos).filter((c) => /^\d+$/.test(c)).map(Number);
    out.listas[fonte] = { lotes: ls.length, somaQtd, somaLista, semLista, qtdDiferenteDaLista: diferentes, comSemChip, codigosRepetidos: repetidos, zerados, menor: nums.length ? Math.min(...nums) : null, maior: nums.length ? Math.max(...nums) : null,
      naoNumericos: Object.keys(codigos).filter((c) => !/^\d+$/.test(c)).length };
  }
  // chips que aparecem em mais de um lote (reaproveitados) e chips dos lotes que nao estao no cadastro
  const reuso = {};
  for (const fonte of ["entrada", "saida", "nascimento"]) {
    let maisDeUm = 0, foraDoCadastro = 0, total = 0;
    for (const c of Object.keys(ondeChip[fonte])) { total++; if (ondeChip[fonte][c].length > 1) maisDeUm++; if (!tem(c)) foraDoCadastro++; }
    reuso[fonte] = { chipsNasListas: total, emMaisDeUmLote: maisDeUm, foraDoCadastro };
  }
  let entradaENascimento = 0; for (const c of Object.keys(ondeChip.entrada)) if (ondeChip.nascimento[c]) entradaENascimento++;
  reuso.chipEmEntradaEEmNascimento = entradaENascimento;
  // animal cujo codigo (lote de entrada) nao esta na lista de animais desse lote / animal com saida que nao esta em nenhum lote de saida
  let codigoSemLote = 0, codigoForaDaLista = 0, saidaForaDasListas = 0, ativoEmListaDeSaida = 0, pesagemAntesDaEntrada = 0;
  const lotePorCodigo = {};
  for (const campo of ["entradasLotes", "nascimentosLotes"]) for (const l of arr(estado[campo])) lotePorCodigo[String(l.codigo)] = new Set(arr(l.animais).map((a) => String(a && a.chip || "")));
  for (const c of chips) {
    const a = animais[c] || {};
    const cod = a.codigo == null ? "" : String(a.codigo);
    if (cod) { if (!lotePorCodigo[cod]) codigoSemLote++; else if (!lotePorCodigo[cod].has(c)) codigoForaDaLista++; }
    if (a.saida && !ondeChip.saida[c]) saidaForaDasListas++;
    if (!a.saida && ondeChip.saida[c]) ativoEmListaDeSaida++;
    if (a.entrada && arr(a.pesagens).some((p) => p && p.d && p.d < a.entrada)) pesagemAntesDaEntrada++;
  }
  out.reuso = Object.assign(reuso, { animalComCodigoQueNaoELote: codigoSemLote, animalForaDaListaDoLoteDele: codigoForaDaLista, comSaidaForaDasListasDeSaida: saidaForaDasListas, ativoQueEstaEmListaDeSaida: ativoEmListaDeSaida, comPesagemAntesDaEntrada: pesagemAntesDaEntrada });
  // ---------- item 1 e 2: os lotes 279 a 282 do GerBov e os do tablet ----------
  out.gerbov = {};
  for (const cod of Object.keys(pedido.lotes)) {
    const r = { pedidos: pedido.lotes[cod].length, noCadastro: 0, ativos: 0, comSaida: 0, porLoteDeSaida: {}, porDataDeSaida: {}, comPesagemEm2812: 0, nasListasDeSaida: {} };
    for (const c of pedido.lotes[cod]) {
      if (!tem(c)) continue;
      r.noCadastro++;
      const a = animais[c];
      if (a.saida) { r.comSaida++; conta(r.porLoteDeSaida, String(a.saidaLote == null ? "(sem)" : a.saidaLote)); conta(r.porDataDeSaida, String(a.saida)); } else r.ativos++;
      if (arr(a.pesagens).some((p) => p && p.d === "2026-12-28" && p.p > 0)) r.comPesagemEm2812++;
      for (const k of (ondeChip.saida[c] || [])) conta(r.nasListasDeSaida, k);
    }
    out.gerbov[cod] = r;
  }
  out.ativos282 = { citados: pedido.ativos282.length, ativosAgora: pedido.ativos282.filter((c) => tem(c) && !animais[c].saida).length };
  out.tablet = {};
  const todosGerbov = {}; for (const cod of Object.keys(pedido.lotes)) for (const c of pedido.lotes[cod]) todosGerbov[c] = cod;
  for (const cod of ["279", "280", "281", "282"]) {
    const ls = arr(estado.saidasLotes).filter((l) => String(l.codigo) === cod);
    out.tablet[cod] = ls.map((l) => {
      const doGerbov = {}; let fora = 0, comPeso = 0;
      for (const a of arr(l.animais)) { const g = todosGerbov[String(a.chip)]; if (g) conta(doGerbov, g); else fora++; if (a.peso != null && a.peso > 0) comPeso++; }
      return { data: l.data, qtd: Number(l.qtd) || 0, comChip: arr(l.animais).length, semChip: arr(l.semChip).length, comPeso, origem: l.origem || "", codigoApp: l.codigoApp || "", temMotivo: !!String(l.motivo || "").trim(), temCliente: !!String(l.comprador || "").trim(), temResponsavel: !!String(l.responsavel || "").trim(), chipsQueSaoDoGerbov: doGerbov, chipsForaDoPedido: fora };
    });
  }
  out.saidasAvulsasDosLotes = {}; for (const s of arr(estado.saidas)) { const k = String(s && s.codigo == null ? "" : s.codigo); if (["279", "280", "281", "282"].includes(k)) conta(out.saidasAvulsasDosLotes, k); }
  // ---------- item 3: chips de teste ----------
  const semNada = chips.filter((c) => { const a = animais[c] || {}; return !a.entrada && (a.codigo == null || a.codigo === ""); });
  const daLista = new Set(pedido.teste);
  out.teste = { semEntradaNemCodigo: semNada.length, dessesNaLista: semNada.filter((c) => daLista.has(c)).length, dessesForaDaLista: semNada.filter((c) => !daLista.has(c)).length,
    tamanhoDosForaDaLista: semNada.filter((c) => !daLista.has(c)).map((c) => c.length), daListaNoCadastro: pedido.teste.filter(tem).length,
    daListaComEntradaOuCodigo: pedido.teste.filter((c) => tem(c) && !(!animais[c].entrada && (animais[c].codigo == null || animais[c].codigo === ""))).length,
    ativos: semNada.filter((c) => !animais[c].saida).length, comPesagens: semNada.filter((c) => arr(animais[c].pesagens).length).length,
    emLoteDeIatf: semNada.filter((c) => Object.values(estado.iatf || {}).some((l) => arr(l && l.animais).includes(c))).length,
    comUltrassom: semNada.filter((c) => estado.ultra && estado.ultra[c]).length,
    emAlgumaListaDeLote: semNada.filter((c) => ondeChip.entrada[c] || ondeChip.saida[c] || ondeChip.nascimento[c]).length,
    comMotivo: semNada.reduce((o, c) => { conta(o, String(animais[c].motivo || "(vazio)").toUpperCase()); return o; }, {}) };
  // ---------- item 4: os 2 que faltam ----------
  out.novos = pedido.novos.map((n) => { const a = tem(n.chip) ? animais[n.chip] : null; return { existe: !!a, ativo: !!a && !a.saida, temSaida: !!a && !!a.saida, codigo: a ? String(a.codigo == null ? "" : a.codigo) : "", saidaLote: a ? String(a.saidaLote == null ? "" : a.saidaLote) : "", pesagens: a ? arr(a.pesagens).length : 0,
    nasListas: { entrada: ondeChip.entrada[n.chip] || [], saida: ondeChip.saida[n.chip] || [], nascimento: ondeChip.nascimento[n.chip] || [] } }; });
  // ---------- itens 5 e 6: lotes citados ----------
  const cita = (fonte, cod) => arr(estado[listas[fonte]]).filter((l) => String(l.codigo) === String(cod)).map((l) => ({ data: l.data, motivo: String(l.motivo || ""), qtd: Number(l.qtd) || 0, lista: arr(l.animais).length, temLista: Array.isArray(l.animais), listaNoCadastro: arr(l.animais).filter((a) => tem(String(a.chip))).length,
    listaAtivos: arr(l.animais).filter((a) => tem(String(a.chip)) && !animais[String(a.chip)].saida).length, comEsteCodigo: chips.filter((c) => String(animais[c].codigo == null ? "" : animais[c].codigo) === String(cod)).length, comEstaSaida: chips.filter((c) => String(animais[c].saidaLote == null ? "" : animais[c].saidaLote) === String(cod)).length }));
  out.item5 = {}; for (const cod of ["3", "257", "260", "265", "202", "207", "209", "203", "208", "210", "72", "106", "200", "193"]) out.item5[cod] = { entrada: cita("entrada", cod), saida: cita("saida", cod), nascimento: cita("nascimento", cod) };
  out.item6 = {}; for (const cod of ["1", "10", "41", "239", "241", "24", "25", "113", "114", "192"]) out.item6[cod] = { entrada: cita("entrada", cod), saida: cita("saida", cod), nascimento: cita("nascimento", cod) };
  // ---------- item 7 (nao mexer): os dois citados ----------
  out.item7 = ["963000405828546", "963000405829835"].map((c) => ({ existe: tem(c), ativo: tem(c) && !animais[c].saida }));
  // ---------- pesagens: em que datas ha mais pesagens (as pesagens gerais) ----------
  const porMes = {}, porDia = {};
  for (const c of chips) for (const p of arr(animais[c].pesagens)) { if (!p || !p.d) continue; conta(porMes, String(p.d).slice(0, 7)); conta(porDia, String(p.d)); }
  out.pesagens = { porMes, diasComMaisPesagens: Object.entries(porDia).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([d, n]) => d + ":" + n), dias: Object.keys(porDia).length, manejos: arr(estado.manejosLotes).length };
  out.conta = { ativosAgora: ativos, menos122: ativos - 122, menos24: ativos - 122 - 24, mais2: ativos - 122 - 24 + 2 };
  // ---------- segunda parte: datas de entrada, codigos, chip reaproveitado e pesagens de outro animal ----------
  const dataDoLote = {}, dataSaidaDoChip = {};
  for (const campo of ["entradasLotes", "nascimentosLotes"]) for (const l of arr(estado[campo])) dataDoLote[String(l.codigo)] = String(l.data || "");
  for (const l of arr(estado.saidasLotes)) for (const a of arr(l.animais)) { const c = String(a && a.chip || ""); if (c) (dataSaidaDoChip[c] = dataSaidaDoChip[c] || []).push(String(l.data || "")); }
  const entradas = {}, codigosSemLote = {}, camposAnimal = {}, camposSaida = {};
  let entradaIgualAoLote = 0, entradaDiferenteDoLote = 0, pesAntesNasc = 0, nPesAntesNasc = 0, pesAntesLote = 0, nPesAntesLote = 0, pesAntesSaidaAnterior = 0, nPesAntesSaidaAnterior = 0, saidaAnteriorDepoisDoLote = 0, nascDepoisDoLote = 0, nascIgualAoLote = 0, semPesagemNoLote = 0, maxPes = 0, com60 = 0, pesoZero = 0;
  const mesesComPeso = { "2025-11": 0, "2026-05": 0, "2026-11": 0 }, pares = { "2025-11>2026-05": 0, "2026-05>2026-11": 0, "2025-11>2026-11": 0 };
  for (const c of chips) {
    const a = animais[c] || {};
    for (const k of Object.keys(a)) conta(camposAnimal, k);
    conta(entradas, String(a.entrada || "(vazio)"));
    const cod = a.codigo == null ? "" : String(a.codigo), dl = cod ? dataDoLote[cod] : "";
    if (cod && dl === undefined) conta(codigosSemLote, cod);
    if (dl) { if (dl === a.entrada) entradaIgualAoLote++; else entradaDiferenteDoLote++; }
    const ps = arr(a.pesagens).filter((p) => p && p.d);
    if (ps.length > maxPes) maxPes = ps.length; if (ps.length >= 60) com60++;
    if (ps.some((p) => !(p.p > 0))) pesoZero++;
    if (a.nasc) { const n = ps.filter((p) => p.d < a.nasc).length; if (n) { pesAntesNasc++; nPesAntesNasc += n; } if (dl) { if (a.nasc > dl) nascDepoisDoLote++; else if (a.nasc === dl) nascIgualAoLote++; } }
    if (dl) { const n = ps.filter((p) => p.d < dl).length; if (n) { pesAntesLote++; nPesAntesLote += n; } if (ps.length && !ps.some((p) => p.d === dl)) semPesagemNoLote++; }
    const sa = (dataSaidaDoChip[c] || []).filter((d) => !a.saida || d < a.saida).sort();
    if (sa.length) { const ult = sa[sa.length - 1]; const n = ps.filter((p) => p.d <= ult).length; if (n) { pesAntesSaidaAnterior++; nPesAntesSaidaAnterior += n; } if (dl && ult > dl) saidaAnteriorDepoisDoLote++; }
    const meses = new Set(ps.filter((p) => p.p > 0).map((p) => p.d.slice(0, 7)));
    for (const m of Object.keys(mesesComPeso)) if (meses.has(m)) mesesComPeso[m]++;
    for (const k of Object.keys(pares)) { const [x, y] = k.split(">"); if (meses.has(x) && meses.has(y)) pares[k]++; }
  }
  for (const sd of arr(estado.saidas)) for (const k of Object.keys(sd || {})) conta(camposSaida, k);
  const topo = (o, n) => Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, n).map(([k, v]) => k + ":" + v);
  out.parte2 = { camposAnimal, camposSaida, entradasMaisComuns: topo(entradas, 12), entradasDiferentes: Object.keys(entradas).length, entradaIgualAoLote, entradaDiferenteDoLote, codigosQueNaoSaoLote: topo(codigosSemLote, 40),
    nascDepoisDoLote, nascIgualAoLote, animaisComPesagemAntesDoNascimento: pesAntesNasc, pesagensAntesDoNascimento: nPesAntesNasc, animaisComPesagemAntesDoLote: pesAntesLote, pesagensAntesDoLote: nPesAntesLote, comPesagemSemSerNoDiaDoLote: semPesagemNoLote,
    animaisComPesagemAteASaidaAnteriorDoChip: pesAntesSaidaAnterior, pesagensAteASaidaAnteriorDoChip: nPesAntesSaidaAnterior, saidaAnteriorDepoisDaDataDoLoteDoAnimal: saidaAnteriorDepoisDoLote, maiorNumeroDePesagens: maxPes, com60Pesagens: com60, comPesagemZero: pesoZero,
    animaisComPesoNoMes: mesesComPeso, animaisComPesoNosDoisMeses: pares,
    clienteDoPedido: arr(estado.cadastros).filter((c) => String(c && c.nome || "").trim().toUpperCase() === String((pedido.tablet || {}).comprador || "?").trim().toUpperCase()).map((c) => String(c.tipo || "").toUpperCase()), tiposDeCadastro: arr(estado.cadastros).reduce((o, c) => { conta(o, String(c && c.tipo || "(vazio)").toUpperCase()); return o; }, {}),
    registrosPorTipo: arr(estado.log).reduce((o, e) => { conta(o, String(e && e.tipo || "")); return o; }, {}), registrosDeSaida: arr(estado.log).filter((e) => e && e.tipo === "saida").map((e) => ({ codigo: String(e.codigo || ""), codigoApp: String(e.codigoApp || ""), loteSaida: String(e.loteSaida || ""), n: e.n, semChip: arr(e.semChip).length })),
    lotesDeSaidaComOrigem: arr(estado.saidasLotes).reduce((o, l) => { conta(o, String(l.origem || "(importado)")); return o; }, {}), envios: arr(estado.envios).length, iatfLotes: Object.keys(estado.iatf || {}).length, ultra: Object.keys(estado.ultra || {}).length,
    tamanhoDoEstado: JSON.stringify(estado).length };
  return out;
}

// ===== ACERTO CURRAL x GERBOV (pedido de 29/12/2026): APLICAR =====
// Faz o que o pedido manda e que da para fazer com os dados que vieram nele:
//  1) as saidas 279 (morte), 280, 281 e 282 (venda) do GerBov passam a existir no Curral, com todos os chips, e cada animal fica com a
//     saida do lote certo (os 122 que ainda estavam ativos saem; os 94 que sairam pelo tablet trocam para o lote do GerBov);
//  2) os 4 lotes do tablet que tinham pego os numeros 279 a 282 viram T02, T03, T04 e T05 (codigo que nao e numero do GerBov): T02 e T03
//     continuam inteiros (sem chip); T04 e T05 ficam so com os animais SEM CHIP (os com chip estao nas saidas do GerBov). O peso que o
//     tablet pegou de cada animal com chip continua na pesagem do animal (28/12), fica anotado na lista do lote do GerBov (pesoTablet)
//     e a lista original do tablet fica guardada no proprio lote T (campo "tablet");
//  3) os 24 chips de teste (sem data de entrada e sem codigo) saem do cadastro e ficam guardados no arquivo (nao sao jogados fora);
//  4) entram os 2 animais ativos da entrada 265 que faltavam;
//  5) saida 72 passa da lista de ENTRADA para a de SAIDA; saida 106 e criada; os lotes 202, 207, 209 (nascimento) e 203, 208, 210
//     (morte) ficam com a quantidade do GerBov (1, 2 e 1), como animais sem o numero do chip; a entrada 265 ganha o animal que faltava;
//  6) os 10 lotes vazios que so existiam no Curral saem das listas e ficam guardados no arquivo.
// So muda se TUDO conferir antes (do jeito que a conferencia achou) e so devolve "ok" se fechar no fim (2.236 ativos, IATF igual).
// A resposta so tem contagens e codigos de lote.
const GERBOV_FEITO = "acertoGerbov20261229";
function gerbovAplica(estado, pedido, agora) {
  if (estado[GERBOV_FEITO]) return { ok: true, jaFeito: true, em: String(estado[GERBOV_FEITO].em || "") };
  const arr = (v) => (Array.isArray(v) ? v : []);
  const animais = estado.animais || {};
  const tem = (chip) => Object.prototype.hasOwnProperty.call(animais, chip);
  const falha = (motivo, extra) => ({ erro: "os dados não estão como o esperado: " + motivo, ...(extra || {}) });
  const umLote = (campo, cod) => { const ls = arr(estado[campo]).filter((l) => l && String(l.codigo) === String(cod)); return ls.length === 1 ? ls[0] : null; };
  const semLote = (cod) => ["entradasLotes", "saidasLotes", "nascimentosLotes"].every((c) => !arr(estado[c]).some((l) => l && String(l.codigo) === String(cod)));
  const vazio = (l) => !!l && (Number(l.qtd) || 0) === 0 && arr(l.animais).length === 0 && arr(l.semChip).length === 0;
  // Data, motivo, cliente e peso de cada saida do GerBov (e o motivo e o cliente certos dos lotes do tablet) vem no pedido:
  // este programa e aberto e nao leva nome de cliente escrito.
  const G = pedido.lotes || {}, dados = pedido.saidas || {}, doTablet = pedido.tablet || {};
  const ORDEM = ["279", "280", "281", "282"];
  // ---------------- conferencias (nada e mudado antes de todas passarem) ----------------
  if (ORDEM.some((c) => !Array.isArray(G[c])) || Object.keys(G).length !== 4) return falha("listas do pedido");
  if (Object.keys(dados).length !== 4 || ORDEM.some((c) => { const d = dados[c]; return !d || !/^\d{4}-\d{2}-\d{2}$/.test(String(d.data)) || typeof d.motivo !== "string" || !d.motivo || typeof d.comprador !== "string" || !(d.peso === null || (typeof d.peso === "number" && d.peso > 0 && d.peso < 3000)); })) return falha("dados das saídas no pedido");
  if (typeof doTablet.motivo !== "string" || !doTablet.motivo || typeof doTablet.comprador !== "string" || !doTablet.comprador) return falha("dados dos lotes do tablet no pedido");
  const pesagensNovas = ORDEM.reduce((s, c) => s + (dados[c].peso != null ? { "279": 1, "280": 52, "281": 53, "282": 16 }[c] : 0), 0);
  const tablet = {};
  for (const [cod, app, comChip, semChip] of [["279", "02", 0, 55], ["280", "03", 0, 51], ["281", "04", 45, 7], ["282", "05", 49, 6]]) {
    const l = umLote("saidasLotes", cod);
    if (!l || l.origem !== "tablet" || String(l.codigoApp || "") !== app || l.data !== "2026-12-28" || arr(l.animais).length !== comChip || arr(l.semChip).length !== semChip || (Number(l.qtd) || 0) !== comChip + semChip) return falha("lote " + cod + " do tablet");
    tablet[cod] = l;
  }
  for (const t of ["T02", "T03", "T04", "T05"]) if (!semLote(t)) return falha("já existe o lote " + t);
  const doGerbov = {}; for (const cod of ORDEM) for (const c of G[cod]) { if (doGerbov[c]) return falha("chip em duas listas do pedido"); doGerbov[c] = cod; }
  const pesoTablet = {}, loteTablet = {};
  for (const cod of ["281", "282"]) for (const a of tablet[cod].animais) { const c = String(a.chip); if (!doGerbov[c] || loteTablet[c] !== undefined) return falha("chip do lote " + cod + " do tablet fora das listas do GerBov"); pesoTablet[c] = a.peso; loteTablet[c] = cod; }
  const esperado = { "279": [1, 0], "280": [52, 1], "281": [53, 0], "282": [16, 93] };   // [ativos, ja com saida pelo tablet]
  for (const cod of ORDEM) {
    let ativos = 0, sairam = 0;
    for (const c of G[cod]) {
      if (!tem(c)) return falha("animal do lote " + cod + " do GerBov fora do cadastro");
      const a = animais[c];
      if (!a.saida) { if (loteTablet[c] !== undefined) return falha("animal ativo que está em lote do tablet"); ativos++; }
      else { if (a.saida !== "2026-12-28" || loteTablet[c] === undefined || String(a.saidaLote) !== loteTablet[c]) return falha("saída diferente da do tablet no lote " + cod); sairam++; }
    }
    if (ativos !== esperado[cod][0] || sairam !== esperado[cod][1]) return falha("contagem do lote " + cod + " do GerBov", { ativos, sairam });
  }
  if (arr(pedido.ativos282).length !== 16 || pedido.ativos282.some((c) => doGerbov[c] !== "282" || animais[c].saida)) return falha("os 16 ativos do lote 282");
  const avulsas = arr(estado.saidas).filter((s) => s && loteTablet[String(s.chip)] !== undefined && String(s.codigo) === loteTablet[String(s.chip)]);
  if (avulsas.length !== 94 || new Set(avulsas.map((s) => String(s.chip))).size !== 94) return falha("registro de saída dos 94 do tablet", { achados: avulsas.length });
  const registros = arr(estado.log).filter((e) => e && e.tipo === "saida" && ORDEM.includes(String(e.loteSaida || "")));
  if (registros.length !== 4 || new Set(registros.map((e) => String(e.loteSaida))).size !== 4) return falha("registros de envio das 4 saídas do tablet", { achados: registros.length });
  // chips de teste: sem data de entrada e sem codigo
  const chips = Object.keys(animais);
  const teste = chips.filter((c) => { const a = animais[c] || {}; return !a.entrada && (a.codigo == null || a.codigo === ""); });
  const daLista = new Set(pedido.teste);
  if (daLista.size !== 23 || teste.length !== 24 || teste.filter((c) => daLista.has(c)).length !== 23) return falha("chips de teste", { achados: teste.length });
  const outro = teste.filter((c) => !daLista.has(c));
  if (outro.length !== 1 || outro[0].length !== 15 || doGerbov[outro[0]]) return falha("o 24º chip de teste");
  if (teste.some((c) => animais[c].saida || arr(animais[c].pesagens).length || animais[c].sexo || animais[c].nasc || animais[c].raca)) return falha("chip de teste com dados de animal");
  const nasListas = new Set(); for (const campo of ["entradasLotes", "saidasLotes", "nascimentosLotes"]) for (const l of arr(estado[campo])) for (const a of arr(l && l.animais)) nasListas.add(String(a && a.chip));
  if (teste.some((c) => nasListas.has(c))) return falha("chip de teste em lista de lote");
  if (teste.some((c) => Object.values(estado.iatf || {}).some((l) => arr(l && l.animais).includes(c)))) return falha("chip de teste em lote do IATF");
  // os 2 que faltam, entrada 265
  const l265 = umLote("entradasLotes", "265");
  if (!l265 || l265.data !== "2026-11-17" || arr(l265.animais).length !== 63 || (Number(l265.qtd) || 0) !== 63 || arr(l265.semChip).length) return falha("entrada 265");
  if (arr(pedido.novos).length !== 2 || pedido.novos.some((n) => tem(n.chip) || doGerbov[n.chip] || daLista.has(n.chip))) return falha("os 2 animais que faltam já estão no cadastro");
  const na265 = pedido.novos.map((n) => l265.animais.some((a) => String(a.chip) === n.chip));
  if (na265[0] !== true || na265[1] !== false) return falha("os 2 animais na lista da entrada 265");
  // lotes vazios que so existem no Curral
  const vazios = [["entradasLotes", "1"], ["entradasLotes", "10"], ["entradasLotes", "41"], ["entradasLotes", "239"], ["entradasLotes", "241"], ["saidasLotes", "24"], ["saidasLotes", "25"], ["saidasLotes", "113"], ["saidasLotes", "114"], ["saidasLotes", "192"]];
  for (const [campo, cod] of vazios) {
    if (!vazio(umLote(campo, cod))) return falha("lote vazio " + cod);
    if (chips.some((c) => String(animais[c].codigo == null ? "" : animais[c].codigo) === cod || String(animais[c].saidaLote == null ? "" : animais[c].saidaLote) === cod)) return falha("animal usando o lote vazio " + cod);
  }
  // lotes que ficam com a quantidade do GerBov (animais sem o numero do chip); as datas tem que ser as do GerBov
  const semChipGerbov = [["nascimentosLotes", "202", 1, "2026-08-19"], ["nascimentosLotes", "207", 2, "2026-07-20"], ["nascimentosLotes", "209", 1, "2026-08-21"], ["saidasLotes", "203", 1, "2026-08-19"], ["saidasLotes", "208", 2, "2026-07-25"], ["saidasLotes", "210", 1, "2026-08-21"]];
  for (const [campo, cod, , data] of semChipGerbov) { const l = umLote(campo, cod); if (!vazio(l) || l.data !== data) return falha("lote " + cod); }
  const l72 = umLote("entradasLotes", "72");
  if (!l72 || l72.data !== "2025-10-20" || arr(l72.animais).length !== 1 || (Number(l72.qtd) || 0) !== 1 || tem(String(l72.animais[0].chip)) || arr(estado.saidasLotes).some((l) => l && String(l.codigo) === "72") || arr(estado.nascimentosLotes).some((l) => l && String(l.codigo) === "72")) return falha("lote 72");
  if (!semLote("106")) return falha("o lote 106 já existe");
  const ativosAntes = chips.filter((c) => !animais[c].saida).length;
  if (chips.length !== 2474 || ativosAntes !== 2380) return falha("total de animais", { animais: chips.length, ativos: ativosAntes });
  const iatfAntes = JSON.stringify([estado.iatf || {}, estado.ultra || {}]);
  const pesagensAntes = chips.reduce((s, c) => s + arr(animais[c].pesagens).length, 0);
  const pesagemDeVerdade = (x) => !!x && Number(x.p) > 0;
  const fotoPesagens = {}; for (const c of chips) fotoPesagens[c] = arr(animais[c].pesagens).filter(pesagemDeVerdade).map((x) => String(x.d) + "|" + Number(x.p));
  const semChipAntes = ORDEM.reduce((s, c) => s + tablet[c].semChip.length, 0), pesoSemChipAntes = ORDEM.reduce((s, c) => s + tablet[c].semChip.reduce((x, p) => x + (Number(p) || 0), 0), 0);

  // ---------------- daqui para baixo muda ----------------
  const rel = { tablet: {}, gerbov: {}, teste: {}, novos: 0, lotes: {} };
  // 2) os lotes do tablet viram T02..T05
  const nomes = { "279": "T02", "280": "T03", "281": "T04", "282": "T05" };
  for (const cod of ORDEM) {
    const l = tablet[cod], novo = nomes[cod];
    l.tablet = { codigoAntes: cod, qtd: Number(l.qtd) || 0, comChip: arr(l.animais).length, semChip: arr(l.semChip).length };
    l.codigo = novo; l.motivo = doTablet.motivo; l.comprador = doTablet.comprador;
    if (arr(l.animais).length) {
      const para = Array.from(new Set(l.animais.map((a) => doGerbov[String(a.chip)]))).sort();
      l.obs = ("LOTE " + l.codigoApp + " DO TABLET: " + l.tablet.qtd + " CAB. — OS " + l.tablet.comChip + " COM CHIP ESTÃO " + (para.length > 1 ? "NAS SAÍDAS " + para.join(" E ") : "NA SAÍDA " + para[0]) + " DO GERBOV; AQUI FICAM OS " + l.tablet.semChip + " SEM CHIP").slice(0, 200);
      l.tablet.animais = l.animais;      // a lista que o tablet mandou (chip e peso de cada um) continua guardada
      l.animais = []; l.qtd = arr(l.semChip).length;
    }
    rel.tablet[novo] = { eraOLote: cod, qtd: l.qtd, semChip: arr(l.semChip).length, comChipQueForamProGerbov: l.tablet.comChip };
  }
  for (const e of registros) { const novo = nomes[String(e.loteSaida)]; e.codigo = novo; e.loteSaida = novo; }
  // 1) as saidas do GerBov
  if (!Array.isArray(estado.saidasLotes)) estado.saidasLotes = [];
  let zerosTrocados = 0;
  for (const cod of ORDEM) {
    const d = dados[cod];
    const lista = G[cod].map((c) => { const o = { chip: c, peso: d.peso != null ? d.peso : (pesoTablet[c] != null ? pesoTablet[c] : null) }; if (pesoTablet[c] != null) o.pesoTablet = pesoTablet[c]; return o; });
    const ativos = G[cod].filter((c) => !animais[c].saida);
    const antes = {};
    for (const c of ativos) { const r = animais[c]; antes[c] = { codigo: r.codigo || "", comprador: r.comprador || "", responsavel: r.responsavel || "", obs: r.obs || "" }; }
    // A CONTAGEM SIMPLES de 28/12 (sem balanca) deixou em alguns destes animais uma "pesagem" de 0 kg no dia da saida. Pesagem de
    // 0 kg nao existe; no lugar dela entra o peso de venda do GerBov (so quando o GerBov tem o peso, e so em quem sai agora).
    let zeros = 0;
    if (d.peso != null) for (const c of ativos) { const r = animais[c]; if (!Array.isArray(r.pesagens)) continue; const fica = r.pesagens.filter((x) => !(x && x.d === d.data && !pesagemDeVerdade(x))); zeros += r.pesagens.length - fica.length; r.pesagens = fica; }
    zerosTrocados += zeros;
    // a mesma baixa de sempre (marca a saida, registra em "saidas" e a pesagem do dia, se tiver peso)
    aplicarManejo(estado, { tipo: "saida", data: d.data, codigo: cod, motivo: d.motivo, comprador: d.comprador, animais: ativos.map((c) => (d.peso != null ? { chip: c, peso: d.peso } : { chip: c })) });
    for (const c of ativos) { const r = estado.animais[c]; r.saidaLote = cod; r.antesSaida = antes[c]; }
    // quem ja tinha saido pelo tablet: a saida passa a ser a do lote do GerBov (a pesagem do tablet continua no animal)
    let trocados = 0;
    for (const c of G[cod]) {
      if (antes[c]) continue;
      const r = estado.animais[c];
      r.saidaLote = cod; r.codigo = cod; if (d.comprador) r.comprador = d.comprador;
      trocados++;
    }
    for (const s of avulsas) if (doGerbov[String(s.chip)] === cod) { s.codigo = cod; if (d.comprador) s.comprador = d.comprador; }
    estado.saidasLotes.push({ codigo: cod, data: d.data, motivo: d.motivo, qtd: lista.length, comprador: d.comprador, animais: lista, responsavel: "", obs: "", origem: "gerbov", ts: agora });
    rel.gerbov[cod] = { animais: lista.length, deramSaidaAgora: ativos.length, trocaramDoTablet: trocados, comPesoDoTablet: lista.filter((a) => a.pesoTablet != null).length, pesagemZeroTrocadaPeloPesoDeVenda: zeros };
    if (d.peso != null && ativos.some((c) => !arr(estado.animais[c].pesagens).some((x) => x && x.d === d.data && Number(x.p) === d.peso))) return falha("peso de venda do lote " + cod + " fora da pesagem do animal");
  }
  // 3) chips de teste: para o arquivo
  if (!estado.arquivo || typeof estado.arquivo !== "object") estado.arquivo = {};
  if (!estado.arquivo.animais || typeof estado.arquivo.animais !== "object") estado.arquivo.animais = {};
  if (!Array.isArray(estado.arquivo.lotes)) estado.arquivo.lotes = [];
  const comUltra = (c) => arr(estado.ultra && estado.ultra[c]).length > 0;
  rel.teste = { arquivados: teste.length, daLista: 23, achadoPelaRegra: 1, comUltrassomGuardado: teste.filter(comUltra).length, o24TemUltrassom: comUltra(outro[0]) };
  for (const c of teste) { estado.arquivo.animais[c] = Object.assign({}, estado.animais[c], { arquivadoEm: agora, arquivadoPor: "CHIP DE TESTE (ACERTO COM O GERBOV, 29/12/2026)" }); delete estado.animais[c]; }
  // 4) os 2 animais que faltavam (entrada 265, ajuste de estoque, PERDEU CHIP)
  for (const n of pedido.novos) {
    const r = { entrada: l265.data, saida: "", peso: null, motivo: "AJUSTE DE ESTOQUE", sexo: n.sexo, raca: n.raca, codigo: "265", fornecedor: "", obs: "PERDEU CHIP", pesagens: [] };
    if (n.nasc) r.nasc = n.nasc; else r.idade = "0 A 12 MESES";      // sem data de nascimento no pedido: fica a faixa que o GerBov mostra
    estado.animais[n.chip] = r;
    if (!l265.animais.some((a) => String(a.chip) === n.chip)) l265.animais.push({ chip: n.chip, peso: null });
    rel.novos++;
  }
  l265.qtd = l265.animais.length;
  rel.lotes["265"] = l265.qtd;
  // 6) lotes vazios que so existem no Curral: para o arquivo
  for (const [campo, cod] of vazios) {
    const l = umLote(campo, cod);
    estado.arquivo.lotes.push(Object.assign({}, l, { lista: campo, arquivadoEm: agora, arquivadoPor: "LOTE VAZIO QUE NÃO EXISTE NO GERBOV (ACERTO DE 29/12/2026)" }));
    estado[campo] = estado[campo].filter((x) => x !== l);
  }
  rel.lotes.vaziosArquivados = vazios.length;
  // 5) saida 72 vai para a lista de SAIDA; saida 106 e criada; lotes com a quantidade do GerBov
  estado.entradasLotes = estado.entradasLotes.filter((x) => x !== l72);
  estado.saidasLotes.push(l72);
  estado.saidasLotes.push({ codigo: "106", data: "2026-02-03", motivo: "CONFINAMENTO", qtd: 1, comprador: "", animais: [], semChip: [0], responsavel: "", obs: "GERBOV: 1 ANIMAL — FALTA O NÚMERO DO CHIP", origem: "gerbov", ts: agora });
  for (const [campo, cod, n] of semChipGerbov) { const l = umLote(campo, cod); l.semChip = Array.from({ length: n }, () => 0); l.qtd = n; l.obs = "GERBOV: " + n + (n === 1 ? " ANIMAL" : " ANIMAIS") + " — FALTA O NÚMERO DO CHIP"; rel.lotes[cod] = n; }
  rel.lotes["72"] = "passou para a lista de saída"; rel.lotes["106"] = 1;
  // ---------------- conferencia do resultado (se nao fechar, quem chamou nao grava) ----------------
  const depois = Object.keys(estado.animais);
  const ativosFim = depois.filter((c) => !estado.animais[c].saida);
  if (depois.length !== 2474 - 24 + 2 || ativosFim.length !== 2236) return falha("o total no fim", { animais: depois.length, ativos: ativosFim.length });
  for (const cod of ORDEM) if (G[cod].some((c) => String(estado.animais[c].saidaLote) !== cod || estado.animais[c].saida !== dados[cod].data || String(estado.animais[c].codigo) !== cod)) return falha("saída do lote " + cod + " no fim");
  if (arr(estado.saidas).filter((s) => s && ORDEM.includes(String(s.codigo)) && doGerbov[String(s.chip)] === String(s.codigo)).length !== 216) return falha("registro de saída no fim");
  if (JSON.stringify([estado.iatf || {}, estado.ultra || {}]) !== iatfAntes) return falha("o IATF mudou");
  // nenhuma pesagem a menos: as de antes continuam e entram as do peso de venda do GerBov (so nos animais que sairam agora)
  const pesagensFim = depois.reduce((s, c) => s + arr(estado.animais[c].pesagens).length, 0);
  if (pesagensFim !== pesagensAntes + pesagensNovas - zerosTrocados) return falha("pesagens no fim", { antes: pesagensAntes, depois: pesagensFim, zerosTrocados });
  for (const c of depois) { if (!fotoPesagens[c] || !fotoPesagens[c].length) continue; const agoraTem = new Set(arr(estado.animais[c].pesagens).map((x) => String(x.d) + "|" + Number(x.p))); if (fotoPesagens[c].some((k) => !agoraTem.has(k))) return falha("pesagem de antes que sumiu"); }
  if (Object.keys(pesoTablet).some((c) => !arr(estado.animais[c].pesagens).some((x) => x && x.d === "2026-12-28" && Number(x.p) === Number(pesoTablet[c])))) return falha("peso do tablet fora da pesagem do animal");
  const ts = ["T02", "T03", "T04", "T05"].map((t) => umLote("saidasLotes", t));
  if (ts.some((l) => !l) || ts.reduce((s, l) => s + l.semChip.length, 0) !== semChipAntes || ts.reduce((s, l) => s + l.semChip.reduce((x, p) => x + (Number(p) || 0), 0), 0) !== pesoSemChipAntes) return falha("pesos dos animais sem chip do tablet");
  for (const campo of ["entradasLotes", "saidasLotes", "nascimentosLotes"]) { const cs = arr(estado[campo]).map((l) => String(l.codigo)); if (new Set(cs).size !== cs.length) return falha("código repetido em " + campo); if (arr(estado[campo]).some((l) => (Number(l.qtd) || 0) !== arr(l.animais).length + arr(l.semChip).length)) return falha("quantidade diferente da lista em " + campo); }
  const cont = (campo) => arr(estado[campo]).length, soma = (campo) => arr(estado[campo]).reduce((s, l) => s + (Number(l.qtd) || 0), 0);
  const ehT = (l) => /^T\d+$/.test(String(l.codigo));
  const meses = (nasc) => { const p = String(nasc || "").split("-"); if (p.length !== 3) return null; let m = (2026 - Number(p[0])) * 12 + (12 - Number(p[1])); if (29 < Number(p[2])) m--; return isNaN(m) ? null : Math.max(0, m); };
  const faixas = {};
  for (const c of ativosFim) { const a = estado.animais[c]; const s = a.sexo === "MACHO" ? "machos" : (a.sexo === "FÊMEA" ? "femeas" : "semSexo"); const m = meses(a.nasc); const f = m == null ? "semNascimento" : (m <= 12 ? "0a12" : (m <= 24 ? "13a24" : (m <= 36 ? "25a36" : "mais36"))); if (!faixas[s]) faixas[s] = { total: 0 }; faixas[s].total++; faixas[s][f] = (faixas[s][f] || 0) + 1; }
  rel.fim = { animais: depois.length, ativos: ativosFim.length, comSaida: depois.length - ativosFim.length, ativosPorSexoEIdade: faixas,
    entradas: { lotes: cont("entradasLotes"), animais: soma("entradasLotes") }, nascimentos: { lotes: cont("nascimentosLotes"), animais: soma("nascimentosLotes") },
    saidas: { lotes: cont("saidasLotes"), animais: soma("saidasLotes"), lotesT: arr(estado.saidasLotes).filter(ehT).length, animaisNosLotesT: arr(estado.saidasLotes).filter(ehT).reduce((s, l) => s + (Number(l.qtd) || 0), 0) },
    pesagens: { antes: pesagensAntes, depois: pesagensFim, novasComOPesoDeVenda: pesagensNovas, zeroTrocadaPeloPesoDeVenda: zerosTrocados }, arquivo: { animais: Object.keys(estado.arquivo.animais).length, lotes: estado.arquivo.lotes.length } };
  estado[GERBOV_FEITO] = { em: agora };
  return { ok: true, relatorio: rel };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

    if (url.pathname === "/" || url.pathname === "/saude") {
      return json({ ok: true, servico: "curral-sync" });
    }

    // Transferência temporária de arquivo (uso interno de migração; expira em 1h)
    if (url.pathname.startsWith("/tmp/")) {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      const chave = "tmp:" + url.pathname.slice(5);
      if (request.method === "POST") {
        await env.SYNC.put(chave, await request.text(), { expirationTtl: 3600 });
        return json({ ok: true });
      }
      if (request.method === "GET") {
        const v = await env.SYNC.get(chave);
        return v != null
          ? new Response(v, { headers: { "Content-Type": "text/plain; charset=utf-8", ...CORS } })
          : json({ erro: "não encontrado" }, 404);
      }
    }

    // Área "Aplicativo" para abrir dentro do site Gado (somente leitura dos dados do app)
    if (url.pathname === "/curral" || url.pathname === "/aplicativo") {
      return html(PAGINA);
    }
    if (request.method === "GET" && url.pathname === "/curral/fazendas") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      const out = [];
      let cursor;
      do {
        const lista = await env.SYNC.list({ prefix: "estado:", cursor });
        for (const k of lista.keys) {
          const nome = k.name.replace(/^estado:/, "");
          const est = await carregar(env, nome);
          const lotes = Object.keys(est.iatf || {});
          out.push({ fazenda: nome, lotes, nLotes: lotes.length, nLog: (est.log || []).length });
        }
        cursor = lista.list_complete ? null : lista.cursor;
      } while (cursor);
      return json({ ok: true, fazendas: out });
    }

    if (request.method === "GET" && url.pathname === "/curral/dados") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      const fazenda = fazendaDe(url, null);
      const estado = await carregar(env, fazenda);
      // Conta prenhas/vazias por lote a partir do ultimo resultado de ultrassom de cada chip do lote.
      const iatfOut = {};
      for (const [lote, l] of Object.entries(estado.iatf || {})) {
        let prenhas = 0, vazias = 0;
        for (const chip of (Array.isArray(l.animais) ? l.animais : [])) {
          const h = (estado.ultra && estado.ultra[chip]) || [];
          if (h.length) { const r = h[h.length - 1].r; if (r === "prenha") prenhas++; else if (r === "vazia") vazias++; }
        }
        iatfOut[lote] = Object.assign({}, l, { prenhas, vazias });
      }
      return json({
        ok: true,
        iatf: iatfOut,
        log: (estado.log || []).map(logSemLista),
        animais: estado.animais || {},
        cadastros: estado.cadastros || [],
        saidas: estado.saidas || [],
        entradasLotes: (estado.entradasLotes || []).map(loteResumo),
        saidasLotes: (estado.saidasLotes || []).map(loteResumoSaida),
        nascimentosLotes: (estado.nascimentosLotes || []).map(loteResumo),
        manejosLotes: (estado.manejosLotes || []).map(loteResumo),
        alertas: calcularAlertas(estado),
        chips: chipsAtivos(estado),
      });
    }

    if (request.method === "GET" && url.pathname === "/curral/lote-animais") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      const fazenda = fazendaDe(url, null);
      const estado = await carregar(env, fazenda);
      const fonte = String(url.searchParams.get("fonte") || "");
      const codigo = String(url.searchParams.get("codigo") || "");
      // PESAGEM DE ROTINA e CONTAGENS: a lista de animais fica no registro do lote (a chave e a hora do envio).
      if (fonte === "pesagem" || fonte === "contagem" || fonte === "contagemsimples") {
        const e = (estado.log || []).filter((x) => x && x.tipo === fonte && x.ts === codigo)[0];
        if (!e) return json({ erro: "lançamento não encontrado" }, 404);
        return json({ ok: true, animais: Array.isArray(e.animais) ? e.animais : [], semLista: !Array.isArray(e.animais), semChip: [], comprador: e.comprador || "", motivo: e.motivo || "", data: e.data || "" });
      }
      const campo = CAMPO_LISTA[fonte];
      if (!campo) return json({ ok: true, animais: [], comprador: "", motivo: "" });
      const l = (estado[campo] || []).filter((x) => String(x.codigo) === codigo)[0];
      if (!l) return json({ erro: "lote não encontrado" }, 404);
      return json({ ok: true, animais: l.animais || [], semChip: Array.isArray(l.semChip) ? l.semChip : [], comprador: l.comprador || "", motivo: l.motivo || "", data: l.data || "" });
    }

    if (request.method === "GET" && url.pathname === "/cadastros") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      const fazenda = fazendaDe(url, null);
      const estado = await carregar(env, fazenda);
      return json({ ok: true, cadastros: estado.cadastros || [], motivosSaida: motivosSaida(estado) });
    }

    if (request.method === "POST" && url.pathname === "/curral/cadastro") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      let body;
      try { body = await request.json(); } catch { return json({ erro: "json inválido" }, 400); }
      const nome = String(body.nome || "").trim();
      if (!nome) return json({ erro: "nome obrigatório" }, 400);
      const fazenda = fazendaDe(url, body);
      const estado = await carregar(env, fazenda);
      if (!Array.isArray(estado.cadastros)) estado.cadastros = [];
      const id = String(body.id || "");
      const dados = {
        tipo: String(body.tipo || ""), nome: nome,
        documento: String(body.documento || ""), telefone: String(body.telefone || ""),
        obs: String(body.obs || ""), responsavel: String(body.responsavel || ""),
      };
      const idx = id ? estado.cadastros.findIndex((c) => c && (c.ts === id || c.id === id)) : -1;
      if (idx >= 0) {
        estado.cadastros[idx] = Object.assign({}, estado.cadastros[idx], dados);
      } else {
        estado.cadastros.push(Object.assign({ ts: new Date().toISOString() }, dados));
      }
      if (estado.cadastros.length > 2000) estado.cadastros = estado.cadastros.slice(-2000);
      await salvar(env, fazenda, estado);
      return json({ ok: true });
    }

    // Importar cadastros (clientes/fornecedores) de uma vez: SUBSTITUI a lista toda
    if (request.method === "POST" && url.pathname === "/curral/cadastros-importar") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      let body;
      try { body = await request.json(); } catch { return json({ erro: "json inválido" }, 400); }
      const fazenda = fazendaDe(url, body);
      const estado = await carregar(env, fazenda);
      const lista = Array.isArray(body.cadastros) ? body.cadastros : [];
      estado.cadastros = lista.map((c) => ({
        ts: new Date().toISOString() + "-" + Math.random().toString(36).slice(2, 7),
        tipo: String(c.tipo || ""), nome: String(c.nome || ""),
        documento: String(c.documento || ""), telefone: String(c.telefone || ""),
        obs: String(c.obs || ""), responsavel: String(c.responsavel || ""),
      })).filter((c) => c.nome.trim());
      await salvar(env, fazenda, estado);
      return json({ ok: true, total: estado.cadastros.length });
    }

    // Importar rebanho (animais identificados) de uma vez: SUBSTITUI os animais.
    if (request.method === "POST" && url.pathname === "/curral/animais-importar") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      let body;
      try { body = await request.json(); } catch { return json({ erro: "json inválido" }, 400); }
      const fazenda = fazendaDe(url, body);
      const estado = await carregar(env, fazenda);
      const lista = Array.isArray(body.animais) ? body.animais : [];
      const data = String(body.data || "").trim();
      const motivo = String(body.motivo || "IMPORTADO");
      const substituir = body.substituir !== false;
      const animais = substituir ? {} : (estado.animais || {});
      let n = 0;
      for (const a of lista) {
        const chip = a && a.chip != null ? String(a.chip).replace(/\D/g, "") : "";
        if (chip.length < 8) continue;
        const atual = animais[chip] || { entrada: "", saida: "", peso: null };
        atual.entrada = atual.entrada || data || "";
        atual.saida = "";
        atual.motivo = motivo;
        if (a.sexo) atual.sexo = String(a.sexo);
        if (a.raca) atual.raca = String(a.raca);
        if (a.idade) atual.idade = String(a.idade);
        if (a.nasc) atual.nasc = String(a.nasc);
        if (a.codigo != null && a.codigo !== "") atual.codigo = String(a.codigo);
        if (a.fornecedor != null) atual.fornecedor = String(a.fornecedor);
        animais[chip] = atual;
        n++;
      }
      estado.animais = animais;
      await salvar(env, fazenda, estado);
      return json({ ok: true, total: n });
    }

    // Importar lotes de ENTRADA (código, data, motivo, qtd) — SUBSTITUI a lista.
    if (request.method === "POST" && url.pathname === "/curral/entradas-lotes-importar") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      let body;
      try { body = await request.json(); } catch { return json({ erro: "json inválido" }, 400); }
      const fazenda = fazendaDe(url, body);
      const estado = await carregar(env, fazenda);
      const lista = Array.isArray(body.lotes) ? body.lotes : [];
      estado.entradasLotes = lista.map((l) => ({
        codigo: String(l.codigo != null ? l.codigo : ""),
        data: String(l.data || ""),
        motivo: String(l.motivo || ""),
        qtd: Number(l.qtd) || 0,
        comprador: String(l.comprador || ""),
        animais: normalizaAnimais(l.animais),
      })).filter((l) => l.codigo);
      await salvar(env, fazenda, estado);
      return json({ ok: true, total: estado.entradasLotes.length });
    }

    // Importar lotes de SAÍDA (código, data, motivo, qtd) — SUBSTITUI a lista.
    if (request.method === "POST" && url.pathname === "/curral/saidas-lotes-importar") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      let body;
      try { body = await request.json(); } catch { return json({ erro: "json inválido" }, 400); }
      const fazenda = fazendaDe(url, body);
      const estado = await carregar(env, fazenda);
      const lista = Array.isArray(body.lotes) ? body.lotes : [];
      estado.saidasLotes = lista.map((l) => ({
        codigo: String(l.codigo != null ? l.codigo : ""),
        data: String(l.data || ""),
        motivo: String(l.motivo || ""),
        qtd: Number(l.qtd) || 0,
        comprador: String(l.comprador || ""),
        animais: normalizaAnimais(l.animais),
      })).filter((l) => l.codigo);
      await salvar(env, fazenda, estado);
      return json({ ok: true, total: estado.saidasLotes.length });
    }

    // Importar lotes de NASCIMENTO (código, data, qtd) — SUBSTITUI a lista.
    if (request.method === "POST" && url.pathname === "/curral/nascimentos-lotes-importar") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      let body;
      try { body = await request.json(); } catch { return json({ erro: "json inválido" }, 400); }
      const fazenda = fazendaDe(url, body);
      const estado = await carregar(env, fazenda);
      const lista = Array.isArray(body.lotes) ? body.lotes : [];
      estado.nascimentosLotes = lista.map((l) => ({
        codigo: String(l.codigo != null ? l.codigo : ""),
        data: String(l.data || ""),
        motivo: String(l.motivo || "NASCIMENTO"),
        qtd: Number(l.qtd) || 0,
        comprador: String(l.comprador || ""),
        animais: normalizaAnimais(l.animais),
      })).filter((l) => l.codigo);
      await salvar(env, fazenda, estado);
      return json({ ok: true, total: estado.nascimentosLotes.length });
    }

    // Importar MANEJOS (pesagens): grava primeiro/último peso por animal + lista de manejos.
    if (request.method === "POST" && url.pathname === "/curral/manejos-importar") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      let body;
      try { body = await request.json(); } catch { return json({ erro: "json inválido" }, 400); }
      const fazenda = fazendaDe(url, body);
      const estado = await carregar(env, fazenda);
      if (!estado.animais) estado.animais = {};
      const lista = Array.isArray(body.animais) ? body.animais : [];
      let n = 0;
      for (const a of lista) {
        const chip = a && a.chip != null ? String(a.chip).replace(/\D/g, "") : "";
        if (!chip || !estado.animais[chip]) continue;
        if (Array.isArray(a.pesagens)) {
          estado.animais[chip].pesagens = a.pesagens
            .map((x) => ({ d: String(x.d || ""), p: Number(x.p) || 0 }))
            .filter((x) => x.d).slice(0, 60);
          n++;
        }
      }
      if (Array.isArray(body.lotes)) {
        estado.manejosLotes = body.lotes.map((l) => ({
          codigo: String(l.codigo != null ? l.codigo : ""),
          data: String(l.data || ""), motivo: "PESAGEM",
          qtd: Number(l.qtd) || 0,
        })).filter((l) => l.codigo);
      }
      await salvar(env, fazenda, estado);
      return json({ ok: true, animais: n, manejos: (estado.manejosLotes || []).length });
    }

    // Excluir um lote (de entrada/saida/nascimento) ou um lançamento de pesagem/contagem.
    if (request.method === "POST" && url.pathname === "/curral/lote-apagar") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      let body;
      try { body = await request.json(); } catch { return json({ erro: "json inválido" }, 400); }
      const fazenda = fazendaDe(url, body);
      const estado = await carregar(env, fazenda);
      const fonte = String(body.fonte || ""), key = String(body.key || "");
      const campoLista = { entrada: "entradasLotes", saida: "saidasLotes", nascimento: "nascimentosLotes", manejo: "manejosLotes" }[fonte];
      if (campoLista) {
        const antes = (estado[campoLista] || []).length;
        estado[campoLista] = (estado[campoLista] || []).filter((l) => String(l.codigo) !== key);
        await salvar(env, fazenda, estado);
        return json({ ok: true, removidos: antes - estado[campoLista].length });
      }
      if (fonte === "pesagem" || fonte === "contagem") {
        const antes = (estado.log || []).length;
        estado.log = (estado.log || []).filter((e) => !(e.tipo === fonte && e.ts === key));
        await salvar(env, fazenda, estado);
        return json({ ok: true, removidos: antes - estado.log.length });
      }
      return json({ erro: "fonte inválida" }, 400);
    }

    // Editar um lote (data/motivo/qtd) ou um lançamento de pesagem/contagem.
    if (request.method === "POST" && url.pathname === "/curral/lote-salvar") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      let body;
      try { body = await request.json(); } catch { return json({ erro: "json inválido" }, 400); }
      const fazenda = fazendaDe(url, body);
      const estado = await carregar(env, fazenda);
      const fonte = String(body.fonte || ""), key = String(body.key || ""), c = body.campos || {};
      const campoLista = { entrada: "entradasLotes", saida: "saidasLotes", nascimento: "nascimentosLotes", manejo: "manejosLotes" }[fonte];
      if (campoLista) {
        const l = (estado[campoLista] || []).filter((x) => String(x.codigo) === key)[0];
        if (!l) return json({ erro: "lote não encontrado" }, 404);
        if (c.data != null) l.data = String(c.data);
        if (c.motivo != null) l.motivo = String(c.motivo).toUpperCase();
        const compradorAntes = String(l.comprador || "");
        if (c.comprador != null) l.comprador = String(c.comprador);
        // Lote de SAIDA do tablet pode ter animal SEM CHIP (so o peso, em semChip): eles continuam no lote e na quantidade.
        if (Array.isArray(c.animais)) { l.animais = normalizaAnimais(c.animais); l.qtd = l.animais.length + (Array.isArray(l.semChip) ? l.semChip.length : 0); }
        else if (c.qtd != null) l.qtd = Number(c.qtd) || 0;
        if (fonte === "saida" && String(l.comprador || "") !== compradorAntes) aplicarClienteNosAnimaisDoLote(estado, l);
        await salvar(env, fazenda, estado);
        return json({ ok: true });
      }
      if (fonte === "pesagem" || fonte === "contagem") {
        const e = (estado.log || []).filter((x) => x.tipo === fonte && x.ts === key)[0];
        if (!e) return json({ erro: "lançamento não encontrado" }, 404);
        if (c.data != null) e.data = String(c.data);
        if (c.motivo != null) e.motivo = String(c.motivo);
        if (c.qtd != null) e.n = Number(c.qtd) || 0;
        await salvar(env, fazenda, estado);
        return json({ ok: true });
      }
      return json({ erro: "fonte inválida" }, 400);
    }

    // ACERTO CURRAL x GERBOV (pedido de 29/12/2026) — rotina temporaria: confere (so leitura), simula e aplica. So contagens na resposta.
    if (request.method === "POST" && url.pathname === "/curral/acerto-gerbov") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      const texto = await request.text();
      if (!(await gerbovPedidoOk(texto))) return json({ erro: "pedido diferente do preparado" }, 400);
      const pedido = JSON.parse(texto);
      const fazenda = fazendaDe(url, null);
      const estado = await carregar(env, fazenda);
      const modo = url.searchParams.get("modo") || "conferir";
      if (modo === "conferir") return json(gerbovConfere(estado, pedido));
      // "simular" faz tudo numa copia e NAO grava; "aplicar" guarda antes uma copia inteira do estado (90 dias) e so entao grava.
      if (modo === "simular" || modo === "aplicar") {
        const bruto = await env.SYNC.get("estado:" + fazenda);
        if (!bruto) return json({ erro: "sem dados" }, 404);
        const est = JSON.parse(bruto);
        if (!est.iatf) est.iatf = {};
        if (!Array.isArray(est.log)) est.log = [];
        if (!Array.isArray(est.saidas)) est.saidas = [];
        const agora = new Date().toISOString();
        const r = gerbovAplica(est, pedido, agora);
        if (!r.ok) return json(Object.assign({ modo, gravou: false }, r), 409);
        if (r.jaFeito || modo === "simular") return json(Object.assign({ modo, gravou: false }, r));
        const copia = "copia:" + fazenda + ":antes-acerto-gerbov:" + agora;
        await env.SYNC.put(copia, bruto, { expirationTtl: 90 * 24 * 3600 });
        if ((await env.SYNC.get(copia)) !== bruto) return json({ erro: "a cópia de segurança não conferiu; nada foi mudado" }, 500);
        await salvar(env, fazenda, est);
        return json(Object.assign({ modo, gravou: true, copia: { guardada: true, tamanho: bruto.length, dias: 90 } }, r));
      }
      return json({ erro: "modo inválido" }, 400);
    }

    // DAR SAÍDA pelo computador (botão da aba SAÍDA): chip digitado, só aceita chip ATIVO.
    if (request.method === "POST" && url.pathname === "/curral/saida-nova") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      let body;
      try { body = await request.json(); } catch { return json({ erro: "json inválido" }, 400); }
      const fazenda = fazendaDe(url, body);
      const estado = await carregar(env, fazenda);
      const r = registrarSaidaComputador(estado, body || {});
      if (!r.ok) return json(r, 400);
      await salvar(env, fazenda, estado);
      return json(r);
    }

    if (request.method === "POST" && url.pathname === "/curral/iatf-salvar") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      let body;
      try { body = await request.json(); } catch { return json({ erro: "json inválido" }, 400); }
      const fazenda = fazendaDe(url, body);
      const estado = await carregar(env, fazenda);
      const lote = String(body.lote || "").trim();
      if (!lote || !estado.iatf || !estado.iatf[lote]) return json({ erro: "lote não encontrado" }, 404);
      const c = body.campos || {};
      const l = estado.iatf[lote];
      if (c.implante != null) l.implante = String(c.implante);
      if (c.hormonio != null) l.hormonio = String(c.hormonio);
      if (c.inseminacao != null) l.inseminacao = String(c.inseminacao);
      if (c.ultrassom != null) l.ultrassom = String(c.ultrassom);
      estado.iatf[lote] = l;
      await salvar(env, fazenda, estado);
      return json({ ok: true });
    }

    if (request.method === "POST" && url.pathname === "/curral/iatf-apagar") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      let body;
      try { body = await request.json(); } catch { return json({ erro: "json inválido" }, 400); }
      const fazenda = fazendaDe(url, body);
      const estado = await carregar(env, fazenda);
      const lote = String(body.lote || "").trim();
      let removido = false;
      if (estado.iatf && estado.iatf[lote]) { delete estado.iatf[lote]; removido = true; }
      if (Array.isArray(estado.log)) estado.log = estado.log.filter((e) => !(String(e.tipo || "").startsWith("iatf_") && String(e.lote || "") === lote));
      await salvar(env, fazenda, estado);
      return json({ ok: true, removido });
    }

    if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
    if (!autorizado(request, env)) return json({ erro: "token inválido" }, 401);

    try {
      // Zerar o curral: apaga os LANÇAMENTOS da fazenda, mas MANTEM os cadastros (clientes/fornecedores)
      if (request.method === "POST" && url.pathname === "/curral/zerar") {
        const fazenda = fazendaDe(url, null);
        const estado = await carregar(env, fazenda);
        await salvar(env, fazenda, { iatf: {}, log: [], animais: {}, saidas: [], cadastros: (estado.cadastros || []), entradasLotes: (estado.entradasLotes || []), saidasLotes: (estado.saidasLotes || []), nascimentosLotes: (estado.nascimentosLotes || []), manejosLotes: (estado.manejosLotes || []) });
        return json({ ok: true });
      }
      if (request.method === "POST" && url.pathname === "/manejo") {
        let body;
        try { body = await request.json(); } catch { return json({ erro: "json inválido" }, 400); }
        const fazenda = fazendaDe(url, body);
        const estado = await carregar(env, fazenda);
        // Cada lote do aplicativo (v9.34) traz um numero proprio (envioId). O aplicativo guarda o lote no aparelho e
        // manda de novo quando nao recebe a resposta (internet fraca): se o mesmo lote chegar duas vezes, grava uma vez so.
        const envioId = typeof body.envioId === "string" ? body.envioId.trim().slice(0, 64) : "";
        if (envioId) {
          if (!Array.isArray(estado.envios)) estado.envios = [];
          if (estado.envios.includes(envioId)) {
            const jaLote = (Array.isArray(estado.saidasLotes) ? estado.saidasLotes : []).filter((l) => l && l.envioId === envioId)[0];
            return json(Object.assign({ ok: true, repetido: true, alertas: calcularAlertas(estado) }, jaLote ? { codigo: String(jaLote.codigo) } : {}));
          }
        }
        // SAIDA do aplicativo: o numero do lote e o do SERVIDOR (a mesma sequencia do DAR SAIDA do computador), nao o que o
        // aplicativo mandou (02, 03...), que repetia numeros antigos. O numero do aplicativo fica guardado em codigoApp.
        const saidaApp = body.tipo === "saida" ? prepararSaidaApp(estado, body) : null;
        aplicarManejo(estado, saidaApp ? Object.assign({}, body, { codigo: saidaApp.codigo }) : body);
        const somaPesoLog = (Array.isArray(body.animais) ? body.animais : []).reduce(function (s, a) {
          const p = parseFloat(String(a && a.peso).replace(",", "."));
          return s + (isNaN(p) ? 0 : p);
        }, 0);
        const registroLog = {
          tipo: body.tipo || "", lote: String(body.lote || ""), data: String(body.data || ""),
          codigo: String(body.codigo || ""), motivo: String(body.motivo || ""), responsavel: String(body.responsavel || ""),
          comprador: String(body.comprador || ""), raca: String(body.raca || ""),
          pesoTotal: somaPesoLog,
          n: Array.isArray(body.animais) ? body.animais.length : 0, ts: new Date().toISOString(),
        };
        // SAIDA com animal SEM CHIP (app v9.27: OK sem chip grava so o peso). Esse animal nao da baixa em
        // ninguem do cadastro (nao se sabe qual e); o peso de cada um fica guardado aqui, no registro do
        // lote, pra nao se perder. O "n" e o "pesoTotal" acima ja contam com eles.
        if (body.tipo === "saida") {
          const semChip = (Array.isArray(body.animais) ? body.animais : []).filter(function (a) {
            return String(a && a.chip != null ? a.chip : "").replace(/\D/g, "").length < 8;
          }).map(function (a) {
            const p = parseFloat(String(a && a.peso).replace(",", "."));
            return isNaN(p) ? 0 : p;
          });
          if (semChip.length) registroLog.semChip = semChip.slice(0, 2000);
        }
        // PESAGEM DE ROTINA e CONTAGENS: o registro do lote guarda a lista dos animais (chip e peso, se tiver), pro
        // relatorio em Excel do lote. A lista nao vai junto no /curral/dados (pra ficar leve): a tela pede quando precisa.
        if (body.tipo === "pesagem" || body.tipo === "contagem" || body.tipo === "contagemsimples") registroLog.animais = listaDoLote(body.animais);
        // Toda SAIDA do aplicativo vira LOTE na lista de SAIDA (o que a aba SAIDA mostra), contando tambem os SEM CHIP.
        if (saidaApp) {
          registroLog.codigo = saidaApp.codigo;
          if (saidaApp.codigoApp) registroLog.codigoApp = saidaApp.codigoApp;
          registroLog.loteSaida = saidaApp.codigo;
          gravarLoteSaidaApp(estado, saidaApp, body, registroLog.ts, envioId);
        }
        estado.log.push(registroLog);
        if (envioId) {
          estado.envios.push(envioId);
          if (estado.envios.length > 500) estado.envios = estado.envios.slice(-500);
        }
        if (estado.log.length > 1000) estado.log = estado.log.slice(-1000);
        await salvar(env, fazenda, estado);
        return json(Object.assign({ ok: true, alertas: calcularAlertas(estado) }, saidaApp ? { codigo: saidaApp.codigo } : {}));
      }

      if (request.method === "POST" && url.pathname === "/cadastro") {
        let body;
        try { body = await request.json(); } catch { return json({ erro: "json inválido" }, 400); }
        const fazenda = fazendaDe(url, body);
        const estado = await carregar(env, fazenda);
        if (!Array.isArray(estado.cadastros)) estado.cadastros = [];
        estado.cadastros.push({
          tipo: String(body.tipo || ""), nome: String(body.nome || ""),
          documento: String(body.documento || ""), telefone: String(body.telefone || ""),
          obs: String(body.obs || ""), responsavel: String(body.responsavel || ""),
          ts: new Date().toISOString(),
        });
        if (estado.cadastros.length > 2000) estado.cadastros = estado.cadastros.slice(-2000);
        await salvar(env, fazenda, estado);
        return json({ ok: true });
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

      if (request.method === "GET" && url.pathname === "/chips-saida") {
        const fazenda = fazendaDe(url, null);
        const estado = await carregar(env, fazenda);
        return json({ ok: true, chips: chipsComSaida(estado) });
      }

      // Historico de ultrassom de um chip: quantas vezes deu vazia nos ultimos N meses
      if (request.method === "GET" && url.pathname === "/ultra-chip") {
        const fazenda = fazendaDe(url, null);
        const estado = await carregar(env, fazenda);
        const meses = Number(url.searchParams.get("meses") || "9") || 9;
        const r = vaziasRecentes(estado, url.searchParams.get("chip") || "", meses);
        return json({ ok: true, vazias: r.n, datas: r.datas, meses });
      }

      return json({ erro: "rota não encontrada" }, 404);
    } catch (e) {
      return json({ erro: String(e && e.message || e) }, 500);
    }
  },
};
