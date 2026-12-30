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
#edChip::placeholder{font-size:12px;letter-spacing:0;font-weight:600}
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
var MENUS=[["entrada","ENTRADA"],["saida","SAÍDA"],["nascimento","NASCIMENTO"],["pesagem","PESAGEM DE ROTINA"],["contagem","CONTAGEM PARA INDEA"],["contagemsimples","CONTAGEM SIMPLES"],["manejo","MANEJO"],["estoque","TOTAL DE ANIMAIS"],["gmd","GMD"],["ganho","GANHO 6 MESES"]];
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
function tabelaFaixaSexo(arr){var c={"MACHO":{},"FÊMEA":{},"TOTAL":{}};["MACHO","FÊMEA","TOTAL"].forEach(function(s){FAIXAS.forEach(function(f){c[s][f]=0;});c[s].T=0;c[s].SN=0;});arr.forEach(function(a){var f=faixaIdade(a.nasc);var s=(a.sexo==="FÊMEA")?"FÊMEA":(a.sexo==="MACHO"?"MACHO":null);if(!s)return;if(FAIXAS.indexOf(f)<0){c[s].SN++;c[s].T++;c.TOTAL.SN++;c.TOTAL.T++;return;}c[s][f]++;c[s].T++;c.TOTAL[f]++;c.TOTAL.T++;});var sn=c.TOTAL.SN>0;var cols=["SEXO"].concat(FAIXAS_CURTO).concat(sn?["SEM DATA DE NASC."]:[]).concat(["TOTAL"]);var linhas=["MACHO","FÊMEA","TOTAL"].map(function(s){return [s].concat(FAIXAS.map(function(f){return c[s][f];})).concat(sn?[c[s].SN]:[]).concat([c[s].T]);});return tabela(cols,linhas);}
function filtroCodigo(arr){var q=(window.__buscaCodigo||"").trim();if(!q)return arr;return arr.filter(function(a){return String(a.codigo||"").indexOf(q)>=0;});}
function numCodigo(c){var n=parseInt(String(c||"").replace(/[^0-9]/g,""),10);return isNaN(n)?-1:n;}
function agruparCodigo(arr,campoData){var m={};arr.forEach(function(a){var c=a.codigo||"(sem código)";if(!m[c])m[c]={codigo:c,data:"",qtde:0,total:0,motivo:"",responsavel:"",comprador:"",raca:""};m[c].qtde++;var p=parseFloat(String(a.peso).replace(",","."));if(!isNaN(p)&&p>0)m[c].total+=p;var d=a[campoData]||"";if(d>m[c].data)m[c].data=d;if(!m[c].motivo&&a.motivo)m[c].motivo=a.motivo;if(!m[c].responsavel&&a.responsavel)m[c].responsavel=a.responsavel;if(!m[c].comprador&&a.comprador)m[c].comprador=a.comprador;if(!m[c].raca&&a.raca)m[c].raca=a.raca;});var g=Object.keys(m).map(function(k){return m[k];});g.sort(function(x,y){var dn=numCodigo(y.codigo)-numCodigo(x.codigo);if(dn!==0)return dn;return (y.data||"").localeCompare(x.data||"");});return g;}
function tabela(cols,linhas){if(!linhas.length)return '<p class="empty">Nada lançado pelo app ainda.</p>';var h="<table><tr>";for(var i=0;i<cols.length;i++)h+="<th>"+cols[i]+"</th>";h+="</tr>";for(var j=0;j<linhas.length;j++){h+="<tr>";for(var k=0;k<linhas[j].length;k++)h+="<td>"+linhas[j][k]+"</td>";h+="</tr>";}return h+"</table>";}
function logDe(tipo){return (D.log||[]).filter(function(e){return e.tipo===tipo;}).slice().reverse();}
function cards(arr){var h='<div class="cards">';for(var i=0;i<arr.length;i++)h+='<div class="card"><span>'+arr[i][0]+'</span><strong>'+arr[i][1]+'</strong></div>';return h+'</div>';}
function cardsMini(arr){var h='<div class="cards mini">';for(var i=0;i<arr.length;i++)h+='<div class="card"><span>'+arr[i][0]+'</span><strong>'+arr[i][1]+'</strong></div>';return h+'</div>';}
function campoFiltro(id,label,val){return '<label>'+label+'<input id="'+id+'" value="'+esc(val||"")+'" oninput="aplicarFiltros()" placeholder="filtrar" style="width:112px"></label>';}
function selSituacao(){var s=(window.__filtros&&window.__filtros.situacao)||"Ativos";var ops=["Ativos","Inativos","Todos"];var o="";for(var i=0;i<ops.length;i++)o+='<option'+(ops[i]===s?" selected":"")+'>'+ops[i]+'</option>';return '<label>Situação<select id="fSituacao" onchange="aplicarFiltros()" style="padding:6px">'+o+'</select></label>';}
function filtrosBar(comSituacao){var f=window.__filtros||{};var de=(f.de!=null?f.de:(localStorage.getItem("filtroDe")||""));var hoje=new Date().toISOString().slice(0,10);var ate=(f.ate!=null&&f.ate!==""?f.ate:hoje);return '<div class="filtros">'+campoFiltro("fCodigo","Código",f.codigo)+campoFiltro("fMotivo","Motivo",f.motivo)+campoFiltro("fComprador","Comprador",f.comprador)+campoFiltro("fRaca","Raça",f.raca)+campoFiltro("fResp","Responsável",f.responsavel)+'<label>De<input type="date" id="fDe" value="'+esc(de)+'" oninput="aplicarFiltros()"></label><label>Até<input type="date" id="fAte" value="'+esc(ate)+'" oninput="aplicarFiltros()"></label>'+(comSituacao?selSituacao():"")+'</div>';}
function aplicarFiltros(){var tbs=document.querySelectorAll("#conteudo > table");var tb=tbs.length?tbs[tbs.length-1]:document.querySelector("#conteudo table");if(!tb)return;var rows=tb.querySelectorAll("tr");if(!rows.length)return;var ths=rows[0].querySelectorAll("th");var idx={};for(var k=0;k<ths.length;k++)idx[(ths[k].textContent||"").trim().toUpperCase()]=k;if(idx["COMPRADOR"]==null&&idx["CLIENTE"]!=null)idx["COMPRADOR"]=idx["CLIENTE"];function gv(id){var e=document.getElementById(id);return e?(e.value||"").trim().toUpperCase():"";}var fc=gv("fCodigo"),fm=gv("fMotivo"),fco=gv("fComprador"),fr=gv("fRaca"),fre=gv("fResp");var de=document.getElementById("fDe"),ate=document.getElementById("fAte");de=de?de.value:"";ate=ate?ate.value:"";if(document.getElementById("fDe"))localStorage.setItem("filtroDe",de);var fsit=(document.getElementById("fSituacao")||{}).value||"";window.__filtros={codigo:fc,motivo:fm,comprador:fco,raca:fr,responsavel:fre,de:de,ate:ate,situacao:fsit};function cel(row,nome){var i=idx[nome];return i==null?"":((row.children[i]&&row.children[i].textContent)||"").toUpperCase();}function dataRow(row){var i=idx["DATA"];if(i==null)return null;var t=((row.children[i]&&row.children[i].textContent)||"").trim();var p=t.split("/");return (p.length===3&&p[2].length===4)?(p[2]+"-"+p[1]+"-"+p[0]):null;}var nBase=0,nVis=0,qtdeBase=0,ativoBase=0,inativoBase=0;var qi=idx["QTDE"],si=idx["SITUAÇÃO"];for(var r=1;r<rows.length;r++){var row=rows[r];var base=true;if(fc&&cel(row,"CÓDIGO").indexOf(fc)<0)base=false;if(base&&fm&&cel(row,"MOTIVO").indexOf(fm)<0)base=false;if(base&&fco&&cel(row,"COMPRADOR").indexOf(fco)<0)base=false;if(base&&fr&&cel(row,"RAÇA").indexOf(fr)<0)base=false;if(base&&fre&&cel(row,"RESPONSÁVEL").indexOf(fre)<0)base=false;if(base&&(de||ate)){var d=dataRow(row);if(d){if(de&&d<de)base=false;if(ate&&d>ate)base=false;}}var sv=si!=null?cel(row,"SITUAÇÃO").trim():"";if(base){nBase++;if(qi!=null){var v=parseInt((row.children[qi]&&row.children[qi].textContent)||"0",10);if(!isNaN(v))qtdeBase+=v;}if(sv==="ATIVO")ativoBase++;else if(sv==="INATIVO")inativoBase++;}var vis=base;if(vis&&fsit&&fsit!=="Todos"&&si!=null){if(fsit==="Ativos"&&sv!=="ATIVO")vis=false;if(fsit==="Inativos"&&sv!=="INATIVO")vis=false;}if(vis)nVis++;row.style.display=vis?"":"none";}var cds=document.querySelectorAll("#conteudo .cards .card");for(var c=0;c<cds.length;c++){var lab=((cds[c].querySelector("span")||{}).textContent||"").trim().toUpperCase();var st=cds[c].querySelector("strong");if(!st)continue;if(lab.indexOf("ANIMAIS ATIVOS")>=0)st.textContent=(qi!=null?qtdeBase:nBase);else if(lab==="ATIVOS")st.textContent=(si!=null?ativoBase:nBase);else if(lab.indexOf("INATIVOS")>=0)st.textContent=(si!=null?inativoBase:0);else if(lab==="TOTAL")st.textContent=(si!=null?nVis:nBase);else if(lab==="LOTES"||lab==="LANÇAMENTOS"||lab==="SAÍDAS"||lab==="PESADOS")st.textContent=nBase;}}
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
function editarLote(fonte,key){var r=acharLote(fonte,key);if(!r){alert("Lote não encontrado.");return;}window.__loteEdit={fonte:fonte,key:key,rec:r,animais:null,comprador:r.comprador||"",motivo:r.motivo||""};var fe0=document.getElementById("edFeito");if(fe0)fe0.style.display="none";if(fonte==="pesagem"||fonte==="contagem"||fonte==="contagemsimples"||fonte==="manejo"){render();window.scrollTo(0,0);return;}var qs=location.search||"?fazenda=VS";fetch("/curral/lote-animais"+qs+"&fonte="+encodeURIComponent(fonte)+"&codigo="+encodeURIComponent(key)).then(function(x){return x.json();}).then(function(j){window.__loteEdit.animais=(j&&j.animais)||[];window.__loteEdit.semChip=(j&&j.semChip)||[];if(!j||!j.ok)window.__loteEdit.falhaLista=true;window.__loteEdit.historico=(j&&Array.isArray(j.historico))?j.historico:[];window.__loteEdit.orig={};window.__loteEdit.animais.forEach(function(a){if(a&&a.chip)window.__loteEdit.orig[a.chip]=a.peso;});if(j&&j.comprador!=null)window.__loteEdit.comprador=j.comprador;if(j&&j.motivo!=null)window.__loteEdit.motivo=j.motivo;render();window.scrollTo(0,0);}).catch(function(){window.__loteEdit.animais=[];window.__loteEdit.falhaLista=true;render();window.scrollTo(0,0);});}
function cancelarLote(){window.__loteEdit=null;render();}
function sincPesos(){var e=window.__loteEdit;if(!e)return;if(e.animais)for(var i=0;i<e.animais.length;i++){var el=document.getElementById("pz_"+i);if(el){var v=(el.value||"").trim();e.animais[i].peso=(v===""?null:(parseFloat(v.replace(",","."))||0));}}var cp=document.getElementById("edComprador");if(cp)e.comprador=cp.value;var m=document.getElementById("edMotivo");if(m)e.motivo=m.value;}
function excluirChip(i){var e=window.__loteEdit;if(!e||!e.animais)return;sincPesos();e.animais.splice(i,1);render();}
function excluirLote(fonte,key){var r=acharLote(fonte,key);var nome=r?(" (código "+(r.codigo||"")+", "+dt(r.data)+")"):"";if(!confirm("EXCLUIR este lote"+nome+"? NÃO tem como desfazer."))return;fetch("/curral/lote-apagar"+location.search,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({fonte:fonte,key:key})}).then(function(r){return r.json();}).then(function(j){if(j&&j.ok){if(window.__loteEdit&&window.__loteEdit.key===key)window.__loteEdit=null;carregar();}else alert("Falha ao excluir.");}).catch(function(){alert("Falha ao excluir.");});}
function formEditLote(){var e=window.__loteEdit;if(!e)return "";var r=e.rec;var isLog=(e.fonte==="pesagem"||e.fonte==="contagem"||e.fonte==="contagemsimples");var semChips=(isLog||e.fonte==="manejo");var h='<div style="background:#fff;border:2px solid var(--green);border-radius:10px;padding:12px;margin:8px 0;display:grid;gap:8px;max-width:640px"><strong>EDITAR LOTE — CÓDIGO '+esc(r.codigo||"")+'</strong>';h+='<label style="display:grid;font-size:12px;gap:2px">Data (dd/mm/aaaa)<input id="edData" value="'+esc(e.dataTxt!=null?e.dataTxt:dt(r.data))+'" oninput="edCampo()" style="padding:8px"></label>';if(!semChips&&e.fonte!=="nascimento")h+='<label style="display:grid;font-size:12px;gap:2px">Motivo<input id="edMotivo" value="'+esc(e.motivo||"")+'" oninput="edCampo()" style="padding:8px"></label>';if(e.fonte==="entrada"||e.fonte==="saida")h+='<label style="display:grid;font-size:12px;gap:2px">'+(e.fonte==="saida"?"Comprador (cliente)":"Fornecedor")+'<input id="edComprador" value="'+esc(e.comprador||"")+'" oninput="edCampo()" style="padding:8px"></label>';if(semChips){h+='<label style="display:grid;font-size:12px;gap:2px">Quantidade<input id="edQtd" type="number" value="'+esc(isLog?(r.n||0):(r.qtd||0))+'" style="padding:8px"></label>';}else{var an=e.animais;if(an==null){h+='<div class="empty">Carregando chips…</div>';}else{h+=edChipsBloco(e,an);if(e.semChip&&e.semChip.length){var _ps=0;for(var _q=0;_q<e.semChip.length;_q++){var _pv=Number(e.semChip[_q]);if(!isNaN(_pv))_ps+=_pv;}h+='<div style="font-size:13px;font-weight:700;color:var(--green);border:1px solid var(--line);border-radius:8px;padding:8px">ANIMAIS SEM CHIP: '+e.semChip.length+' — PESO '+slKg(_ps)+' (CONTINUAM NO LOTE)</div>';}}}if(e.fonte==="saida"&&e.animais)h+=edHistorico(e);h+='<div><button onclick="salvarLote()" style="padding:9px 14px;background:var(--green);color:#fff;border:0;border-radius:8px;font-weight:700;cursor:pointer">Salvar</button> <button onclick="cancelarLote()" style="padding:9px 14px;cursor:pointer">Cancelar</button> <span id="edMsg"></span></div></div>';return h;}
function salvarLote(){var e=window.__loteEdit;if(!e||e.salvando)return;if(e.falhaLista){var m0=document.getElementById("edMsg");if(m0)m0.textContent="NÃO CARREGOU OS CHIPS DESTE LOTE. CLIQUE EM CANCELAR E EM EDITAR DE NOVO.";return;}if(e.fonte==="saida"&&e.animais){edCampo();if(sdDig(e.addChip||"")){sincPesos();edAviso("erro",["VOCÊ DIGITOU UM CHIP E NÃO CLICOU EM ADICIONAR","CLIQUE EM ADICIONAR OU APAGUE O NÚMERO ANTES DE SALVAR"],"edChip");return;}}var dataBR=(document.getElementById("edData").value||"").trim();var pp=dataBR.split("/");var dataYmd=(pp.length===3)?(pp[2]+"-"+("0"+pp[1]).slice(-2)+"-"+("0"+pp[0]).slice(-2)):dataBR;var campos={data:dataYmd};var m=document.getElementById("edMotivo");if(m)campos.motivo=m.value;var cp=document.getElementById("edComprador");if(cp)campos.comprador=cp.value;if(e.fonte==="pesagem"||e.fonte==="contagem"||e.fonte==="contagemsimples"||e.fonte==="manejo"){campos.qtd=parseInt(document.getElementById("edQtd").value||"0",10);}else{sincPesos();campos.animais=e.animais||[];}var msg=document.getElementById("edMsg");if(msg)msg.textContent="Salvando...";e.salvando=true;fetch("/curral/lote-salvar"+location.search,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({fonte:e.fonte,key:e.key,campos:campos,usuario:edQuem()})}).then(function(r){return r.json();}).then(function(j){e.salvando=false;if(j&&j.ok){if(window.__loteEdit===e)window.__loteEdit=null;if(j.adicionados)edFeito("LOTE "+((e.rec&&e.rec.codigo)||"")+" SALVO ✓ — "+sdPl(j.adicionados,"CHIP ADICIONADO","CHIPS ADICIONADOS"));carregar();}else if(j&&j.erro&&e.fonte==="saida"&&e.animais&&window.__loteEdit===e){edAviso("erro",[String(j.erro).toUpperCase()].concat(Array.isArray(j.detalhes)?j.detalhes.slice(0,12):[]).concat(["NADA FOI GRAVADO"]),null);var m2=document.getElementById("edMsg");if(m2)m2.textContent="NÃO SALVOU.";}else{var m3=document.getElementById("edMsg");if(m3)m3.textContent="Falha ao salvar.";}}).catch(function(){e.salvando=false;var m4=document.getElementById("edMsg");if(m4)m4.textContent="Falha ao salvar.";});}
/* ===== EDITAR LOTE DE SAÍDA: ADICIONAR CHIP NUM LOTE QUE JÁ EXISTE (pedido de 30/12/2026) =====
   Na tela EDITAR LOTE da aba SAÍDA ficam os campos NÚMERO DO CHIP e PESO KG e o botão ADICIONAR, iguais aos do DAR SAÍDA (digitar o chip e
   teclar Enter). O chip adicionado aparece em cima da lista, marcado NOVO, e só é gravado quando clicar em SALVAR (o CANCELAR não muda nada).
   No SALVAR o servidor confere de novo e o animal sai com a data, o motivo e o cliente do lote, igual aos outros chips dele. Não entra chip
   que não existe no Curral, que já deu saída ou que já está em outra saída. O lote guarda quem adicionou e quando (HISTÓRICO DO LOTE).
   O que se digita na tela (data, pesos, chip) fica guardado enquanto a tela se atualiza sozinha. */
