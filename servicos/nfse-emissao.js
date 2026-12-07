// Painel do dono — 🚀 EMISSÃO REAL DE NFS-e (Nuvem Fiscal) — fase 2 do app dos parceiros do BH.
// Só aparece quando config.js tem NFSE_EMISSAO: { funcao: "nfse-emitir" } (o gerar.mjs liga pelo arquivo do parceiro).
// O app NÃO guarda credencial nenhuma: tudo passa pela Edge Function do Supabase do prestador (parceiros-bh/funcoes/nfse-emitir.ts),
// que é quem fala com a Nuvem Fiscal. Certificado e senhas só são enviados, nunca ficam em rascunho/memória do aparelho.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var CFG = (A.CFG && A.CFG.NFSE_EMISSAO) || null, FN = (CFG && CFG.funcao) || "nfse-emitir";
  var REFS = "age_nfse_ref_v1";   // referência da tentativa em aberto de cada nota: impede emitir em dobro se a tela fechar no meio
  var IBGE = { "BELO HORIZONTE/MG": "3106200", "CONTAGEM/MG": "3118601", "BETIM/MG": "3106705", "IBIRITE/MG": "3129806" };
  var ROT = { enviando: ["⏳ Enviando", "atencao"], falhou: ["❌ Não enviada", "critico"], processando: ["⏳ Processando", "atencao"], autorizada: ["✅ Autorizada", "bom"],
    negada: ["❌ Negada", "critico"], erro: ["❌ Erro", "critico"], cancelada: ["🚫 Cancelada", ""], substituida: ["🔁 Substituída", ""] };
  function dig(t) { return String(t || "").replace(/\D/g, ""); }
  function semAc(t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function chaveMun(m) { return semAc(m).toUpperCase().replace(/\s+/g, " ").replace(/\s*[\/-]\s*([A-Z]{2})$/, "/$1").trim(); }
  function lerLS(k) { try { return JSON.parse(localStorage.getItem(k) || "{}") || {}; } catch (e) { return {}; } }
  function gravarLS(k, o) { try { localStorage.setItem(k, JSON.stringify(o)); } catch (e) { /* sem armazenamento */ } }
  function selo(st) { var r = ROT[st] || [st || "?", ""]; return '<span class="selo ' + r[1] + '">' + esc(r[0]) + "</span>"; }
  function msgs(n) { return (n && n.mensagens || []).map(function (m) { return [m.codigo, m.descricao, m.correcao && "Correção: " + m.correcao].filter(Boolean).join(" — "); }).filter(Boolean); }
  function buscar(url) {
    var ctl = window.AbortController ? new AbortController() : null, t = ctl ? setTimeout(function () { ctl.abort(); }, 8000) : null;
    return fetch(url, ctl ? { signal: ctl.signal } : {}).then(function (r) { if (t) clearTimeout(t); return r.ok ? r.json() : null; }).catch(function () { if (t) clearTimeout(t); return null; });
  }

  // Chama a função do Supabase. Erro vem com a mensagem da função e as marcas dela (incerto, aguarde...).
  function chamar(P, corpo) {
    return P.sb.functions.invoke(FN, { body: corpo }).then(function (r) {
      if (!r.error) return r.data;
      var cx = r.error.context;
      return (cx && cx.json ? cx.json().catch(function () { return {}; }) : Promise.resolve({})).then(function (j) {
        var e = new Error(j.erro || (cx && cx.status === 404 ? "A função de emissão (" + FN + ") não está publicada no Supabase." : r.error.message) || "Falha ao falar com o servidor.");
        e.dados = j; throw e;
      });
    });
  }

  // código IBGE (7 números) de "Cidade/UF": tabela curta + consulta pública ao IBGE
  var cacheUf = {};
  function ibgeDe(mun) {
    var k = chaveMun(mun), m = k.match(/^(.+)\/([A-Z]{2})$/);
    if (IBGE[k]) return Promise.resolve(IBGE[k]);
    if (!m) return Promise.resolve("");
    var p = cacheUf[m[2]] || (cacheUf[m[2]] = buscar("https://servicodados.ibge.gov.br/api/v1/localidades/estados/" + m[2] + "/municipios"));
    return p.then(function (ls) {
      if (!ls) { delete cacheUf[m[2]]; return ""; }
      var a = ls.filter(function (x) { return chaveMun(x.nome) === m[1]; })[0];
      return a ? String(a.id) : "";
    });
  }
  // endereço pela Receita (BrasilAPI): { cep, xLgr, nro, xCpl, xBairro, cMun, cidade, uf, razao, fantasia, email, fone }
  function porCnpj(cnpj) {
    var c = dig(cnpj);
    if (c.length !== 14) return Promise.resolve(null);
    return buscar("https://brasilapi.com.br/api/cnpj/v1/" + c).then(function (j) {
      if (!j || !j.razao_social) return null;
      var tipo = j.descricao_tipo_de_logradouro || "", rua = [tipo && !new RegExp("^" + tipo, "i").test(j.logradouro || "") ? tipo : "", j.logradouro].filter(Boolean).join(" ");
      var o = { cep: dig(j.cep), xLgr: rua, nro: String(j.numero || "").trim() || "S/N", xCpl: j.complemento || "", xBairro: j.bairro || "", cMun: dig(j.codigo_municipio_ibge), cidade: j.municipio || "", uf: j.uf || "",
        razao: String(j.razao_social).trim(), fantasia: String(j.nome_fantasia || "").trim(), email: String(j.email || "").trim().toLowerCase(), fone: dig(j.ddd_telefone_1) };
      if (o.cMun.length === 7 || o.cep.length !== 8) return o;
      return buscar("https://viacep.com.br/ws/" + o.cep + "/json/").then(function (v) { if (v && v.ibge) o.cMun = dig(v.ibge); return o; });
    });
  }

  function aviso(st) {
    if (!st) return "";
    return st.ambiente === "producao"
      ? '<div class="aviso">🟢 <b>PRODUÇÃO</b>: a nota emitida aqui <b>vale de verdade</b> (valor fiscal). Confira tudo antes.</div>'
      : '<div class="aviso">🧪 <b>HOMOLOGAÇÃO (teste)</b>: a nota emitida aqui <b>não tem valor fiscal</b> e não entra no resultado.</div>';
  }
  function falta(st) {
    var f = [];
    if (!st.empresa) f.push("cadastrar a empresa");
    if (!st.config) f.push("configurar a NFS-e (série e número do RPS)");
    var cred = st.cidade && st.cidade.credenciais || [];
    if (!st.certificado && (!cred.length || cred.indexOf("certificado") >= 0)) f.push("enviar o certificado digital A1");
    if (st.certificado && st.certificado.validade && new Date(st.certificado.validade) < new Date()) f.push("trocar o certificado digital (venceu em " + A.data(st.certificado.validade) + ")");
    return f;
  }

  function abrirPdf(P, id, botao) {
    var w = window.open("", "_blank");   // abre já no toque (senão o navegador bloqueia)
    A.ocupado(botao, true, "Abrindo...");
    chamar(P, { acao: "pdf", id: id }).then(function (dados) {
      A.ocupado(botao, false);
      var url = URL.createObjectURL(new Blob([dados], { type: "application/pdf" }));
      if (w) w.location.href = url;
      else { var a = document.createElement("a"); a.href = url; a.download = "nfse.pdf"; document.body.appendChild(a); a.click(); a.remove(); }
      setTimeout(function () { URL.revokeObjectURL(url); }, 120000);
    }).catch(function (e) { A.ocupado(botao, false); if (w) w.close(); A.avisar(e.message, "erro"); });
  }

  function htmlNota(n) {
    var m = msgs(n);
    return '<div class="linha"><span>' + selo(n.status) + (n.ambiente === "homologacao" ? ' <span class="selo">🧪 teste</span>' : "") + "</span><b class=\"dir\">" + (n.numero ? "nº " + esc(n.numero) : "") + "</b></div>" +
      '<div class="mudo peq">' + esc(n.tomador_nome || "") + " · " + A.dinheiro(n.valor) + (n.codigo_verificacao ? " · cód. verificação " + esc(n.codigo_verificacao) : "") + "</div>" +
      (m.length ? '<div class="aviso erro" style="margin-top:6px">' + m.map(esc).join("<br>") + "</div>" : "");
  }

  // d: { documento, nome, endereco, municipio, codigo, descricao, valor, iss, retido, data }. aoAutorizar(nota): botão "Registrar no resultado", só para nota de PRODUÇÃO autorizada.
  function emitir(P, d, aoAutorizar) {
    var doc = dig(d.documento), valor = Math.round(Number(d.valor) * 100) / 100, p = Number(d.iss) || 0;
    var assinatura = [doc, valor.toFixed(2), d.data, dig(d.codigo)].join("|"), st = null, refs = lerLS(REFS);
    var ref = refs[assinatura] || (refs[assinatura] = "nf-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8));
    Object.keys(refs).slice(0, -30).forEach(function (k) { delete refs[k]; });
    gravarLS(REFS, refs);
    function novaRef() { var o = lerLS(REFS); delete o[assinatura]; gravarLS(REFS, o); }
    var j = A.janela(
      '<div id="ne-st"><p class="mudo">Conferindo a configuração da emissão...</p></div>' +
      '<div class="cartao"><div class="linha"><span>' + esc(d.nome) + '</span><b class="dir">' + A.dinheiro(valor) + "</b></div>" +
      '<div class="mudo peq">CNPJ/CPF ' + esc(d.documento) + " · serviço " + esc(d.codigo) + " · ISS " + String(p).replace(".", ",") + "%" + (d.retido ? " retido pelo cliente" : "") + " · competência " + A.data(d.data + "T12:00:00") + "</div></div>" +
      '<h3>Endereço do cliente (sai na nota)</h3>' +
      '<div class="duas"><div><label for="ne-cep">CEP</label><input id="ne-cep" inputmode="numeric" maxlength="9"></div><div><label for="ne-cmun">Código IBGE do município do cliente</label><input id="ne-cmun" inputmode="numeric" maxlength="7"></div></div>' +
      '<label for="ne-rua">Rua / avenida</label><input id="ne-rua" maxlength="255">' +
      '<div class="duas"><div><label for="ne-nro">Número</label><input id="ne-nro" maxlength="60"></div><div><label for="ne-bairro">Bairro</label><input id="ne-bairro" maxlength="60"></div></div>' +
      '<div class="duas"><div><label for="ne-cpl">Complemento (opcional)</label><input id="ne-cpl" maxlength="156"></div><div><label for="ne-email">E-mail do cliente (opcional)</label><input id="ne-email" type="email" maxlength="80"></div></div>' +
      '<p class="mudo peq" id="ne-end-msg" style="margin:0"></p>' +
      '<h3>Local do serviço e ISS</h3>' +
      '<div class="duas"><div><label for="ne-loc">Código IBGE de onde o serviço foi feito' + (d.municipio ? " (" + esc(d.municipio) + ")" : "") + '</label><input id="ne-loc" inputmode="numeric" maxlength="7"></div>' +
      '<div><label for="ne-inc">ISS devido em</label><select id="ne-inc"><option value="loc">Município onde o serviço foi feito</option><option value="sede">Município da minha empresa (sede)</option></select></div></div>' +
      '<label for="ne-ctm">Código de tributação municipal (opcional, só se a prefeitura exigir)</label><input id="ne-ctm" maxlength="20">' +
      '<div id="ne-res"></div>' +
      '<div class="acoes"><button class="prim" id="ne-ok" type="button" disabled>🚀 Emitir a nota agora</button><button id="ne-cfg" type="button">⚙️ Configuração e notas emitidas</button></div>' +
      '<p class="mudo peq">Códigos, ISS e local de incidência: confirme com o contador antes de emitir em produção.</p>', { titulo: "🚀 Emitir NFS-e · " + String(d.nome || "").slice(0, 40), larga: true, aoFechar: function () { vivo = false; } });   // o nome no título separa o rascunho de cada cliente
    var el = j.el, vivo = true;
    function vazio(id) { return !$("#" + id, el).value.trim(); }
    function preencher(e) {
      if (!e) return;
      [["ne-cep", e.cep], ["ne-cmun", e.cMun], ["ne-rua", e.xLgr], ["ne-nro", e.nro], ["ne-bairro", e.xBairro], ["ne-cpl", e.xCpl], ["ne-email", e.email]].forEach(function (x) { if (x[1] && vazio(x[0])) $("#" + x[0], el).value = x[1]; });
    }
    if (doc.length === 14) {
      $("#ne-end-msg", el).textContent = "Buscando o endereço pelo CNPJ...";
      porCnpj(doc).then(function (e) { if (!vivo) return; preencher(e); $("#ne-end-msg", el).textContent = e ? "Endereço preenchido pelo CNPJ (Receita): confira." : "Não achei o endereço pelo CNPJ: preencha à mão" + (d.endereco ? " (" + d.endereco + ")." : "."); });
    } else if (d.endereco) $("#ne-end-msg", el).textContent = "Endereço do cadastro: " + d.endereco;
    ibgeDe(d.municipio).then(function (c) { if (vivo && c && vazio("ne-loc")) $("#ne-loc", el).value = c; });
    $("#ne-cfg", el).onclick = function () { painel(P); };
    chamar(P, { acao: "status" }).then(function (s) {
      if (!vivo) return;
      st = s; var f = falta(s);
      $("#ne-st", el).innerHTML = aviso(s) + (f.length ? '<div class="aviso erro">Antes de emitir, falta: <b>' + f.map(esc).join("; ") + "</b>. Toque em ⚙️ Configuração.</div>" : "");
      $("#ne-ok", el).disabled = !!f.length;
    }).catch(function (e) { if (vivo) $("#ne-st", el).innerHTML = '<div class="aviso erro">' + esc(e.message) + "</div>"; });

    function mostrar(n) {
      if (!vivo) return;
      var final = n.status === "autorizada" || n.status === "negada" || n.status === "erro" || n.status === "cancelada";
      $("#ne-res", el).innerHTML = '<div class="cartao" style="margin-top:10px">' + htmlNota(n) +
        '<div class="acoes">' + (n.status === "autorizada" ? '<button class="peq" id="ne-pdf" type="button">📄 Abrir o PDF</button>' + (n.link_url ? '<a class="botao peq" target="_blank" rel="noopener" href="' + esc(n.link_url) + '">🌐 Ver na prefeitura</a>' : "") : "") +
        (n.status === "autorizada" && n.ambiente === "producao" && aoAutorizar ? '<button class="peq prim" id="ne-reg" type="button">✅ Registrar no resultado</button>' : "") +
        (final ? "" : '<button class="peq" id="ne-cons" type="button">🔄 Consultar</button>') + "</div></div>";
      if ($("#ne-reg", el)) $("#ne-reg", el).onclick = function () { j.fechar(); aoAutorizar(n); };
      if ($("#ne-pdf", el)) $("#ne-pdf", el).onclick = function () { abrirPdf(P, n.id, this); };
      if ($("#ne-cons", el)) $("#ne-cons", el).onclick = function () { var b = this; A.ocupado(b, true, "Consultando..."); chamar(P, { acao: "consultar", id: n.id }).then(function (r) { tratar(r.nota); }).catch(function (e) { A.ocupado(b, false); A.avisar(e.message, "erro"); }); };
    }
    var voltas = 0;
    function tratar(n) {
      mostrar(n);
      var b = $("#ne-ok", el);
      if (n.status === "processando" && voltas++ < 8) {   // a prefeitura ainda não respondeu: consulta sozinho por uns 30 segundos
        setTimeout(function () { if (vivo) chamar(P, { acao: "consultar", id: n.id }).then(function (r) { tratar(r.nota); }).catch(function () { A.ocupado(b, false); b.disabled = true; }); }, 4000);
        return;
      }
      A.ocupado(b, false);
      if (n.status === "negada" || n.status === "erro") {
        ref = "nf-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);   // corrigir e enviar de novo = nova tentativa
        var o = lerLS(REFS); o[assinatura] = ref; gravarLS(REFS, o);
        A.avisar("A nota foi recusada: veja o motivo, corrija e envie de novo.", "erro");
        return;
      }
      b.disabled = true;   // já existe nota para esta tentativa: não emite outra por aqui
      if (n.status === "autorizada") { novaRef(); A.avisar("Nota " + (n.numero ? "nº " + n.numero + " " : "") + "autorizada" + (n.ambiente === "homologacao" ? " (teste)" : ""), "ok"); }
    }
    $("#ne-ok", el).onclick = function () {
      var b = this, v = function (id) { return $("#" + id, el).value.trim(); };
      if (!st) return;
      var loc = dig(v("ne-loc")), sede = dig(st.empresa && st.empresa.endereco && st.empresa.endereco.codigo_municipio);
      if (loc.length !== 7) { A.avisar("Preencha o código IBGE de onde o serviço foi feito (7 números).", "erro"); return; }
      var corpo = {
        acao: "emitir", referencia: ref, competencia: d.data,
        tomador: { documento: doc, nome: d.nome, email: v("ne-email"), endereco: { cep: v("ne-cep"), cMun: v("ne-cmun"), xLgr: v("ne-rua"), nro: v("ne-nro"), xBairro: v("ne-bairro"), xCpl: v("ne-cpl") } },
        servico: { codigo: d.codigo, cTribMun: v("ne-ctm"), descricao: d.descricao, cLocPrestacao: loc },
        valores: { vServ: valor, pAliq: p, retido: !!d.retido, cLocIncid: $("#ne-inc", el).value === "sede" ? sede : loc }
      };
      if (!A.confirmar("Emitir a NFS-e de " + A.dinheiro(valor) + " para " + d.nome + "?\n\n" + (st.ambiente === "producao" ? "PRODUÇÃO: a nota vale de verdade." : "HOMOLOGAÇÃO: nota de teste, sem valor fiscal."))) return;
      A.ocupado(b, true, "Emitindo..."); voltas = 0;
      chamar(P, corpo).then(function (r) { tratar(r.nota); })
        .catch(function (e) {
          A.ocupado(b, false);
          $("#ne-res", el).innerHTML = '<div class="aviso erro" style="margin-top:10px">' + esc(e.message) + "</div>";
          A.avisar(e.dados && (e.dados.incerto || e.dados.aguarde) ? "Não confirmei o envio: aguarde e consulte antes de tentar de novo." : "A nota não foi emitida: veja o motivo.", "erro");
        });
    };
    return j;
  }

  // ⚙️ Configuração (empresa, NFS-e, certificado) e lista das notas emitidas pelo app
  function painel(P) {
    function campo(id, rot, extra) { return '<div><label for="' + id + '">' + rot + '</label><input id="' + id + '" ' + (extra || "") + "></div>"; }
    var op = function (v, t) { return '<option value="' + v + '">' + t + "</option>"; };
    // o formulário nasce junto com a janela (assim o rascunho automático vale aqui também); os dados do servidor entram depois, só no que estiver em branco
    var j = A.janela('<div id="np-topo"><p class="mudo">Carregando a situação...</p></div>' +
      '<h3>1. Empresa</h3><div class="acoes" style="margin-top:0"><button class="peq" id="np-receita" type="button">🔎 Preencher pelo CNPJ (Receita)</button></div>' +
      '<div class="duas">' + campo("np-razao", "Razão social", 'maxlength="150"') + campo("np-fant", "Nome fantasia", 'maxlength="150"') + "</div>" +
      '<div class="duas">' + campo("np-im", "Inscrição municipal", 'maxlength="30"') + campo("np-email", "E-mail", 'type="email" maxlength="100"') + "</div>" +
      '<div class="duas">' + campo("np-cep", "CEP", 'inputmode="numeric" maxlength="9"') + campo("np-cmun", "Código IBGE do município", 'inputmode="numeric" maxlength="7"') + "</div>" +
      campo("np-rua", "Rua / avenida", 'maxlength="150"') +
      '<div class="duas">' + campo("np-nro", "Número", 'maxlength="20"') + campo("np-bairro", "Bairro", 'maxlength="80"') + "</div>" +
      '<div class="duas">' + campo("np-cidade", "Cidade", 'maxlength="80"') + campo("np-uf", "UF", 'maxlength="2"') + "</div>" +
      '<h3>2. NFS-e</h3><div class="duas"><div><label for="np-simples">Simples Nacional</label><select id="np-simples">' + op(3, "Optante — ME/EPP") + op(2, "Optante — MEI") + op(1, "Não optante") + "</select></div>" +
      '<div><label for="np-esp">Regime especial</label><select id="np-esp">' + [[0, "Nenhum"], [1, "Ato cooperado"], [2, "Estimativa"], [3, "Microempresa municipal"], [4, "Notário ou registrador"], [5, "Profissional autônomo"], [6, "Sociedade de profissionais"]].map(function (x) { return op(x[0], x[1]); }).join("") + "</select></div></div>" +
      '<div class="duas">' + campo("np-serie", "Série do RPS", 'maxlength="10"') + campo("np-num", "Próximo número do RPS", 'inputmode="numeric" maxlength="12"') + "</div>" +
      '<p class="mudo peq">Série e número: os mesmos que a prefeitura/contador usam hoje (o próximo número depois da última nota). Depois de salvo, a Nuvem Fiscal conta sozinha: deixe o número em branco para não mexer.</p>' +
      '<div class="duas">' + campo("np-pref-login", "Login na prefeitura (se o município pedir)", 'maxlength="80" autocomplete="off"') + campo("np-pref-senha", "Senha da prefeitura", 'type="password" maxlength="80" autocomplete="new-password"') + "</div>" +
      '<div class="acoes"><button class="prim" id="np-salvar" type="button" disabled>💾 Salvar empresa e NFS-e</button></div>' +
      '<h3>3. Certificado digital A1</h3><p class="mudo peq" id="np-cert-info"></p>' +
      '<div class="duas"><div><label for="np-cert-arq">Arquivo .pfx ou .p12</label><input id="np-cert-arq" type="file" accept=".pfx,.p12,application/x-pkcs12"></div>' + campo("np-cert-senha", "Senha do certificado", 'type="password" maxlength="80" autocomplete="new-password"') + "</div>" +
      '<div class="acoes"><button id="np-cert" type="button" disabled>🔐 Enviar o certificado</button></div>' +
      '<h3>Notas emitidas pelo app</h3><div id="np-notas"><p class="mudo">Carregando...</p></div>', { titulo: "⚙️ Emissão de NFS-e", larga: true });
    var el = j.el, st = null, primeira = true;
    var v = function (id) { return $("#" + id, el).value.trim(); };
    function por(id, valor) { if (valor != null && valor !== "" && !v(id)) $("#" + id, el).value = valor; }
    function carregar() {
      return Promise.all([chamar(P, { acao: "status" }), Promise.resolve(P.sb.from("nfse_emitidas").select("id,status,ambiente,numero,codigo_verificacao,link_url,tomador_nome,valor,mensagens,criado_em").order("criado_em", { ascending: false }).limit(30))])
        .then(function (r) { if (document.body.contains(el)) desenhar(r[0], r[1].error ? null : r[1].data || [], r[1].error); })
        .catch(function (e) { if (document.body.contains(el)) $("#np-topo", el).innerHTML = '<div class="aviso erro">' + esc(e.message) + '</div><p class="mudo peq">Passo a passo da configuração: parceiros-bh/README.md (Fase 2).</p>'; });
    }
    function desenhar(s, notas, erroLista) {
      st = s;
      var e = st.empresa || {}, en = e.endereco || {}, c = st.config || {}, rt = c.regTrib || {}, rps = c.rps || {}, f = falta(st), cid = st.cidade || {};
      $("#np-topo", el).innerHTML = aviso(st) +
        (f.length ? '<div class="aviso erro">Falta: <b>' + f.map(esc).join("; ") + "</b>.</div>" : '<div class="aviso ok">✅ Tudo pronto para emitir.</div>') +
        '<p class="mudo peq">CNPJ emissor: ' + esc(st.cnpj) + " · API " + esc(st.api) + (cid.municipio ? " · " + esc(cid.municipio) + ": provedor " + esc(cid.provedor || "?") + ", acesso por " + esc((cid.credenciais || []).join(" + ") || "?") : cid.erro ? " · município: " + esc(cid.erro) : "") +
        (rps.numero ? " · próximo RPS: série " + esc(rps.serie) + " nº " + esc(rps.numero) : "") + "</p>";
      $("#np-cert-info", el).innerHTML = (st.certificado ? "Certificado atual: " + esc(st.certificado.nome || "") + " · vale até <b>" + (st.certificado.validade ? A.data(st.certificado.validade) : "?") + "</b>. Envie outro só para trocar." : "Nenhum certificado enviado ainda.") + " O arquivo vai direto para a Nuvem Fiscal: não fica no app.";
      por("np-razao", e.nome_razao_social); por("np-fant", e.nome_fantasia); por("np-im", e.inscricao_municipal); por("np-email", e.email);
      por("np-cep", en.cep); por("np-cmun", en.codigo_municipio); por("np-rua", en.logradouro); por("np-nro", en.numero); por("np-bairro", en.bairro); por("np-cidade", en.cidade); por("np-uf", en.uf);
      por("np-serie", rps.serie);
      if (primeira) {   // o que está salvo na Nuvem Fiscal entra uma vez; depois vale o que estiver na tela
        primeira = false;
        if (rt.opSimpNac && $("#np-simples", el).value === "3") $("#np-simples", el).value = String(rt.opSimpNac);
        if (rt.regEspTrib && $("#np-esp", el).value === "0") $("#np-esp", el).value = String(rt.regEspTrib);
      }
      $("#np-salvar", el).disabled = false; $("#np-cert", el).disabled = false;
      $("#np-notas", el).innerHTML = erroLista ? '<div class="aviso erro">Não li a lista de notas: rode o arquivo nfse.sql no Supabase (' + esc(erroLista.message || "") + ").</div>" :
        notas.length ? notas.map(function (n) {
          return '<div class="cartao" data-nota="' + esc(n.id) + '" style="margin-bottom:8px">' + htmlNota(n) + '<div class="mudo peq">' + A.dataHora(n.criado_em) + '</div><div class="acoes" style="margin-top:6px">' +
            '<button class="peq" data-ac="consultar" type="button">🔄 Consultar</button>' + (n.status === "autorizada" ? '<button class="peq" data-ac="pdf" type="button">📄 PDF</button>' + (n.link_url ? '<a class="botao peq" target="_blank" rel="noopener" href="' + esc(n.link_url) + '">🌐 Prefeitura</a>' : "") + '<button class="peq" data-ac="cancelar" type="button">🚫 Cancelar a nota</button>' : "") + "</div></div>";
        }).join("") : '<p class="mudo">Nenhuma nota emitida pelo app ainda.</p>';
      $$("[data-nota]", el).forEach(function (cx) {
        var id = cx.dataset.nota;
        $$("[data-ac]", cx).forEach(function (b) {
          b.onclick = function () {
            if (b.dataset.ac === "pdf") { abrirPdf(P, id, b); return; }
            var corpo = { acao: b.dataset.ac, id: id };
            if (b.dataset.ac === "cancelar") {
              var motivo = window.prompt("Cancelar a nota na prefeitura? Escreva o motivo (algumas prefeituras exigem):", "");
              if (motivo === null) return;
              corpo.motivo = motivo.trim();
            }
            A.ocupado(b, true, "Aguarde...");
            chamar(P, corpo).then(function (r) { A.avisar("Situação: " + ((ROT[r.nota.status] || [r.nota.status])[0]), r.nota.status === "autorizada" || r.nota.status === "cancelada" ? "ok" : ""); return carregar(); })
              .catch(function (e2) { A.ocupado(b, false); A.avisar(e2.message, "erro"); });
          };
        });
      });
    }
    $("#np-receita", el).onclick = function () {
      var b = this;
      if (!st) return;
      A.ocupado(b, true, "Buscando...");
      porCnpj(st.cnpj).then(function (r) {
        A.ocupado(b, false);
        if (!r) { A.avisar("Não achei este CNPJ na Receita agora. Preencha à mão.", "erro"); return; }
        [["np-razao", r.razao], ["np-fant", r.fantasia], ["np-email", r.email], ["np-cep", r.cep], ["np-cmun", r.cMun], ["np-rua", r.xLgr], ["np-nro", r.nro], ["np-bairro", r.xBairro], ["np-cidade", r.cidade], ["np-uf", r.uf]].forEach(function (x) { por(x[0], x[1]); });
        A.avisar("Preenchi o que estava em branco: confira.", "ok");
      });
    };
    $("#np-salvar", el).onclick = function () {
      var b = this;
      var corpo = { acao: "empresa",
        empresa: { nome_razao_social: v("np-razao"), nome_fantasia: v("np-fant"), inscricao_municipal: v("np-im"), email: v("np-email"),
          endereco: { logradouro: v("np-rua"), numero: v("np-nro"), bairro: v("np-bairro"), codigo_municipio: v("np-cmun"), cidade: v("np-cidade"), uf: v("np-uf"), cep: v("np-cep") } },
        nfse: { opSimpNac: Number($("#np-simples", el).value), regEspTrib: Number($("#np-esp", el).value), serie: v("np-serie"), numero: v("np-num"), prefeitura: { login: v("np-pref-login"), senha: $("#np-pref-senha", el).value } } };
      if (!st.config && !/^\d+$/.test(corpo.nfse.numero)) { A.avisar("Informe o próximo número do RPS (só números).", "erro"); return; }
      if (corpo.nfse.numero && !/^\d+$/.test(corpo.nfse.numero)) { A.avisar("Número do RPS: só números (ou em branco para não mexer).", "erro"); return; }
      if (corpo.nfse.numero && st.config && !A.confirmar("Trocar o próximo número do RPS para " + corpo.nfse.numero + "? Número repetido faz a prefeitura recusar a nota.")) return;
      A.ocupado(b, true, "Salvando...");
      // salvou: fecha (o rascunho some) e abre de novo já com o que ficou gravado na Nuvem Fiscal
      chamar(P, corpo).then(function () { A.avisar("Empresa e NFS-e salvas na Nuvem Fiscal", "ok"); j.fechar(); painel(P); }).catch(function (e2) { A.ocupado(b, false); A.avisar(e2.message, "erro"); });
    };
    $("#np-cert", el).onclick = function () {
      var b = this, arq = $("#np-cert-arq", el).files[0], senha = $("#np-cert-senha", el).value;
      if (!st.empresa) { A.avisar("Salve a empresa primeiro (passo 1).", "erro"); return; }
      if (!arq) { A.avisar("Escolha o arquivo do certificado (.pfx ou .p12).", "erro"); return; }
      if (arq.size > 100000) { A.avisar("Arquivo grande demais para um certificado A1.", "erro"); return; }
      if (!senha) { A.avisar("Digite a senha do certificado.", "erro"); return; }
      A.ocupado(b, true, "Enviando...");
      new Promise(function (ok, ruim) { var fr = new FileReader(); fr.onload = function () { ok(String(fr.result).replace(/^data:[^,]*,/, "")); }; fr.onerror = function () { ruim(new Error("Não consegui ler o arquivo.")); }; fr.readAsDataURL(arq); })
        .then(function (b64) { return chamar(P, { acao: "certificado", certificado: b64, senha: senha }); })
        .then(function (r) { A.ocupado(b, false); $("#np-cert-arq", el).value = ""; $("#np-cert-senha", el).value = ""; A.avisar("Certificado aceito" + (r.validade ? " (vale até " + A.data(r.validade) + ")" : ""), "ok"); return carregar(); })
        .catch(function (e2) { A.ocupado(b, false); A.avisar(e2.message, "erro"); });
    };
    carregar();
    return j;
  }

  window.AGE_NFSE_EMISSAO = { ativo: function () { return !!CFG; }, emitir: emitir, painel: painel };
})();
