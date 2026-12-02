// Painel do dono — 📝 MODELOS DE OBSERVAÇÕES: textos prontos para o final do orçamento (clima, prazo, acesso, pagamento...).
// Os modelos que você salva ficam guardados no banco (tabela app_config, chave modelos_obs; se a tabela não existir, ficam neste aparelho)
// e aparecem na Calculadora e no editor de orçamento. O texto escolhido vai no PDF do cliente (campo "Observações" do orçamento).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$;
  var CH = "modelos_obs", LS = "age_modelos_obs";
  var PADROES = [
    { id: "p-clima", padrao: true, titulo: "Serviço em área externa (clima e prazo)",
      texto: "Os serviços serão executados em áreas externas e dependem de condições climáticas favoráveis. Em caso de chuva, ventos fortes ou umidade excessiva, a execução poderá ser interrompida para garantir a qualidade do acabamento e a segurança da equipe. Por isso, o prazo informado é uma estimativa e poderá ser prorrogado pelos dias em que o trabalho não puder ser realizado, sem alteração do valor contratado. A nova data de conclusão será comunicada ao contratante." },
    { id: "p-fachada", padrao: true, titulo: "Pintura de fachada de condomínio (escopo e condições)",
      texto: "As quantidades foram estimadas pela área de fachada informada e serão confirmadas na medição no local, que define as quantidades e o valor definitivo. Os serviços serão executados por bloco, em etapas e em horários combinados com a administração, com isolamento e sinalização das áreas de trabalho. A cor e o padrão de acabamento serão definidos com o condomínio antes do início. Reparos adicionais encontrados após a raspagem (trincas, reboco solto ou infiltrações), não previstos neste orçamento, serão informados e orçados à parte antes de serem executados." },
    { id: "p-med-ajuste", padrao: true, titulo: "Medição final: valor ajustado pela quantidade medida",
      texto: "Medição e valor: as quantidades deste orçamento foram levantadas na planta do condomínio. Na medição final no local, se as quantidades forem diferentes, o valor será ajustado, para mais ou para menos, pelo preço unitário de cada serviço multiplicado pela diferença medida. O ajuste será informado por escrito antes da execução e acertado na última parcela." },
    { id: "p-med-5", padrao: true, titulo: "Medição final: tolerância de 5% e ajuste só acima disso",
      texto: "Medição e valor: as quantidades deste orçamento foram levantadas na planta do condomínio. Em cada serviço, diferenças de até 5% entre a quantidade levantada e a medida no local não alteram o valor. Quando a diferença passar de 5%, o valor é ajustado, para mais ou para menos, pelo preço unitário do serviço sobre a parte que ultrapassar os 5%. O ajuste será informado por escrito antes da execução e acertado na última parcela." },
    { id: "p-med-fechado", padrao: true, titulo: "Valor fechado (a medição final não altera o valor)",
      texto: "Valor fechado: o valor deste orçamento considera as quantidades levantadas na planta do condomínio e não será alterado pela medição final, salvo mudança de escopo solicitada pelo contratante, que será orçada à parte e só executada após a aprovação." },
    { id: "p-imp-incl", padrao: true, titulo: "Impostos: valor com nota fiscal e impostos incluídos",
      texto: "O valor total inclui a emissão de nota fiscal de serviço e os impostos incidentes." },
    { id: "p-imp-acresc", padrao: true, titulo: "Impostos: valor sem impostos (acrescidos na nota)",
      texto: "Os impostos incidentes sobre a nota fiscal de serviço serão acrescidos ao valor total." },
    { id: "p-acesso", padrao: true, titulo: "Acesso ao local e liberação das áreas",
      texto: "O contratante deve garantir o acesso livre e seguro às áreas de trabalho nos dias combinados, com remoção de veículos, móveis e objetos que possam atrapalhar a execução. Atrasos causados por falta de acesso ou liberação do local poderão alterar o prazo de conclusão." },
    { id: "p-geral", padrao: true, titulo: "Condições gerais (materiais, validade e alterações)",
      texto: "Os materiais e a mão de obra estão conforme descritos neste orçamento. Serviços não previstos, ou alterações de escopo solicitadas durante a execução, serão orçados à parte e só executados após a aprovação do contratante. Este orçamento tem a validade informada acima." }
  ];
  var cache = null, nuvem = true, existe = false, P = null;

  function run(b) { return Promise.resolve(b).then(function (r) { if (r && r.error) throw r.error; return r; }); }
  function lerLocal() { try { return JSON.parse(localStorage.getItem(LS) || "[]"); } catch (e) { return []; } }
  function gravarLocal(l) { try { localStorage.setItem(LS, JSON.stringify(l)); } catch (e) { /* sem espaço */ } }
  function semAc(t) { return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim(); }

  // carrega os modelos salvos (uma vez); sem a tabela, usa o que está neste aparelho
  function carregar(ctx) {
    P = ctx || P;
    if (cache) return Promise.resolve(cache);
    return Promise.resolve(P.sb.from("app_config").select("*").eq("chave", CH)).then(function (r) {
      if (r && r.error) throw r.error;
      var linha = (r && r.data || [])[0]; existe = !!linha; nuvem = true;
      cache = linha && Array.isArray(linha.valor) ? linha.valor : [];
      return cache;
    }).catch(function () { nuvem = false; cache = lerLocal(); return cache; });
  }
  function lista() { return PADROES.concat(cache || []); }
  function guardar(l) {
    if (!nuvem) { gravarLocal(l); cache = l; return Promise.resolve(); }
    var d = { valor: l, atualizado_em: new Date().toISOString() };
    var p = existe ? run(P.sb.from("app_config").update(d).eq("chave", CH)) : run(P.sb.from("app_config").insert(Object.assign({ chave: CH }, d)));
    return p.then(function () { existe = true; cache = l; }).catch(function () { nuvem = false; gravarLocal(l); cache = l; A.avisar("Modelo guardado só neste aparelho. Para usar em todos, rode o SQL das Configurações no Supabase (tabela app_config).", "erro"); });
  }
  function salvar(titulo, texto) {
    titulo = String(titulo || "").replace(/\s+/g, " ").trim().slice(0, 100); texto = String(texto || "").trim();
    if (!titulo) return Promise.reject(new Error("Dê um nome ao modelo."));
    if (!texto) return Promise.reject(new Error("Escreva o texto antes de salvar."));
    if (PADROES.some(function (m) { return semAc(m.titulo) === semAc(titulo); })) return Promise.reject(new Error("Já existe um modelo pronto com este nome. Escolha outro nome."));
    var l = (cache || []).slice(), i = -1; l.forEach(function (m, k) { if (semAc(m.titulo) === semAc(titulo)) i = k; });
    var m = { id: i >= 0 ? l[i].id : "o" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), titulo: titulo, texto: texto };
    if (i >= 0) l[i] = m; else l.push(m);
    return guardar(l).then(function () { return { modelo: m, atualizou: i >= 0 }; });
  }
  function apagar(id) {
    var m = (cache || []).filter(function (x) { return x.id === id; })[0];
    if (!m) return Promise.reject(new Error("Escolha na lista o modelo seu que quer apagar (os modelos prontos não podem ser apagados)."));
    return guardar((cache || []).filter(function (x) { return x.id !== id; })).then(function () { return m; });
  }

  // ao colocar um modelo de MEDIÇÃO, tira do texto as frases antigas sobre medição (a frase solta "A medição final no local define as
  // quantidades e o valor definitivo", a de quantidades da planta e os outros blocos "Medição e valor:" / "Valor fechado:"), para não ficar duas regras
  function limparMedicao(t) {
    var ps = String(t || "").split(/\n{2,}/).filter(function (p) { return !/^\s*(Medição e valor:|Valor fechado:)/i.test(p); });
    return ps.map(function (p) {
      return p.replace(/\s*A medição final no local define as quantidades e o valor definitivo\.?/gi, "").replace(/\s*Quantidades levantadas na planta de implantação do condomínio\.?/gi, "").replace(/[ \t]{2,}/g, " ").trim();
    }).filter(Boolean).join("\n\n");
  }

  // monta "escolher modelo / salvar / apagar" dentro de `el`, ligado ao campo de texto `ta`
  function ligar(el, ta, ctx, op) {
    op = op || {};
    el.innerHTML = '<select class="ob-mod" aria-label="Modelo de observação" style="width:100%"></select>' +
      '<div class="acoes" style="margin-top:6px"><button type="button" class="peq ob-salvar">💾 Salvar como modelo</button><button type="button" class="peq perigo ob-apagar">🗑 Apagar o modelo escolhido</button></div>';
    var mod = $(".ob-mod", el);
    function opcoes(sel) {
      mod.innerHTML = '<option value="">📝 Usar um modelo de observação...</option>' + lista().map(function (m) { return '<option value="' + esc(m.id) + '">' + esc(m.titulo) + (m.padrao ? " (modelo pronto)" : "") + "</option>"; }).join("");
      mod.value = sel || "";
    }
    function mudou() { ta.dispatchEvent(new Event("input", { bubbles: true })); if (op.aoMudar) op.aoMudar(ta.value); }
    opcoes();
    carregar(ctx).then(function () { var v = mod.value; opcoes(v); });
    mod.onchange = function () {
      var m = lista().filter(function (x) { return x.id === mod.value; })[0]; if (!m) return;
      var atual = ta.value.trim();
      if (/^p-med/.test(m.id) && atual) {
        var lim = limparMedicao(atual), tem = lim.indexOf(m.texto) >= 0;
        ta.value = tem ? lim : (lim ? lim + "\n\n" : "") + m.texto;
        mudou(); A.avisar("📝 Modelo de medição colocado e as frases antigas de medição foram retiradas. Confira o texto.", "ok"); return;
      }
      if (atual && atual !== m.texto) {
        // já tem texto: acrescenta ao final, ou troca
        if (A.confirmar("Já existe um texto nas observações.\n\nOK = ACRESCENTAR o modelo “" + m.titulo + "” no final do texto.\nCancelar = outras opções.")) ta.value = atual + "\n\n" + m.texto;
        else if (A.confirmar("Então SUBSTITUIR o texto que está escrito pelo modelo “" + m.titulo + "”?\n\nOK = substituir\nCancelar = não mexer em nada")) ta.value = m.texto;
        else { mod.value = ""; return; }
      } else ta.value = m.texto;
      mudou(); A.avisar("📝 Modelo “" + m.titulo + "” colocado. Edite o que precisar para este cliente.", "ok");
    };
    $(".ob-salvar", el).onclick = function () {
      if (!ta.value.trim()) { A.avisar("Escreva as observações antes de salvar como modelo.", "erro"); return; }
      var e0 = (cache || []).filter(function (x) { return x.id === mod.value; })[0];
      var t = window.prompt("Nome do modelo (para achar na lista).\nSe já existir um modelo seu com este nome, ele é atualizado:", e0 ? e0.titulo : ""); if (t === null) return;
      salvar(t, ta.value).then(function (r) { opcoes(r.modelo.id); A.avisar("💾 Modelo “" + r.modelo.titulo + "” " + (r.atualizou ? "atualizado" : "salvo"), "ok"); }).catch(function (e) { A.avisar(A.msgErro ? A.msgErro(e) : e.message, "erro"); });
    };
    $(".ob-apagar", el).onclick = function () {
      var m = (cache || []).filter(function (x) { return x.id === mod.value; })[0];
      if (!m) { A.avisar("Escolha na lista um modelo seu para apagar (os prontos não podem ser apagados).", "erro"); return; }
      if (!A.confirmar("Apagar o modelo “" + m.titulo + "”? Os orçamentos que já usaram continuam iguais.")) return;
      apagar(m.id).then(function () { opcoes(); A.avisar("Modelo apagado", "ok"); }).catch(function (e) { A.avisar(A.msgErro ? A.msgErro(e) : e.message, "erro"); });
    };
  }


  // ---- 💲 modelos de forma de pagamento (ex.: "30% de entrada e o resto a cada 15 dias"): guardam os parâmetros, e o valor é recalculado em cada orçamento ----
  var pCache = null, pNuvem = true, pExiste = false, CHP = "modelos_pag", LSP = "age_modelos_pag";
  function pLocal() { try { return JSON.parse(localStorage.getItem(LSP) || "[]"); } catch (e) { return []; } }
  function pCarregar(ctx) {
    P = ctx || P;
    if (pCache) return Promise.resolve(pCache);
    return Promise.resolve(P.sb.from("app_config").select("*").eq("chave", CHP)).then(function (r) {
      if (r && r.error) throw r.error;
      var linha = (r && r.data || [])[0]; pExiste = !!linha; pNuvem = true;
      pCache = linha && Array.isArray(linha.valor) ? linha.valor : []; return pCache;
    }).catch(function () { pNuvem = false; pCache = pLocal(); return pCache; });
  }
  function pGuardar(l) {
    if (!pNuvem) { try { localStorage.setItem(LSP, JSON.stringify(l)); } catch (e) { /* sem espaço */ } pCache = l; return Promise.resolve(); }
    var d = { valor: l, atualizado_em: new Date().toISOString() };
    var p = pExiste ? run(P.sb.from("app_config").update(d).eq("chave", CHP)) : run(P.sb.from("app_config").insert(Object.assign({ chave: CHP }, d)));
    return p.then(function () { pExiste = true; pCache = l; }).catch(function () { pNuvem = false; try { localStorage.setItem(LSP, JSON.stringify(l)); } catch (e) { /* sem espaço */ } pCache = l; A.avisar("Modelo guardado só neste aparelho. Para usar em todos, rode o SQL das Configurações no Supabase (tabela app_config).", "erro"); });
  }
  // m = { titulo, ent, dias } (entrada em % e parcela a cada N dias) ou { titulo, rows: [{ rot, pct, dias }] } (etapas por porcentagem)
  function pSalvar(m) {
    var titulo = String(m.titulo || "").replace(/\s+/g, " ").trim().slice(0, 80);
    if (!titulo) return Promise.reject(new Error("Dê um nome ao modelo."));
    var l = (pCache || []).slice(), i = -1; l.forEach(function (x, k) { if (semAc(x.titulo) === semAc(titulo)) i = k; });
    var n = { id: i >= 0 ? l[i].id : "g" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), titulo: titulo };
    if (m.rows && m.rows.length) n.rows = m.rows.map(function (r) { return { rot: String(r.rot || "").trim().slice(0, 40), pct: Math.max(0, Math.min(100, Number(r.pct) || 0)), dias: Math.max(0, Math.round(Number(r.dias) || 0)) }; });
    else { n.ent = Math.min(100, Math.max(0, Number(m.ent) || 0)); n.dias = Math.max(1, Math.round(Number(m.dias) || 15)); }
    if (i >= 0) l[i] = n; else l.push(n);
    return pGuardar(l).then(function () { return { modelo: n, atualizou: i >= 0 }; });
  }
  function pApagar(id) {
    var m = (pCache || []).filter(function (x) { return x.id === id; })[0];
    if (!m) return Promise.reject(new Error("Escolha na lista o modelo que quer apagar."));
    return pGuardar((pCache || []).filter(function (x) { return x.id !== id; })).then(function () { return m; });
  }
  window.AGE_PAGMOD = { carregar: pCarregar, lista: function () { return pCache || []; }, salvar: pSalvar, apagar: pApagar };

  window.AGE_OBS = { ligar: ligar, carregar: carregar, lista: lista, salvar: salvar, apagar: apagar, PADROES: PADROES };
})();