function edQuemPadrao(){return window.__edQuemNome!=null?window.__edQuemNome:sdRespGuardado();}
function edQuem(){var e=window.__loteEdit;return SD_USUARIO||String((e&&e.addQuem!=null?e.addQuem:edQuemPadrao())||"").trim().toUpperCase().slice(0,60);}
function edCampo(){var e=window.__loteEdit;if(!e)return;var d=document.getElementById("edData"),c=document.getElementById("edChip"),p=document.getElementById("edPeso"),q=document.getElementById("edQuem");if(d)e.dataTxt=d.value;if(c)e.addChip=c.value;if(p)e.addPeso=p.value;if(q){e.addQuem=q.value;window.__edQuemNome=q.value;}var cp=document.getElementById("edComprador");if(cp)e.comprador=cp.value;var mo=document.getElementById("edMotivo");if(mo)e.motivo=mo.value;}
function edTecla(ev){if(ev&&ev.key==="Enter"){ev.preventDefault();edAdicionar();}}
function edPesoLinha(i,v){var e=window.__loteEdit;if(!e||!e.animais||!e.animais[i])return;v=String(v==null?"":v).trim();e.animais[i].peso=(v===""?null:(parseFloat(v.replace(",","."))||0));}
function edAviso(tipo,linhas,foco){var e=window.__loteEdit;if(!e)return;e.addMsg={tipo:tipo,linhas:linhas};var fe=document.getElementById("edFeito");if(fe)fe.style.display="none";render();var el=foco?document.getElementById(foco):null;if(el){el.focus();if(tipo==="erro"&&el.select)el.select();}}
function edFeito(t){var m=document.getElementById("edFeito");if(!m){m=document.createElement("div");m.id="edFeito";m.setAttribute("style","position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:9998;background:#2E7D32;color:#fff;border:2px solid #1B5E20;border-radius:10px;padding:10px 16px;font-weight:700;max-width:92%");document.body.appendChild(m);}m.textContent=t;m.style.display="block";clearTimeout(window.__edT);window.__edT=setTimeout(function(){m.style.display="none";},7000);}
function edQuando(ts){var d=new Date(ts);if(isNaN(d.getTime()))return "";try{return d.toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}).replace(",","");}catch(e){return String(ts).slice(0,16).replace("T"," ");}}
function edTestar(e,chip){if(e.animais.some(function(a){return a.chip===chip;}))return ["CHIP JÁ ESTÁ NESTE LOTE",chip];var r=Object.prototype.hasOwnProperty.call(D.animais||{},chip)?D.animais[chip]:null;if(!r)return ["CHIP NÃO EXISTE NO CURRAL","NÃO DÁ PARA ADICIONAR",chip];if(r.saida){if(String(r.saidaLote==null?"":r.saidaLote)===String((e.rec&&e.rec.codigo)==null?"":e.rec.codigo)&&String(r.saidaLote||"")!=="")return "VOLTA";return ["ESTE CHIP JÁ DEU SAÍDA","EM "+dt(r.saida)+(r.saidaLote?(" — LOTE "+r.saidaLote):""),"NÃO DÁ PARA ADICIONAR",chip];}return null;}
function edAdicionar(){var e=window.__loteEdit;if(!e||e.fonte!=="saida"||!e.animais||e.salvando)return;sincPesos();edCampo();if(e.falhaLista){edAviso("erro",["NÃO CARREGOU OS CHIPS DESTE LOTE","CLIQUE EM CANCELAR E EM EDITAR DE NOVO"],null);return;}var chip=sdDig(e.addChip||"");if(!chip){edAviso("erro",["DIGITE O NÚMERO DO CHIP"],"edChip");return;}var p=sdNum(e.addPeso||"");if(!sdPesoOk(p)){edAviso("erro",["PESO INVÁLIDO","CORRIJA OU DEIXE EM BRANCO"],"edPeso");return;}var tem=e.animais.some(function(a){return a.chip===chip;});if(!tem&&e.orig&&Object.prototype.hasOwnProperty.call(e.orig,chip)){e.animais.push({chip:chip,peso:(p===null?e.orig[chip]:p)});e.addChip="";e.addPeso="";edAviso("ok",["ESTE CHIP JÁ ERA DO LOTE: VOLTOU PARA A LISTA",chip],"edChip");return;}var err=edTestar(e,chip);if(err&&err!=="VOLTA"){edAviso("erro",err,"edChip");return;}if(!edQuem()){edAviso("erro",["ESCREVA QUEM ESTÁ ADICIONANDO"],"edQuem");return;}e.animais.push({chip:chip,peso:p,novo:true});e.addChip="";e.addPeso="";var d=sdDetalhe(chip);edAviso("ok",[(err==="VOLTA"?"ESTE ANIMAL JÁ ESTÁ COM SAÍDA NESTE LOTE: VOLTA PARA A LISTA ✓":"CHIP ADICIONADO ✓")+" — SÓ GRAVA QUANDO CLICAR EM SALVAR",chip+(d?(" — "+d):"")],"edChip");}
function edHistorico(e){var hs=(e&&Array.isArray(e.historico))?e.historico:[];if(!hs.length)return "";var h='<div id="edHist" style="font-size:12px;color:var(--muted);border-top:1px solid var(--line);padding-top:6px"><b>HISTÓRICO DO LOTE</b>';for(var i=hs.length-1;i>=0&&i>=hs.length-30;i--){var x=hs[i]||{};h+='<div>'+esc(edQuando(x.ts))+' — '+esc(x.quem||"")+' '+esc(x.acao||"")+' '+esc(x.chip||"")+((x.peso!=null&&x.peso!=="")?(' ('+esc(relKg(Number(x.peso)))+' KG)'):'')+'</div>';}return h+'</div>';}
function edChipsBloco(e,an){var h="";if(e.fonte==="saida"){var lb="display:grid;font-size:12px;gap:2px;font-weight:600;color:var(--muted)";var inp="padding:8px;border:1px solid var(--line);border-radius:6px;font-size:15px;text-transform:uppercase;background:#fff;color:#192e27;min-width:0;height:44px";h+='<div id="edAdd" style="border:1px solid var(--green);border-radius:8px;padding:8px;display:grid;gap:8px;background:#f8fbf6"><div style="font-size:12px;font-weight:700;color:var(--green)">ADICIONAR CHIP NESTE LOTE (SÓ GRAVA QUANDO CLICAR EM SALVAR)</div><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:end">';h+='<label style="'+lb+';flex:2 1 250px">NÚMERO DO CHIP<input id="edChip" inputmode="numeric" autocomplete="off" placeholder="DIGITE O CHIP E TECLE ENTER" value="'+esc(e.addChip||"")+'" oninput="edCampo()" onkeydown="edTecla(event)" style="'+inp+';font-size:18px;font-weight:700;letter-spacing:1px"></label>';h+='<label style="'+lb+';flex:0 1 130px">PESO KG (OPCIONAL)<input id="edPeso" inputmode="decimal" autocomplete="off" value="'+esc(e.addPeso||"")+'" oninput="edCampo()" onkeydown="edTecla(event)" style="'+inp+';font-size:18px"></label>';if(!SD_USUARIO)h+='<label style="'+lb+';flex:1 1 160px">QUEM ESTÁ ADICIONANDO<input id="edQuem" maxlength="60" autocomplete="off" value="'+esc(e.addQuem!=null?e.addQuem:edQuemPadrao())+'" oninput="edCampo()" onkeydown="edTecla(event)" style="'+inp+'"></label>';h+='<button onclick="edAdicionar()" style="padding:10px 16px;background:var(--green);color:#fff;border:0;border-radius:8px;font-weight:700;font-size:15px;cursor:pointer">ADICIONAR</button></div>';if(e.addMsg&&e.addMsg.linhas&&e.addMsg.linhas.length){var er=(e.addMsg.tipo==="erro");var mh="";for(var m=0;m<e.addMsg.linhas.length;m++)mh+=(m?"<br>":"")+((m===0&&er)?"⚠ ":"")+esc(e.addMsg.linhas[m]);h+='<div id="edAddMsg" style="border-radius:10px;padding:10px 12px;font-weight:700;text-align:center;'+(er?'background:#fbeeec;color:var(--red);font-size:17px;border:2px solid var(--red)':'background:#eef6ee;color:var(--green);font-size:15px;border:2px solid var(--green)')+'">'+mh+'</div>';}h+='</div>';}var novos=0;for(var k=0;k<an.length;k++)if(an[k].novo)novos++;h+='<div style="font-size:12px;color:var(--muted)">CHIPS DO LOTE ('+an.length+')'+(novos?(' — <b id="edNovos" style="color:var(--green)">'+novos+(novos===1?' NOVO':' NOVOS')+', SÓ GRAVA NO SALVAR</b>'):'')+' — edite o peso ou exclua um por um</div><div style="max-height:340px;overflow:auto;border:1px solid var(--line);border-radius:8px"><table style="margin:0"><tr><th>#</th><th>Chip</th><th>Peso (kg)</th><th>Ação</th></tr>';function linha(i){var a=an[i];var _pz=a.peso;if(!a.novo&&(_pz==null||_pz==="")){var _am=(D.animais||{})[a.chip];if(_am&&_am.peso!=null&&_am.peso!=="")_pz=_am.peso;}var det=a.novo?sdDetalhe(a.chip):"";return '<tr'+(a.novo?' data-novo="1" style="background:#eef6ee"':'')+'><td>'+(a.novo?'<b style="color:var(--green)">NOVO</b>':(i+1))+'</td><td>'+esc(a.chip)+(det?('<div style="font-size:11px;color:var(--muted)">'+esc(det)+'</div>'):'')+'</td><td><input id="pz_'+i+'" type="number" step="0.001" value="'+esc(_pz==null?"":_pz)+'" oninput="edPesoLinha('+i+',this.value)" style="width:96px;padding:4px"></td><td><button data-chip-del="'+i+'" style="background:var(--red);color:#fff;border:0;border-radius:6px;padding:3px 8px;cursor:pointer">'+(a.novo?'Tirar':'Excluir')+'</button></td></tr>';}for(var i=an.length-1;i>=0;i--)if(an[i].novo)h+=linha(i);for(var j=0;j<an.length;j++)if(!an[j].novo)h+=linha(j);return h+'</table></div>';}
/* ===== NASCIMENTOS COM FOTO PARA CONFERIR (pedido de 30/12/2026) =====
   O aplicativo do vaqueiro manda o nascimento com a FOTO do chip (o número escrito no brinco). Aqui, na aba NASCIMENTO, a pessoa confere
   um por um: vê a foto e os dados (data, lote, raça, peso, sexo, quem lançou), digita o número do chip (15 números; no brinco aparecem só
   os 8 últimos) e clica em DAR ENTRADA COMO NASCIMENTO, ou marca COM PROBLEMA com a observação. Não entra chip que já existe no Curral.
   Depois de lançado, sai da lista de conferir e fica em JÁ LANÇADOS, com a foto guardada. O que se digita fica guardado enquanto a tela
   se atualiza sozinha. Aqui não se usa janela de confirmação do navegador (dentro do sistema ela não abre): a confirmação é na tela. */
