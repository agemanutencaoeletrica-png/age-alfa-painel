// 🍽 Receitas (app da casa): catálogo no próprio app, "receita do dia" e cardápio da semana que mudam sozinhos,
// ingredientes que vão para a Lista de compras e receitas da própria família. Sem internet/IA: nada é buscado fora.
(function () {
  "use strict";
  var A = window.AGE, $ = A.$, $$ = A.$$, esc = A.esc, P = null;
  var CH = "receitas_casa", LOCAL = "age_receitas_casa", E = { minhas: [], fav: {} }, existe = false, timer = null, filtro = { tipo: "", q: "", fav: false }, aberta = "";

  // nome|tipo|minutos|porções|ingrediente~quantidade;…|passo¶passo…   (nomes dos ingredientes seguem os da Lista de compras)
  var BASE = [
    "Arroz soltinho|Acompanhamento|20|4|Arroz~1 xícara;Alho~2 dentes;Cebola~1/2;Óleo de soja~1 colher;Sal~a gosto|Refogue a cebola e o alho picados no óleo.¶Junte o arroz lavado e mexa 1 minuto.¶Cubra com 2 xícaras de água quente e sal.¶Cozinhe tampado em fogo baixo até secar a água, uns 15 minutos.",
    "Feijão de panela|Acompanhamento|40|6|Feijão carioca~2 xícaras;Alho~3 dentes;Cebola~1;Louro~2 folhas;Bacon~100 g;Óleo de soja~1 colher;Sal~a gosto|Deixe o feijão de molho 4 horas (opcional) e cozinhe na pressão por 25 minutos.¶Refogue o bacon, a cebola e o alho no óleo.¶Junte o feijão cozido com o caldo e o louro e deixe apurar 10 minutos.¶Acerte o sal.",
    "Frango grelhado com limão|Almoço|25|3|Peito de frango~3 filés;Limão~2;Alho~2 dentes;Sal~a gosto;Pimenta-do-reino~a gosto;Azeite de oliva~1 colher|Tempere os filés com limão, alho, sal e pimenta por 15 minutos.¶Aqueça a frigideira com o azeite.¶Grelhe 5 minutos de cada lado até dourar e ficar cozido por dentro.",
    "Carne moída refogada|Almoço|25|4|Carne moída~500 g;Cebola~1;Alho~2 dentes;Tomate~2;Cheiro-verde~a gosto;Óleo de soja~1 colher;Sal~a gosto|Refogue a cebola e o alho no óleo.¶Junte a carne e mexa até secar a água e dourar.¶Acrescente o tomate picado, sal e um pouco de água; cozinhe 10 minutos.¶Finalize com cheiro-verde.",
    "Macarrão ao molho de tomate|Almoço|25|4|Macarrão espaguete~500 g;Molho de tomate~1 sachê;Alho~2 dentes;Cebola~1/2;Azeite de oliva~2 colheres;Queijo parmesão ralado~a gosto;Sal~a gosto|Cozinhe o macarrão em água fervente com sal até ficar al dente.¶Refogue alho e cebola no azeite e junte o molho; deixe ferver 5 minutos.¶Misture ao macarrão escorrido e sirva com queijo ralado.",
    "Omelete de queijo|Café da manhã|10|1|Ovos~3;Queijo mussarela~3 fatias;Sal~a pitada;Óleo de soja~1 fio|Bata os ovos com sal.¶Aqueça a frigideira untada e despeje os ovos.¶Quando firmar embaixo, coloque o queijo, dobre ao meio e deixe derreter.",
    "Panqueca de carne|Jantar|40|4|Farinha de trigo~1 xícara;Leite integral~1 xícara;Ovos~2;Carne moída~300 g;Molho de tomate~1 sachê;Queijo mussarela~100 g;Sal~a gosto|Bata no liquidificador a farinha, o leite, os ovos e uma pitada de sal.¶Frite as panquecas em frigideira untada, uma concha de cada vez.¶Recheie com a carne moída refogada, enrole e cubra com molho e queijo.¶Leve ao forno até derreter o queijo.",
    "Strogonoff de frango|Almoço|35|4|Peito de frango~500 g;Cebola~1;Creme de leite~1 caixinha;Ketchup~3 colheres;Mostarda~1 colher;Cogumelo~1 lata;Sal~a gosto;Óleo de soja~1 colher|Corte o frango em cubos, tempere com sal e doure no óleo com a cebola.¶Junte ketchup, mostarda e os cogumelos; cozinhe 10 minutos.¶Desligue o fogo e misture o creme de leite.¶Sirva com arroz e batata palha.",
    "Sopa de legumes|Jantar|40|4|Batata~2;Cenoura~2;Chuchu~1;Abóbora~200 g;Cebola~1;Alho~2 dentes;Cheiro-verde~a gosto;Caldo de galinha~1 tablete;Sal~a gosto|Corte os legumes em cubos.¶Refogue cebola e alho, junte os legumes e cubra com água e o caldo.¶Cozinhe até amaciar, uns 25 minutos.¶Bata uma parte no liquidificador, volte à panela e finalize com cheiro-verde.",
    "Bolo de cenoura|Sobremesa|50|10|Cenoura~3;Ovos~3;Óleo de soja~1 xícara;Açúcar refinado~2 xícaras;Farinha de trigo~2 xícaras;Fermento em pó~1 colher;Chocolate em pó~4 colheres;Leite integral~1/2 xícara|Bata no liquidificador a cenoura, os ovos e o óleo.¶Misture com o açúcar e a farinha; por último o fermento.¶Asse em forma untada a 180 °C por 40 minutos.¶Cobertura: ferva o chocolate em pó, o açúcar e o leite até engrossar e despeje por cima.",
    "Brigadeiro|Sobremesa|20|20|Leite condensado~1 lata;Chocolate em pó~3 colheres;Manteiga~1 colher;Chocolate granulado~a gosto|Misture tudo na panela em fogo baixo, mexendo sem parar.¶Quando soltar do fundo da panela, passe para um prato untado.¶Depois de frio, enrole e passe no granulado.",
    "Pão de queijo de liquidificador|Lanche|45|20|Polvilho~2 xícaras;Leite integral~1 xícara;Ovos~2;Óleo de soja~1/2 xícara;Queijo parmesão ralado~1 xícara;Sal~1 colher|Bata tudo no liquidificador.¶Despeje em forminhas de empada ou forma de mini muffin.¶Asse a 200 °C por cerca de 25 minutos, até dourar.",
    "Vitamina de banana|Lanche|5|2|Banana~2;Leite integral~2 copos;Aveia~1 colher;Mel~1 colher|Bata tudo no liquidificador e sirva gelado.",
    "Tapioca de queijo|Café da manhã|10|1|Tapioca~4 colheres;Queijo mussarela~2 fatias|Espalhe a goma peneirada numa frigideira quente.¶Quando unir, coloque o queijo, dobre e deixe derreter.",
    "Escondidinho de carne|Almoço|60|6|Mandioca~1 kg;Carne moída~500 g;Cebola~1;Alho~2 dentes;Manteiga~2 colheres;Queijo mussarela~200 g;Sal~a gosto|Cozinhe a mandioca, amasse com manteiga e sal fazendo um purê.¶Refogue a carne com cebola e alho.¶Monte em camadas: purê, carne, purê e queijo.¶Leve ao forno 20 minutos até gratinar.",
    "Salada de maionese|Acompanhamento|40|6|Batata~3;Cenoura~2;Maionese~4 colheres;Cheiro-verde~a gosto;Sal~a gosto|Cozinhe a batata e a cenoura em cubos até ficarem macias, sem desmanchar.¶Escorra, deixe esfriar e misture a maionese, o sal e o cheiro-verde.",
    "Arroz com frango (arroz de panela)|Almoço|45|4|Coxa e sobrecoxa~600 g;Arroz~2 xícaras;Cebola~1;Alho~3 dentes;Tomate~2;Cheiro-verde~a gosto;Óleo de soja~2 colheres;Sal~a gosto|Doure o frango temperado no óleo.¶Junte cebola, alho e tomate e refogue.¶Acrescente o arroz, 4 xícaras de água quente e sal.¶Cozinhe tampado em fogo baixo até o arroz ficar macio; finalize com cheiro-verde.",
    "Ovo mexido com tomate|Café da manhã|10|2|Ovos~4;Tomate~1;Cebola~1/4;Sal~a pitada;Azeite de oliva~1 fio|Refogue a cebola e o tomate picados no azeite.¶Junte os ovos batidos com sal e mexa em fogo baixo até cozinhar.",
    "Pizza de frigideira|Jantar|25|2|Farinha de trigo~1 xícara;Leite integral~1/2 xícara;Ovos~1;Fermento em pó~1 colher;Molho de tomate~4 colheres;Queijo mussarela~150 g;Orégano~a gosto|Misture farinha, leite, ovo, fermento e uma pitada de sal até formar uma massa mole.¶Espalhe numa frigideira untada e tampe por 5 minutos.¶Vire, cubra com molho, queijo e orégano; tampe até derreter.",
    "Purê de batata|Acompanhamento|30|4|Batata~5;Leite integral~1/2 xícara;Manteiga~2 colheres;Sal~a gosto|Cozinhe as batatas descascadas até desmancharem ao garfo.¶Amasse ainda quentes com a manteiga, o leite morno e o sal.",
    "Estrogonofe de carne|Almoço|35|4|Alcatra~500 g;Cebola~1;Creme de leite~1 caixinha;Ketchup~3 colheres;Mostarda~1 colher;Cogumelo~1 lata;Sal~a gosto|Corte a carne em tiras finas, tempere e doure bem na panela quente.¶Junte a cebola, o ketchup, a mostarda e os cogumelos; cozinhe 10 minutos.¶Desligue e misture o creme de leite.",
    "Bolo de fubá|Sobremesa|50|10|Fubá~1 xícara;Farinha de trigo~1 xícara;Açúcar refinado~1 xícara;Ovos~3;Leite integral~1 xícara;Óleo de soja~1/2 xícara;Fermento em pó~1 colher|Bata no liquidificador ovos, leite, óleo e açúcar.¶Misture o fubá e a farinha e, por último, o fermento.¶Asse em forma untada a 180 °C por 40 minutos.",
    "Mousse de maracujá|Sobremesa|15|8|Leite condensado~1 lata;Creme de leite~1 lata;Maracujá~3 (polpa)|Bata no liquidificador o leite condensado, o creme de leite e a polpa do maracujá.¶Leve à geladeira por 3 horas antes de servir.",
    "Pudim de leite|Sobremesa|70|8|Leite condensado~1 lata;Leite integral~1 lata (a mesma medida);Ovos~3;Açúcar refinado~1 xícara (calda)|Faça a calda queimando o açúcar na forma de pudim.¶Bata no liquidificador o leite condensado, o leite e os ovos.¶Despeje na forma e asse em banho-maria a 180 °C por 50 minutos.¶Leve à geladeira por 4 horas e desenforme.",
    "Quibebe de abóbora com carne seca|Jantar|40|4|Abóbora~500 g;Carne seca~200 g;Cebola~1;Alho~2 dentes;Cheiro-verde~a gosto|Dessalgue e cozinhe a carne seca; desfie.¶Refogue cebola e alho, junte a carne e a abóbora em cubos com um pouco de água.¶Cozinhe até a abóbora desmanchar e finalize com cheiro-verde.",
    "Lasanha de presunto e queijo|Jantar|60|8|Lasanha~500 g;Presunto~300 g;Queijo mussarela~300 g;Molho de tomate~2 sachês;Leite integral~1/2 litro;Farinha de trigo~3 colheres;Manteiga~2 colheres;Queijo parmesão ralado~a gosto|Faça o molho branco: derreta a manteiga, junte a farinha, o leite e mexa até engrossar; tempere.¶Em travessa, monte camadas de molho de tomate, massa, presunto, queijo e molho branco.¶Cubra com parmesão e asse a 200 °C por 30 minutos.",
    "Frango assado com batatas|Almoço|80|4|Coxa e sobrecoxa~1 kg;Batata~4;Alho~4 dentes;Limão~1;Páprica~1 colher;Azeite de oliva~3 colheres;Sal~a gosto|Tempere o frango com alho, limão, páprica e sal por 30 minutos.¶Disponha numa assadeira com as batatas em pedaços e regue com azeite.¶Asse a 200 °C por 50 a 60 minutos, virando uma vez.",
    "Salpicão de frango|Jantar|30|6|Peito de frango~400 g;Cenoura~1;Maionese~5 colheres;Uva-passa~1/2 xícara;Milho em lata~1 lata;Batata palha~a gosto|Cozinhe o frango e desfie.¶Misture com a cenoura ralada, o milho, a uva-passa e a maionese.¶Sirva gelado com batata palha por cima.",
    "Caldo verde|Jantar|40|4|Batata~4;Couve~4 folhas;Linguiça calabresa~200 g;Cebola~1;Alho~2 dentes;Azeite de oliva~2 colheres;Sal~a gosto|Cozinhe a batata com cebola e alho em 1 litro de água e bata no liquidificador.¶Volte à panela, junte a couve em tiras finíssimas e a linguiça frita em rodelas.¶Cozinhe 5 minutos e finalize com um fio de azeite.",
    "Torta de liquidificador|Jantar|50|8|Farinha de trigo~2 xícaras;Leite integral~1 xícara;Ovos~3;Óleo de soja~1/2 xícara;Fermento em pó~1 colher;Presunto~150 g;Queijo mussarela~150 g;Sal~a gosto|Bata no liquidificador farinha, leite, ovos, óleo e sal; junte o fermento sem bater.¶Em forma untada, ponha metade da massa, o recheio de presunto e queijo e cubra com o resto.¶Asse a 180 °C por 40 minutos.",
    "Sanduíche natural|Lanche|10|2|Pão de forma~4 fatias;Peito de frango~100 g (cozido);Maionese~2 colheres;Cenoura~1/2;Alface~2 folhas;Tomate~1|Desfie o frango e misture com maionese e cenoura ralada.¶Monte o sanduíche com alface e tomate.",
    "Feijoada completa|Especial de fim de semana|180|8|Feijão preto~1 kg;Linguiça calabresa~300 g;Bacon~200 g;Carne seca~300 g;Costelinha de porco~400 g;Cebola~2;Alho~5 dentes;Louro~3 folhas;Laranja~2 (para servir);Couve~1 maço;Farofa pronta~a gosto|Dessalgue a carne seca e a costelinha de véspera.¶Cozinhe o feijão na pressão com as carnes por 40 minutos.¶Refogue bacon, linguiça, cebola e alho e junte ao feijão com o louro; apure 40 minutos.¶Sirva com arroz, couve refogada, laranja e farofa.",
    "Risoto de frango com cogumelos|Especial de fim de semana|50|4|Arroz~2 xícaras (arbóreo ou comum);Peito de frango~400 g;Cogumelo~200 g;Cebola~1;Alho~2 dentes;Caldo de galinha~1 litro (pronto);Queijo parmesão ralado~1/2 xícara;Manteiga~2 colheres|Doure o frango em cubos; reserve.¶Refogue cebola, alho e cogumelos na manteiga e junte o arroz.¶Vá acrescentando o caldo quente, uma concha por vez, mexendo até o arroz ficar cremoso.¶Misture o frango e o parmesão e sirva.",
    "Moqueca de peixe|Especial de fim de semana|45|4|Filé de peixe~600 g;Tomate~3;Cebola~2;Pimentão~1;Leite de coco~200 ml;Limão~2;Coentro~a gosto;Azeite de oliva~3 colheres;Sal~a gosto|Tempere o peixe com limão e sal.¶Em panela, faça camadas de cebola, tomate, pimentão e peixe.¶Regue com leite de coco e azeite, tampe e cozinhe 20 minutos.¶Finalize com coentro e sirva com arroz e pirão.",
    "Churrasco de forno|Especial de fim de semana|90|6|Picanha~1 kg;Linguiça toscana~500 g;Sal~a gosto;Pão de queijo~a gosto;Farofa pronta~a gosto;Tomate~3;Cebola~2;Limão~2|Tempere a carne só com sal grosso.¶Asse a picanha a 220 °C por cerca de 40 minutos, virando uma vez, e a linguiça junto.¶Sirva com vinagrete (tomate, cebola, limão, azeite e sal), farofa e pão de queijo.",
    "Costela no forno|Especial de fim de semana|240|6|Costela~2 kg;Alho~6 dentes;Cebola~2;Louro~3 folhas;Sal~a gosto;Pimenta-do-reino~a gosto;Cerveja~1 lata|Tempere a costela com alho, sal, pimenta e louro e deixe de véspera na geladeira.¶Cubra com papel alumínio, regue com a cerveja e asse a 180 °C por cerca de 3 horas.¶Retire o alumínio nos últimos 30 minutos para dourar.",
    "Galinhada|Especial de fim de semana|60|6|Coxa e sobrecoxa~1 kg;Arroz~3 xícaras;Cebola~2;Alho~4 dentes;Açafrão~1 colher;Milho verde~1 lata;Cheiro-verde~a gosto;Óleo de soja~3 colheres;Sal~a gosto|Doure o frango temperado no óleo.¶Junte cebola, alho e açafrão; refogue.¶Acrescente o arroz, 6 xícaras de água quente e sal; cozinhe tampado até secar.¶Misture o milho e o cheiro-verde antes de servir.",
    "Pizza caseira|Especial de fim de semana|90|6|Farinha de trigo~3 xícaras;Fermento biológico~1 sachê;Açúcar refinado~1 colher;Azeite de oliva~3 colheres;Molho de tomate~1 sachê;Queijo mussarela~400 g;Orégano~a gosto;Sal~1 colher|Misture a farinha, o fermento, o açúcar e o sal; junte 1 xícara de água morna e o azeite e sove 10 minutos.¶Deixe a massa descansar 1 hora até dobrar.¶Abra, cubra com molho, queijo e orégano e asse a 220 °C por 15 a 20 minutos.",
    "Café com leite e pão na chapa|Café da manhã|8|1|Pão francês~1;Manteiga~1 colher;Café~1 xícara;Leite integral~1/2 xícara|Corte o pão ao meio, passe manteiga e doure na chapa ou frigideira.¶Sirva com o café com leite."
  ];
  var TIPOS = ["Café da manhã", "Almoço", "Jantar", "Lanche", "Acompanhamento", "Sobremesa", "Especial de fim de semana"];

  function conv(l) {
    var p = l.split("|");
    return { id: "b:" + p[0], nome: p[0], tipo: p[1], min: +p[2], porc: +p[3], ing: p[4].split(";").map(function (x) { var y = x.split("~"); return [y[0], y[1] || ""]; }), passos: p[5].split("¶"), base: true };
  }
  var CATALOGO = BASE.map(conv);
  function todas() { return E.minhas.concat(CATALOGO); }
  function norm(t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }

  // Renovação automática: o dia e a semana escolhem receitas do catálogo (e das suas) sozinhos
  function diaN(d) { d = d || new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); }
  function escolher(tipos, semente) {
    var l = todas().filter(function (r) { return tipos.indexOf(r.tipo) >= 0; });
    return l.length ? l[((semente % l.length) + l.length) % l.length] : null;
  }
  function doDia(d) { var n = diaN(d); return { almoco: escolher(["Almoço"], n), jantar: escolher(["Jantar"], n + 1), sobremesa: escolher(["Sobremesa"], n), cafe: escolher(["Café da manhã"], n), lanche: escolher(["Lanche"], n), especial: escolher(["Especial de fim de semana"], Math.floor(n / 7)) }; }
  var DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  function cardapioSemana(d) {
    d = d || new Date();
    var ini = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay()), out = [];
    for (var i = 0; i < 7; i++) { var dd = new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + i), n = diaN(dd); var fds = i === 0 || i === 6; out.push({ dia: DIAS[i], data: dd, almoco: fds ? escolher(["Especial de fim de semana"], Math.floor(diaN(ini) / 7) * 2 + (i === 6 ? 1 : 0)) : escolher(["Almoço"], n), jantar: escolher(["Jantar"], n + 3), especial: fds }); }
    return out;
  }

  function lerLocal() { try { return JSON.parse(localStorage.getItem(LOCAL) || "null"); } catch (e) { return null; } }
  function ajusta(v) { return { minhas: (v && v.minhas) || [], fav: (v && v.fav) || {} }; }
  function salvar() {
    try { localStorage.setItem(LOCAL, JSON.stringify(E)); } catch (e) { /* */ }
    clearTimeout(timer);
    timer = setTimeout(function () {
      var d = { valor: E, atualizado_em: new Date().toISOString() };
      Promise.resolve(existe ? P.sb.from("app_config").update(d).eq("chave", CH) : P.sb.from("app_config").insert(Object.assign({ chave: CH }, d)))
        .then(function (r) { if (r && r.error) throw r.error; existe = true; }).catch(function () { /* fica a cópia do aparelho */ });
    }, 700);
  }
  function carregar() {
    return Promise.resolve(P.sb.from("app_config").select("*").eq("chave", CH)).then(function (r) {
      var v = r && r.data && r.data[0]; existe = !!v;
      E = v && v.valor && typeof v.valor === "object" ? ajusta(v.valor) : ajusta(lerLocal());
    }, function () { E = ajusta(lerLocal()); });
  }

  function textoReceita(r) {
    return "🍽 " + r.nome + " (" + r.tipo + " · " + r.min + " min · " + r.porc + " porç.)\n\nIngredientes:\n" + r.ing.map(function (i) { return "• " + i[0] + (i[1] ? " — " + i[1] : ""); }).join("\n") + "\n\nModo de preparo:\n" + r.passos.map(function (s, i) { return (i + 1) + ". " + s; }).join("\n");
  }
  function cartaoMini(r, rot) {
    if (!r) return "";
    return '<button type="button" class="peq" data-rc-abrir="' + esc(r.id) + '" style="display:block;width:100%;text-align:left;margin:4px 0">' + (rot ? "<b>" + esc(rot) + ":</b> " : "") + esc(r.nome) + ' <span class="mudo">· ' + r.min + " min</span></button>";
  }
  function htmlReceita(r) {
    var fav = E.fav[r.id];
    return '<div class="cartao"><div class="linha"><h3 style="margin:0">' + esc(r.nome) + '</h3><span class="dir"><button class="peq" data-rc-fav="' + esc(r.id) + '" aria-label="Favorita">' + (fav ? "⭐" : "☆") + '</button> <button class="peq" data-rc-fechar>✕</button></span></div>' +
      '<p class="peq mudo" style="margin:4px 0 8px">' + esc(r.tipo) + " · " + r.min + " min · " + r.porc + " porção(ões)" + (r.base ? "" : " · sua receita") + "</p>" +
      '<b class="peq">Ingredientes</b> <span class="peq mudo">(desmarque o que já tem em casa)</span><div id="rc-ing">' + r.ing.map(function (i, k) {
        return '<label style="display:block;padding:4px 0"><input type="checkbox" data-rc-i="' + k + '" checked> ' + esc(i[0]) + (i[1] ? ' <span class="mudo">— ' + esc(i[1]) + "</span>" : "") + "</label>";
      }).join("") + "</div>" +
      '<b class="peq">Modo de preparo</b><ol style="margin:6px 0 10px;padding-left:20px">' + r.passos.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ol>" +
      '<div class="acoes" style="margin:0"><button class="bom" data-rc-lista="' + esc(r.id) + '">🛒 Pôr os marcados na lista de compras</button><button data-rc-cop="' + esc(r.id) + '">📋 Copiar</button><button data-rc-comp="' + esc(r.id) + '">📤 Compartilhar</button>' + (r.base ? "" : '<button class="perigo" data-rc-del="' + esc(r.id) + '">🗑 Apagar</button>') + "</div></div>";
  }
  function acharId(id) { return todas().filter(function (r) { return r.id === id; })[0]; }

  function desenhar(c) {
    var d = doDia(), sem = cardapioSemana(), hoje = new Date().getDay(), q = norm(filtro.q);
    var lista = todas().filter(function (r) { return (!filtro.tipo || r.tipo === filtro.tipo) && (!filtro.fav || E.fav[r.id]) && (!q || norm(r.nome + " " + r.ing.map(function (i) { return i[0]; }).join(" ")).indexOf(q) >= 0); });
    var h = '<div class="cab-secao"><h2>🍽 Receitas</h2><span class="mudo peq">' + todas().length + " receitas</span></div>" +
      '<div class="cartao"><h3 style="margin-top:0">✨ Hoje (muda sozinho todo dia)</h3>' + (new Date().getDay() % 6 === 0 ? cartaoMini(d.especial, "⭐ Especial do fim de semana") : "") + cartaoMini(d.cafe, "Café") + cartaoMini(d.almoco, "Almoço") + cartaoMini(d.lanche, "Lanche") + cartaoMini(d.jantar, "Jantar") + cartaoMini(d.sobremesa, "Sobremesa") + "</div>" +
      '<details class="cartao"><summary style="cursor:pointer;font-weight:700">📆 Cardápio da semana (renova todo domingo)</summary>' + sem.map(function (s, i) {
        return '<div style="margin-top:8px;' + (i === hoje ? "font-weight:700" : "") + '"><span class="peq">' + s.dia + " " + s.data.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) + (i === hoje ? " (hoje)" : "") + "</span>" + cartaoMini(s.almoco, s.especial ? "⭐ Especial" : "Almoço") + cartaoMini(s.jantar, "Jantar") + "</div>";
      }).join("") + '<div class="acoes" style="margin:10px 0 0"><button id="rc-sem-lista">🛒 Pôr os ingredientes da semana na lista</button><button id="rc-sem-cop">📋 Copiar o cardápio</button></div></details>' +
      '<div id="rc-aberta">' + (aberta && acharId(aberta) ? htmlReceita(acharId(aberta)) : "") + "</div>" +
      '<div class="filtros"><input id="rc-busca" type="search" placeholder="Buscar receita ou ingrediente" value="' + esc(filtro.q) + '"><select id="rc-tipo"><option value="">Todos os tipos</option>' + TIPOS.map(function (t) { return '<option' + (filtro.tipo === t ? " selected" : "") + ">" + t + "</option>"; }).join("") + '</select><label class="peq"><input type="checkbox" id="rc-fav"' + (filtro.fav ? " checked" : "") + "> só favoritas ⭐</label><button id=\"rc-nova\">+ Minha receita</button></div>" +
      (lista.length ? lista.map(function (r) { return cartaoMini({ id: r.id, nome: (E.fav[r.id] ? "⭐ " : "") + r.nome + " · " + r.tipo, min: r.min }); }).join("") : '<div class="cartao vazio">Nenhuma receita com esse filtro.</div>');
    c.innerHTML = h; ligar(c);
  }
  function ingredientesMarcados(c, r) {
    return $$("[data-rc-i]", c).filter(function (x) { return x.checked; }).map(function (x) { return r.ing[+x.dataset.rcI]; });
  }
  function ligar(c) {
    function ir(id) { aberta = id; desenhar(c); var el = $("#rc-aberta", c); if (el && el.scrollIntoView) el.scrollIntoView({ block: "start" }); }
    $$("[data-rc-abrir]", c).forEach(function (b) { b.onclick = function () { ir(b.dataset.rcAbrir); }; });
    $$("[data-rc-fechar]", c).forEach(function (b) { b.onclick = function () { aberta = ""; desenhar(c); }; });
    $$("[data-rc-fav]", c).forEach(function (b) { b.onclick = function () { var id = b.dataset.rcFav; if (E.fav[id]) delete E.fav[id]; else E.fav[id] = true; salvar(); desenhar(c); }; });
    $$("[data-rc-lista]", c).forEach(function (b) {
      b.onclick = function () {
        var r = acharId(b.dataset.rcLista), its = ingredientesMarcados(c, r);
        if (!its.length) { A.avisar("Nenhum ingrediente marcado.", "erro"); return; }
        window.AGE_LISTA.marcarItens(P, its).then(function (x) { A.avisar(its.length + " ingrediente(s) na Lista de compras" + (x.novos ? " (" + x.novos + " novo(s) acrescentado(s))" : ""), "ok"); });
      };
    });
    $$("[data-rc-cop]", c).forEach(function (b) { b.onclick = function () { var t = textoReceita(acharId(b.dataset.rcCop)); (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { A.avisar("Receita copiada", "ok"); }, function () { window.prompt("Copie a receita:", t); }); }; });
    $$("[data-rc-comp]", c).forEach(function (b) { b.onclick = function () { var r = acharId(b.dataset.rcComp); A.compartilhar({ titulo: r.nome, texto: textoReceita(r) }); }; });
    $$("[data-rc-del]", c).forEach(function (b) { b.onclick = function () { if (!A.confirmar("Apagar esta receita?")) return; E.minhas = E.minhas.filter(function (r) { return r.id !== b.dataset.rcDel; }); aberta = ""; salvar(); desenhar(c); }; });
    $("#rc-busca", c).oninput = function () { filtro.q = this.value; var pos = this.selectionStart; desenhar(c); var b = $("#rc-busca", c); b.focus(); try { b.setSelectionRange(pos, pos); } catch (e) { /* */ } };
    $("#rc-tipo", c).onchange = function () { filtro.tipo = this.value; desenhar(c); };
    $("#rc-fav", c).onchange = function () { filtro.fav = this.checked; desenhar(c); };
    $("#rc-nova", c).onclick = function () { nova(c); };
    $("#rc-sem-lista", c).onclick = function () {
      var m = {}, its = [];
      cardapioSemana().forEach(function (s) { [s.almoco, s.jantar].forEach(function (r) { if (r) r.ing.forEach(function (i) { if (!m[norm(i[0])]) { m[norm(i[0])] = 1; its.push([i[0], ""]); } }); }); });
      if (!A.confirmar("Marcar na Lista de compras os " + its.length + " ingredientes dos almoços e jantares da semana? Depois desmarque lá o que já tem em casa.")) return;
      window.AGE_LISTA.marcarItens(P, its).then(function () { A.avisar(its.length + " ingredientes na Lista de compras", "ok"); });
    };
    $("#rc-sem-cop", c).onclick = function () {
      var t = "📆 Cardápio da semana\n" + cardapioSemana().map(function (s) { return "\n" + s.dia + " " + s.data.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) + "\n  Almoço: " + (s.almoco ? s.almoco.nome : "-") + "\n  Jantar: " + (s.jantar ? s.jantar.nome : "-"); }).join("");
      (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { A.avisar("Cardápio copiado", "ok"); }, function () { window.prompt("Copie o cardápio:", t); });
    };
  }
  function nova(c) {
    var j = A.janela('<label>Nome<input id="rn-nome" maxlength="80"></label><label>Tipo<select id="rn-tipo">' + TIPOS.map(function (t) { return "<option>" + t + "</option>"; }).join("") + '</select></label><label>Tempo (minutos)<input id="rn-min" type="number" inputmode="numeric" value="30"></label><label>Porções<input id="rn-porc" type="number" inputmode="numeric" value="4"></label>' +
      '<label>Ingredientes (um por linha; pode usar "Arroz — 2 xícaras")<textarea id="rn-ing" rows="6"></textarea></label><label>Modo de preparo (um passo por linha)<textarea id="rn-pas" rows="6"></textarea></label><div class="acoes"><button class="prim" id="rn-ok">💾 Salvar</button></div>', { titulo: "Minha receita" });
    $("#rn-ok", j.el).onclick = function () {
      var nome = $("#rn-nome", j.el).value.trim(), ing = $("#rn-ing", j.el).value.split("\n").map(function (x) { return x.trim(); }).filter(Boolean), pas = $("#rn-pas", j.el).value.split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
      if (!nome || !ing.length || !pas.length) { A.avisar("Preencha nome, ingredientes e modo de preparo.", "erro"); return; }
      var r = { id: "m:" + A.uuid(), nome: nome, tipo: $("#rn-tipo", j.el).value, min: +$("#rn-min", j.el).value || 0, porc: +$("#rn-porc", j.el).value || 1,
        ing: ing.map(function (x) { var y = x.split(/\s[—–-]\s/); return [y[0].trim(), (y[1] || "").trim()]; }), passos: pas };
      E.minhas.unshift(r); salvar(); aberta = r.id; j.fechar(); desenhar(c); A.avisar("Receita guardada", "ok");
    };
  }
  function ver(c, ctx) { P = ctx; c.innerHTML = '<div class="cartao vazio">Carregando…</div>'; carregar().then(function () { desenhar(c); }); }
  window.AGE_RECEITAS = { ver: ver, _catalogo: CATALOGO, _doDia: doDia, _semana: cardapioSemana };
})();
