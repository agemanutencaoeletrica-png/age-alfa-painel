// 🛒 LISTA DE COMPRAS: lista grande de supermercado já pronta (por seção do mercado). Marque o que está faltando (com a quantidade),
// acrescente os seus itens, imprima a lista completa para marcar à mão ou só o que falta, copie ou compartilhe no WhatsApp.
// Guarda em app_config, chave lista_compras = {falta: {"Arroz": "2"}, extras: [{n, c}]} (e uma cópia neste aparelho). Usa as funções do admin.js (P).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var CH = "lista_compras", LOCAL = "age_lista_compras";
  var P = null, E = { falta: {}, extras: [], carrinho: {}, ordem: [] }, existe = false, busca = "", timer = null, modoMercado = false;

  // seção → itens (separados por |)
  var CAT = [
    ["🥖 Padaria e café da manhã", "Pão francês|Pão de forma|Pão integral|Pão de queijo congelado|Bisnaguinha|Bolo pronto|Biscoito cream cracker|Biscoito recheado|Biscoito maisena|Torrada|Cuca|Tapioca|Cereal matinal|Granola|Aveia|Café|Filtro de café|Achocolatado|Leite em pó|Chá|Açúcar|Adoçante|Geleia|Mel|Manteiga|Margarina|Requeijão|Cream cheese|Pasta de amendoim"],
    ["🍚 Mercearia e grãos", "Arroz|Arroz integral|Feijão carioca|Feijão preto|Lentilha|Grão-de-bico|Ervilha seca|Macarrão espaguete|Macarrão parafuso|Macarrão instantâneo|Lasanha|Farinha de trigo|Farinha de mandioca|Farofa pronta|Fubá|Polvilho|Amido de milho|Sagu|Canjica|Milho de pipoca|Sal|Açúcar refinado|Açúcar cristal|Açúcar mascavo|Fermento em pó|Fermento biológico|Leite condensado|Creme de leite|Chocolate em pó|Chocolate granulado|Coco ralado|Gelatina|Pudim em pó|Mistura para bolo|Purê de batata"],
    ["🫒 Óleos, molhos e temperos", "Óleo de soja|Azeite de oliva|Vinagre|Vinagre de maçã|Extrato de tomate|Molho de tomate|Molho shoyu|Molho de pimenta|Molho inglês|Maionese|Ketchup|Mostarda|Alho|Cebola em pó|Tempero pronto|Caldo de carne|Caldo de galinha|Colorau|Cominho|Orégano|Pimenta-do-reino|Louro|Canela|Páprica|Açafrão|Salsa desidratada|Chimichurri|Milho em lata|Ervilha em lata|Atum em lata|Sardinha em lata|Azeitona|Palmito|Seleta de legumes|Molho pronto de churrasco"],
    ["🥩 Carnes, aves e peixes", "Carne moída|Patinho|Acém|Alcatra|Contrafilé|Costela|Cupim|Fraldinha|Picanha|Músculo|Frango inteiro|Peito de frango|Coxa e sobrecoxa|Asinha de frango|Linguiça toscana|Linguiça calabresa|Bacon|Salsicha|Hambúrguer|Almôndega|Costelinha de porco|Lombo de porco|Filé de peixe|Tilápia|Sardinha fresca|Camarão|Bacalhau|Ovos|Carne seca|Carne de sol"],
    ["🧀 Laticínios e frios", "Leite integral|Leite desnatado|Leite sem lactose|Iogurte natural|Iogurte de frutas|Bebida láctea|Queijo mussarela|Queijo prato|Queijo minas|Queijo parmesão ralado|Queijo coalho|Ricota|Presunto|Peito de peru|Mortadela|Salame|Apresuntado|Massa de pastel|Massa de pizza|Massa de lasanha fresca|Nata|Chantilly|Gelatina pronta|Danone|Kefir"],
    ["🥦 Hortifruti: verduras e legumes", "Alface|Rúcula|Couve|Espinafre|Repolho|Brócolis|Couve-flor|Cenoura|Beterraba|Tomate|Tomate cereja|Pepino|Pimentão|Abobrinha|Berinjela|Chuchu|Vagem|Quiabo|Abóbora|Batata|Batata-doce|Mandioca|Inhame|Cebola|Cebola roxa|Alho|Gengibre|Cheiro-verde|Salsinha|Cebolinha|Coentro|Manjericão|Hortelã|Milho verde|Pimenta|Limão|Cogumelo"],
    ["🍎 Hortifruti: frutas", "Banana|Maçã|Laranja|Mexerica|Pera|Uva|Mamão|Melancia|Melão|Abacaxi|Manga|Abacate|Morango|Goiaba|Maracujá|Kiwi|Limão-siciliano|Coco|Ameixa|Pêssego|Caqui|Acerola|Frutas secas|Castanhas|Amendoim|Nozes|Uva-passa|Tâmara"],
    ["🧊 Congelados", "Pão de queijo|Batata frita congelada|Nuggets|Pizza congelada|Lasanha congelada|Hambúrguer congelado|Legumes congelados|Polpa de fruta|Sorvete|Picolé|Açaí|Gelo|Peixe congelado|Frango empanado|Pastel congelado|Empada|Coxinha congelada|Brócolis congelado"],
    ["🥤 Bebidas", "Água mineral|Água com gás|Refrigerante|Refrigerante zero|Suco de caixinha|Suco concentrado|Suco em pó|Água de coco|Isotônico|Energético|Cerveja|Vinho|Espumante|Cachaça|Whisky|Vodka|Leite de coco|Chá gelado|Café solúvel|Mate"],
    ["🍫 Doces e petiscos", "Chocolate em barra|Bombom|Bala|Pirulito|Goma de mascar|Paçoca|Pé de moleque|Doce de leite|Goiabada|Marmelada|Barra de cereal|Pipoca de micro-ondas|Batata chips|Salgadinho|Amendoim japonês|Biscoito polvilho|Wafer|Pão doce|Rosquinha|Brigadeiro pronto"],
    ["🧽 Limpeza da casa", "Detergente|Sabão em pó|Sabão em barra|Sabão líquido|Amaciante|Água sanitária|Desinfetante|Limpador multiuso|Limpa vidros|Álcool 70%|Álcool em gel|Limpa-piso|Limpa-alumínio|Desengordurante|Removedor de mofo|Esponja de cozinha|Esponja de aço|Pano de chão|Pano multiuso|Flanela|Rodo|Vassoura|Pá de lixo|Balde|Luvas de borracha|Saco de lixo pequeno|Saco de lixo grande|Inseticida|Repelente|Vela|Fósforo|Pilha|Lâmpada|Cera para piso|Odorizador de ambiente|Pastilha para vaso sanitário|Limpa-forno|Limpa-box"],
    ["🛁 Banho e higiene", "Papel higiênico|Papel toalha|Guardanapo|Lenço de papel|Sabonete|Sabonete líquido|Shampoo|Condicionador|Creme para pentear|Creme dental|Escova de dentes|Fio dental|Enxaguante bucal|Desodorante|Perfume|Hidratante corporal|Protetor solar|Absorvente|Protetor diário|Cotonete|Algodão|Lâmina de barbear|Espuma de barbear|Pasta para unhas|Acetona|Esmalte|Tintura|Pente|Escova de cabelo|Elásticos de cabelo|Papel higiênico folha dupla|Lenço umedecido"],
    ["🍬 Guloseimas", "Chocolate ao leite|Chocolate meio amargo|Chocolate branco|Barra de chocolate recheada|Bombom Sonho de Valsa|Bombom Ouro Branco|Bis|Trufa|Brigadeiro pronto|Bala de goma|Bala de caramelo|Bala de hortelã|Bala mastigável|Chiclete|Pirulito|Pipoca de micro-ondas|Pipoca doce|Batata chips|Salgadinho de milho|Amendoim japonês|Amendoim doce|Paçoca|Pé de moleque|Cocada|Doce de leite|Goiabada|Bananada|Marshmallow|Wafer|Biscoito recheado|Biscoito coberto de chocolate|Rosquinha doce|Barra de cereal|Sorvete pote|Picolé|Sorvete de massa|Confeito e granulado|Leite condensado|Creme de leite para sobremesa|Gelatina|Pudim pronto|Mousse|Sobremesa láctea|Geleia|Nutella ou creme de avelã|Pasta de amendoim|Bolinho de pacote|Pão de mel|Alfajor"],
    ["🐶 Pet", "Ração para cachorro|Ração para gato|Ração para filhote|Areia para gato|Petisco para cães|Petisco para gatos|Osso para cães|Tapete higiênico|Shampoo para pet|Sabonete para pet|Coleira|Guia|Comedouro|Bebedouro|Brinquedo para pet|Antipulgas|Vermífugo|Sachê para gatos|Pá higiênica|Saco para fezes"],
    ["👶 Bebê", "Fralda|Lenço umedecido para bebê|Pomada para assadura|Sabonete de bebê|Shampoo de bebê|Cotonete de bebê|Leite em pó infantil|Papinha|Mamadeira|Chupeta|Talco|Hidratante para bebê|Fralda de pano|Cereal infantil"],
    ["🍳 Utilidades e descartáveis", "Papel alumínio|Papel filme|Papel manteiga|Saco para freezer|Saco de pão|Marmitex descartável|Copo descartável|Prato descartável|Talheres descartáveis|Palito de dente|Palito de churrasco|Churrasqueira descartável|Carvão|Acendedor|Pote de vidro|Pote plástico|Filtro de água|Garrafa térmica|Fita adesiva|Cola|Pilhas AA|Pilhas AAA|Extensão elétrica|Lâmpada de LED|Fita isolante"],
    ["💊 Farmácia básica", "Dipirona|Paracetamol|Ibuprofeno|Antialérgico|Soro fisiológico|Band-aid|Gaze|Esparadrapo|Água oxigenada|Antisséptico|Termômetro|Pomada para queimadura|Repelente|Vitamina C|Protetor labial|Colírio|Remédio de uso contínuo"]
  ];

  function lerLocal() { try { return JSON.parse(localStorage.getItem(LOCAL) || "null"); } catch (e) { return null; } }
  function gravarLocal() { try { localStorage.setItem(LOCAL, JSON.stringify(E)); } catch (e) { /* sem armazenamento */ } }
  function nomeCat(c) { return c[0]; }
  function itensDe(c) {
    var base = c[1].split("|"), ex = E.extras.filter(function (x) { return x.c === c[0]; }).map(function (x) { return x.n; });
    return base.concat(ex);
  }
  function chave(cat, nome) { return cat + "::" + nome; }
  function totalFalta() { return Object.keys(E.falta).length; }
  function salvar() {
    gravarLocal();
    clearTimeout(timer);
    timer = setTimeout(function () {
      var d = { valor: { falta: E.falta, extras: E.extras, carrinho: E.carrinho, ordem: E.ordem }, atualizado_em: new Date().toISOString() };
      Promise.resolve(existe ? P.sb.from("app_config").update(d).eq("chave", CH) : P.sb.from("app_config").insert(Object.assign({ chave: CH }, d)))
        .then(function (r) { if (r && r.error) throw r.error; existe = true; })
        .catch(function () { /* fica a cópia deste aparelho */ });
    }, 700);
  }
  function carregarDados() {
    return Promise.resolve(P.sb.from("app_config").select("*").eq("chave", CH)).then(function (r) {
      var v = r && r.data && r.data[0];
      existe = !!v;
      if (v && v.valor && typeof v.valor === "object") { E = { falta: v.valor.falta || {}, extras: v.valor.extras || [], carrinho: v.valor.carrinho || {}, ordem: v.valor.ordem || [] }; return; }
      var l = lerLocal(); if (l) E = { falta: l.falta || {}, extras: l.extras || [], carrinho: l.carrinho || {}, ordem: l.ordem || [] };
    }, function () { var l = lerLocal(); if (l) E = { falta: l.falta || {}, extras: l.extras || [], carrinho: l.carrinho || {}, ordem: l.ordem || [] }; });
  }
  function norm(t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }

  // o que falta, por seção (para copiar/imprimir)
  function faltando() {
    var out = [];
    CAT.forEach(function (c) {
      var l = itensDe(c).filter(function (n, i, a) { return a.indexOf(n) === i && E.falta[chave(c[0], n)] !== undefined; });
      if (l.length) out.push({ cat: c[0], itens: l.map(function (n) { var q = E.falta[chave(c[0], n)]; return { n: n, q: q }; }) });
    });
    return out;
  }
  function textoFalta() {
    var f = faltando();
    if (!f.length) return "";
    return "🛒 Lista de compras (" + new Date().toLocaleDateString("pt-BR") + ")\n\n" + f.map(function (g) {
      return g.cat + "\n" + g.itens.map(function (i) { return "• " + i.n + (i.q ? " — " + i.q : ""); }).join("\n");
    }).join("\n\n");
  }
  function imprimir(html, titulo) {
    var doc = '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>' + esc(titulo) + '</title><style>@page{size:A4;margin:12mm}body{font:11pt/1.35 Arial,sans-serif;color:#111}h1{font-size:16pt;margin:0 0 6pt}' +
      'h2{font-size:11.5pt;margin:10pt 0 3pt;border-bottom:1px solid #999;break-after:avoid}.col{columns:2;column-gap:14mm}.it{break-inside:avoid;padding:1.5pt 0}.cx{display:inline-block;width:9pt;height:9pt;border:1px solid #333;margin-right:6pt;vertical-align:middle}.q{color:#555}.sec{break-inside:avoid-column}</style>' + html + "</html>";
    var f = document.createElement("iframe");
    f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    document.body.appendChild(f);
    f.contentDocument.open(); f.contentDocument.write(doc); f.contentDocument.close();
    setTimeout(function () { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { A.avisar("Não consegui abrir a impressão. Use Copiar ou Compartilhar.", "erro"); } setTimeout(function () { f.remove(); }, 60000); }, 300);
  }
  function imprimirCompleta() {
    var h = "<h1>🛒 Lista de compras — marque à mão</h1>" + CAT.map(function (c) {
      return '<div class="sec"><h2>' + esc(c[0]) + '</h2><div class="col">' + itensDe(c).map(function (n) { return '<div class="it"><span class="cx"></span>' + esc(n) + "</div>"; }).join("") + "</div></div>";
    }).join("");
    imprimir(h, "Lista de compras");
  }
  function imprimirFalta() {
    var f = faltando();
    if (!f.length) { A.avisar("Nada marcado como faltando.", "erro"); return; }
    imprimir("<h1>🛒 Lista de compras · " + esc(new Date().toLocaleDateString("pt-BR")) + "</h1>" + f.map(function (g) {
      return '<div class="sec"><h2>' + esc(g.cat) + '</h2><div class="col">' + g.itens.map(function (i) { return '<div class="it"><span class="cx"></span>' + esc(i.n) + (i.q ? ' <span class="q">— ' + esc(i.q) + "</span>" : "") + "</div>"; }).join("") + "</div></div>";
    }).join(""), "Lista de compras");
  }

  // 🛍 modo mercado: só o que falta, em letras grandes; toque = foi para o carrinho (risca)
  function desenharMercado(c) {
    var f = faltando().sort(function (a, b) { var x = E.ordem.indexOf(a.cat), y = E.ordem.indexOf(b.cat); return (x < 0 ? 999 : x) - (y < 0 ? 999 : y); }), tot = 0, no = 0;
    f.forEach(function (g) { g.itens.forEach(function (i) { tot++; if (E.carrinho[chave(g.cat, i.n)]) no++; }); });
    c.innerHTML = '<div class="cab-secao"><h2>🛍 No mercado</h2><span class="mudo peq">' + no + " de " + tot + ' no carrinho</span></div>' +
      '<div class="acoes" style="margin:0 0 10px"><button id="lm-sair">← Voltar à lista</button><button class="bom" id="lm-fim">✔ Terminei a compra</button></div>' +
      '<p class="peq mudo" style="margin:0 0 8px">Cada mercado é diferente: use ⬆ ⬇ para pôr as seções na ordem em que você anda no seu mercado. Fica guardado.</p>' +
      (tot ? f.map(function (g) {
        return '<div class="cartao"><div class="linha"><h3 style="margin:0 0 6px">' + esc(g.cat) + '</h3><span class="dir"><button class="peq" data-lm-sobe="' + esc(g.cat) + '" aria-label="Subir seção">⬆</button> <button class="peq" data-lm-desce="' + esc(g.cat) + '" aria-label="Descer seção">⬇</button></span></div>' + g.itens.map(function (i) {
          var k = chave(g.cat, i.n), ok = !!E.carrinho[k];
          return '<button type="button" data-lm="' + esc(k) + '" style="display:block;width:100%;text-align:left;font-size:18px;padding:12px;margin:4px 0;' + (ok ? "text-decoration:line-through;opacity:.5" : "") + '">' + (ok ? "✔ " : "⬜ ") + esc(i.n) + (i.q ? ' <span class="mudo">— ' + esc(i.q) + "</span>" : "") + "</button>";
        }).join("") + "</div>";
      }).join("") : '<div class="cartao vazio">Nada marcado como faltando. Volte à lista e marque o que precisa.</div>');
    $("#lm-sair", c).onclick = function () { modoMercado = false; desenhar(c); };
    $("#lm-fim", c).onclick = function () {
      if (!no) { A.avisar("Nada foi para o carrinho ainda.", "erro"); return; }
      if (!A.confirmar("Tirar da lista os " + no + " itens que estão no carrinho? O que sobrar continua marcado.")) return;
      Object.keys(E.carrinho).forEach(function (k) { delete E.falta[k]; }); E.carrinho = {}; salvar(); desenharMercado(c);
    };
    function mover(cat, d) {
      var ord = f.map(function (g) { return g.cat; }), i = ord.indexOf(cat), j = i + d;
      if (j < 0 || j >= ord.length) return;
      ord.splice(j, 0, ord.splice(i, 1)[0]);
      E.ordem = ord.concat(E.ordem.filter(function (x) { return ord.indexOf(x) < 0; })); salvar(); desenharMercado(c);
    }
    $$("[data-lm-sobe]", c).forEach(function (b) { b.onclick = function () { mover(b.dataset.lmSobe, -1); }; });
    $$("[data-lm-desce]", c).forEach(function (b) { b.onclick = function () { mover(b.dataset.lmDesce, 1); }; });
    $$("[data-lm]", c).forEach(function (b) { b.onclick = function () { var k = b.dataset.lm; if (E.carrinho[k]) delete E.carrinho[k]; else E.carrinho[k] = true; salvar(); desenharMercado(c); }; });
  }
  function desenhar(c) {
    if (modoMercado) { desenharMercado(c); return; }
    var q = norm(busca), nf = totalFalta();
    var h = '<div class="cab-secao"><h2>🛒 Lista de compras</h2><span class="mudo peq" id="lc-cont">' + nf + " item(ns) faltando</span></div>" +
      '<div class="cartao"><p class="peq mudo" style="margin-top:0">Toque no item que está <b>faltando</b> (e escreva a quantidade, se quiser). Depois copie, compartilhe ou imprima só o que falta. Também dá para imprimir a lista completa e marcar à mão no mercado.</p>' +
      '<div class="acoes" style="margin:0"><button class="bom" id="lc-merc">🛍 Estou no mercado</button><button class="prim" id="lc-cop">📋 Copiar o que falta</button><button id="lc-comp">📤 Compartilhar</button><button id="lc-imp">🖨 Imprimir o que falta</button><button id="lc-imp-t">🖨 Imprimir lista completa</button><button class="perigo" id="lc-limpar">Limpar marcados</button></div></div>' +
      '<div class="filtros"><input id="lc-busca" type="search" placeholder="Buscar item (ex.: arroz, sabão)" value="' + esc(busca) + '">' +
      '<input id="lc-novo" maxlength="80" placeholder="Acrescentar item que não está na lista"><select id="lc-novo-cat">' + CAT.map(function (x) { return '<option value="' + esc(x[0]) + '">' + esc(x[0]) + "</option>"; }).join("") + '</select><button id="lc-add">+ Acrescentar</button></div>' +
      '<div id="lc-lista">' + CAT.map(function (cat) {
        var its = itensDe(cat).filter(function (n, i, a) { return a.indexOf(n) === i && (!q || norm(n).indexOf(q) >= 0); });
        if (!its.length) return "";
        var marc = its.filter(function (n) { return E.falta[chave(cat[0], n)] !== undefined; }).length;
        return '<details class="cartao" ' + (q || marc ? "open" : "") + '><summary style="cursor:pointer;font-weight:700">' + esc(cat[0]) + ' <span class="mudo peq">(' + its.length + " itens" + (marc ? " · " + marc + " faltando" : "") + ")</span></summary>" +
          '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">' + its.map(function (n) {
            var k = chave(cat[0], n), on = E.falta[k] !== undefined;
            return '<span style="display:inline-flex;align-items:center;gap:4px"><button type="button" class="peq ' + (on ? "bom" : "") + '" data-lc="' + esc(k) + '" aria-pressed="' + on + '">' + (on ? "✔ " : "") + esc(n) + "</button>" +
              (on ? '<input class="peq" data-lc-q="' + esc(k) + '" value="' + esc(E.falta[k]) + '" maxlength="20" placeholder="qtd" style="width:56px">' : "") + "</span>";
          }).join("") + "</div></details>";
      }).join("") + "</div>";
    c.innerHTML = h;
    ligar(c);
  }
  function ligar(c) {
    $("#lc-busca", c).oninput = function () { busca = this.value; var pos = this.selectionStart; desenhar(c); var b = $("#lc-busca", c); b.focus(); try { b.setSelectionRange(pos, pos); } catch (e) { /* */ } };
    $("#lc-add", c).onclick = function () {
      var n = $("#lc-novo", c).value.trim(), cat = $("#lc-novo-cat", c).value;
      if (!n) { A.avisar("Escreva o nome do item.", "erro"); return; }
      var cc = CAT.filter(function (x) { return x[0] === cat; })[0];
      if (itensDe(cc).some(function (i) { return norm(i) === norm(n); })) { A.avisar("Esse item já está na lista.", "erro"); return; }
      E.extras.push({ n: n, c: cat }); E.falta[chave(cat, n)] = ""; salvar(); desenhar(c); A.avisar("Item acrescentado e marcado", "ok");
    };
    $$("[data-lc]", c).forEach(function (b) {
      b.onclick = function () { var k = b.dataset.lc; if (E.falta[k] !== undefined) { delete E.falta[k]; delete E.carrinho[k]; } else E.falta[k] = ""; salvar(); desenhar(c); };
    });
    $$("[data-lc-q]", c).forEach(function (i) { i.oninput = function () { E.falta[i.dataset.lcQ] = this.value; salvar(); }; });
    $("#lc-merc", c).onclick = function () { if (!totalFalta()) { A.avisar("Marque primeiro o que está faltando em casa.", "erro"); return; } modoMercado = true; desenhar(c); };
    $("#lc-cop", c).onclick = function () {
      var t = textoFalta(); if (!t) { A.avisar("Nada marcado como faltando.", "erro"); return; }
      (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { A.avisar("Lista copiada", "ok"); }, function () { window.prompt("Copie a lista:", t); });
    };
    $("#lc-comp", c).onclick = function () { var t = textoFalta(); if (!t) { A.avisar("Nada marcado como faltando.", "erro"); return; } A.compartilhar({ titulo: "Lista de compras", texto: t }); };
    $("#lc-imp", c).onclick = imprimirFalta;
    $("#lc-imp-t", c).onclick = imprimirCompleta;
    $("#lc-limpar", c).onclick = function () {
      if (!totalFalta()) return;
      if (!A.confirmar("Desmarcar os " + totalFalta() + " itens? (os que você acrescentou continuam na lista)")) return;
      E.falta = {}; E.carrinho = {}; salvar(); desenhar(c);
    };
  }
  function ver(c, ctx) {
    P = ctx;
    c.innerHTML = '<div class="cartao vazio">Carregando…</div>';
    carregarDados().then(function () { desenhar(c); });
  }
  // usado pelas Receitas: marca ingredientes como "faltando" (acha o item no catálogo pelo nome; se não achar, acrescenta como item próprio)
  function marcarItens(ctx, lista) {
    if (ctx) P = ctx;
    return carregarDados().then(function () {
      var ach = 0, novos = 0;
      lista.forEach(function (it) {
        var nome = it[0], q = it[1] || "", alvo = null;
        CAT.forEach(function (c) { if (!alvo && itensDe(c).some(function (n) { return norm(n) === norm(nome); })) alvo = c[0]; });
        if (!alvo) { alvo = CAT[1][0]; if (!E.extras.some(function (x) { return x.c === alvo && norm(x.n) === norm(nome); })) { E.extras.push({ n: nome, c: alvo }); novos++; } } else ach++;
        var k = chave(alvo, nome);
        if (E.falta[k] === undefined || (q && !E.falta[k])) E.falta[k] = q;
      });
      salvar(); return { achados: ach, novos: novos };
    });
  }
  window.AGE_LISTA = { marcarItens: marcarItens, ver: ver, _catalogo: CAT, _texto: textoFalta, _estado: function () { return E; } };
})();
