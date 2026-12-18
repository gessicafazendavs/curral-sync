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
var MENUS=[["entrada","ENTRADA"],["saida","SAÍDA"],["nascimento","NASCIMENTO"],["pesagem","PESAGEM"],["contagem","CONTAGEM"],["contagemsimples","CONTAGEM SIMPLES"],["manejo","MANEJO"],["estoque","TOTAL DE ANIMAIS"],["gmd","GMD"]];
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
function aplicarFiltros(){var tb=document.querySelector("#conteudo table");if(!tb)return;var rows=tb.querySelectorAll("tr");if(!rows.length)return;var ths=rows[0].querySelectorAll("th");var idx={};for(var k=0;k<ths.length;k++)idx[(ths[k].textContent||"").trim().toUpperCase()]=k;function gv(id){var e=document.getElementById(id);return e?(e.value||"").trim().toUpperCase():"";}var fc=gv("fCodigo"),fm=gv("fMotivo"),fco=gv("fComprador"),fr=gv("fRaca"),fre=gv("fResp");var de=document.getElementById("fDe"),ate=document.getElementById("fAte");de=de?de.value:"";ate=ate?ate.value:"";if(document.getElementById("fDe"))localStorage.setItem("filtroDe",de);var fsit=(document.getElementById("fSituacao")||{}).value||"";window.__filtros={codigo:fc,motivo:fm,comprador:fco,raca:fr,responsavel:fre,de:de,ate:ate,situacao:fsit};function cel(row,nome){var i=idx[nome];return i==null?"":((row.children[i]&&row.children[i].textContent)||"").toUpperCase();}function dataRow(row){var i=idx["DATA"];if(i==null)return null;var t=((row.children[i]&&row.children[i].textContent)||"").trim();var p=t.split("/");return (p.length===3&&p[2].length===4)?(p[2]+"-"+p[1]+"-"+p[0]):null;}var nBase=0,nVis=0,qtdeBase=0,ativoBase=0,inativoBase=0;var qi=idx["QTDE"],si=idx["SITUAÇÃO"];for(var r=1;r<rows.length;r++){var row=rows[r];var base=true;if(fc&&cel(row,"CÓDIGO").indexOf(fc)<0)base=false;if(base&&fm&&cel(row,"MOTIVO").indexOf(fm)<0)base=false;if(base&&fco&&cel(row,"COMPRADOR").indexOf(fco)<0)base=false;if(base&&fr&&cel(row,"RAÇA").indexOf(fr)<0)base=false;if(base&&fre&&cel(row,"RESPONSÁVEL").indexOf(fre)<0)base=false;if(base&&(de||ate)){var d=dataRow(row);if(d){if(de&&d<de)base=false;if(ate&&d>ate)base=false;}}var sv=si!=null?cel(row,"SITUAÇÃO").trim():"";if(base){nBase++;if(qi!=null){var v=parseInt((row.children[qi]&&row.children[qi].textContent)||"0",10);if(!isNaN(v))qtdeBase+=v;}if(sv==="ATIVO")ativoBase++;else if(sv==="INATIVO")inativoBase++;}var vis=base;if(vis&&fsit&&fsit!=="Todos"&&si!=null){if(fsit==="Ativos"&&sv!=="ATIVO")vis=false;if(fsit==="Inativos"&&sv!=="INATIVO")vis=false;}if(vis)nVis++;row.style.display=vis?"":"none";}var cds=document.querySelectorAll("#conteudo .cards .card");for(var c=0;c<cds.length;c++){var lab=((cds[c].querySelector("span")||{}).textContent||"").trim().toUpperCase();var st=cds[c].querySelector("strong");if(!st)continue;if(lab.indexOf("ANIMAIS ATIVOS")>=0)st.textContent=(qi!=null?qtdeBase:nBase);else if(lab==="ATIVOS")st.textContent=(si!=null?ativoBase:nBase);else if(lab.indexOf("INATIVOS")>=0)st.textContent=(si!=null?inativoBase:0);else if(lab==="TOTAL")st.textContent=(si!=null?nVis:nBase);else if(lab==="LOTES"||lab==="LANÇAMENTOS"||lab==="SAÍDAS"||lab==="PESADOS")st.textContent=nBase;}}
function buscaBox(){return '<div style="margin:8px 0"><input placeholder="Buscar por código e tecla Enter" value="'+esc(window.__buscaCodigo||"")+'" onchange="window.__buscaCodigo=this.value;render();" style="padding:8px;width:220px">'+(window.__buscaCodigo?' <button onclick="limparBusca()">limpar</button>':'')+'</div>';}
function limparBusca(){window.__buscaCodigo="";render();}
function formCadastro(){var tipos=["COMPRADOR","VENDEDOR","FORNECEDOR","RAÇA","OUTROS"];var ed=window.__editData||{};var resp=window.__editId?(ed.responsavel||""):(localStorage.getItem("cadResp")||"");var opts="";for(var i=0;i<tipos.length;i++){var sel=(ed.tipo===tipos[i])?" selected":"";opts+='<option value="'+tipos[i]+'"'+sel+'>'+tipos[i]+'</option>';}return '<div style="background:#fff;border:1px solid #ddd;border-radius:10px;padding:12px;margin:8px 0;display:grid;gap:8px;max-width:520px"><strong>'+(window.__editId?"Editar cadastro":"Novo cadastro")+'</strong><select id="cadTipo" style="padding:8px">'+opts+'</select><input id="cadNome" placeholder="Nome" value="'+esc(ed.nome||"")+'" style="padding:8px"><input id="cadDoc" placeholder="CPF / CNPJ" value="'+esc(ed.documento||"")+'" style="padding:8px"><input id="cadTel" placeholder="Telefone" value="'+esc(ed.telefone||"")+'" style="padding:8px"><input id="cadObs" placeholder="Observação" value="'+esc(ed.obs||"")+'" style="padding:8px"><input id="cadResp" placeholder="Responsável (seu nome)" value="'+esc(resp)+'" style="padding:8px"><button onclick="salvarCadastro()" style="padding:10px;background:#2E7D32;color:#fff;border:0;border-radius:8px;font-weight:700">'+(window.__editId?"Atualizar":"Salvar cadastro")+'</button>'+(window.__editId?'<button onclick="cancelarEdicao()" style="padding:8px">Cancelar edição</button>':'')+'<span id="cadMsg"></span></div>';}
function cancelarEdicao(){window.__editId=null;window.__editData=null;render();}
function buscaCadastroBox(){return '<input id="buscaCad" oninput="filtrarCadastros(this.value)" placeholder="Pesquisar cadastro (nome)..." style="padding:8px;width:260px;margin:8px 0">';}
function filtrarCadastros(q){q=(q||"").trim().toUpperCase();var tb=document.querySelector("#conteudo table");if(!tb)return;var rows=tb.querySelectorAll("tr");for(var i=1;i<rows.length;i++){var txt=(rows[i].textContent||"").toUpperCase();rows[i].style.display=(!q||txt.indexOf(q)>=0)?"":"none";}}
function editCadastro(id){var lista=D.cadastros||[];var c=null;for(var i=0;i<lista.length;i++){if((lista[i].ts||lista[i].id)===id){c=lista[i];break;}}if(!c)return;window.__editId=id;window.__editData=c;render();window.scrollTo(0,0);}
function salvarCadastro(){var nome=(document.getElementById("cadNome").value||"").trim();var msg=document.getElementById("cadMsg");if(!nome){msg.textContent="Digite o nome.";return;}var resp=(document.getElementById("cadResp").value||"").trim();localStorage.setItem("cadResp",resp);var b={id:window.__editId||"",tipo:document.getElementById("cadTipo").value,nome:nome,documento:(document.getElementById("cadDoc").value||"").trim(),telefone:(document.getElementById("cadTel").value||"").trim(),obs:(document.getElementById("cadObs").value||"").trim(),responsavel:resp};msg.textContent="Salvando...";fetch("/curral/cadastro"+location.search,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(b)}).then(function(r){return r.json();}).then(function(j){if(j&&j.ok){window.__editId=null;window.__editData=null;carregar();}else{msg.textContent="Falha ao salvar.";}}).catch(function(){msg.textContent="Falha ao salvar.";});}
function relatorioLog(tipo){var ev=filtroCodigo(logDe(tipo));ev.sort(function(x,y){var dn=numCodigo(y.codigo)-numCodigo(x.codigo);if(dn!==0)return dn;return (y.data||"").localeCompare(x.data||"");});var fe=(window.__loteEdit&&window.__loteEdit.fonte===tipo)?formEditLote():"";return fe+filtrosBar()+cardsMini([["Lançamentos",ev.length]])+tabela(["Código","Data","Motivo","Responsável","Qtde","Peso total","Ações"],ev.map(function(e){return [esc(e.codigo||""),dt(e.data),esc(e.motivo||""),esc(e.responsavel||""),e.n,kg(e.pesoTotal||0),acoesLote(tipo,e.ts)];}));}
function acoesLote(fonte,key){var k=fonte+"|"+key;return '<button data-lote-edit="'+esc(k)+'" style="padding:3px 8px;margin-right:4px;border:1px solid var(--line);border-radius:6px;background:#fff;cursor:pointer">Editar</button><button data-lote-del="'+esc(k)+'" style="padding:3px 8px;border:0;border-radius:6px;background:var(--red);color:#fff;cursor:pointer">Excluir</button>';}
function acharLote(fonte,key){if(fonte==="entrada")return (D.entradasLotes||[]).filter(function(l){return String(l.codigo)===key;})[0];if(fonte==="saida")return (D.saidasLotes||[]).filter(function(l){return String(l.codigo)===key;})[0];if(fonte==="nascimento")return (D.nascimentosLotes||[]).filter(function(l){return String(l.codigo)===key;})[0];return (D.log||[]).filter(function(e){return e.tipo===fonte&&e.ts===key;})[0];}
function editarLote(fonte,key){var r=acharLote(fonte,key);if(!r){alert("Lote não encontrado.");return;}window.__loteEdit={fonte:fonte,key:key,rec:r,animais:null,comprador:r.comprador||"",motivo:r.motivo||""};if(fonte==="pesagem"||fonte==="contagem"||fonte==="contagemsimples"||fonte==="manejo"){render();window.scrollTo(0,0);return;}var qs=location.search||"?fazenda=VS";fetch("/curral/lote-animais"+qs+"&fonte="+encodeURIComponent(fonte)+"&codigo="+encodeURIComponent(key)).then(function(x){return x.json();}).then(function(j){window.__loteEdit.animais=(j&&j.animais)||[];if(j&&j.comprador!=null)window.__loteEdit.comprador=j.comprador;if(j&&j.motivo!=null)window.__loteEdit.motivo=j.motivo;render();window.scrollTo(0,0);}).catch(function(){window.__loteEdit.animais=[];render();window.scrollTo(0,0);});}
function cancelarLote(){window.__loteEdit=null;render();}
function sincPesos(){var e=window.__loteEdit;if(!e)return;if(e.animais)for(var i=0;i<e.animais.length;i++){var el=document.getElementById("pz_"+i);if(el){var v=(el.value||"").trim();e.animais[i].peso=(v===""?null:(parseFloat(v.replace(",","."))||0));}}var cp=document.getElementById("edComprador");if(cp)e.comprador=cp.value;var m=document.getElementById("edMotivo");if(m)e.motivo=m.value;}
function excluirChip(i){var e=window.__loteEdit;if(!e||!e.animais)return;sincPesos();e.animais.splice(i,1);render();}
function excluirLote(fonte,key){var r=acharLote(fonte,key);var nome=r?(" (código "+(r.codigo||"")+", "+dt(r.data)+")"):"";if(!confirm("EXCLUIR este lote"+nome+"? NÃO tem como desfazer."))return;fetch("/curral/lote-apagar"+location.search,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({fonte:fonte,key:key})}).then(function(r){return r.json();}).then(function(j){if(j&&j.ok){if(window.__loteEdit&&window.__loteEdit.key===key)window.__loteEdit=null;carregar();}else alert("Falha ao excluir.");}).catch(function(){alert("Falha ao excluir.");});}
function formEditLote(){var e=window.__loteEdit;if(!e)return "";var r=e.rec;var isLog=(e.fonte==="pesagem"||e.fonte==="contagem"||e.fonte==="contagemsimples");var semChips=(isLog||e.fonte==="manejo");var h='<div style="background:#fff;border:2px solid var(--green);border-radius:10px;padding:12px;margin:8px 0;display:grid;gap:8px;max-width:640px"><strong>EDITAR LOTE — CÓDIGO '+esc(r.codigo||"")+'</strong>';h+='<label style="display:grid;font-size:12px;gap:2px">Data (dd/mm/aaaa)<input id="edData" value="'+esc(dt(r.data))+'" style="padding:8px"></label>';if(!semChips&&e.fonte!=="nascimento")h+='<label style="display:grid;font-size:12px;gap:2px">Motivo<input id="edMotivo" value="'+esc(e.motivo||"")+'" style="padding:8px"></label>';if(e.fonte==="entrada"||e.fonte==="saida")h+='<label style="display:grid;font-size:12px;gap:2px">'+(e.fonte==="saida"?"Comprador (cliente)":"Fornecedor")+'<input id="edComprador" value="'+esc(e.comprador||"")+'" style="padding:8px"></label>';if(semChips){h+='<label style="display:grid;font-size:12px;gap:2px">Quantidade<input id="edQtd" type="number" value="'+esc(isLog?(r.n||0):(r.qtd||0))+'" style="padding:8px"></label>';}else{var an=e.animais;if(an==null){h+='<div class="empty">Carregando chips…</div>';}else{h+='<div style="font-size:12px;color:var(--muted)">CHIPS DO LOTE ('+an.length+') — edite o peso ou exclua um por um</div><div style="max-height:340px;overflow:auto;border:1px solid var(--line);border-radius:8px"><table style="margin:0"><tr><th>#</th><th>Chip</th><th>Peso (kg)</th><th>Ação</th></tr>';for(var i=0;i<an.length;i++){var _pz=an[i].peso;if(_pz==null||_pz===""){var _am=(D.animais||{})[an[i].chip];if(_am&&_am.peso!=null&&_am.peso!=="")_pz=_am.peso;}h+='<tr><td>'+(i+1)+'</td><td>'+esc(an[i].chip)+'</td><td><input id="pz_'+i+'" type="number" step="0.001" value="'+esc(_pz==null?"":_pz)+'" style="width:96px;padding:4px"></td><td><button data-chip-del="'+i+'" style="background:var(--red);color:#fff;border:0;border-radius:6px;padding:3px 8px;cursor:pointer">Excluir</button></td></tr>';}h+='</table></div>';}}h+='<div><button onclick="salvarLote()" style="padding:9px 14px;background:var(--green);color:#fff;border:0;border-radius:8px;font-weight:700;cursor:pointer">Salvar</button> <button onclick="cancelarLote()" style="padding:9px 14px;cursor:pointer">Cancelar</button> <span id="edMsg"></span></div></div>';return h;}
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
function plaquinhaPasto(mm){return '<span style="display:inline-block;background:var(--green);color:#fff;font-weight:700;padding:5px 14px;border-radius:7px;border:2px solid #0a3d23;letter-spacing:1px;box-shadow:0 2px 4px rgba(0,0,0,.25)">VS '+mm+'</span>';}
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
function render(){
 var _soLeitura=(atual==="iatf"||atual==="confinamento"||atual==="embrioes"||atual==="prenhas");
 var _hd=document.querySelector("header");if(_hd)_hd.style.display=_soLeitura?"none":"";
 var _tpTabs=document.getElementById("tabs");if(_tpTabs)_tpTabs.style.display=_soLeitura?"none":"";
 var t=document.getElementById("tabs");t.innerHTML="";
 MENUS.forEach(function(m){var b=document.createElement("button");b.className="tab"+(m[0]===atual?" on":"");b.textContent=m[1];b.onclick=function(){atual=m[0];render();};t.appendChild(b);});
 var tb=document.getElementById("tabsbot");if(tb){tb.innerHTML="";MENUS_BOT.forEach(function(m){var b=document.createElement("button");b.className="tab"+(m[0]===atual?" on":"");b.textContent=m[1];b.onclick=function(){atual=m[0];render();window.scrollTo(0,0);};tb.appendChild(b);});}
 var c=document.getElementById("conteudo");var an=animaisArr();var h="";
 if(atual==="entrada"){var EL=(D.entradasLotes||[]);if(EL.length){var elf=EL.slice().sort(function(x,y){return (y.data||"").localeCompare(x.data||"")||(numCodigo(y.codigo)-numCodigo(x.codigo));});var totQ=EL.reduce(function(s,l){return s+(Number(l.qtd)||0);},0);h=(window.__loteEdit&&window.__loteEdit.fonte==="entrada"?formEditLote():"")+filtrosBar()+cardsMini([["Lotes",EL.length],["Animais",totQ]])+tabela(["Código","Data","Motivo","Qtde","Ações"],elf.map(function(l){return [esc(l.codigo),dt(l.data),esc(l.motivo||""),(Number(l.qtd)||0),acoesLote("entrada",String(l.codigo))];}));}else{var at=filtroCodigo(an.filter(function(a){return a.entrada&&!a.saida;}));var ge=agruparCodigo(at,"entrada");h=filtrosBar()+cardsMini([["Animais ativos",at.length],["Lotes",ge.length]])+tabela(["Código","Data","Motivo","Comprador","Raça","Responsável","Qtde","Peso total"],ge.map(function(g){return [esc(g.codigo),dt(g.data),esc(g.motivo||""),esc(g.comprador||""),esc(g.raca||""),esc(g.responsavel||""),g.qtde,kg(g.total)];}));}}
 else if(atual==="saida"){var SL=(D.saidasLotes||[]);if(SL.length){var slf=SL.slice().sort(function(x,y){return (y.data||"").localeCompare(x.data||"")||(numCodigo(y.codigo)-numCodigo(x.codigo));});var totS=SL.reduce(function(s,l){return s+(Number(l.qtd)||0);},0);h=(window.__loteEdit&&window.__loteEdit.fonte==="saida"?formEditLote():"")+filtrosBar()+cardsMini([["Lotes",SL.length],["Animais",totS]])+tabela(["Código","Data","Motivo","Qtde","Ações"],slf.map(function(l){return [esc(l.codigo),dt(l.data),esc(l.motivo||""),(Number(l.qtd)||0),acoesLote("saida",String(l.codigo))];}));}else{var sa=filtroCodigo(an.filter(function(a){return a.saida;}));var gs=agruparCodigo(sa,"saida");h=filtrosBar()+cardsMini([["Saídas",sa.length],["Lotes",gs.length]])+tabela(["Código","Data","Comprador","Responsável","Qtde","Peso total"],gs.map(function(g){return [esc(g.codigo),dt(g.data),esc(g.comprador||""),esc(g.responsavel||""),g.qtde,kg(g.total)];}));}}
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
document.addEventListener("click",function(ev){var t=ev.target;if(t&&t.getAttribute){var id=t.getAttribute("data-edit");if(id)editCadastro(id);var le=t.getAttribute("data-lote-edit");if(le){var a=le.split("|");editarLote(a[0],a.slice(1).join("|"));}var ld=t.getAttribute("data-lote-del");if(ld){var b=ld.split("|");excluirLote(b[0],b.slice(1).join("|"));}var cd=t.getAttribute("data-chip-del");if(cd!=null&&cd!=="")excluirChip(parseInt(cd,10));var ie=t.getAttribute("data-iatf-edit");if(ie)editarIatf(ie);var idl=t.getAttribute("data-iatf-del");if(idl)excluirIatf(idl);var lx=t.getAttribute("data-lote-xls");if(lx)baixarLoteExcel(lx);}});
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
      if (a.peso != null) atual.peso = a.peso;
      if (!atual.entrada) atual.entrada = data;
    }
    if (codigoLote) atual.codigo = codigoLote;
    if (obsLote) atual.obs = obsLote;
    if (respLote) atual.responsavel = respLote;
    if (compradorLote) atual.comprador = compradorLote;
    const racaAnimal = a && a.raca ? String(a.raca) : "";
    if (racaAnimal || racaLote) atual.raca = racaAnimal || racaLote;
    if (a && a.peso != null && a.peso !== "") {
      const pnum = parseFloat(String(a.peso).replace(",", "."));
      if (!isNaN(pnum)) {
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
        log: estado.log || [],
        animais: estado.animais || {},
        cadastros: estado.cadastros || [],
        saidas: estado.saidas || [],
        entradasLotes: (estado.entradasLotes || []).map(loteResumo),
        saidasLotes: (estado.saidasLotes || []).map(loteResumo),
        nascimentosLotes: (estado.nascimentosLotes || []).map(loteResumo),
        manejosLotes: (estado.manejosLotes || []).map(loteResumo),
        alertas: calcularAlertas(estado),
        chips: chipsAtivos(estado),
      });
    }

    // Diagnóstico (somente leitura): marcações de ultrassom gravadas nos chips de cada lote do IATF.
    if (request.method === "GET" && url.pathname === "/curral/ultra-diagnostico") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      const fazenda = fazendaDe(url, null);
      const estado = await carregar(env, fazenda);
      const ultra = estado.ultra || {};
      const emLote = new Set();
      const lotes = {};
      for (const [lote, l] of Object.entries(estado.iatf || {})) {
        const chips = Array.isArray(l.animais) ? l.animais : [];
        const comUltrassom = [];
        for (const chip of chips) {
          emLote.add(chip);
          const h = Array.isArray(ultra[chip]) ? ultra[chip] : [];
          if (h.length) comUltrassom.push({ chip, hist: h });
        }
        lotes[lote] = { implante: l.implante || "", hormonio: l.hormonio || "", inseminacao: l.inseminacao || "", ultrassom: l.ultrassom || "", animais: chips.length, comUltrassom };
      }
      const fora = [];
      const porData = {};
      let marcacoes = 0;
      for (const [chip, h] of Object.entries(ultra)) {
        const hist = Array.isArray(h) ? h : [];
        marcacoes += hist.length;
        for (const e of hist) { const k = String(e && e.d) + " " + String(e && e.r); porData[k] = (porData[k] || 0) + 1; }
        if (!emLote.has(chip) && hist.length) fora.push({ chip, hist });
      }
      return json({ ok: true, fazenda, lotes, chipsComUltrassom: Object.keys(ultra).length, marcacoes, porData, foraDeLoteTotal: fora.length, foraDeLote: fora.slice(0, 60) });
    }

    // Manutenção pontual (18/12/2026, pedido do Valmir): tira as duas marcações de PRENHA de teste (ultrassom de 16/12,
    // antes da inseminação) dos chips 963000405830325 (lote 07) e 963000405830357 (lote 05). NÃO mexe nos lotes.
    // Roda uma vez só, confere os dados antes e guarda uma cópia do estado.
    if (request.method === "GET" && url.pathname === "/curral/manutencao-prenhas-teste-20261218") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      const marca = "manutencao:prenhas-teste-20261218";
      const feito = await env.SYNC.get(marca);
      if (feito) return json({ ok: true, jaFeito: true, relatorio: JSON.parse(feito) });
      const chave = "estado:VS";
      const alvos = [["963000405830325", "07"], ["963000405830357", "05"]];
      const confere = (estado) => {
        for (const [chip, lote] of alvos) {
          const l = (estado.iatf || {})[lote];
          const h = (estado.ultra || {})[chip];
          if (!l || !Array.isArray(l.animais) || !l.animais.includes(chip) || !Array.isArray(h) || h.length !== 1 || h[0].d !== "2026-12-16" || h[0].r !== "prenha") return { chip, lote, hist: h || null };
        }
        return null;
      };
      const copia = await env.SYNC.get(chave);
      if (!copia) return json({ ok: false, erro: "estado não encontrado" }, 404);
      let problema = confere(JSON.parse(copia));
      if (problema) return json({ ok: false, erro: "os dados não batem com o esperado; nada foi alterado", problema }, 409);
      const quando = new Date().toISOString();
      const chaveCopia = "backup:estado:VS:" + quando;
      await env.SYNC.put(chaveCopia, copia);
      // relê na hora de gravar, pra não passar por cima de lançamento que chegou nesse meio tempo
      const estado = JSON.parse(await env.SYNC.get(chave));
      problema = confere(estado);
      if (problema) return json({ ok: false, erro: "os dados mudaram; nada foi alterado", problema }, 409);
      const removidas = [];
      for (const [chip, lote] of alvos) { removidas.push({ chip, lote, marcacao: estado.ultra[chip][0] }); delete estado.ultra[chip]; }
      await env.SYNC.put(chave, JSON.stringify(estado));
      const relatorio = { quando, removidas, copia: chaveCopia };
      await env.SYNC.put(marca, JSON.stringify(relatorio));
      return json({ ok: true, relatorio });
    }

    if (request.method === "GET" && url.pathname === "/curral/lote-animais") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      const fazenda = fazendaDe(url, null);
      const estado = await carregar(env, fazenda);
      const fonte = String(url.searchParams.get("fonte") || "");
      const codigo = String(url.searchParams.get("codigo") || "");
      const campo = CAMPO_LISTA[fonte];
      if (!campo) return json({ ok: true, animais: [], comprador: "", motivo: "" });
      const l = (estado[campo] || []).filter((x) => String(x.codigo) === codigo)[0];
      if (!l) return json({ erro: "lote não encontrado" }, 404);
      return json({ ok: true, animais: l.animais || [], comprador: l.comprador || "", motivo: l.motivo || "", data: l.data || "" });
    }

    if (request.method === "GET" && url.pathname === "/cadastros") {
      if (!env.SYNC) return json({ erro: "armazenamento indisponível" }, 503);
      const fazenda = fazendaDe(url, null);
      const estado = await carregar(env, fazenda);
      return json({ ok: true, cadastros: estado.cadastros || [] });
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
        if (c.comprador != null) l.comprador = String(c.comprador);
        if (Array.isArray(c.animais)) { l.animais = normalizaAnimais(c.animais); l.qtd = l.animais.length; }
        else if (c.qtd != null) l.qtd = Number(c.qtd) || 0;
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
        aplicarManejo(estado, body);
        const somaPesoLog = (Array.isArray(body.animais) ? body.animais : []).reduce(function (s, a) {
          const p = parseFloat(String(a && a.peso).replace(",", "."));
          return s + (isNaN(p) ? 0 : p);
        }, 0);
        estado.log.push({
          tipo: body.tipo || "", lote: String(body.lote || ""), data: String(body.data || ""),
          codigo: String(body.codigo || ""), motivo: String(body.motivo || ""), responsavel: String(body.responsavel || ""),
          comprador: String(body.comprador || ""), raca: String(body.raca || ""),
          pesoTotal: somaPesoLog,
          n: Array.isArray(body.animais) ? body.animais.length : 0, ts: new Date().toISOString(),
        });
        if (estado.log.length > 1000) estado.log = estado.log.slice(-1000);
        await salvar(env, fazenda, estado);
        return json({ ok: true, alertas: calcularAlertas(estado) });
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