var NF={id:"",chip:"",mae:"",quem:null,msg:null,prob:false,probObs:"",conf:false,enviando:false};
function nfItens(){return (D.nascFoto&&Array.isArray(D.nascFoto.conferir))?D.nascFoto.conferir:[];}
function nfLancados(){return (D.nascFoto&&Array.isArray(D.nascFoto.lancados))?D.nascFoto.lancados:[];}
function nfLimpa(){NF.chip="";NF.mae="";NF.msg=null;NF.prob=false;NF.probObs="";NF.conf=false;}
function nfAtual(){var l=nfItens();if(!l.length)return null;for(var i=0;i<l.length;i++)if(l[i].id===NF.id)return {i:i,it:l[i]};NF.id=l[0].id;nfLimpa();return {i:0,it:l[0]};}
function nfQs(){return location.search||"?fazenda=VS";}
function nfFoto(id,qual){return "/curral/nasc-foto-imagem"+nfQs()+"&id="+encodeURIComponent(id)+"&qual="+qual;}
function nfQuem(){return SD_USUARIO||String((NF.quem!=null?NF.quem:edQuemPadrao())||"").trim().toUpperCase().slice(0,60);}
function nfTem(chip){return Object.prototype.hasOwnProperty.call(D.animais||{},chip);}
function nfPrefixo(){var la=nfLancados();if(la.length&&la[0].chip&&String(la[0].chip).length===15)return String(la[0].chip).slice(0,7);var ks=Object.keys(D.animais||{});if(window.__nfPf&&window.__nfPf.n===ks.length)return window.__nfPf.p;var c={},best="",bn=0;for(var i=0;i<ks.length;i++){var k=ks[i];if(k.length!==15)continue;var p=k.slice(0,7);c[p]=(c[p]||0)+1;if(c[p]>bn){bn=c[p];best=p;}}window.__nfPf={n:ks.length,p:best};return best;}
function nfSugTxt(){var d=sdDig(NF.chip||"");if(!d.length)return "";var p=nfPrefixo();if(d.length===8&&p)return '<button id="nfCompleta" onclick="nfCompletar()" style="padding:8px 12px;border:2px solid var(--green);border-radius:8px;background:#eef6ee;color:var(--green);font-weight:700;cursor:pointer">COMPLETAR: '+esc(p)+' + '+esc(d)+'</button>';if(d.length!==15)return '<span style="color:var(--muted);font-weight:700">'+d.length+' DE 15 NÚMEROS</span>';if(nfTem(d))return '<span style="color:var(--red);font-weight:700">⚠ ESTE CHIP JÁ EXISTE NO CURRAL</span>';return '<span style="color:var(--green);font-weight:700">15 NÚMEROS ✓ — CHIP NOVO</span>';}
function nfCampo(){var c=document.getElementById("nfChip"),m=document.getElementById("nfMae"),q=document.getElementById("nfQuem"),o=document.getElementById("nfObs");if(c)NF.chip=c.value;if(m)NF.mae=m.value;if(q){NF.quem=q.value;window.__edQuemNome=q.value;}if(o)NF.probObs=o.value;var s=document.getElementById("nfSug");if(s)s.innerHTML=nfSugTxt();}
function nfDigitou(){if(NF.conf){var ae=document.activeElement,qual=(ae&&ae.id)||"nfChip",pos=null;try{pos=ae.selectionStart;}catch(e){}NF.conf=false;nfCampo();render();var c=document.getElementById(qual);if(c){c.focus();try{if(pos==null)pos=c.value.length;c.setSelectionRange(pos,pos);}catch(e){}}return;}nfCampo();}
function nfCompletar(){nfCampo();var d=sdDig(NF.chip||""),p=nfPrefixo();if(d.length!==8||!p)return;NF.chip=p+d;NF.msg=null;render();var c=document.getElementById("nfChip");if(c)c.focus();}
function nfAviso(tipo,linhas,foco){NF.msg={tipo:tipo,linhas:linhas};var fe=document.getElementById("edFeito");if(fe)fe.style.display="none";render();var el=foco?document.getElementById(foco):null;if(el){el.focus();if(tipo==="erro"&&el.select)el.select();}}
function nfIr(d){var l=nfItens(),a=nfAtual();if(!a||NF.enviando)return;var i=a.i+d;if(i<0)i=l.length-1;if(i>=l.length)i=0;NF.id=l[i].id;nfLimpa();render();}
function nfTecla(ev){if(ev&&ev.key==="Enter"){ev.preventDefault();nfPedir();}}
function nfPedir(){var a=nfAtual();if(!a||NF.enviando)return;nfCampo();var chip=sdDig(NF.chip||"");if(chip.length!==15){nfAviso("erro",["O CHIP TEM QUE TER 15 NÚMEROS",chip.length?("VOCÊ DIGITOU "+chip.length):"DIGITE O NÚMERO QUE APARECE NA FOTO"],"nfChip");return;}if(nfTem(chip)){var r=D.animais[chip]||{};nfAviso("erro",["ESTE CHIP JÁ EXISTE NO CURRAL",r.saida?("JÁ DEU SAÍDA EM "+dt(r.saida)):"O ANIMAL ESTÁ ATIVO","O MESMO CHIP NÃO ENTRA DUAS VEZES"],"nfChip");return;}var mae=sdDig(NF.mae||"");if(mae){if(mae===chip){nfAviso("erro",["A MÃE E O BEZERRO NÃO PODEM TER O MESMO CHIP"],"nfMae");return;}if(!nfTem(mae)){nfAviso("erro",["O CHIP DA MÃE NÃO EXISTE NO CURRAL","CONFIRA O NÚMERO OU DEIXE EM BRANCO"],"nfMae");return;}}if(!nfQuem()){nfAviso("erro",["ESCREVA QUEM ESTÁ CONFERINDO"],"nfQuem");return;}NF.conf=true;NF.prob=false;NF.msg=null;render();}
function nfNao(){NF.conf=false;NF.prob=false;NF.msg=null;render();}
function nfManda(caminho,corpo,feito){var a=nfAtual();if(!a||NF.enviando)return;NF.enviando=true;NF.msg={tipo:"ok",linhas:["GRAVANDO…"]};render();fetch(caminho+nfQs(),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(corpo)}).then(function(r){return r.json();}).then(function(j){NF.enviando=false;if(j&&j.ok){var l=nfItens(),prox="";for(var i=0;i<l.length;i++)if(l[i].id===corpo.id){prox=(l[i+1]||l[0]||{}).id||"";break;}NF.id=(prox===corpo.id)?"":prox;nfLimpa();edFeito(feito(j));carregarAgora();}else{NF.conf=false;nfAviso("erro",[String((j&&j.erro)||"NÃO DEU PARA GRAVAR").toUpperCase()].concat((j&&Array.isArray(j.detalhes))?j.detalhes.slice(0,6):[]).concat(["NADA FOI GRAVADO"]),null);}}).catch(function(){NF.enviando=false;NF.conf=false;nfAviso("erro",["NÃO DEU PARA GRAVAR","CONFIRA A INTERNET E TENTE DE NOVO"],null);});}
function nfLancar(){var a=nfAtual();if(!a)return;var chip=sdDig(NF.chip||"");nfManda("/curral/nasc-foto-lancar",{id:a.it.id,chip:chip,chipMae:sdDig(NF.mae||""),usuario:nfQuem()},function(){return "NASCIMENTO LANÇADO ✓ — CHIP "+chip;});}
function nfProblema(){NF.prob=true;NF.conf=false;NF.msg=null;render();var o=document.getElementById("nfObs");if(o)o.focus();}
function nfProblemaGravar(){var a=nfAtual();if(!a)return;nfCampo();var obs=String(NF.probObs||"").trim();if(obs.length<3){nfAviso("erro",["ESCREVA O PROBLEMA NA OBSERVAÇÃO"],"nfObs");return;}if(!nfQuem()){nfAviso("erro",["ESCREVA QUEM ESTÁ CONFERINDO"],"nfQuem");return;}nfManda("/curral/nasc-foto-problema",{id:a.it.id,obs:obs,usuario:nfQuem()},function(){return "MARCADO COM PROBLEMA ✓";});}
function carregarAgora(){fetch("/curral/dados"+location.search).then(function(r){return r.json();}).then(function(j){if(j&&j.ok){D=j;render();}}).catch(function(){});}
function nfLinha(r,v){return '<tr><td style="color:var(--muted);font-size:12px;white-space:nowrap;padding:5px 8px">'+r+'</td><td style="font-weight:700;padding:5px 8px">'+v+'</td></tr>';}
function nfImagem(it,qual,rotulo){var tem=(qual==="mae")?it.temFotoMae:it.temFoto;var h='<div style="font-size:12px;font-weight:700;color:var(--muted);margin-bottom:4px">'+rotulo+'</div>';if(!tem)return h+'<div style="border:2px dashed var(--red);border-radius:8px;padding:28px 10px;text-align:center;color:var(--red);font-weight:700">SEM FOTO</div>';var u=nfFoto(it.id,qual);return h+'<a href="'+esc(u)+'" target="_blank" rel="noopener" title="ABRIR A FOTO GRANDE"><img data-nf-foto="'+qual+'" src="'+esc(u)+'" alt="FOTO DO CHIP" style="display:block;max-width:100%;max-height:'+(qual==="mae"?"220":"440")+'px;border-radius:8px;border:1px solid var(--line);background:#f1f1f1"></a><div style="font-size:11px;color:var(--muted);margin-top:2px">CLIQUE NA FOTO PARA ABRIR GRANDE</div>';}
function nfBloco(){
 var l=nfItens(),a=nfAtual(),la=nfLancados();
 var h='<div id="nfBox" style="background:#fff;border:2px solid var(--green);border-radius:10px;padding:12px;margin:8px 0 14px;display:grid;grid-template-columns:minmax(0,1fr);gap:10px;max-width:980px">';
 if(!a){h+='<strong>NASCIMENTOS COM FOTO PARA CONFERIR</strong><div id="nfVazio" style="color:var(--muted);font-size:13px">NENHUM NASCIMENTO COM FOTO PARA CONFERIR AGORA. O QUE O APLICATIVO MANDAR APARECE AQUI.</div>';}
 else{var it=a.it;
  h+='<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between"><strong id="nfTitulo">NASCIMENTOS COM FOTO PARA CONFERIR — '+(a.i+1)+' DE '+l.length+'</strong>'+(l.length>1?'<span style="white-space:nowrap"><button onclick="nfIr(-1)" style="padding:7px 12px;border:1px solid var(--line);border-radius:8px;background:#fff;cursor:pointer;font-weight:700">◀ ANTERIOR</button> <button onclick="nfIr(1)" style="padding:7px 12px;border:1px solid var(--line);border-radius:8px;background:#fff;cursor:pointer;font-weight:700">PRÓXIMO ▶</button></span>':'')+'</div>';
  if(it.status==="problema")h+='<div id="nfProbFaixa" style="background:#fbeeec;color:var(--red);border:2px solid var(--red);border-radius:8px;padding:8px 10px;font-weight:700">⚠ COM PROBLEMA: '+esc(it.problemaObs||"")+'<div style="font-size:12px;font-weight:600">MARCADO POR '+esc(it.problemaPor||"")+' EM '+esc(edQuando(it.problemaEm))+'. SE JÁ RESOLVEU, DÁ PARA DIGITAR O CHIP E DAR ENTRADA.</div></div>';
  h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:12px;align-items:start"><div style="min-width:0">'+nfImagem(it,"chip","FOTO DO CHIP DO BEZERRO")+'</div><div style="min-width:0">';
  h+='<table id="nfDados" style="margin:0;font-size:14px">'+nfLinha("DATA",dt(it.data))+nfLinha("LOTE",esc(it.codigo||"—"))+nfLinha("RAÇA",esc(it.raca||"—"))+nfLinha("PESO",(it.peso!=null&&it.peso!=="")?(esc(relKg(Number(it.peso)))+" KG"):"—")+nfLinha("SEXO",esc(it.sexo||"—"))+nfLinha("QUEM LANÇOU",esc(it.responsavel||"—"))+(it.obs?nfLinha("OBSERVAÇÃO",esc(it.obs)):"")+nfLinha("CHEGOU EM",esc(edQuando(it.recebido)))+'</table>';
  if(it.temFotoMae)h+='<div style="margin-top:10px">'+nfImagem(it,"mae","FOTO DO CHIP DA MÃE")+'</div>';
  h+='</div></div>';
  var lb="display:grid;font-size:12px;gap:2px;font-weight:600;color:var(--muted)";var inp="padding:8px;border:1px solid var(--line);border-radius:6px;font-size:18px;text-transform:uppercase;background:#fff;color:#192e27;min-width:0;height:46px";
  h+='<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:end"><label style="'+lb+';flex:2 1 260px">NÚMERO DO CHIP DO BEZERRO (15 NÚMEROS)<input id="nfChip" inputmode="numeric" autocomplete="off" maxlength="20" value="'+esc(NF.chip||"")+'" oninput="nfDigitou()" onkeydown="nfTecla(event)" style="'+inp+';font-weight:700;letter-spacing:1px"></label>';
  if(it.temFotoMae)h+='<label style="'+lb+';flex:1 1 200px">CHIP DA MÃE (OPCIONAL)<input id="nfMae" inputmode="numeric" autocomplete="off" maxlength="20" value="'+esc(NF.mae||"")+'" oninput="nfDigitou()" onkeydown="nfTecla(event)" style="'+inp+'"></label>';
  if(!SD_USUARIO)h+='<label style="'+lb+';flex:1 1 170px">QUEM ESTÁ CONFERINDO<input id="nfQuem" maxlength="60" autocomplete="off" value="'+esc(NF.quem!=null?NF.quem:edQuemPadrao())+'" oninput="nfCampo()" style="'+inp+';font-size:15px"></label>';
  h+='</div><div style="font-size:12px;color:var(--muted)">NO BRINCO APARECEM SÓ OS 8 ÚLTIMOS NÚMEROS. DIGITE OS 15, OU DIGITE OS 8 DO BRINCO E CLIQUE EM COMPLETAR. <span id="nfSug">'+nfSugTxt()+'</span></div>';
  if(NF.msg&&NF.msg.linhas&&NF.msg.linhas.length){var er=(NF.msg.tipo==="erro");var mh="";for(var m=0;m<NF.msg.linhas.length;m++)mh+=(m?"<br>":"")+((m===0&&er)?"⚠ ":"")+esc(NF.msg.linhas[m]);h+='<div id="nfMsg" style="border-radius:10px;padding:10px 12px;font-weight:700;text-align:center;'+(er?'background:#fbeeec;color:var(--red);font-size:17px;border:2px solid var(--red)':'background:#eef6ee;color:var(--green);font-size:15px;border:2px solid var(--green)')+'">'+mh+'</div>';}
  var bt="padding:12px 16px;border-radius:8px;font-weight:700;font-size:15px;cursor:pointer";
  if(NF.conf){var cz=sdDig(NF.chip||""),mz=sdDig(NF.mae||"");h+='<div id="nfConf" style="border:2px solid var(--green);border-radius:10px;padding:10px 12px;background:#eef6ee;display:grid;gap:8px"><div style="font-weight:700;color:var(--green);font-size:16px">CONFIRMA A ENTRADA COMO NASCIMENTO?</div><div style="font-size:15px">CHIP <b style="font-size:20px;letter-spacing:1px">'+esc(cz.slice(0,7))+' '+esc(cz.slice(7))+'</b> • '+esc(it.sexo||"SEM SEXO")+' • '+((it.peso!=null&&it.peso!=="")?(esc(relKg(Number(it.peso)))+" KG"):"SEM PESO")+' • LOTE '+esc(it.codigo||"—")+' • '+dt(it.data)+(mz?(' • MÃE '+esc(mz)):'')+'</div><div><button id="nfSim" onclick="nfLancar()" style="'+bt+';background:var(--green);color:#fff;border:0">SIM, DAR ENTRADA</button> <button onclick="nfNao()" style="'+bt+';background:#fff;border:1px solid var(--line)">NÃO</button></div></div>';}
  else if(NF.prob){h+='<div id="nfProb" style="border:2px solid var(--red);border-radius:10px;padding:10px 12px;display:grid;gap:8px"><label style="'+lb+'">OBSERVAÇÃO: O QUE ESTÁ ERRADO (FOTO RUIM, FALTA DADO…)<textarea id="nfObs" maxlength="300" rows="2" oninput="nfCampo()" style="padding:8px;border:1px solid var(--line);border-radius:6px;font-size:15px;text-transform:uppercase;font-family:inherit">'+esc(NF.probObs||"")+'</textarea></label><div><button id="nfProbGravar" onclick="nfProblemaGravar()" style="'+bt+';background:var(--red);color:#fff;border:0">GRAVAR COM PROBLEMA</button> <button onclick="nfNao()" style="'+bt+';background:#fff;border:1px solid var(--line)">VOLTAR</button></div></div>';}
  else{h+='<div><button id="nfDar" onclick="nfPedir()" style="'+bt+';background:var(--green);color:#fff;border:0">DAR ENTRADA COMO NASCIMENTO</button> <button id="nfComProb" onclick="nfProblema()" style="'+bt+';background:#fff;color:var(--red);border:2px solid var(--red)">COM PROBLEMA</button></div>';}
 }
 if(la.length){var tot=(D.nascFoto&&D.nascFoto.lancadosTotal)||la.length;h+='<div id="nfLancados" style="border-top:1px solid var(--line);padding-top:8px"><div style="font-size:12px;font-weight:700;color:var(--muted);margin-bottom:4px">NASCIMENTOS COM FOTO JÁ LANÇADOS ('+tot+')'+(tot>la.length?(' — OS ÚLTIMOS '+la.length):'')+'</div><div style="max-height:260px;overflow:auto;border:1px solid var(--line);border-radius:8px"><table style="margin:0"><tr><th>Data</th><th>Lote</th><th>Chip</th><th>Sexo</th><th>Peso</th><th>Conferido por</th><th>Foto</th></tr>';for(var k=0;k<la.length;k++){var x=la[k];h+='<tr><td>'+dt(x.data)+'</td><td>'+esc(x.codigo||"")+'</td><td>'+esc(x.chip||"")+'</td><td>'+esc(x.sexo||"")+'</td><td>'+((x.peso!=null&&x.peso!=="")?(esc(relKg(Number(x.peso)))+" KG"):"—")+'</td><td>'+esc(x.lancadoPor||"")+'<div style="font-size:11px;color:var(--muted)">'+esc(edQuando(x.lancadoEm))+'</div></td><td>'+(x.temFoto?('<a href="'+esc(nfFoto(x.id,"chip"))+'" target="_blank" rel="noopener" style="color:var(--green);font-weight:700">VER FOTO</a>'):"—")+'</td></tr>';}h+='</table></div></div>';}
 return h+'</div>';
}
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
var temTab=(animais||[]).some(function(a){return a&&relNum(a.pesoTablet)!=null;});var NC=temTab?8:7;
(animais||[]).forEach(function(a){var chip=String((a&&a.chip)||"");var c=(D.animais||{})[chip]||{};var p=relNum(a&&a.peso);if(p==null&&fonte!=="contagemsimples")p=relPesoDoDia(chip,data);if(p!=null){soma+=p;comPeso++;}n++;var id=c.nasc?faixaIdade(c.nasc):String(c.idade||"");if(id==="—")id="";linhas+="<tr>"+td(n)+tdT(chip)+tdN(p)+(temTab?tdN(relNum(a&&a.pesoTablet)):"")+tdT(dt(data))+td(c.sexo||"")+td(c.raca||"")+td(id)+"</tr>";});
(semChip||[]).forEach(function(v){var p=relNum(v);if(p!=null){soma+=p;comPeso++;}n++;linhas+="<tr>"+td(n)+td("SEM CHIP")+tdN(p)+(temTab?td(""):"")+tdT(dt(data))+td("")+td("")+td("")+"</tr>";});
soma=Math.round(soma*100)/100;
var cab=["FAZENDA VS — CURRAL","RELATÓRIO: "+nome+" — LOTE "+(r.codigo||""),"DATA: "+dt(data)];
if(motivo)cab.push("MOTIVO: "+motivo);
if(parceiro&&(fonte==="saida"||fonte==="entrada"))cab.push((fonte==="saida"?"CLIENTE: ":"FORNECEDOR: ")+parceiro);
if(resp)cab.push("RESPONSÁVEL: "+resp);
cab.push("QUANTIDADE DO LOTE: "+qtd+"   •   ANIMAIS NESTA LISTA: "+n+((semChip&&semChip.length)?("   •   SEM CHIP: "+semChip.length):""));
cab.push("PESO TOTAL: "+(comPeso?(relKg(soma)+" KG"):"—")+((comPeso&&comPeso<n)?("   •   SEM PESO: "+(n-comPeso)):""));
if(fonte==="manejo"){var mesmos=(D.manejosLotes||[]).filter(function(l){return l.data===r.data;});var sq=0;mesmos.forEach(function(l){sq+=Number(l.qtd)||0;});cab.push("ATENÇÃO: O SISTEMA GUARDA AS PESAGENS POR DIA, NÃO POR MANEJO. ESTA LISTA TRAZ AS PESAGENS GUARDADAS EM "+dt(data)+(mesmos.length>1?(" ("+mesmos.length+" MANEJOS NESSE DIA, "+sq+" ANIMAIS NO TOTAL)"):""));}
if(isLog&&j&&j.semLista)cab.push("ATENÇÃO: ESTE LOTE FOI ENVIADO ANTES DE O SISTEMA GUARDAR A LISTA DE ANIMAIS. SÓ TEM A QUANTIDADE.");
if(temTab)cab.push("A COLUNA PESO NO TABLET É O PESO QUE A BALANÇA PEGOU DO ANIMAL NO DIA (ESSE PESO TAMBÉM ESTÁ NA PESAGEM DO ANIMAL).");
var h='<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="UTF-8"></head><body><table border="1">';
for(var i=0;i<cab.length;i++)h+='<tr><td colspan="'+NC+'" style="font-weight:bold'+(i<2?";font-size:14pt":"")+'">'+esc(cab[i])+'</td></tr>';
h+='<tr><th>#</th><th>CHIP</th><th>PESO (KG)</th>'+(temTab?'<th>PESO NO TABLET (KG)</th>':'')+'<th>DATA</th><th>SEXO</th><th>RAÇA</th><th>IDADE (HOJE)</th></tr>'+linhas;
h+='<tr><th colspan="2">TOTAL: '+n+(n===1?" ANIMAL":" ANIMAIS")+'</th>'+tdN(comPeso?soma:null,"th")+'<th colspan="'+(NC-3)+'"></th></tr></table></body></html>';
var blob=new Blob([String.fromCharCode(65279)+h],{type:"application/vnd.ms-excel"});var el=document.createElement("a");el.href=URL.createObjectURL(blob);el.download="curral-"+relArq(nome)+"-lote-"+relArq(r.codigo)+"-"+relArq(dt(data))+".xls";document.body.appendChild(el);el.click();setTimeout(function(){document.body.removeChild(el);URL.revokeObjectURL(el.href);},0);}
/* GANHO DE PESO A CADA 6 MESES (aba GANHO 6 MESES). A conta vem pronta do servidor, por ANIMAL: o chip troca de animal a cada saida. */
var GP={ini:"",fim:"",dados:null,carregando:false,erro:"",pedido:false,semEstranhas:false,chip:"",hist:null,histMsg:"",aberto:{}};
var GP_CASOS={a:"A) PESADO NO INÍCIO E NO FIM",b:"B) PESADO NO INÍCIO E SAIU NO PERÍODO",c:"C) ENTROU NO PERÍODO E PESADO NO FIM",d:"D) ENTROU E SAIU NO PERÍODO"};
var GP_COLS=["","ANIMAIS","GANHO (KG)","GANHO (@)","MÉDIA POR CABEÇA (KG)","GMD (KG/DIA)","PERDERAM PESO"];
function gpMes(ym){var M=["JAN","FEV","MAR","ABR","MAI","JUN","JUL","AGO","SET","OUT","NOV","DEZ"];var p=String(ym||"").split("-");return p.length===2?((M[(+p[1])-1]||"?")+"/"+p[0]):"—";}
function gpNum(v,casas){if(v==null||v===""||isNaN(v))return "—";var t;try{t=Number(v).toLocaleString("pt-BR",{minimumFractionDigits:casas,maximumFractionDigits:casas});}catch(e){var f=Math.pow(10,casas);t=String(Math.round(Number(v)*f)/f).replace(".",",");}if(/^-0(,0+)?$/.test(t))t=t.slice(1);return (Number(v)<0&&t.charAt(0)==="-")?('<span class="neg">'+t+'</span>'):t;}
function gpQs(){return location.search||"?fazenda=VS";}
function gpNumLote(t){var n=parseInt(String(t==null?"":t).replace(/[^0-9]/g,""),10);return isNaN(n)?-1:n;}
function gpCarregar(ini,fim){GP.carregando=true;GP.pedido=true;GP.erro="";if(atual==="ganho")render();var u="/curral/ganho"+gpQs();if(ini&&fim)u+="&ini="+encodeURIComponent(ini)+"&fim="+encodeURIComponent(fim);fetch(u).then(function(r){return r.json();}).then(function(j){GP.carregando=false;if(j&&j.ok){GP.dados=j;GP.ini=j.ini;GP.fim=j.fim;}else{GP.erro=String((j&&j.erro)||"NÃO DEU PARA FAZER A CONTA");}if(atual==="ganho")render();}).catch(function(){GP.carregando=false;GP.erro="NÃO DEU PARA BUSCAR A CONTA. CONFIRA A INTERNET E TENTE DE NOVO";if(atual==="ganho")render();});}
function gpCalcular(){var a=document.getElementById("gpIni"),b=document.getElementById("gpFim");if(!a||!b||GP.carregando)return;gpCarregar(a.value,b.value);}
function gpPeriodo(i){var s=(GP.dados&&GP.dados.sugestoes)||[];if(s[i]&&!GP.carregando)gpCarregar(s[i][0],s[i][1]);}
function gpEstranhas(el){GP.semEstranhas=!!(el&&el.checked);render();}
/* a tela se refaz sozinha de tempos em tempos: guarda quais listas a pessoa deixou abertas, pra nao fecharem sozinhas */
function gpAbre(el){if(el&&el.getAttribute)GP.aberto[el.getAttribute("data-gp")]=!!el.open;}
function gpDet(nome,titulo,dentro){return '<details data-gp="'+nome+'" ontoggle="gpAbre(this)"'+(GP.aberto[nome]?" open":"")+' style="margin:14px 0 4px"><summary style="cursor:pointer;font-weight:700;color:var(--green)">'+titulo+'</summary>'+dentro+'</details>';}
function gpLinhas(){var l=(GP.dados&&GP.dados.linhas)||[];return GP.semEstranhas?l.filter(function(r){return !r.estranha;}):l;}
function gpSoma(rows){var o={n:0,kg:0,dias:0,perderam:0};for(var i=0;i<rows.length;i++){o.n++;o.kg+=rows[i].ganho;o.dias+=rows[i].dias;if(rows[i].ganho<0)o.perderam++;}return o;}
function gpLinha(nome,o){return [nome,o.n,gpNum(o.kg,1),gpNum(o.kg/30,1),o.n?gpNum(o.kg/o.n,1):"—",o.dias>0?gpNum(o.kg/o.dias,3):"—",o.perderam];}
function gpGrupo(rows,fn,ordem){var m={},ks=[];rows.forEach(function(r){var k=fn(r);if(!m[k]){m[k]=[];ks.push(k);}m[k].push(r);});ks.sort(ordem||function(a,b){return a.localeCompare(b);});return ks.map(function(k){return gpLinha(esc(k),gpSoma(m[k]));});}
function gpCat(r){return r.sexo?(r.sexo+" — "+(r.faixa||"SEM DATA DE NASCIMENTO")):"SEM CADASTRO (ANIMAL ANTERIOR DO CHIP)";}
function gpTabela(titulo,cols,linhas,vazio){var h=titulo?('<div style="font-weight:700;color:var(--green);margin:14px 0 4px">'+titulo+'</div>'):"";if(!linhas.length)return h+'<p class="empty" style="padding:8px">'+(vazio||"NADA NESTE PERÍODO.")+'</p>';h+='<div style="overflow:auto"><table class="gp"><tr>';for(var i=0;i<cols.length;i++)h+="<th"+(i?' style="text-align:right;white-space:nowrap"':"")+">"+cols[i]+"</th>";h+="</tr>";for(var j=0;j<linhas.length;j++){h+="<tr>";for(var k=0;k<linhas[j].length;k++)h+="<td"+(k?' style="text-align:right;white-space:nowrap"':"")+">"+linhas[j][k]+"</td>";h+="</tr>";}return h+"</table></div>";}
function gpBotao(fn,txt,cor){return '<button onclick="'+fn+'" style="padding:8px 14px;background:'+(cor||"var(--green)")+';color:#fff;border:0;border-radius:8px;font-weight:700;cursor:pointer;text-transform:uppercase">'+txt+'</button>';}
function gpTela(){
 var h='<h3 style="margin:8px 0">GANHO DE PESO A CADA 6 MESES</h3>';
 if(!GP.pedido){setTimeout(function(){if(!GP.pedido)gpCarregar("","");},0);return h+'<p class="empty">FAZENDO A CONTA…</p>';}
 if(GP.erro)h+='<div style="background:#fbeeec;color:var(--red);border:2px solid var(--red);border-radius:10px;padding:10px 14px;font-weight:700;margin:8px 0">'+esc(GP.erro)+'</div>';
 var d=GP.dados;
 if(!d)return h+(GP.carregando?'<p class="empty">FAZENDO A CONTA…</p>':gpBotao("gpCarregar(GP.ini,GP.fim)","TENTAR DE NOVO"));
 var ms=(d.meses||[]).slice().reverse();
 function ops(sel){var o="";for(var i=0;i<ms.length;i++)o+='<option value="'+esc(ms[i].mes)+'"'+(ms[i].mes===sel?" selected":"")+'>'+gpMes(ms[i].mes)+' — '+ms[i].animais+' PESADOS</option>';return o;}
 if(!ms.length)return h+'<p class="empty">AINDA NÃO HÁ PESAGENS GUARDADAS.</p>'+gpHistBox();
 h+='<div class="filtros">';
 (d.sugestoes||[]).forEach(function(s,i){var on=(s[0]===d.ini&&s[1]===d.fim);h+='<button onclick="gpPeriodo('+i+')" class="tab'+(on?" on":"")+'">'+gpMes(s[0])+' → '+gpMes(s[1])+'</button>';});
 h+='<label>PESAGEM DO INÍCIO<select id="gpIni" style="padding:6px">'+ops(d.ini)+'</select></label><label>PESAGEM DO FIM<select id="gpFim" style="padding:6px">'+ops(d.fim)+'</select></label>'+gpBotao("gpCalcular()","CALCULAR")+(GP.carregando?' <span style="font-weight:700;color:var(--muted)">FAZENDO A CONTA…</span>':'')+'</div>';
 var todas=d.linhas||[],rows=gpLinhas(),tot=gpSoma(rows),nEst=todas.filter(function(r){return r.estranha;}).length;
 h+='<div style="font-size:12px;color:var(--muted);margin:4px 0 8px">PERÍODO: '+gpMes(d.ini)+' ATÉ '+gpMes(d.fim)+' • O PESO DO MÊS É A ÚLTIMA PESAGEM DO ANIMAL NAQUELE MÊS • ARROBA = KG ÷ 30 • A CONTA É POR ANIMAL (QUANDO O CHIP TROCA DE ANIMAL, CADA UM É CONTADO SEPARADO)</div>';
 h+=cards([["ANIMAIS NA CONTA",tot.n],["GANHO (KG)",gpNum(tot.kg,0)],["GANHO (@)",gpNum(tot.kg/30,0)],["MÉDIA POR CABEÇA (KG)",tot.n?gpNum(tot.kg/tot.n,1):"—"],["GMD (KG/DIA)",tot.dias>0?gpNum(tot.kg/tot.dias,3):"—"],["PERDERAM PESO",tot.perderam]]);
 var porCaso=["a","b","c","d"].map(function(c){return gpLinha(GP_CASOS[c],gpSoma(rows.filter(function(r){return r.caso===c;})));});porCaso.push(gpLinha("<b>TOTAL</b>",tot));
 h+=gpTabela("POR CASO",GP_COLS,porCaso);
 h+=gpTabela("POR SEXO",GP_COLS,gpGrupo(rows,function(r){return r.sexo||"SEM CADASTRO (ANIMAL ANTERIOR DO CHIP)";}));
 h+=gpTabela("POR CATEGORIA",GP_COLS,gpGrupo(rows,gpCat));
 h+=gpDet("lote","POR LOTE DE ENTRADA (CLIQUE PARA ABRIR)",gpTabela("",GP_COLS,gpGrupo(rows,function(r){return r.lote?("LOTE "+r.lote):"SEM LOTE DE ENTRADA";},function(a,b){return (gpNumLote(b)-gpNumLote(a))||a.localeCompare(b);})));
 var fk=Object.keys(d.fora||{}).sort(),fl=fk.map(function(k){return [esc(k),d.fora[k]];});
 if(d.sairamSemPesagem)fl.push(["SAIU NO PERÍODO E NÃO TEM PESAGEM GUARDADA NO CURRAL (FALTA TRAZER DO GERBOV)",d.sairamSemPesagem]);
 if(fl.length)h+=gpTabela("FICARAM FORA DA CONTA",["MOTIVO","ANIMAIS"],fl);
 var es=d.estranhas||[];
 h+='<div style="font-weight:700;color:var(--green);margin:14px 0 4px">PESAGENS ESTRANHAS</div>';
 h+='<label style="display:block;margin:4px 0;font-size:13px;font-weight:600"><input type="checkbox" id="gpSemEst"'+(GP.semEstranhas?" checked":"")+' onchange="gpEstranhas(this)"> TIRAR DA CONTA OS '+nEst+(nEst===1?" ANIMAL":" ANIMAIS")+' COM PESAGEM ESTRANHA OU GANHO FORA DO NORMAL</label>';
 h+=gpDet("est","VER A LISTA ("+es.length+")",gpTabela("",["CHIP","MOTIVO","DATA","PESO (KG)","DATA","PESO (KG)"],es.slice(0,400).map(function(e){return [esc(e.chip),esc(e.motivo),dt(e.d1),gpNum(e.p1,1),e.d2?dt(e.d2):"",e.p2==null?"":gpNum(e.p2,1)];}),"NENHUMA PESAGEM ESTRANHA NESTE PERÍODO.")+(es.length>400?'<div style="font-size:12px;color:var(--muted)">A LISTA COMPLETA VAI NO EXCEL.</div>':""));
 h+='<div style="margin:14px 0">'+gpBotao("gpExcel()","BAIXAR EXCEL (TODOS OS ANIMAIS DA CONTA)")+'</div>';
 return h+gpHistBox();
}
/* HISTORICO DO CHIP: os animais que ja usaram o chip, cada um com a entrada, a saida e as pesagens dele. */
function gpTecla(ev){if(ev&&ev.key==="Enter"){ev.preventDefault();gpHist();}}
function gpChipDigitado(el){GP.chip=sdDig(el?el.value:"");}
function gpHist(){var el=document.getElementById("gpChip");var chip=sdDig(el?el.value:"");GP.chip=chip;GP.hist=null;if(chip.length<8){GP.histMsg="DIGITE O NÚMERO DO CHIP";render();return;}GP.histMsg="BUSCANDO…";render();fetch("/curral/chip-historico"+gpQs()+"&chip="+encodeURIComponent(chip)).then(function(r){return r.json();}).then(function(j){if(j&&j.ok){GP.hist=j;GP.histMsg="";}else{GP.histMsg=String((j&&j.erro)||"NÃO DEU PARA BUSCAR");}if(atual==="ganho")render();}).catch(function(){GP.histMsg="NÃO DEU PARA BUSCAR. CONFIRA A INTERNET E TENTE DE NOVO";if(atual==="ganho")render();});}
function gpHistBox(){
 var h='<div style="background:#fff;border:1px solid var(--line);border-radius:10px;padding:12px;margin:18px 0 8px"><div style="font-weight:700;color:var(--green);margin-bottom:6px">HISTÓRICO DO CHIP — OS ANIMAIS QUE JÁ USARAM O CHIP</div>';
 h+='<div class="filtros" style="margin:0"><label>NÚMERO DO CHIP<input id="gpChip" value="'+esc(GP.chip||"")+'" inputmode="numeric" autocomplete="off" onkeydown="gpTecla(event)" oninput="gpChipDigitado(this)" style="width:200px"></label>'+gpBotao("gpHist()","VER")+'</div>';
 if(GP.histMsg)h+='<div style="margin-top:8px;font-weight:700;color:'+(GP.histMsg==="BUSCANDO…"?"var(--muted)":"var(--red)")+'">'+esc(GP.histMsg)+'</div>';
 var j=GP.hist;
 if(j){var an=j.animais||[];h+='<div style="margin-top:8px;font-weight:700">CHIP '+esc(j.chip)+' — '+an.length+(an.length===1?" ANIMAL":" ANIMAIS")+'</div>';
  for(var i=0;i<an.length;i++){var a=an[i];var det=[];if(a.sexo)det.push(esc(a.sexo));if(a.raca)det.push(esc(a.raca));if(a.nasc)det.push("NASC. "+dt(a.nasc));
   h+='<div style="border:1px solid var(--line);border-radius:8px;padding:8px 10px;margin-top:6px"><div style="font-weight:700;color:var(--green)">ANIMAL '+a.n+' DE '+an.length+(a.noRebanho?' — ESTÁ NO REBANHO':(a.saida?' — JÁ SAIU':(a.semSaida?' — SAÍDA NÃO REGISTRADA (O CHIP PASSOU PARA OUTRO ANIMAL)':'')))+(det.length?(' <span style="color:var(--muted);font-weight:600">('+det.join(" • ")+')</span>'):"")+'</div>';
   h+='<div style="font-size:13px;margin-top:2px">'+(a.nasceu?"NASCIMENTO":"ENTRADA")+': <b>'+(a.entrada?dt(a.entrada):"SEM REGISTRO")+'</b>'+(a.loteEntrada?(" (LOTE "+esc(a.loteEntrada)+(a.motivoEntrada&&!a.nasceu?(", "+esc(a.motivoEntrada)):"")+")"):"")+(a.pesoEntrada!=null?(" — "+gpNum(a.pesoEntrada,1)+" KG"):"")+' &nbsp;•&nbsp; SAÍDA: <b>'+(a.saida?dt(a.saida):"—")+'</b>'+(a.saida&&a.loteSaida?(" (LOTE "+esc(a.loteSaida)+(a.motivoSaida?(", "+esc(a.motivoSaida)):"")+")"):"")+(a.saida&&a.pesoSaida!=null?(" — "+gpNum(a.pesoSaida,1)+" KG"):"")+'</div>';
   var ps=a.pesagens||[];if(ps.length){h+='<div style="font-size:13px;margin-top:4px">PESAGENS ('+ps.length+'): ';for(var k=0;k<ps.length;k++)h+=(k?" &nbsp;•&nbsp; ":"")+'<span style="white-space:nowrap">'+dt(ps[k].d)+': <b>'+gpNum(ps[k].p,1)+' KG</b></span>';h+='</div>';}else h+='<div style="font-size:13px;margin-top:4px;color:var(--muted)">SEM PESAGEM GUARDADA NO CURRAL.</div>';
   if(a.fotoNasc||a.mae)h+='<div style="font-size:13px;margin-top:4px">'+(a.fotoNasc?('<a data-foto-nasc="1" href="'+esc(nfFoto(a.fotoNasc,"chip"))+'" target="_blank" rel="noopener" style="color:var(--green);font-weight:700">VER A FOTO DO CHIP (TIRADA NO NASCIMENTO)</a>'):'')+(a.mae?((a.fotoNasc?' &nbsp;•&nbsp; ':'')+'MÃE: <b>'+esc(a.mae)+'</b>'):'')+'</div>';
   h+='</div>';}
  var dp=j.depoisDaSaida||[];if(dp.length){h+='<div style="margin-top:6px;font-size:13px;color:var(--red);font-weight:700">PESAGENS DEPOIS DA ÚLTIMA SAÍDA DO CHIP (SEM ANIMAL): ';for(var q=0;q<dp.length;q++)h+=(q?" • ":"")+dt(dp[q].d)+": "+gpNum(dp[q].p,1)+" KG";h+='</div>';}}
 return h+'</div>';
}
function gpExcel(){var d=GP.dados;if(!d)return;var rows=gpLinhas();
 var TXT=" style='mso-number-format:"+'"'+String.fromCharCode(92)+'@"'+"' sdnum='1033;0;@'";
 function td(v){return "<td>"+esc(v==null?"":v)+"</td>";}
 function tdT(v){return "<td"+TXT+">"+esc(v==null?"":v)+"</td>";}
 function tdN(n,casas){if(n==null||n===""||isNaN(n))return "<td></td>";var f=Math.pow(10,casas);var v=Math.round(Number(n)*f)/f;return "<td x:num='"+v+"' sdval='"+v+"' sdnum='1033;'>"+String(v).replace(".",",")+"</td>";}
 var tot=gpSoma(rows);
 var cab=["FAZENDA VS — CURRAL","GANHO DE PESO: "+gpMes(d.ini)+" ATÉ "+gpMes(d.fim),"ANIMAIS NA CONTA: "+tot.n+"   •   GANHO: "+String(Math.round(tot.kg*10)/10).replace(".",",")+" KG ("+String(Math.round(tot.kg/30*10)/10).replace(".",",")+" @)   •   MÉDIA POR CABEÇA: "+(tot.n?String(Math.round(tot.kg/tot.n*10)/10).replace(".",","):"—")+" KG   •   GMD: "+(tot.dias>0?String(Math.round(tot.kg/tot.dias*1000)/1000).replace(".",","):"—")+" KG/DIA   •   PERDERAM PESO: "+tot.perderam,"A) PESADO NO INÍCIO E NO FIM   •   B) PESADO NO INÍCIO E SAIU NO PERÍODO   •   C) ENTROU NO PERÍODO E PESADO NO FIM   •   D) ENTROU E SAIU NO PERÍODO"];
 if(GP.semEstranhas)cab.push("SEM OS ANIMAIS COM PESAGEM ESTRANHA OU GANHO FORA DO NORMAL");
 var N=19,h='<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="UTF-8"></head><body><table border="1">';
 for(var i=0;i<cab.length;i++)h+='<tr><td colspan="'+N+'" style="font-weight:bold'+(i<2?";font-size:14pt":"")+'">'+esc(cab[i])+'</td></tr>';
 h+='<tr><th>#</th><th>CHIP</th><th>ANIMAL DO CHIP</th><th>CASO</th><th>SEXO</th><th>RAÇA</th><th>IDADE NO FIM</th><th>LOTE DE ENTRADA</th><th>DATA INICIAL</th><th>PESO INICIAL (KG)</th><th>DE ONDE VEIO</th><th>DATA FINAL</th><th>PESO FINAL (KG)</th><th>DE ONDE VEIO</th><th>GANHO (KG)</th><th>DIAS</th><th>GMD (KG/DIA)</th><th>MOTIVO DA SAÍDA</th><th>FORA DO NORMAL</th></tr>';
 for(var j=0;j<rows.length;j++){var r=rows[j];h+="<tr>"+td(j+1)+tdT(r.chip)+td(r.n+" DE "+r.de)+td(String(r.caso).toUpperCase())+td(r.sexo)+td(r.raca)+td(r.faixa)+tdT(r.lote)+tdT(dt(r.dI))+tdN(r.pI,2)+td(r.oI)+tdT(dt(r.dF))+tdN(r.pF,2)+td(r.oF)+tdN(r.ganho,2)+tdN(r.dias,0)+tdN(r.dias>0?r.ganho/r.dias:null,3)+td(r.motivoSaida)+td(r.estranha?"SIM":"")+"</tr>";}
 h+='<tr><th colspan="14">TOTAL: '+tot.n+(tot.n===1?" ANIMAL":" ANIMAIS")+'</th>'+tdN(tot.kg,2).replace(/td/g,"th")+tdN(tot.dias,0).replace(/td/g,"th")+tdN(tot.dias>0?tot.kg/tot.dias:null,3).replace(/td/g,"th")+'<th colspan="2"></th></tr></table>';
 var es=d.estranhas||[];
 h+='<br><table border="1"><tr><td colspan="6" style="font-weight:bold;font-size:14pt">PESAGENS ESTRANHAS ('+es.length+')</td></tr><tr><th>CHIP</th><th>MOTIVO</th><th>DATA</th><th>PESO (KG)</th><th>DATA</th><th>PESO (KG)</th></tr>';
 for(var k=0;k<es.length;k++){var e=es[k];h+="<tr>"+tdT(e.chip)+td(e.motivo)+tdT(dt(e.d1))+tdN(e.p1,2)+tdT(e.d2?dt(e.d2):"")+tdN(e.p2,2)+"</tr>";}
 h+='</table></body></html>';
 var blob=new Blob([String.fromCharCode(65279)+h],{type:"application/vnd.ms-excel"});var el=document.createElement("a");el.href=URL.createObjectURL(blob);el.download="curral-ganho-de-peso-"+relArq(gpMes(d.ini))+"-a-"+relArq(gpMes(d.fim))+".xls";document.body.appendChild(el);el.click();setTimeout(function(){document.body.removeChild(el);URL.revokeObjectURL(el.href);},0);}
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
 MENUS.forEach(function(m){var b=document.createElement("button");b.className="tab"+(m[0]===atual?" on":"");b.textContent=m[1]+((m[0]==="nascimento"&&nfItens().length)?(" ("+nfItens().length+")"):"");b.onclick=function(){atual=m[0];render();};t.appendChild(b);});
 var tb=document.getElementById("tabsbot");if(tb){tb.innerHTML="";MENUS_BOT.forEach(function(m){var b=document.createElement("button");b.className="tab"+(m[0]===atual?" on":"");b.textContent=m[1];b.onclick=function(){atual=m[0];render();window.scrollTo(0,0);};tb.appendChild(b);});}
 var c=document.getElementById("conteudo");var an=animaisArr();var h="";
 if(atual==="entrada"){var EL=(D.entradasLotes||[]);if(EL.length){var elf=EL.slice().sort(function(x,y){return (y.data||"").localeCompare(x.data||"")||(numCodigo(y.codigo)-numCodigo(x.codigo));});var totQ=EL.reduce(function(s,l){return s+(Number(l.qtd)||0);},0);h=(window.__loteEdit&&window.__loteEdit.fonte==="entrada"?formEditLote():"")+filtrosBar()+cardsMini([["Lotes",EL.length],["Animais",totQ]])+tabela(["Código","Data","Motivo","Qtde","Ações"],elf.map(function(l){return [esc(l.codigo),dt(l.data),esc(l.motivo||""),(Number(l.qtd)||0),acoesLote("entrada",String(l.codigo))];}));}else{var at=filtroCodigo(an.filter(function(a){return a.entrada&&!a.saida;}));var ge=agruparCodigo(at,"entrada");h=filtrosBar()+cardsMini([["Animais ativos",at.length],["Lotes",ge.length]])+tabela(["Código","Data","Motivo","Comprador","Raça","Responsável","Qtde","Peso total"],ge.map(function(g){return [esc(g.codigo),dt(g.data),esc(g.motivo||""),esc(g.comprador||""),esc(g.raca||""),esc(g.responsavel||""),g.qtde,kg(g.total)];}));}}
 else if(atual==="saida"){var SL=(D.saidasLotes||[]);if(SL.length){var slf=SL.slice().sort(function(x,y){return (y.data||"").localeCompare(x.data||"")||(numCodigo(y.codigo)-numCodigo(x.codigo));});var totS=SL.reduce(function(s,l){return s+(Number(l.qtd)||0);},0);h=(window.__loteEdit&&window.__loteEdit.fonte==="saida"?formEditLote():"")+filtrosBar()+sdCards([["Lotes",SL.length],["Animais",totS]])+tabela(["Código","Data","Motivo","Cliente","Responsável","Qtde","Peso total","Sem chip","Ações"],slf.map(function(l){return [esc(l.codigo),dt(l.data),slMotivo(l),esc(l.comprador||""),esc(l.responsavel||""),(Number(l.qtd)||0),slPeso(l),slSemChip(l),acoesLote("saida",String(l.codigo))];}));}else{var sa=filtroCodigo(an.filter(function(a){return a.saida;}));var gs=agruparCodigo(sa,"saida");h=filtrosBar()+sdCards([["Saídas",sa.length],["Lotes",gs.length]])+tabela(["Código","Data","Comprador","Responsável","Qtde","Peso total"],gs.map(function(g){return [esc(g.codigo),dt(g.data),esc(g.comprador||""),esc(g.responsavel||""),g.qtde,kg(g.total)];}));}}
 else if(atual==="nascimento"){var NL=(D.nascimentosLotes||[]);if(NL.length){var nlf=NL.slice().sort(function(x,y){return (y.data||"").localeCompare(x.data||"")||(numCodigo(y.codigo)-numCodigo(x.codigo));});var totN=NL.reduce(function(s,l){return s+(Number(l.qtd)||0);},0);h=(window.__loteEdit&&window.__loteEdit.fonte==="nascimento"?formEditLote():"")+filtrosBar()+cardsMini([["Lotes",NL.length],["Nascidos",totN]])+tabela(["Código","Data","Qtde","Ações"],nlf.map(function(l){return [esc(l.codigo),dt(l.data),(Number(l.qtd)||0),acoesLote("nascimento",String(l.codigo))];}));}else{var en=filtroCodigo(logDe("nascimento"));en.sort(function(x,y){var dn=numCodigo(y.codigo)-numCodigo(x.codigo);if(dn!==0)return dn;return (y.data||"").localeCompare(x.data||"");});h=filtrosBar()+cardsMini([["Lançamentos",en.length]])+tabela(["Código","Data","Raça","Responsável","Qtde","Peso total"],en.map(function(e){return [esc(e.codigo||""),dt(e.data),esc(e.raca||""),esc(e.responsavel||""),e.n,kg(e.pesoTotal||0)];}));}h=nfBloco()+h;}
 else if(atual==="pesagem"){h=relatorioLog("pesagem");}
 else if(atual==="contagem"){h=relatorioLog("contagem");}
 else if(atual==="contagemsimples"){h=relatorioLog("contagemsimples");}
 else if(atual==="iatf"){var lotes=Object.keys(D.iatf||{}).sort(function(a,b){return numCodigo(b)-numCodigo(a)||String(b).localeCompare(String(a));});h=(window.__iatfEdit?formEditIatf():"")+'<div style="margin:6px 0"><button onclick="baixarIatfExcel()" style="padding:9px 14px;background:var(--green);color:#fff;border:0;border-radius:8px;font-weight:700;cursor:pointer">BAIXAR EXCEL</button></div>'+'<div class="iatf">'+tabela(["LOTE","QTDE","IMPLANTE","HORMÔNIO","INSEMINAÇÃO","ULTRASSOM","PRENHAS","VAZIAS","VAI PARIR","AÇÕES"],lotes.map(function(L){var x=D.iatf[L];var hP=x.implante?_addDias(x.implante,7):"";var iP=(x.hormonio||hP)?_addDias(x.hormonio||hP,2):"";var uP=(x.inseminacao||iP)?_addDias(x.inseminacao||iP,38):"";return [esc(L),qtdeIatf(L),celIatf(x.implante,""),celHormonio(x,hP),celIatf(x.inseminacao,iP),celIatf(x.ultrassom,uP),numPrenha(x.prenhas),numVazia(x.vazias),celParto(x.inseminacao||iP),'<button data-iatf-edit="'+esc(L)+'" style="background:var(--green);color:#fff;border:0;border-radius:6px;padding:4px 9px;cursor:pointer;margin-right:4px">EDITAR</button>'+(SEM_EXCLUIR?'':'<button data-iatf-del="'+esc(L)+'" style="background:var(--red);color:#fff;border:0;border-radius:6px;padding:4px 9px;cursor:pointer">EXCLUIR</button>')];}))+'</div>';}
 else if(atual==="prenhas"){var meses={};for(var L in (D.iatf||{})){var x=D.iatf[L];if(!x)continue;var insem=x.inseminacao;var pr=Number(x.prenhas)||0;if(!insem||pr<=0)continue;var mid=_addDias(insem,290);if(!mid)continue;var ym=mid.slice(0,7);meses[ym]=(meses[ym]||0)+pr;}var chaves=Object.keys(meses).sort();h='<h3 style="margin:8px 0">PRENHAS — PREVISÃO DE NASCIMENTOS POR MÊS</h3>';if(!chaves.length){h+='<div style="padding:12px;color:var(--muted)">AINDA NÃO HÁ PRENHAS CONFIRMADAS. FAÇA O ULTRASSOM PARA MARCAR PRENHA/VAZIA.</div>';}else{var totP=0;chaves.forEach(function(k){totP+=meses[k];});h+=tabela(["MÊS","PASTO","VÃO NASCER"],chaves.map(function(ym){return [mesNome(ym),plaquinhaPasto(ym.slice(5,7)),String(meses[ym])];}).concat([["TOTAL","",String(totP)]]));}}
 else if(atual==="cadastros"){var cad=(D.cadastros||[]).slice().reverse();h=formCadastro()+cards([["Cadastros",cad.length]])+buscaCadastroBox()+tabela(["Tipo","Nome","CPF/CNPJ","Telefone","Obs","Responsável","Ação"],cad.map(function(e){return [esc(e.tipo||""),esc(e.nome||""),esc(e.documento||""),esc(e.telefone||""),esc(e.obs||""),esc(e.responsavel||""),'<button data-edit="'+esc(e.ts||e.id||"")+'">Editar</button>'];}));}
 else if(atual==="estoque"){var ativos=animaisArr().filter(function(a){return !a.saida;}).map(function(a){return {sit:"ATIVO",codigo:a.codigo,chip:a.chip,motivo:a.motivo,comprador:a.comprador,raca:a.raca,sexo:a.sexo,nasc:a.nasc,data:a.entrada,saida:"",peso:a.peso};});var inativos=animaisArr().filter(function(a){return a.saida;}).map(function(a){return {sit:"INATIVO",codigo:a.codigo,chip:a.chip,motivo:a.motivo,comprador:a.comprador,raca:a.raca,sexo:a.sexo,nasc:a.nasc,data:a.entrada,saida:a.saida,peso:a.peso};});var vst={};inativos.forEach(function(x){vst[x.chip]=1;});(D.saidas||[]).forEach(function(s){if(!vst[s.chip]){inativos.push({sit:"INATIVO",codigo:s.codigo,chip:s.chip,motivo:s.motivo,comprador:s.comprador,raca:s.raca,data:s.data,saida:s.data,peso:s.peso});vst[s.chip]=1;}});var todos=ativos.concat(inativos);todos.sort(function(x,y){var dn=numCodigo(y.codigo)-numCodigo(x.codigo);if(dn!==0)return dn;return (y.data||"").localeCompare(x.data||"");});h=filtrosBar(false)+cardsMini([["Ativos",ativos.length],["Inativos (vendidos)",inativos.length],["Total",todos.length]])+'<div style="margin:2px 0 4px;font-size:12px;color:var(--muted)">FAIXA ETÁRIA DOS ATIVOS (HOJE) — MACHOS E FÊMEAS</div>'+tabelaFaixaSexo(ativos)+'<div style="height:12px"></div>'+'<div class="filtros" style="margin:0 0 12px">'+selSituacao()+'</div>'+tabela(["Código","Situação","Chip","Sexo","Raça","Idade","Motivo","Comprador","Data","Saída","Peso"],todos.map(function(a){return [esc(a.codigo||""),a.sit,esc(a.chip),esc(a.sexo||""),esc(a.raca||""),faixaIdade(a.nasc),esc(a.motivo||""),esc(a.comprador||""),dt(a.data),dt(a.saida),kg(a.peso)];}));}
 else if(atual==="manejo"){var ML=(D.manejosLotes||[]);var mlf=ML.slice().sort(function(x,y){return (y.data||"").localeCompare(x.data||"")||(numCodigo(y.codigo)-numCodigo(x.codigo));});var totM=ML.reduce(function(s,l){return s+(Number(l.qtd)||0);},0);h=(window.__loteEdit&&window.__loteEdit.fonte==="manejo"?formEditLote():"")+filtrosBar()+cardsMini([["Manejos",ML.length],["Pesagens",totM]])+tabela(["Código","Data","Qtde","Ações"],mlf.map(function(l){return [esc(l.codigo),dt(l.data),(Number(l.qtd)||0),acoesLote("manejo",String(l.codigo))];}));}
 else if(atual==="gmd"){var gf=gmdState();var base=animaisArr().filter(function(a){return !a.saida && gmdFiltra(a,gf);});var G={MACHO:[],"FÊMEA":[]};base.forEach(function(a){var r=gmdCalc(a,gf.de,gf.ate);if(!r)return;var s=(a.sexo==="FÊMEA")?"FÊMEA":(a.sexo==="MACHO"?"MACHO":null);if(s)G[s].push(r);});function resumo(arr){if(!arr.length)return null;var n=arr.length,sp=0,su=0,sg=0,sd=0,sq=0;arr.forEach(function(x){sp+=x.primeiro;su+=x.ultimo;sg+=x.ganho;sd+=x.dias;sq+=x.gmd;});return {n:n,pri:sp/n,ult:su/n,ganho:sg/n,dias:Math.round(sd/n),gmd:(sd>0?sg/sd:0)};}function kgf(v){var t=(Math.round(v*10)/10)+" kg";return v<0?'<span class="neg">'+t+'</span>':t;}function gmdf(v){var t=(Math.round(v*1000)/1000).toFixed(3)+" kg/dia";return v<0?'<span class="neg">'+t+'</span>':t;}function linha(lbl,r){return r?[lbl,r.n,kgf(r.pri),kgf(r.ult),kgf(r.ganho),r.dias,gmdf(r.gmd)]:[lbl,0,"—","—","—","—","—"];}var rm=resumo(G.MACHO),rf=resumo(G["FÊMEA"]),rt=resumo(G.MACHO.concat(G["FÊMEA"]));var temFiltro=(gf.faixa||gf.sexo||gf.chip||gf.codigo||gf.raca||gf.fornecedor||gf.de||(gf.ate&&gf.ate!==gmdHoje()));var aviso=rt?"":(temFiltro?'<p class="empty">Nenhum animal com esse filtro. (O código é o de ENTRADA; saídas não entram no GMD. Use o botão Limpar pra zerar os filtros.)</p>':'<p class="empty">Ainda não há pesagens suficientes (cada animal precisa de pelo menos 2 pesagens com data).</p>');h=gmdFiltrosBar()+'<div style="font-size:12px;color:var(--muted);margin:4px 0">GANHO MÉDIO DIÁRIO (GMD) = (ÚLTIMO PESO − PRIMEIRO PESO) ÷ DIAS — ANIMAIS ATIVOS</div>'+aviso+tabela(["Sexo","Nº animais","1º peso méd.","Últ. peso méd.","Ganho méd.","Dias méd.","GMD médio"],[linha("MACHO",rm),linha("FÊMEA",rf),linha("TOTAL",rt)]);}
 else if(atual==="ganho"){h=gpTela();}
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
    let atual = estado.animais[chip] || { entrada: "", saida: "", peso: null };
    if (tipo === "entrada" || tipo === "nascimento") {
      // CHIP REAPROVEITADO: se o animal que estava com este chip ja saiu (venda, morte...), esta ENTRADA (ou NASCIMENTO) e de um
      // animal NOVO. O animal antigo, com a entrada, a saida e as pesagens dele, vai pro historico do chip; o novo comeca limpo.
      if (atual.saida) {
        if (!estado.historico || typeof estado.historico !== "object") estado.historico = {};
        const antigos = Array.isArray(estado.historico[chip]) ? estado.historico[chip] : [];
        antigos.push(Object.assign({}, atual, { guardadoEm: new Date().toISOString() }));
        if (antigos.length > 30) antigos.splice(0, antigos.length - 30);
        estado.historico[chip] = antigos;
        atual = { entrada: "", saida: "", peso: null };
      }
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

// SAIDA mandada pelo APLICATIVO (tablet), ANTES da baixa: escolhe o numero do lote (T06, T07...: numero proprio do tablet,
// que nao e numero de lote do GerBov), separa os animais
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
    codigo: proximoCodigoTablet(estado),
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

// ===== ADICIONAR CHIP NUM LOTE DE SAIDA QUE JA EXISTE (pedido de 30/12/2026) =====
// Na tela EDITAR LOTE da aba SAIDA da pra por um chip a mais num lote ja lancado. O chip so entra se for de animal ATIVO (a mesma regra
// do DAR SAIDA) e o animal sai com a data, o motivo e o cliente do lote, igual aos outros chips dele. O mesmo animal nunca fica em duas
// saidas. Confere TUDO antes de mudar: se um chip for recusado, nada e gravado. O lote guarda quem adicionou e quando (historico).

// A saida que esta em LISTA DE LOTE e ainda vale para o animal que esta HOJE com o chip (ativo no cadastro): a ultima saida listada, sem
// entrada depois dela. Chip reaproveitado nao e erro: se o animal de agora entrou (ou nasceu) depois dessa saida, ela e do animal anterior.
function saidaListadaDoAnimalAtivo(estado, chip) {
  const info = animaisDosChips(estado, chip).get(chip);
  if (!info || !info.atual || info.atual.entrada) return null;      // tem entrada depois da ultima saida (ou nunca saiu): nada a barrar
  const fechados = info.animais.filter((x) => x !== info.atual && x.saida);
  if (!fechados.length) return null;
  const ult = fechados[fechados.length - 1];
  // a entrada do animal de agora, pelo cadastro: a data do lote de entrada dele (codigo) ou a data de nascimento
  const r = (estado.animais && estado.animais[chip]) || {};
  const cod = String(r.codigo == null ? "" : r.codigo);
  let entrada = "";
  if (cod) for (const campo of ["entradasLotes", "nascimentosLotes"]) {
    for (const l of (Array.isArray(estado[campo]) ? estado[campo] : [])) if (l && String(l.codigo) === cod && dataValida(l.data) && l.data > entrada) entrada = l.data;
  }
  if (dataValida(r.nasc) && r.nasc > entrada) entrada = r.nasc;
  if (entrada > ult.saida) return null;
  // pesagem do animal de agora DEPOIS dessa saida: ele continuou na fazenda, entao quem saiu foi o animal anterior do chip
  if ((Array.isArray(info.atual.pesagens) ? info.atual.pesagens : []).some((p) => p && p.d > ult.saida)) return null;
  return { lote: ult.loteSaida || "", data: ult.saida };
}
// Um chip pode entrar num lote de SAIDA? Devolve "" (pode) ou o motivo da recusa.
function recusaChipNaSaida(estado, chip) {
  const reg = estado.animais && Object.prototype.hasOwnProperty.call(estado.animais, chip) ? estado.animais[chip] : null;
  const br = (d) => String(d).split("-").reverse().join("/");
  if (chip.length < 8 || !reg) return "NÃO EXISTE NO CURRAL";
  if (reg.saida) return "JÁ DEU SAÍDA EM " + br(reg.saida) + (reg.saidaLote ? " (LOTE " + reg.saidaLote + ")" : "");
  const outra = saidaListadaDoAnimalAtivo(estado, chip);
  if (outra) return "JÁ ESTÁ NA SAÍDA " + (outra.lote || "?") + " DE " + br(outra.data);
  return "";
}
// novos: os chips que nao estavam no lote ([{chip, peso}], chip so com numeros; peso numero ou null). quem: o usuario que adicionou.
function adicionarChipsNaSaida(estado, l, novos, quem, agora) {
  const data = String(l.data || "");
  let dataOk = dataValida(data);
  if (dataOk) { const d = new Date(data + "T00:00:00Z"); dataOk = !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === data; }
  if (!dataOk) return { erro: "DATA DO LOTE INVÁLIDA" };
  if (novos.length > 500) return { erro: "CHIPS DEMAIS DE UMA VEZ (MÁXIMO 500)" };
  const cod = String(l.codigo == null ? "" : l.codigo);
  const recusados = [], pesoRuim = [], vistos = new Set(), baixar = [], voltam = [];
  for (const a of novos) {
    if (vistos.has(a.chip)) { recusados.push(a.chip + " — REPETIDO"); continue; }
    vistos.add(a.chip);
    if (a.peso != null && !(isFinite(a.peso) && a.peso > 0 && a.peso <= 3000)) { pesoRuim.push(a.chip + " — PESO INVÁLIDO"); continue; }
    // O cadastro diz que o animal JA saiu NESTE lote e o chip so nao esta na lista (foi tirado dela): volta pra lista, sem outra baixa.
    const reg = estado.animais && Object.prototype.hasOwnProperty.call(estado.animais, a.chip) ? estado.animais[a.chip] : null;
    if (cod && reg && reg.saida && String(reg.saidaLote == null ? "" : reg.saidaLote) === cod) { voltam.push(a); continue; }
    const motivo = recusaChipNaSaida(estado, a.chip);
    if (motivo) { recusados.push(a.chip + " — " + motivo); continue; }
    baixar.push(a);
  }
  if (recusados.length) return { erro: "CHIP RECUSADO — NÃO DÁ PARA ADICIONAR", detalhes: recusados };
  if (pesoRuim.length) return { erro: "PESO INVÁLIDO", detalhes: pesoRuim };
  // Daqui pra baixo muda: a mesma baixa do DAR SAIDA, com os dados do lote.
  const obs = l.origem === "computador" ? String(l.obs || "") : "";   // so no lote feito no DAR SAIDA a observacao do lote e a da saida
  for (const a of baixar) {
    const r = estado.animais[a.chip];
    const antes = { codigo: r.codigo || "", comprador: r.comprador || "", responsavel: r.responsavel || "", obs: r.obs || "" };
    aplicarManejo(estado, { tipo: "saida", data, codigo: cod, motivo: String(l.motivo || ""), observacao: obs,
      responsavel: String(l.responsavel || ""), comprador: String(l.comprador || ""), animais: [a.peso != null ? { chip: a.chip, peso: a.peso } : { chip: a.chip }] });
    const d = estado.animais[a.chip];
    d.saidaLote = cod;
    d.antesSaida = antes;
  }
  if (!Array.isArray(l.historico)) l.historico = [];
  const voltou = new Set(voltam.map((a) => a.chip));
  for (const a of novos) l.historico.push({ ts: agora, quem, acao: voltou.has(a.chip) ? "RECOLOCOU NA LISTA O CHIP" : "ADICIONOU O CHIP", chip: a.chip, peso: a.peso });
  if (l.historico.length > 300) l.historico = l.historico.slice(-300);
  return { ok: true, adicionados: novos.length };
}

// ===== NASCIMENTO COM FOTO (pedido de 30/12/2026) =====
// No pasto o vaqueiro nao leva o bastao: o aplicativo manda o nascimento com a FOTO do chip (o numero escrito no brinco) no lugar
// do chip lido. Cada bezerro fica numa lista "PARA CONFERIR" (estado.nascFoto). No computador a Gessica olha a foto, digita o numero
// do chip e da a entrada como NASCIMENTO; ou marca COM PROBLEMA, com a observacao. Enquanto nao e conferido o bezerro NAO entra no
// rebanho. As fotos ficam guardadas a parte (uma chave por foto) e continuam guardadas depois do lancamento, ligadas ao animal.
const NF_FOTO_MAX = 1500000;   // tamanho maximo de cada foto (o aplicativo ja diminui antes de mandar)
function nfFotoBytes(b64) {
  if (typeof b64 !== "string" || b64.length < 100 || b64.length > NF_FOTO_MAX * 1.4) return null;
  let bin;
  try { bin = atob(b64.replace(/\s+/g, "")); } catch { return null; }
  if (bin.length < 100 || bin.length > NF_FOTO_MAX || bin.charCodeAt(0) !== 0xFF || bin.charCodeAt(1) !== 0xD8) return null;   // so JPEG
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}
function dataDeVerdade(s) {
  if (!dataValida(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
const nfChaveFoto = (fazenda, id, qual) => "foto:" + fazenda + ":" + id + ":" + (qual === "mae" ? "mae" : "chip");
const nfIdLimpo = (v) => String(v == null ? "" : v).replace(/[^A-Za-z0-9-]/g, "").slice(0, 80);
// O aplicativo mandou (pelo /manejo, tipo "nascimento_foto"): guarda as fotos e poe cada bezerro na lista PARA CONFERIR.
async function receberNascimentoFoto(env, fazenda, estado, body, envioId) {
  const lista = Array.isArray(body.animais) ? body.animais : [];
  if (!lista.length) return { erro: "NENHUM NASCIMENTO" };
  if (lista.length > 30) return { erro: "NASCIMENTOS DEMAIS NUM ENVIO SÓ" };
  const data = String(body.data || "").trim();
  if (!dataDeVerdade(data)) return { erro: "DATA INVÁLIDA" };
  const up = (v, n) => String(v == null ? "" : v).trim().toUpperCase().slice(0, n);
  const base = nfIdLimpo(envioId) || crypto.randomUUID();
  if (!Array.isArray(estado.nascFoto)) estado.nascFoto = [];
  const agora = new Date().toISOString();
  for (let i = 0; i < lista.length; i++) {
    const a = lista[i] || {};
    const id = base + "-" + i;
    const fotoChip = nfFotoBytes(a.fotoChip), fotoMae = nfFotoBytes(a.fotoMae);
    if (fotoChip) await env.SYNC.put(nfChaveFoto(fazenda, id, "chip"), fotoChip);
    if (fotoMae) await env.SYNC.put(nfChaveFoto(fazenda, id, "mae"), fotoMae);
    const sx = String(a.sexo || "").trim().toLowerCase();
    estado.nascFoto.push({
      id, recebido: agora, registradoEm: String(body.registradoEm || "").slice(0, 25), data,
      codigo: up(body.codigo, 20), raca: up(body.raca, 60), peso: pesoValido(a.peso),
      sexo: sx.startsWith("m") ? "MACHO" : sx.startsWith("f") ? "FÊMEA" : "",
      responsavel: up(body.responsavel, 60), obs: up(body.observacao, 200),
      temFoto: !!fotoChip, temFotoMae: !!fotoMae, status: "conferir",
    });
  }
  // a lista nao cresce sem fim: dos JA LANCADOS ficam os 3000 mais novos (a foto e o animal continuam guardados)
  const lancados = estado.nascFoto.filter((x) => x && x.status === "lancado");
  if (lancados.length > 3000) {
    const fora = new Set(lancados.sort((x, y) => String(x.lancadoEm).localeCompare(String(y.lancadoEm))).slice(0, lancados.length - 3000).map((x) => x.id));
    estado.nascFoto = estado.nascFoto.filter((x) => !fora.has(x.id));
  }
  return { n: lista.length };
}
// O que a tela mostra: os que faltam conferir (os mais antigos primeiro; os COM PROBLEMA por ultimo) e os ultimos ja lancados.
function nascFotoResumo(estado) {
  const todos = (Array.isArray(estado.nascFoto) ? estado.nascFoto : []).filter(Boolean);
  const conferir = todos.filter((x) => x.status !== "lancado")
    .sort((a, b) => (a.status === "problema" ? 1 : 0) - (b.status === "problema" ? 1 : 0) || String(a.recebido).localeCompare(String(b.recebido)));
  const lancados = todos.filter((x) => x.status === "lancado").sort((a, b) => String(b.lancadoEm).localeCompare(String(a.lancadoEm))).slice(0, 30);
  return { conferir, lancados, lancadosTotal: todos.length - conferir.length };
}
// DAR ENTRADA COMO NASCIMENTO: o numero do chip foi digitado olhando a foto. O chip tem 15 numeros e NAO pode existir no Curral
// (o mesmo chip nunca entra duas vezes). Cria o nascimento como o NASCIMENTO do aplicativo cria (o bezerro entra no rebanho, no lote,
// com raca, peso e a pesagem do dia), com o sexo e a data de nascimento no formato do resto do Curral, e liga a foto ao animal.
function lancarNascimentoFoto(estado, body) {
  const it = (Array.isArray(estado.nascFoto) ? estado.nascFoto : []).filter((x) => x && x.id === String(body.id || ""))[0];
  if (!it) return { erro: "NASCIMENTO NÃO ENCONTRADO NA LISTA", status: 404 };
  if (it.status === "lancado") return { erro: "ESTE NASCIMENTO JÁ FOI LANÇADO" + (it.chip ? " (CHIP " + it.chip + ")" : "") };
  const br = (d) => String(d).split("-").reverse().join("/");
  const tem = (c) => !!estado.animais && Object.prototype.hasOwnProperty.call(estado.animais, c);
  const chip = String(body.chip == null ? "" : body.chip).replace(/\D/g, "");
  if (chip.length !== 15) return { erro: "O CHIP TEM QUE TER 15 NÚMEROS" };
  if (tem(chip)) {
    const r = estado.animais[chip] || {};
    return { erro: "ESTE CHIP JÁ EXISTE NO CURRAL", detalhes: [r.saida ? "JÁ DEU SAÍDA EM " + br(r.saida) : "O ANIMAL ESTÁ ATIVO", "O MESMO CHIP NÃO ENTRA DUAS VEZES"] };
  }
  if (estado.historico && Object.prototype.hasOwnProperty.call(estado.historico, chip)) return { erro: "ESTE CHIP JÁ EXISTE NO CURRAL", detalhes: ["O MESMO CHIP NÃO ENTRA DUAS VEZES"] };
  const chipMae = String(body.chipMae == null ? "" : body.chipMae).replace(/\D/g, "");
  if (chipMae) {
    if (chipMae === chip) return { erro: "A MÃE E O BEZERRO NÃO PODEM TER O MESMO CHIP" };
    if (!tem(chipMae)) return { erro: "O CHIP DA MÃE NÃO EXISTE NO CURRAL", detalhes: ["CONFIRA O NÚMERO OU DEIXE EM BRANCO"] };
  }
  if (!dataDeVerdade(String(it.data || ""))) return { erro: "ESTE NASCIMENTO ESTÁ SEM DATA VÁLIDA", detalhes: ["MARQUE COM PROBLEMA"] };
  const quem = String(body.usuario == null ? "" : body.usuario).trim().toUpperCase().slice(0, 60) || "NÃO INFORMADO";
  const agora = new Date().toISOString();
  const animal = { chip, sexo: it.sexo };
  if (it.peso != null) animal.peso = it.peso;
  aplicarManejo(estado, { tipo: "nascimento", data: it.data, codigo: it.codigo, observacao: it.obs, responsavel: it.responsavel, raca: it.raca, animais: [animal] });
  const r = estado.animais[chip];
  r.nasc = it.data;
  r.fotoNasc = it.id;
  if (chipMae) r.mae = chipMae;
  if (!Array.isArray(estado.log)) estado.log = [];
  estado.log.push({ tipo: "nascimento", lote: "", data: it.data, codigo: it.codigo, motivo: "", responsavel: it.responsavel, comprador: "", raca: it.raca,
    pesoTotal: it.peso != null ? it.peso : 0, n: 1, ts: agora, origem: "foto" });
  if (estado.log.length > 1000) estado.log = estado.log.slice(-1000);
  it.status = "lancado"; it.chip = chip; it.chipMae = chipMae; it.lancadoPor = quem; it.lancadoEm = agora;
  return { ok: true, chip };
}
// COM PROBLEMA (foto ruim, falta dado): fica na lista, marcado, com a observacao. Da para lancar depois, se resolver.
function problemaNascimentoFoto(estado, body) {
  const it = (Array.isArray(estado.nascFoto) ? estado.nascFoto : []).filter((x) => x && x.id === String(body.id || ""))[0];
  if (!it) return { erro: "NASCIMENTO NÃO ENCONTRADO NA LISTA", status: 404 };
  if (it.status === "lancado") return { erro: "ESTE NASCIMENTO JÁ FOI LANÇADO" + (it.chip ? " (CHIP " + it.chip + ")" : "") };
  const obs = String(body.obs == null ? "" : body.obs).trim().toUpperCase().slice(0, 300);
  if (obs.length < 3) return { erro: "ESCREVA O PROBLEMA NA OBSERVAÇÃO" };
  it.status = "problema"; it.problemaObs = obs;
  it.problemaPor = String(body.usuario == null ? "" : body.usuario).trim().toUpperCase().slice(0, 60) || "NÃO INFORMADO";
  it.problemaEm = new Date().toISOString();
  return { ok: true };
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

// ===== ANIMAIS DE CADA CHIP =====
// O mesmo chip passa por varios animais: cada SAIDA fecha o animal daquele chip, e a ENTRADA (ou o NASCIMENTO) seguinte comeca um
// animal NOVO (a mesma regra do GerBov). Troca de animal no chip nao e erro. Esta funcao monta, para cada chip, os animais que ja
// usaram o chip, em ordem, com a entrada, a saida e as pesagens de cada um. Nao muda nada: le as listas dos lotes de ENTRADA,
// NASCIMENTO e SAIDA, o cadastro e o historico que as entradas novas do tablet guardam (estado.historico).
// As pesagens ficam guardadas por chip; cada uma e do animal que estava com o chip no dia: tudo ate a data de uma saida e do animal
// que saiu, e o que vem depois e do animal seguinte.
function pesoValido(v) {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : parseFloat(String(v).replace(",", "."));
  return isFinite(n) && n > 0 ? n : null;
}
function dataValida(s) { return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s); }
function animaisDosChips(estado, soChip) {
  const arr = (v) => (Array.isArray(v) ? v : []);
  const tem = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  const reg = estado.animais || {}, hist = estado.historico || {};
  const ev = new Map();
  const poe = (chip, e) => {
    chip = String(chip == null ? "" : chip);
    if (!chip || (soChip && chip !== soChip)) return;
    let l = ev.get(chip); if (!l) { l = []; ev.set(chip, l); }
    let igual = null;
    for (let i = 0; i < l.length; i++) if (l[i].t === e.t && l[i].d === e.d) { igual = l[i]; break; }
    if (!igual) { l.push(e); return; }
    // o mesmo movimento visto por dois lugares (lista do lote e cadastro): completa o que faltar
    if (!igual.lote && e.lote) igual.lote = e.lote;
    if (igual.peso == null && e.peso != null) igual.peso = e.peso;
    if (!igual.motivo && e.motivo) igual.motivo = e.motivo;
  };
  for (const [campo, nasc] of [["entradasLotes", false], ["nascimentosLotes", true]]) {
    for (const l of arr(estado[campo])) {
      if (!l || !dataValida(l.data)) continue;
      for (const a of arr(l.animais)) if (a && a.chip) poe(a.chip, { t: "E", d: l.data, lote: String(l.codigo == null ? "" : l.codigo), motivo: String(l.motivo || (nasc ? "NASCIMENTO" : "")), nasc, peso: pesoValido(a.peso) });
    }
  }
  for (const l of arr(estado.saidasLotes)) {
    if (!l || !dataValida(l.data)) continue;
    for (const a of arr(l.animais)) if (a && a.chip) poe(a.chip, { t: "S", d: l.data, lote: String(l.codigo == null ? "" : l.codigo), motivo: String(l.motivo || ""), peso: pesoValido(a.peso) });
  }
  // fichas: a do cadastro (o animal de agora) e as guardadas no historico (animais anteriores do mesmo chip)
  const semHistorico = Object.keys(hist).length === 0;
  const fichasDe = (chip) => (semHistorico ? (reg[chip] ? [reg[chip]] : []) : arr(hist[chip]).concat(tem(reg, chip) ? [reg[chip]] : []).filter(Boolean));
  const comFicha = soChip ? [soChip].filter((c) => tem(reg, c) || tem(hist, c)) : Array.from(new Set(Object.keys(reg).concat(Object.keys(hist))));
  for (const chip of comFicha) {
    for (const r of fichasDe(chip)) {
      const motivo = String(r.motivo || "").toUpperCase();
      // a data de entrada do cadastro so vale quando veio de um lancamento (no importado ela e o dia da importacao)
      if (dataValida(r.entrada) && motivo !== "IMPORTADO") poe(chip, { t: "E", d: r.entrada, lote: String((r.saida && r.antesSaida ? r.antesSaida.codigo : r.codigo) || ""), motivo: String(r.motivo || ""), nasc: motivo === "NASCIMENTO", peso: null });
      if (dataValida(r.saida)) poe(chip, { t: "S", d: r.saida, lote: String(r.saidaLote || ""), motivo: "", peso: null });
    }
  }
  const out = new Map();
  for (const [chip, lista] of ev) out.set(chip, null);
  for (const chip of comFicha) out.set(chip, null);
  for (const chip of out.keys()) {
    const lista = ev.get(chip) || [];
    const animais = []; let aberto = null;
    const novoAnimal = (e) => ({ entrada: e ? e.d : null, loteEntrada: e ? e.lote : "", motivoEntrada: e ? e.motivo : "", nasceu: !!(e && e.nasc), pesoEntrada: e ? e.peso : null, saida: null, loteSaida: "", motivoSaida: "", pesoSaida: null, ate: null, semSaida: false, pesagens: [], ficha: null });
    const abre = (e) => { aberto = novoAnimal(e); animais.push(aberto); };
    // os movimentos do chip em ordem de data (quase sempre um ou dois); os do mesmo dia ficam juntos
    const ordem = lista.length > 1 ? lista.slice().sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)) : lista;
    for (let i0 = 0; i0 < ordem.length;) {
      let i1 = i0 + 1; while (i1 < ordem.length && ordem[i1].d === ordem[i0].d) i1++;
      const g = ordem.slice(i0, i1); i0 = i1;
      while (g.length) {
        // no mesmo dia: com animal no chip, primeiro a saida dele; sem animal, primeiro a entrada
        let i = g.findIndex((e) => e.t === (aberto ? "S" : "E")); if (i < 0) i = 0;
        const e = g.splice(i, 1)[0];
        if (e.t === "E") {
          if (!aberto) abre(e);
          // NASCIMENTO com outro animal ainda no chip: o que nasceu e animal NOVO; o anterior ficou sem a saida registrada
          else if (e.nasc && aberto.entrada !== e.d) { aberto.ate = e.d; aberto.semSaida = true; aberto = null; abre(e); }
          // outra ENTRADA com o animal ainda no chip: e o mesmo animal (o GerBov tambem nao cria outro)
        }
        else { if (!aberto) abre(null); aberto.saida = e.d; aberto.loteSaida = e.lote; aberto.motivoSaida = e.motivo; aberto.pesoSaida = e.peso; aberto = null; }
      }
    }
    const r = tem(reg, chip) ? reg[chip] : null;
    if (r && !r.saida && !aberto) abre(null);            // ativo no cadastro e sem entrada nas listas: entrada desconhecida
    // de quem e cada ficha: a do cadastro e do animal de agora (o aberto, ou o ultimo que saiu); as do historico, do animal que
    // saiu na mesma data
    if (r) { const dono = !r.saida ? aberto : (animais.filter((x) => x.saida === r.saida).pop() || animais[animais.length - 1]); if (dono) dono.ficha = r; }
    for (const h of arr(hist[chip])) { if (!h) continue; const dono = animais.filter((x) => !x.ficha && x.saida && x.saida === h.saida)[0]; if (dono) dono.ficha = h; }
    // pesagens do chip (cadastro + historico), sem repetir, cada uma para o animal que estava com o chip no dia
    const fichas = fichasDe(chip), todas = [];
    const vistas = fichas.length > 1 ? new Set() : null;      // so precisa tirar repetida quando ha mais de uma ficha do chip
    let emOrdem = true;
    for (const f of fichas) for (const p of arr(f.pesagens)) {
      const kg = pesoValido(p && p.p); if (kg == null || !dataValida(p.d)) continue;
      if (vistas) { const k = p.d + "|" + kg; if (vistas.has(k)) continue; vistas.add(k); }
      if (todas.length && todas[todas.length - 1].d > p.d) emOrdem = false;
      todas.push({ d: p.d, p: kg });
    }
    if (!emOrdem) todas.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
    const sobra = [];
    if (animais.length === 1 && !animais[0].saida && !animais[0].ate) animais[0].pesagens = todas;
    else for (const p of todas) {
      let dono = null;
      for (let i = 0; i < animais.length; i++) { const x = animais[i]; if (x.saida ? p.d <= x.saida : (x.ate ? p.d < x.ate : true)) { dono = x; break; } }
      if (dono) dono.pesagens.push(p); else sobra.push(p);
    }
    // D2) O animal do cadastro tem data de nascimento e ficou com pesagem de mais de 30 dias ANTES de nascer: essas pesagens sao de um
    // animal anterior do chip, que ficou sem a saida registrada. Separa: o anterior fica com o que e de antes do nascimento.
    if (r && dataValida(r.nasc)) {
      const dono = animais.filter((x) => x.ficha === r)[0];
      const corte = new Date(Date.parse(r.nasc + "T00:00:00Z") - 30 * 86400000).toISOString().slice(0, 10);
      if (dono && dono.pesagens.some((p) => p.d < corte)) {
        const antes = novoAnimal(null);
        if (dono.entrada && dono.entrada < r.nasc) { antes.entrada = dono.entrada; antes.loteEntrada = dono.loteEntrada; antes.motivoEntrada = dono.motivoEntrada; antes.nasceu = dono.nasceu; antes.pesoEntrada = dono.pesoEntrada;
          dono.entrada = r.nasc; dono.loteEntrada = !r.saida ? String(r.codigo || "") : String((r.antesSaida && r.antesSaida.codigo) || ""); dono.motivoEntrada = "NASCIMENTO"; dono.nasceu = true; dono.pesoEntrada = null; }
        antes.ate = r.nasc; antes.semSaida = true;
        antes.pesagens = dono.pesagens.filter((p) => p.d < r.nasc); dono.pesagens = dono.pesagens.filter((p) => p.d >= r.nasc);
        animais.splice(animais.indexOf(dono), 0, antes);
      }
    }
    out.set(chip, { animais, atual: r ? (!r.saida ? aberto : null) : null, semCadastro: !r, abertoSemCadastro: !!(aberto && (!r || r.saida)), depoisDaSaida: sobra });
  }
  return out;
}

// HISTORICO DE UM CHIP: os animais que ja usaram o chip, com entrada, saida e pesagens de cada um.
function historicoDoChip(estado, chip) {
  const info = animaisDosChips(estado, chip).get(chip);
  if (!info) return null;
  return {
    chip,
    animais: info.animais.map((x, i) => {
      const f = x.ficha || {};
      return { n: i + 1, entrada: x.entrada, loteEntrada: x.loteEntrada, motivoEntrada: x.motivoEntrada, nasceu: x.nasceu, pesoEntrada: x.pesoEntrada,
        saida: x.saida, loteSaida: x.loteSaida, motivoSaida: x.motivoSaida, pesoSaida: x.pesoSaida, noRebanho: !x.saida && info.atual === x, semSaida: !!x.semSaida, ate: x.ate || "",
        sexo: f.sexo || "", raca: f.raca || "", nasc: f.nasc || "", pesagens: x.pesagens, fotoNasc: f.fotoNasc || "", mae: f.mae || "" };
    }),
    depoisDaSaida: info.depoisDaSaida,
  };
}

// ===== GANHO DE PESO ENTRE DUAS PESAGENS GERAIS (a cada 6 meses) =====
// ini e fim: os meses (aaaa-mm) das duas pesagens gerais. O peso do mes e a ultima pesagem do animal naquele mes. Para cada ANIMAL
// (nao para cada chip):
//  a) pesado no inicio e no fim ............... fim - inicio
//  b) pesado no inicio e saiu no periodo ....... peso da saida - inicio (se morreu ou saiu sem peso: ate a ultima pesagem dele)
//  c) entrou no periodo e pesado no fim ........ fim - peso de entrada (sem peso de entrada ou de nascimento: a primeira pesagem)
//  d) entrou e saiu no periodo ................. saida - entrada
// Quem estava no rebanho e nao foi pesado no inicio (ou nao foi pesado no fim) fica fora da conta, e a resposta diz quantos.
function ganhoDePeso(estado, ini, fim) {
  const mes = (d) => String(d).slice(0, 7);
  const dias = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
  const mapa = animaisDosChips(estado);
  // meses com pesagem (quantos animais em cada um) e os periodos de 6 em 6 meses, a partir do mes com mais animais pesados
  const porMes = {};
  for (const info of mapa.values()) for (const x of info.animais) { let ult = ""; const P = x.pesagens; for (let i = 0; i < P.length; i++) { const m = P[i].d.slice(0, 7); if (m !== ult) { porMes[m] = (porMes[m] || 0) + 1; ult = m; } } }
  const meses = Object.keys(porMes).sort().map((m) => ({ mes: m, animais: porMes[m] }));
  const menos6 = (m) => { let a = Number(m.slice(0, 4)), b = Number(m.slice(5, 7)) - 6; if (b < 1) { b += 12; a--; } return a + "-" + String(b).padStart(2, "0"); };
  const mais6 = (m) => { let a = Number(m.slice(0, 4)), b = Number(m.slice(5, 7)) + 6; if (b > 12) { b -= 12; a++; } return a + "-" + String(b).padStart(2, "0"); };
  const sugestoes = [];
  if (meses.length) {
    const maior = meses.reduce((x, y) => (y.animais >= x.animais ? y : x));
    const geral = (m) => (porMes[m] || 0) >= 0.25 * maior.animais;      // mes de pesagem geral: pelo menos 1/4 do mes com mais animais
    let m = maior.mes;
    while (geral(menos6(m))) { sugestoes.unshift([menos6(m), m]); m = menos6(m); }
    m = maior.mes;
    while (geral(mais6(m))) { sugestoes.push([m, mais6(m)]); m = mais6(m); }
  }
  const mesOk = (m) => typeof m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
  if (!mesOk(ini) || !mesOk(fim)) { const s = sugestoes[sugestoes.length - 1]; if (!s) return { ok: true, ini: "", fim: "", meses, sugestoes, linhas: [], fora: {}, estranhas: [], sairamSemPesagem: 0 }; ini = s[0]; fim = s[1]; }
  if (ini >= fim) return { erro: "O MÊS DO INÍCIO TEM QUE SER ANTES DO MÊS DO FIM" };
  const faixa = (nasc, em) => {
    if (!dataValida(nasc) || !dataValida(em)) return "";
    let m = (Number(em.slice(0, 4)) - Number(nasc.slice(0, 4))) * 12 + (Number(em.slice(5, 7)) - Number(nasc.slice(5, 7)));
    if (Number(em.slice(8, 10)) < Number(nasc.slice(8, 10))) m--;
    if (m < 0) m = 0;
    return m <= 12 ? "0 A 12 MESES" : (m <= 24 ? "13 A 24 MESES" : (m <= 36 ? "25 A 36 MESES" : "MAIS DE 36 MESES"));
  };
  const linhas = [], fora = {}, estranhas = [];
  const deFora = (k) => { fora[k] = (fora[k] || 0) + 1; };
  const comEstranha = new Set();
  const estranha = (chip, n, motivo, a, b) => { comEstranha.add(chip + "|" + n); if (estranhas.length < 1500) estranhas.push({ chip, n, motivo, d1: a ? a.d : "", p1: a ? a.p : null, d2: b ? b.d : "", p2: b ? b.p : null }); };
  let sairamSemPesagem = 0;
  for (const [chip, info] of mapa) {
    for (let n = 0; n < info.animais.length; n++) {
      const x = info.animais[n], P = x.pesagens, f = x.ficha || {};
      // Para nao contar o mesmo tempo em dois periodos: quem SAIU ate o mes do inicio e do periodo anterior.
      const saiu = !!(x.saida && mes(x.saida) > ini && mes(x.saida) <= fim);
      if (!P.length) {
        // sem pesagem guardada: so da para medir quem ENTROU e SAIU no periodo com o peso nos dois lotes (entrada e saida)
        const entrouNoPeriodo = !!(x.entrada && mes(x.entrada) >= ini && mes(x.entrada) <= fim);
        if (saiu && entrouNoPeriodo && x.pesoEntrada != null && x.pesoSaida != null && x.saida > x.entrada) {
          const dd = dias(x.entrada, x.saida), ganho = Math.round((x.pesoSaida - x.pesoEntrada) * 1000) / 1000;
          linhas.push({ chip, n: n + 1, de: info.animais.length, caso: "d", sexo: String(f.sexo || ""), raca: String(f.raca || ""), nasc: String(f.nasc || ""), faixa: faixa(f.nasc, x.saida), lote: x.loteEntrada || "",
            dI: x.entrada, pI: x.pesoEntrada, oI: x.nasceu ? "PESO DE NASCIMENTO" : "PESO DE ENTRADA", dF: x.saida, pF: x.pesoSaida, oF: "PESO DA SAÍDA", ganho, dias: dd, saida: x.saida, motivoSaida: x.motivoSaida, estranha: Math.abs(ganho) > 40 && (Math.abs(ganho / dd) > 2.5 || -ganho > 0.25 * x.pesoEntrada) });
        } else if (saiu) sairamSemPesagem++;
        continue;
      }
      // pesagens estranhas deste animal, dentro do periodo
      for (let i = 0; i < P.length; i++) {
        const p = P[i]; if (mes(p.d) < ini || mes(p.d) > fim) continue;
        if (p.p < 15 || p.p > 1300) estranha(chip, n + 1, "PESO FORA DO NORMAL", p, null);
        if (dataValida(f.nasc) && p.d < f.nasc) estranha(chip, n + 1, "PESAGEM ANTES DO NASCIMENTO", p, null);
        if (i > 0) {
          const q = P[i - 1], dd = dias(q.d, p.d), dif = p.p - q.p;
          if (dd > 0 && dif > 40 && dif / dd > 2.5) estranha(chip, n + 1, "GANHOU PESO DEMAIS ENTRE DUAS PESAGENS", q, p);
          else if (dd > 0 && dif < -40 && (dif / dd < -2.5 || -dif > 0.25 * q.p)) estranha(chip, n + 1, "PERDEU PESO DEMAIS ENTRE DUAS PESAGENS", q, p);
        }
      }
      if (x.saida && mes(x.saida) <= ini) continue;
      let pA = null, pB = null;                            // o peso do mes e a ultima pesagem do animal naquele mes
      for (let i = 0; i < P.length; i++) { const m = P[i].d.slice(0, 7); if (m === ini) pA = P[i]; else if (m === fim) pB = P[i]; }
      // peso final de quem saiu: a pesagem do dia da saida (peso pego na balanca), senao o peso do lote de saida, senao a ultima pesagem
      const naSaida = () => { const noDia = P.filter((p) => p.d === x.saida).pop(); if (noDia) return { d: noDia.d, p: noDia.p, o: "PESO DA SAÍDA" }; if (x.pesoSaida != null) return { d: x.saida, p: x.pesoSaida, o: "PESO DA SAÍDA" }; const u = P[P.length - 1]; return { d: u.d, p: u.p, o: "ÚLTIMA PESAGEM" }; };
      // peso de entrada: o do lote de entrada (ou de nascimento), senao a pesagem do dia da entrada, senao a primeira pesagem
      const naEntrada = () => { if (x.pesoEntrada != null) return { d: x.entrada, p: x.pesoEntrada, o: x.nasceu ? "PESO DE NASCIMENTO" : "PESO DE ENTRADA" }; const noDia = P.filter((p) => p.d === x.entrada)[0]; if (noDia) return { d: noDia.d, p: noDia.p, o: x.nasceu ? "PESO DE NASCIMENTO" : "PESO DE ENTRADA" }; return { d: P[0].d, p: P[0].p, o: "PRIMEIRA PESAGEM" }; };
      let caso = "", I = null, F = null;
      if (pA) {
        I = { d: pA.d, p: pA.p, o: "PESAGEM" };
        if (saiu) { caso = "b"; F = naSaida(); }
        else if (pB && pB.d > pA.d) { caso = "a"; F = { d: pB.d, p: pB.p, o: "PESAGEM" }; }
        else { deFora("PESADO NO INÍCIO, SEM PESAGEM NO FIM"); continue; }
      } else {
        const entrou = !!(x.entrada && mes(x.entrada) >= ini && mes(x.entrada) <= fim);
        if (!entrou) { if (pB || saiu || P.some((p) => mes(p.d) >= ini && mes(p.d) <= fim)) deFora("JÁ ESTAVA NO REBANHO, SEM PESAGEM NO INÍCIO"); continue; }
        I = naEntrada();
        if (saiu) { caso = "d"; F = naSaida(); }
        else if (pB) { caso = "c"; F = { d: pB.d, p: pB.p, o: "PESAGEM" }; }
        else { if (mes(x.entrada) < fim) deFora("ENTROU NO PERÍODO, SEM PESAGEM NO FIM"); continue; }   // entrou no mes do fim sem pesagem: e do proximo periodo
      }
      if (F.d < I.d) { deFora("DATAS FORA DE ORDEM"); estranha(chip, n + 1, "PESO FINAL COM DATA ANTES DO PESO INICIAL", F, I); continue; }
      const dd = dias(I.d, F.d), ganho = Math.round((F.p - I.p) * 1000) / 1000;
      // peso inicial e final no mesmo dia (uma pesagem so): nao da para medir ganho
      if (dd <= 0) { deFora(pA ? "SAIU NO PERÍODO SEM PESO DEPOIS DA PESAGEM DO INÍCIO" : "ENTROU NO PERÍODO E SÓ TEM UMA PESAGEM (SEM PESO DE ENTRADA)"); continue; }
      const esq = Math.abs(ganho) > 40 && (Math.abs(ganho / dd) > 2.5 || -ganho > 0.25 * I.p);
      linhas.push({ chip, n: n + 1, de: info.animais.length, caso, sexo: String(f.sexo || ""), raca: String(f.raca || ""), nasc: String(f.nasc || ""), faixa: faixa(f.nasc, F.d),
        lote: x.loteEntrada || "", dI: I.d, pI: I.p, oI: I.o, dF: F.d, pF: F.p, oF: F.o, ganho, dias: dd, saida: saiu ? x.saida : "", motivoSaida: saiu ? x.motivoSaida : "", estranha: esq });
    }
  }
  for (const l of linhas) if (comEstranha.has(l.chip + "|" + l.n)) l.estranha = true;      // animal com pesagem estranha no periodo
  linhas.sort((a, b) => (a.caso < b.caso ? -1 : a.caso > b.caso ? 1 : (a.chip < b.chip ? -1 : a.chip > b.chip ? 1 : a.n - b.n)));
  return { ok: true, ini, fim, meses, sugestoes, linhas, fora, estranhas, sairamSemPesagem };
}

// Proximo codigo de lote de SAIDA mandada pelo TABLET: T + numero (T06, T07...). Nao usa a numeracao dos lotes do GerBov (283, 284...):
// o GerBov ainda vai usar esses numeros, e um lote do tablet nao pode ficar com o numero de um lote do GerBov.
function proximoCodigoTablet(estado) {
  let maior = 0;
  const olha = (l) => { const m = /^T(\d{1,6})$/.exec(String(l && l.codigo != null ? l.codigo : "").trim().toUpperCase()); if (m) { const n = parseInt(m[1], 10); if (n > maior) maior = n; } };
  for (const campo of ["entradasLotes", "saidasLotes", "nascimentosLotes"]) for (const l of (Array.isArray(estado[campo]) ? estado[campo] : [])) olha(l);
  for (const l of ((estado.arquivo && Array.isArray(estado.arquivo.lotes)) ? estado.arquivo.lotes : [])) olha(l);   // numero de lote T guardado no arquivo tambem nao volta a ser usado
  return "T" + String(maior + 1).padStart(2, "0");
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
        nascFoto: nascFotoResumo(estado),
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
      return json({ ok: true, animais: l.animais || [], semChip: Array.isArray(l.semChip) ? l.semChip : [], comprador: l.comprador || "", motivo: l.motivo || "", data: l.data || "", historico: Array.isArray(l.historico) ? l.historico : [] });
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
        let adicionados = 0;
        // Lote de SAIDA do tablet pode ter animal SEM CHIP (so o peso, em semChip): eles continuam no lote e na quantidade.
        if (Array.isArray(c.animais)) {
          const doTablet = {};   // peso que o tablet pegou de cada animal (lotes de saida do GerBov): continua guardado ao editar
          for (const a of (Array.isArray(l.animais) ? l.animais : [])) if (a && a.pesoTablet != null) doTablet[a.chip] = a.pesoTablet;
          const lista = normalizaAnimais(c.animais);
          // ADICIONAR CHIP (30/12/2026): chip que nao estava no lote. Numa SAIDA ele so entra se for de animal ATIVO, e o animal sai
          // com a data, o motivo e o cliente do lote. Se algum for recusado, volta o aviso e NADA e gravado.
          if (fonte === "saida") {
            const jaNoLote = new Set((Array.isArray(l.animais) ? l.animais : []).map((a) => String(a && a.chip)));
            // o mesmo chip nao pode aparecer mais vezes na lista do que ja aparecia (nao deixa repetir um chip que ja e do lote)
            const vezes = (arr) => { const m = new Map(); for (const a of arr) { const k = String(a && a.chip); m.set(k, (m.get(k) || 0) + 1); } return m; };
            const tinha = vezes(Array.isArray(l.animais) ? l.animais : []);
            const repetidos = [...vezes(lista)].filter(([chip, n]) => n > 1 && jaNoLote.has(chip) && n > (tinha.get(chip) || 0)).map(([chip]) => chip + " — JÁ ESTÁ NESTE LOTE");
            if (repetidos.length) return json({ erro: "CHIP REPETIDO NO LOTE", detalhes: repetidos }, 400);
            const novos = lista.filter((a) => !jaNoLote.has(a.chip));
            if (novos.length) {
              const quem = String(body.usuario == null ? "" : body.usuario).trim().toUpperCase().slice(0, 60) || "NÃO INFORMADO";
              const r = adicionarChipsNaSaida(estado, l, novos, quem, new Date().toISOString());
              if (!r.ok) return json(r, 400);
              adicionados = r.adicionados;
            }
          }
          l.animais = lista;
          for (const a of l.animais) if (doTablet[a.chip] != null) a.pesoTablet = doTablet[a.chip];
          l.qtd = l.animais.length + (Array.isArray(l.semChip) ? l.semChip.length : 0);
        }
        else if (c.qtd != null) l.qtd = Number(c.qtd) || 0;
        if (fonte === "saida" && String(l.comprador || "") !== compradorAntes) aplicarClienteNosAnimaisDoLote(estado, l);
        await salvar(env, fazenda, estado);
        return json(adicionados ? { ok: true, adicionados } : { ok: true });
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

    // GANHO DE PESO entre duas pesagens gerais (aba GANHO 6 MESES): a conta por ANIMAL, com as linhas pro Excel.
    if (request.method === "GET" && url.pathname === "/curral/ganho") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      const estado = await carregar(env, fazendaDe(url, null));
      const r = ganhoDePeso(estado, String(url.searchParams.get("ini") || ""), String(url.searchParams.get("fim") || ""));
      return json(r, r.ok ? 200 : 400);
    }
    // HISTORICO DO CHIP: os animais que ja usaram o chip, cada um com a entrada, a saida e as pesagens dele.
    if (request.method === "GET" && url.pathname === "/curral/chip-historico") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      const chip = String(url.searchParams.get("chip") || "").replace(/\D/g, "");
      if (chip.length < 8) return json({ erro: "DIGITE O NÚMERO DO CHIP" }, 400);
      const h = historicoDoChip(await carregar(env, fazendaDe(url, null)), chip);
      if (!h) return json({ erro: "CHIP SEM REGISTRO NO CURRAL" }, 404);
      return json(Object.assign({ ok: true }, h));
    }

    // NASCIMENTO COM FOTO: a foto guardada (do chip do bezerro ou do chip da mae)
    if (request.method === "GET" && url.pathname === "/curral/nasc-foto-imagem") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      const id = nfIdLimpo(url.searchParams.get("id"));
      const foto = id ? await env.SYNC.get(nfChaveFoto(fazendaDe(url, null), id, url.searchParams.get("qual")), "arrayBuffer") : null;
      if (!foto) return json({ erro: "foto não encontrada" }, 404);
      return new Response(foto, { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=86400", "x-content-type-options": "nosniff" } });
    }
    // NASCIMENTO COM FOTO: a conferencia no computador (DAR ENTRADA COMO NASCIMENTO ou COM PROBLEMA)
    if (request.method === "POST" && (url.pathname === "/curral/nasc-foto-lancar" || url.pathname === "/curral/nasc-foto-problema")) {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      let body;
      try { body = await request.json(); } catch { return json({ erro: "json inválido" }, 400); }
      const fazenda = fazendaDe(url, body);
      const estado = await carregar(env, fazenda);
      const r = url.pathname === "/curral/nasc-foto-lancar" ? lancarNascimentoFoto(estado, body || {}) : problemaNascimentoFoto(estado, body || {});
      if (!r.ok) { const status = r.status || 400; delete r.status; return json(r, status); }
      await salvar(env, fazenda, estado);
      return json(r);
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
        // NASCIMENTO COM FOTO (30/12/2026): nao entra no rebanho agora. Guarda as fotos e poe na lista PARA CONFERIR.
        if (body.tipo === "nascimento_foto") {
          const r = await receberNascimentoFoto(env, fazenda, estado, body, envioId);
          if (r.erro) return json(r, 400);
          if (envioId) {
            estado.envios.push(envioId);
            if (estado.envios.length > 500) estado.envios = estado.envios.slice(-500);
          }
          await salvar(env, fazenda, estado);
          return json({ ok: true, recebidos: r.n });
        }
        // SAIDA do aplicativo: o numero do lote e dado pelo SERVIDOR, com a letra T na frente (T06, T07...), pra nao pegar um
        // numero que o GerBov ainda vai usar. O numero que o aplicativo mandou (02, 03...) fica guardado em codigoApp.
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
