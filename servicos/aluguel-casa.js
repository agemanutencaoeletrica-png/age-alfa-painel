// 🏠 Aluguel casa (CASA, não é da firma): contrato de locação residencial + vistoria de entrada/saída com fotos + PDF.
// Estado em app_config chave "aluguel_casa" = { contratos: [ {id, status, locador, locatario, imovel, cond, vistoria, saida} ] }.
// Fotos no bucket "fotos" em admin/aluguel/<contrato>/... (caminhos dentro do contrato). Sem SQL novo. Usa as funções do admin.js (P).
// O texto do contrato é modelo para revisão do advogado antes do uso.
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var CHAVE = "aluguel_casa", P = null, dados = { contratos: [] }, existe = false, abertoId = null, urls = {};
  var COMODOS = ["Sala", "Cozinha", "Quarto 1", "Quarto 2", "Banheiro", "Área de serviço", "Quintal / garagem", "Fachada e muro"];
  var GARANTIAS = { caucao: "Caução em dinheiro", fianca: "Fiança", seguro: "Seguro-fiança", nenhuma: "Nenhuma (a combinar)" };

  function falha(e) { if (P && P.falhou) P.falhou(e); else A.avisar(A.msgErro ? A.msgErro(e) : "Erro", "erro"); }
  function carregar() {
    return Promise.resolve(P.sb.from("app_config").select("*").eq("chave", CHAVE)).then(function (r) {
      var v = r && r.data && r.data[0]; existe = !!v;
      dados = v && v.valor && Array.isArray(v.valor.contratos) ? v.valor : { contratos: [] };
    });
  }
  function gravar() {
    var d = { valor: dados, atualizado_em: new Date().toISOString() };
    return Promise.resolve(existe ? P.sb.from("app_config").update(d).eq("chave", CHAVE) : P.sb.from("app_config").insert(Object.assign({ chave: CHAVE }, d)))
      .then(function (r) { if (r && r.error) throw r.error; existe = true; });
  }
  function cont(id) { return dados.contratos.filter(function (c) { return c.id === id; })[0]; }
  function novoContrato() {
    return { id: A.uuid(), criado: new Date().toISOString(), status: "rascunho",
      locador: {}, locatario: {}, imovel: { end: "Rua das Petúnias, nº 1307, bairro Lindéia, Belo Horizonte - MG" },
      cond: { garantia: "caucao", indice: "IPCA", iptu: "locatario", meses: 30, multa: 3, devolucaoDias: 30 },
      vistoria: { comodos: COMODOS.map(function (n) { return { id: A.uuid(), nome: n, fotos: [], saida: [] }; }), tinta: {} } };
  }

  // ---------- utilidades ----------
  function dig(s) { return String(s || "").replace(/\D/g, ""); }
  function cpfOk(s) {
    var d = dig(s); if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
    for (var t = 9; t < 11; t++) { var soma = 0; for (var i = 0; i < t; i++) soma += Number(d[i]) * (t + 1 - i); var dv = (soma * 10) % 11 % 10; if (dv !== Number(d[t])) return false; }
    return true;
  }
  function fmtCpf(s) { var d = dig(s); return d.length === 11 ? d.slice(0, 3) + "." + d.slice(3, 6) + "." + d.slice(6, 9) + "-" + d.slice(9) : String(s || ""); }
  var UN = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
  var DZ = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
  var CT = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
  function ate999(n) {
    if (n === 100) return "cem"; var p = [];
    if (n >= 100) { p.push(CT[Math.floor(n / 100)]); n %= 100; }
    if (n >= 20) { p.push(DZ[Math.floor(n / 10)] + (n % 10 ? " e " + UN[n % 10] : "")); } else if (n > 0 || !p.length) p.push(UN[n]);
    return p.join(" e ");
  }
  function inteiroExt(n) {
    if (n === 0) return "zero"; var mil = Math.floor(n / 1000), r = n % 1000, p = [];
    if (mil) p.push(mil === 1 ? "mil" : ate999(mil) + " mil");
    if (r) p.push(ate999(r));
    return p.join(r && (r < 100 || r % 100 === 0) ? " e " : " ");
  }
  function extenso(v) {
    v = Math.round((Number(v) || 0) * 100) / 100; var r = Math.floor(v), c = Math.round((v - r) * 100);
    var s = inteiroExt(r) + (r === 1 ? " real" : " reais"); if (c) s += " e " + inteiroExt(c) + (c === 1 ? " centavo" : " centavos");
    return s;
  }
  function dataBR(iso) { return iso ? A.dataSimples(iso) : ""; }
  function somaMes(iso, n) { var d = new Date(iso + "T12:00:00"); d.setMonth(d.getMonth() + Number(n)); d.setDate(d.getDate() - 1); return A.isoLocal(d); }
  function v(x) { return x === undefined || x === null || String(x).trim() === "" ? "[___]" : String(x).trim(); }
  function faltas(c) {
    var f = [], L = c.locador, T = c.locatario, I = c.imovel, C = c.cond;
    [["Locadora: nome", L.nome], ["Locadora: CPF", L.cpf], ["Locadora: RG", L.rg], ["Locadora: endereço", L.end], ["Locatário: nome", T.nome], ["Locatário: CPF", T.cpf], ["Locatário: RG", T.rg], ["Locatário: endereço", T.end],
      ["Imóvel: endereço", I.end], ["Aluguel (valor)", C.aluguel], ["Dia do pagamento", C.dia], ["Início da locação", C.inicio], ["Prazo (meses)", C.meses]].forEach(function (x) { if (!String(x[1] || "").trim()) f.push(x[0]); });
    if (C.garantia === "caucao" && !C.caucao) f.push("Valor da caução");
    if (!C.pix && !C.conta) f.push("Pix ou conta para o pagamento");
    return f;
  }

  // ---------- 📷 leitura do RG (foto ou PDF): só os dados, o arquivo não é guardado ----------
  function lerRg(t) {
    t = String(t || "").replace(/\r/g, ""); var r = {}, m, flat = t.replace(/\s+/g, " ");
    m = flat.match(/\b(\d{3})[.\s]?(\d{3})[.\s]?(\d{3})[-\s]?(\d{2})\b/g) || [];
    for (var i = 0; i < m.length; i++) { if (cpfOk(m[i])) { r.cpf = fmtCpf(m[i]); break; } }
    m = flat.match(/\b([A-Z]{2})[-\s]?(\d{1,2}[.\s]?\d{3}[.\s]?\d{3})\b/); if (m) r.rg = m[1] + "-" + m[2].replace(/\s/g, "");
    m = flat.match(/nascimento[^0-9]{0,15}(\d{1,2})\s*[\/.-]\s*(\d{1,2})\s*[\/.-]\s*(\d{4})/i);
    if (m) r.nasc = m[3] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2);
    m = t.match(/nome\s*\n\s*([A-ZÀ-Ú][A-ZÀ-Ú ]{5,})/i) || t.match(/nome[:\s]+([A-ZÀ-Ú][A-ZÀ-Ú ]{5,})/i); if (m) r.nome = m[1].trim().replace(/\s+/g, " ");
    m = t.match(/naturalidade\s*\n?\s*([A-ZÀ-Ú][A-ZÀ-Ú ]+-[A-Z]{2})/i); if (m) r.natural = m[1].trim();
    return r;
  }
  function lerDocumento(c, quem, aoFim) {
    var inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*,application/pdf";
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      A.avisar("Lendo o documento…", "ok");
      Promise.resolve(window.AGE_PAG && window.AGE_PAG.lerArquivo ? window.AGE_PAG.lerArquivo(f) : "").then(function (t) {
        var r = lerRg(t), alvo = quem === "locador" ? c.locador : c.locatario, achou = [];
        if (r.nome && !alvo.nome) { alvo.nome = r.nome; achou.push("nome"); }
        ["cpf", "rg", "nasc", "natural"].forEach(function (k) { if (r[k]) { alvo[k] = r[k]; achou.push(k.toUpperCase()); } });
        if (!achou.length) { A.avisar("Não consegui ler dados desse documento. Digite à mão (a leitura depende da qualidade da foto).", "erro"); return; }
        return gravar().then(function () { A.avisar("Li: " + achou.join(", ") + ". ⚠️ Confira antes de usar (a leitura da foto pode errar).", "ok"); aoFim(); });
      }).catch(falha);
    };
    inp.click();
  }

  // ---------- 📄 texto do contrato ----------
  function textoContrato(c) {
    var L = c.locador, T = c.locatario, I = c.imovel, C = c.cond, B = [];
    function H(t) { B.push({ h: t }); } function Pp(t) { B.push({ p: t }); } function Li(t) { B.push({ li: t }); }
    function pessoa(x, fim) {
      return v(x.nome) + ", " + v(x.nac) + ", " + v(x.civil) + ", " + v(x.prof) + (x.nasc ? ", nascido(a) em " + dataBR(x.nasc) : "") + (x.natural ? ", natural de " + x.natural : "") +
        ", CPF " + v(x.cpf) + ", RG " + v(x.rg) + ", residente em " + v(x.end) + ", telefone " + v(x.tel) + ", e-mail " + v(x.email) + fim;
    }
    var ate = C.inicio && C.meses ? somaMes(C.inicio, C.meses) : "";
    var gar = { caucao: "Caução em dinheiro de " + v(C.cauMeses || "3") + " aluguéis, R$ " + v(C.caucao) + ", depositada em poupança em nome do LOCADOR e devolvida, com a correção da poupança, até " + v(C.devolucaoDias) + " dias após a devolução do imóvel, descontados débitos e os reparos da Cláusula 8ª.",
      fianca: "Fiança, com os fiadores indicados neste contrato, que respondem solidariamente por todas as obrigações até a entrega das chaves. Fiador(a): " + v(C.fiador) + ".",
      seguro: "Seguro-fiança, apólice nº " + v(C.apolice) + ", contratada e renovada pelo LOCATÁRIO durante toda a locação.",
      nenhuma: "As partes não estabelecem garantia locatícia neste contrato." }[C.garantia] || "";
    B.push({ titulo: "CONTRATO DE LOCAÇÃO RESIDENCIAL" });
    Pp("Contrato regido pela Lei 8.245/1991.");
    H("Partes");
    Pp("LOCADOR(A): " + pessoa(L, "."));
    Pp("O imóvel pertence à LOCADORA, que aluga em nome próprio: contrato, recibos, conta bancária e chave Pix da Cláusula 4ª ficam em nome e CPF dela.");
    Pp("LOCATÁRIO(A): " + pessoa(T, "."));
    if (C.garantia === "fianca") Pp("FIADOR(A): " + v(C.fiador) + ".");
    H("Cláusula 1ª - Do imóvel");
    Pp("O LOCADOR dá em locação ao LOCATÁRIO o imóvel residencial situado em " + v(I.end) + (I.compl ? ", " + I.compl : "") + ", CEP " + v(I.cep) + ", matrícula/inscrição " + v(I.matricula) + ", com as características e o estado descritos no Anexo I (Laudo de Vistoria de Entrada, com fotos), que faz parte deste contrato.");
    H("Cláusula 2ª - Da finalidade");
    Pp("O imóvel destina-se exclusivamente à moradia do LOCATÁRIO e de sua família. É proibido usar o imóvel para comércio, escritório, oficina ou depósito, sem autorização escrita do LOCADOR.");
    H("Cláusula 3ª - Do prazo");
    Pp("A locação dura " + v(C.meses) + " meses, de " + v(dataBR(C.inicio)) + " a " + v(dataBR(ate)) + ". Ao fim do prazo, o LOCATÁRIO devolve o imóvel nas condições da Cláusula 8ª, sem necessidade de aviso. Se continuar no imóvel por mais de 30 dias sem oposição do LOCADOR, a locação passa a valer por prazo indeterminado, com as mesmas cláusulas.");
    H("Cláusula 4ª - Do aluguel e do reajuste");
    Pp("O aluguel mensal é de R$ " + v(C.aluguel) + (C.aluguel ? " (" + extenso(C.aluguel) + ")" : " ([valor por extenso])") + ", pago até o dia " + v(C.dia) + " de cada mês, por Pix ou depósito na conta: banco " + v(C.banco) + ", agência " + v(C.agencia) + ", conta " + v(C.conta) + ", titular " + v(C.titular || L.nome) + ", chave Pix " + v(C.pix) + ".");
    Pp("O valor é reajustado a cada 12 meses pela variação do " + v(C.indice) + ", ou por outro índice que a lei permitir, se o escolhido deixar de existir.");
    Pp("O atraso gera multa de 2% sobre o valor devido, juros de 1% ao mês e correção monetária pelo mesmo índice do reajuste.");
    H("Cláusula 5ª - Dos encargos");
    Pp("O LOCATÁRIO paga, a partir da entrega das chaves, água, esgoto, energia elétrica, gás, internet, taxa de coleta de lixo e IPTU " + (C.iptu === "proporcional" ? "proporcional ao período da locação" : "do imóvel") + ", e deve provar o pagamento sempre que o LOCADOR pedir. As contas ficam em nome do LOCATÁRIO e, ao devolver o imóvel, ele entrega as últimas contas quitadas.");
    H("Cláusula 6ª - Da garantia");
    Pp("Garantia escolhida (a lei não permite mais de uma): " + GARANTIAS[C.garantia] + ".");
    Pp(gar);
    H("Cláusula 7ª - Da conservação durante a locação");
    Pp("O LOCATÁRIO recebe o imóvel conforme o Anexo I e se obriga a:");
    ["Conservar o imóvel, as instalações elétricas e hidráulicas, as portas, as janelas, os vidros, os pisos, as louças e as paredes.",
      "Consertar, às suas custas, os danos que causar ou que vierem de mau uso, no prazo de 15 dias após o aviso do LOCADOR.",
      "Avisar o LOCADOR, por escrito ou mensagem, de qualquer defeito estrutural, vazamento, infiltração ou risco, assim que perceber.",
      "Permitir a vistoria do LOCADOR, com aviso prévio de 24 horas, em dia e horário combinados.",
      "Não fazer obras, furos estruturais, trocar fechaduras nem mudar a cor das paredes sem autorização escrita do LOCADOR.",
      "Não ceder, sublocar ou emprestar o imóvel, no todo ou em parte, sem autorização escrita do LOCADOR.",
      "Respeitar a lei do silêncio e os vizinhos."].forEach(function (t, i) { Li((i + 1) + ". " + t); });
    Pp("O LOCADOR responde pelos vícios estruturais anteriores à locação e pelo telhado, fiação embutida e encanamento embutido, salvo dano causado pelo LOCATÁRIO.");
    H("Cláusula 8ª - Da devolução do imóvel");
    Pp("Ao fim da locação, por qualquer motivo, o LOCATÁRIO devolve o imóvel no mesmo estado em que o recebeu, conforme o Anexo I, ressalvado o desgaste natural de uso que não se confunda com a pintura. Em especial:");
    ["Pintura. Todas as paredes, tetos, portas, janelas, portões e grades que foram entregues pintados são devolvidos com pintura nova, completa e uniforme, na mesma cor e tipo de tinta do Anexo I, aplicada por pintor profissional, sem manchas, furos, emendas ou marcas de fita. Se a cor foi alterada com autorização, volta à cor original.",
      "Reparos. Furos, trincas, rachaduras e danos nas paredes, no gesso e no reboco são corrigidos e lixados antes da pintura.",
      "Limpeza. O imóvel, incluindo área externa, quintal, caixa d’água e caixas de gordura, é entregue limpo e sem lixo, entulho ou móveis.",
      "Instalações. Tomadas, interruptores, lâmpadas, chuveiro, torneiras, descargas, pias, fechaduras e chaves ficam funcionando, com os itens do Anexo I completos; o que faltar ou estiver quebrado é reposto por igual ou melhor.",
      "Chaves. Todas as chaves e controles são devolvidos, com cópias feitas durante a locação.",
      "Contas. As contas de consumo são entregues quitadas até a data da devolução."].forEach(function (t, i) { Li((i + 1) + ". " + t); });
    H("Cláusula 9ª - Da vistoria de saída");
    Pp("Na data da devolução, as partes fazem a vistoria de saída comparando o imóvel com o Anexo I e suas fotos, registram o resultado em termo assinado e tiram novas fotos. A vistoria tem aviso prévio mínimo de 48 horas, e o LOCATÁRIO deve estar presente ou representado. Se não comparecer, vale a vistoria feita pelo LOCADOR com fotos e vídeo datados, que o LOCATÁRIO recebe em até 5 dias.");
    H("Cláusula 10ª - Se o imóvel não for devolvido nas condições combinadas");
    Pp("Se a pintura, os reparos ou a limpeza não estiverem conforme a Cláusula 8ª, o LOCADOR faz o serviço e cobra o custo comprovado por orçamento ou nota, descontando primeiro da garantia da Cláusula 6ª e cobrando o restante do LOCATÁRIO" + (C.garantia === "fianca" ? " e do fiador" : "") + ". O aluguel continua sendo cobrado, proporcionalmente aos dias, até o imóvel ficar pronto para nova locação, e as chaves só se consideram entregues depois de sanadas as pendências.");
    Pp("O LOCATÁRIO pode fazer ele mesmo a pintura e os reparos antes da vistoria de saída, desde que o resultado seja aprovado pelo LOCADOR.");
    H("Cláusula 11ª - Das benfeitorias");
    Pp("Benfeitorias necessárias, feitas com aviso ao LOCADOR, são indenizadas. As úteis dependem de autorização escrita. Todas ficam no imóvel, sem direito a retenção, e o LOCATÁRIO renuncia a elas, salvo acordo escrito. As benfeitorias voluptuárias podem ser retiradas se não danificarem o imóvel.");
    H("Cláusula 12ª - Da rescisão antecipada");
    Pp("O LOCATÁRIO pode devolver o imóvel antes do prazo, avisando por escrito com 30 dias de antecedência e pagando multa proporcional ao tempo que falta: " + v(C.multa) + " aluguéis, reduzidos conforme os meses já cumpridos (art. 4º da Lei 8.245/1991). Se o LOCADOR descumprir o contrato, ou o imóvel for desapropriado ou vendido nos termos da lei, não há multa ao LOCATÁRIO.");
    Pp("O LOCADOR só pode pedir o imóvel antes do prazo nos casos da lei, como falta de pagamento ou infração grave.");
    H("Cláusula 13ª - Da venda e da preferência");
    Pp("Se o LOCADOR vender o imóvel, o LOCATÁRIO tem direito de preferência nas mesmas condições, e deve responder por escrito em até 30 dias. Se o contrato tiver cláusula de vigência registrada na matrícula, o comprador respeita a locação até o fim do prazo.");
    H("Cláusula 14ª - Dos seguros e riscos");
    Pp("O LOCADOR mantém o seguro do prédio, se desejar. O LOCATÁRIO responde pelos seus pertences e por danos a terceiros causados por ele ou por quem esteja no imóvel por ele, recomendando-se seguro residencial.");
    H("Cláusula 15ª - Dos dados pessoais");
    Pp("As partes autorizam o uso dos dados deste contrato e das fotos do Anexo I apenas para a locação, a cobrança e a defesa de direitos, nos termos da Lei 13.709/2018 (LGPD). As fotos mostram o imóvel, e não devem identificar pessoas.");
    H("Cláusula 16ª - Disposições gerais");
    Pp("Mudanças neste contrato só valem por escrito, assinadas pelas partes. Comunicações por WhatsApp e e-mail para os números e endereços acima valem como aviso. A tolerância do LOCADOR não muda as cláusulas. As partes elegem o foro da comarca de Belo Horizonte - MG.");
    Pp("Belo Horizonte, ____ de ______________ de ________.");
    return B;
  }

  // ---------- PDF ----------
  function tx(t) {
    return String(t === null || t === undefined ? "" : t).replace(/[\u2212\u2013\u2014]/g, "-").replace(/[\u201c\u201d]/g, '"').replace(/[\u2018\u2019]/g, "'").replace(/\u2022/g, "-").replace(/\u202f/g, " ").replace(/[^\x00-\xff]/g, "");
  }
  function urlsDe(caminhos) {
    var falta = caminhos.filter(function (c) { return !urls[c]; });
    if (!falta.length) return Promise.resolve();
    return P.q(P.sb.storage.from("fotos").createSignedUrls(falta, 3600)).then(function (l) { (l || []).forEach(function (x) { if (x.signedUrl) urls[x.path] = x.signedUrl; }); });
  }
  function imagemDe(url) {
    return fetch(url).then(function (r) { return r.blob(); }).then(function (bl) {
      return new Promise(function (ok, no) {
        var im = new Image(), u = URL.createObjectURL(bl);
        im.onload = function () {
          var k = Math.min(1, 1100 / Math.max(im.width, im.height)), cv = document.createElement("canvas"); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
          cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u); ok({ data: cv.toDataURL("image/jpeg", 0.8), w: cv.width, h: cv.height });
        };
        im.onerror = function () { URL.revokeObjectURL(u); no(new Error("imagem")); }; im.src = u;
      });
    });
  }
  function montarPdf(c, opc) {
    var todas = []; c.vistoria.comodos.forEach(function (m) { (m.fotos || []).forEach(function (f) { todas.push(f.c); }); (opc.saida ? m.saida || [] : []).forEach(function (f) { todas.push(f.c); }); });
    return Promise.all([P.carregarJsPdf(), urlsDe(todas)]).then(function (r) {
      var JsPDF = r[0], doc = new JsPDF({ unit: "mm", format: "a4" }), Lm = 18, R = 192, y = 20;
      function fonte(p, t) { doc.setFont("helvetica", p); doc.setFontSize(t); }
      function esp(h) { if (y + h > 280) { doc.addPage(); y = 20; } }
      function par(t, o) { o = o || {}; fonte(o.neg ? "bold" : "normal", o.t || 10); var ls = doc.splitTextToSize(tx(t), R - Lm - (o.rec || 0)); ls.forEach(function (l) { esp(5); doc.text(l, Lm + (o.rec || 0), y); y += 4.8; }); y += o.depois === undefined ? 1.8 : o.depois; }
      doc.setTextColor(20, 20, 20);
      textoContrato(c).forEach(function (b) {
        if (b.titulo) { fonte("bold", 14); doc.text(tx(b.titulo), 105, y, { align: "center" }); y += 9; }
        else if (b.h) { esp(14); y += 2; par(b.h, { neg: true, t: 11, depois: 1 }); }
        else if (b.li) par(b.li, { rec: 4, depois: 0.8 });
        else par(b.p);
      });
      // assinaturas
      esp(48); y += 10; doc.setDrawColor(90); doc.setLineWidth(0.3);
      doc.line(Lm, y, Lm + 75, y); doc.line(R - 75, y, R, y); y += 4.5; fonte("normal", 9);
      doc.text(tx("LOCADOR(A): " + (c.locador.nome || "")), Lm, y); doc.text(tx("LOCATARIO(A): " + (c.locatario.nome || "")), R - 75, y); y += 4;
      doc.text(tx("CPF " + (c.locador.cpf || "")), Lm, y); doc.text(tx("CPF " + (c.locatario.cpf || "")), R - 75, y); y += 14;
      doc.line(Lm, y, Lm + 55, y); doc.line(Lm + 62, y, Lm + 117, y); doc.line(Lm + 124, y, R, y); y += 4.5;
      doc.text(c.cond.garantia === "fianca" ? "FIADOR(A)" : "", Lm, y); doc.text("TESTEMUNHA 1 - Nome / CPF", Lm + 62, y); doc.text("TESTEMUNHA 2 - Nome / CPF", Lm + 124, y);
      // Anexo I
      doc.addPage(); y = 20; fonte("bold", 13); doc.text("ANEXO I - LAUDO DE VISTORIA DE ENTRADA", 105, y, { align: "center" }); y += 9;
      var V = c.vistoria;
      par("Imóvel: " + v(c.imovel.end) + (c.imovel.compl ? ", " + c.imovel.compl : "") + ". Data da vistoria: " + v(dataBR(V.data)) + ".");
      par("Medição inicial: água " + v(V.agua) + " m3, energia " + v(V.energia) + " kWh, gás " + v(V.gas) + ".");
      par("Tinta usada na pintura: marca " + v(V.tinta && V.tinta.marca) + ", cor " + v(V.tinta && V.tinta.cor) + ", acabamento " + v(V.tinta && V.tinta.acab) + ".");
      par("Chaves entregues: " + v(V.chaves) + ".");
      if (V.obs) par("Observações e defeitos já existentes: " + V.obs);
      y += 2;
      V.comodos.forEach(function (m) {
        esp(30); doc.setDrawColor(200); doc.setLineWidth(0.3); doc.line(Lm, y, R, y); y += 5; par(m.nome + (m.estado ? "  -  estado: " + m.estado : "") + (m.fotos && m.fotos.length ? "  -  " + m.fotos.length + " foto(s)" : ""), { neg: true, depois: 0.5 });
        [["Paredes e teto (cor e tinta)", m.paredes], ["Piso", m.piso], ["Portas e janelas", m.portas], ["Elétrica e hidráulica", m.eletrica], ["Observações", m.obs]].forEach(function (x) { if (x[1]) par(x[0] + ": " + x[1], { rec: 3, t: 9, depois: 0.5 }); });
        y += 1.5;
      });
      esp(30); y += 8; doc.line(Lm, y, Lm + 75, y); doc.line(R - 75, y, R, y); y += 4.5; fonte("normal", 9); doc.text("LOCADOR(A)", Lm, y); doc.text("LOCATARIO(A)", R - 75, y);
      // fotos: 4 por página
      function paginasFotos(titulo, lista) {
        if (!lista.length) return Promise.resolve();
        var pos = 0;
        return lista.reduce(function (pr, it) {
          return pr.then(function () {
            return (urls[it.f.c] ? imagemDe(urls[it.f.c]) : Promise.reject()).catch(function () { return null; }).then(function (im) {
              if (pos % 4 === 0) { doc.addPage(); fonte("bold", 12); doc.setTextColor(20, 20, 20); doc.text(tx(titulo), Lm, 16); }
              var col = pos % 2, lin = Math.floor((pos % 4) / 2), w = 84, h = 118, x = Lm + col * (w + 6), yy = 22 + lin * (h + 10);
              fonte("normal", 8); doc.text(tx(it.m + " - foto " + it.n), x, yy);
              if (im) { var k = Math.min(w / im.w, (h - 4) / im.h); doc.addImage(im.data, "JPEG", x, yy + 2, im.w * k, im.h * k, undefined, "FAST"); } else doc.text("(imagem indisponivel)", x, yy + 8);
              pos++;
            });
          });
        }, Promise.resolve());
      }
      function lista(campo) { var l = []; V.comodos.forEach(function (m) { (m[campo] || []).forEach(function (f, i) { l.push({ f: f, m: m.nome, n: i + 1 }); }); }); return l; }
      return paginasFotos("ANEXO I - FOTOS DA ENTREGA", lista("fotos")).then(function () { return opc.saida ? paginasFotos("VISTORIA DE SAIDA - FOTOS", lista("saida")) : null; }).then(function () { return doc.output("blob"); });
    });
  }

  // ---------- fotos ----------
  function enviarFotos(c, m, campo, arqs, rotulo) {
    arqs = arqs.filter(function (f) { return /^image\//.test(f.type); });
    if (!arqs.length) { A.avisar("Escolha uma imagem.", "erro"); return Promise.resolve(); }
    A.avisar("Enviando " + arqs.length + " foto(s)…", "ok");
    return arqs.reduce(function (pr, f) {
      return pr.then(function () {
        return A.prepararFoto(f, [rotulo + " — " + m.nome, A.data(new Date().toISOString())]).then(function (bl) {
          var cam = "admin/aluguel/" + c.id + "/" + m.id + "-" + A.uuid() + ".jpg";
          return P.q(P.sb.storage.from("fotos").upload(cam, bl, { contentType: "image/jpeg" })).then(function () { (m[campo] = m[campo] || []).push({ c: cam, em: new Date().toISOString() }); });
        });
      });
    }, Promise.resolve()).then(gravar).then(function () { A.avisar("✔ Foto(s) guardada(s).", "ok"); });
  }

  // ---------- telas ----------
  function lista(c) {
    var ls = dados.contratos.slice().sort(function (a, b) { return String(b.criado).localeCompare(String(a.criado)); });
    c.innerHTML = '<div class="cab-secao"><h2>🏠 Aluguel casa</h2><button class="prim" id="al-novo">➕ Novo contrato</button></div>' +
      '<div class="aviso peq">Contrato de aluguel da <b>casa</b> (não é da firma). Modelo para <b>revisão do advogado</b> antes de usar. Os dados e as fotos ficam só no painel.</div>' +
      (ls.length ? ls.map(function (x) {
        var nf = faltas(x).length, nfot = x.vistoria.comodos.reduce(function (s, m) { return s + (m.fotos || []).length; }, 0);
        return '<div class="cartao"><div class="linha"><b>' + esc(x.imovel.end || "Imóvel") + '</b><span class="selo ' + (x.status === "vigente" ? "bom" : x.status === "encerrado" ? "" : "atencao") + '">' + esc({ rascunho: "rascunho", vigente: "vigente", encerrado: "encerrado" }[x.status]) + "</span></div>" +
          '<div class="peq mudo">Locatário: ' + esc(x.locatario.nome || "—") + " · Aluguel: " + (x.cond.aluguel ? A.dinheiro(Number(x.cond.aluguel)) : "—") + " · " + nfot + ' foto(s) da entrada</div>' +
          (nf ? '<div class="peq" style="color:#b45309">Faltam ' + nf + " dado(s) para fechar o contrato.</div>" : '<div class="peq" style="color:#15803d">Dados completos.</div>') +
          '<div class="acoes"><button class="prim peq" data-al-abrir="' + x.id + '">Abrir</button><button class="peq" data-al-del="' + x.id + '">🗑 Apagar</button></div></div>';
      }).join("") : '<div class="cartao vazio">Nenhum contrato. Toque em “Novo contrato”.</div>');
    $("#al-novo", c).onclick = function () { var n = novoContrato(); dados.contratos.push(n); gravar().then(function () { abertoId = n.id; ver(c, P); }).catch(falha); };
    $$("[data-al-abrir]", c).forEach(function (b) { b.onclick = function () { abertoId = b.dataset.alAbrir; ver(c, P); }; });
    $$("[data-al-del]", c).forEach(function (b) {
      b.onclick = function () {
        if (!A.confirmar("Apagar este contrato? As fotos guardadas também serão apagadas.")) return;
        var x = cont(b.dataset.alDel), cams = [];
        x.vistoria.comodos.forEach(function (m) { (m.fotos || []).concat(m.saida || []).forEach(function (f) { cams.push(f.c); }); });
        dados.contratos = dados.contratos.filter(function (y) { return y.id !== x.id; });
        gravar().then(function () { if (cams.length) P.sb.storage.from("fotos").remove(cams); ver(c, P); }).catch(falha);
      };
    });
  }
  function inp(path, rot, val, tipo, extra) {
    return '<div><label>' + rot + '</label><input data-al="' + path + '" type="' + (tipo || "text") + '" value="' + esc(val === undefined || val === null ? "" : val) + '"' + (extra || "") + "></div>";
  }
  function bloquePessoa(c, q, titulo) {
    var o = c[q], p = q + ".";
    return '<details class="cartao" open><summary><b>' + titulo + '</b></summary><div class="acoes"><button class="peq" data-al-rg="' + q + '">📷 Ler RG/CNH (foto ou PDF)</button></div>' +
      '<div class="aviso peq">A leitura é automática e pode errar: confira os campos.' + (o.cpf && !cpfOk(o.cpf) ? " <b>⚠️ CPF com dígito inválido.</b>" : "") + "</div>" +
      '<div class="duas">' + inp(p + "nome", "Nome completo", o.nome) + inp(p + "cpf", "CPF", o.cpf) + "</div>" +
      '<div class="duas">' + inp(p + "rg", "RG (nº e órgão)", o.rg) + inp(p + "nasc", "Nascimento", o.nasc, "date") + "</div>" +
      '<div class="duas">' + inp(p + "nac", "Nacionalidade", o.nac, "text", ' placeholder="brasileiro(a)"') + inp(p + "civil", "Estado civil", o.civil) + "</div>" +
      '<div class="duas">' + inp(p + "prof", "Profissão", o.prof) + inp(p + "natural", "Naturalidade", o.natural) + "</div>" +
      inp(p + "end", "Endereço atual", o.end) + '<div class="duas">' + inp(p + "tel", "Telefone / WhatsApp", o.tel, "tel") + inp(p + "email", "E-mail", o.email, "email") + "</div></details>";
  }
  function getp(obj, path) { return path.split(".").reduce(function (o, k) { return o && o[k]; }, obj); }
  function setp(obj, path, val) { var k = path.split("."), o = obj; for (var i = 0; i < k.length - 1; i++) o = o[k[i]] = o[k[i]] || {}; o[k[k.length - 1]] = val; }
  function editar(c, x) {
    var C = x.cond, V = x.vistoria, f = faltas(x), ab = $$("details", c).map(function (d) { return d.open; }), rol = window.scrollY;
    c.innerHTML = '<div class="cab-secao"><h2>🏠 ' + esc(x.imovel.end || "Contrato") + '</h2><button id="al-volta">← Contratos</button></div>' +
      (f.length ? '<div class="aviso peq"><b>Faltam:</b> ' + f.map(esc).join(" · ") + "</div>" : '<div class="aviso ok peq">Dados completos para o contrato.</div>') +
      '<div class="cartao"><label>Situação</label><select data-al="status"><option value="rascunho">Rascunho</option><option value="vigente">Vigente</option><option value="encerrado">Encerrado</option></select></div>' +
      bloquePessoa(x, "locador", "👩 Locadora (dona do imóvel)") + bloquePessoa(x, "locatario", "🧑 Locatário (inquilino)") +
      '<details class="cartao"><summary><b>🏡 Imóvel</b></summary>' + inp("imovel.end", "Endereço completo", x.imovel.end) +
      '<div class="duas">' + inp("imovel.compl", "Complemento", x.imovel.compl) + inp("imovel.cep", "CEP", x.imovel.cep) + "</div>" + inp("imovel.matricula", "Matrícula / inscrição", x.imovel.matricula) + "</details>" +
      '<details class="cartao"><summary><b>💰 Condições</b></summary>' +
      '<div class="duas">' + inp("cond.aluguel", "Aluguel mensal (R$)", C.aluguel, "number", ' step="0.01" inputmode="decimal"') + inp("cond.dia", "Pagar até o dia", C.dia, "number", ' min="1" max="31"') + "</div>" +
      '<div class="duas">' + inp("cond.inicio", "Início da locação", C.inicio, "date") + inp("cond.meses", "Prazo (meses)", C.meses, "number") + "</div>" +
      '<div class="peq mudo">' + (C.inicio && C.meses ? "Termina em " + dataBR(somaMes(C.inicio, C.meses)) + (C.aluguel ? " · " + esc(extenso(C.aluguel)) : "") : "Preencha início e prazo.") + "</div>" +
      '<div class="duas"><div><label>Reajuste pelo</label><select data-al="cond.indice"><option>IPCA</option><option>IGP-M</option></select></div><div><label>IPTU</label><select data-al="cond.iptu"><option value="locatario">do imóvel (locatário paga)</option><option value="proporcional">proporcional ao período</option></select></div></div>' +
      '<div class="duas"><div><label>Garantia (só uma)</label><select data-al="cond.garantia">' + Object.keys(GARANTIAS).map(function (k) { return '<option value="' + k + '">' + GARANTIAS[k] + "</option>"; }).join("") + "</select></div>" +
      (C.garantia === "caucao" ? inp("cond.caucao", "Valor da caução (R$)", C.caucao, "number", ' step="0.01"') : C.garantia === "fianca" ? inp("cond.fiador", "Fiador (dados completos)", C.fiador) : C.garantia === "seguro" ? inp("cond.apolice", "Apólice nº", C.apolice) : "<div></div>") + "</div>" +
      '<div class="duas">' + inp("cond.multa", "Multa de rescisão (nº de aluguéis)", C.multa, "number") + inp("cond.devolucaoDias", "Devolver caução em (dias)", C.devolucaoDias, "number") + "</div>" +
      '<b class="peq">Pagamento ao locador</b><div class="duas">' + inp("cond.banco", "Banco", C.banco) + inp("cond.agencia", "Agência", C.agencia) + "</div>" +
      '<div class="duas">' + inp("cond.conta", "Conta", C.conta) + inp("cond.titular", "Titular (vazio = a locadora)", C.titular) + "</div>" + inp("cond.pix", "Chave Pix", C.pix) + "</details>" +
      '<details class="cartao" open><summary><b>📷 Vistoria de entrada (Anexo I) com fotos</b></summary>' +
      '<div class="duas">' + inp("vistoria.data", "Data da vistoria", V.data, "date") + inp("vistoria.chaves", "Chaves entregues", V.chaves, "text", ' placeholder="2 da porta, 1 do portão"') + "</div>" +
      '<div class="duas">' + inp("vistoria.agua", "Água (m³)", V.agua) + inp("vistoria.energia", "Energia (kWh)", V.energia) + "</div>" + inp("vistoria.gas", "Gás", V.gas) +
      '<div class="duas">' + inp("vistoria.tinta.marca", "Tinta: marca", V.tinta.marca) + inp("vistoria.tinta.cor", "Tinta: cor / código", V.tinta.cor) + "</div>" + inp("vistoria.tinta.acab", "Acabamento (fosco / acetinado)", V.tinta.acab) +
      '<label>Defeitos já existentes</label><textarea data-al="vistoria.obs" rows="2">' + esc(V.obs || "") + "</textarea>" +
      V.comodos.map(function (m, i) {
        return '<div class="cartao" style="margin:8px 0"><div class="linha"><b>' + esc(m.nome) + '</b><span class="dir"><button class="peq" data-al-delc="' + i + '">✖</button></span></div>' +
          '<div class="duas">' + inp("vistoria.comodos." + i + ".paredes", "Paredes e teto (cor/tinta)", m.paredes) + inp("vistoria.comodos." + i + ".piso", "Piso", m.piso) + "</div>" +
          '<div class="duas">' + inp("vistoria.comodos." + i + ".portas", "Portas e janelas", m.portas) + inp("vistoria.comodos." + i + ".eletrica", "Elétrica e hidráulica", m.eletrica) + "</div>" +
          '<div class="duas">' + inp("vistoria.comodos." + i + ".estado", "Estado (ótimo/bom/regular)", m.estado) + inp("vistoria.comodos." + i + ".obs", "Observações", m.obs) + "</div>" +
          '<div class="peq mudo">Fotos da entrada: ' + (m.fotos || []).length + '</div><div class="linha" data-al-gal="' + i + ':fotos" style="flex-wrap:wrap;gap:6px"></div>' +
          '<div class="acoes"><button class="peq" data-al-foto="' + i + ':fotos">📷 Tirar / anexar fotos</button></div></div>';
      }).join("") + '<div class="acoes"><button class="peq" id="al-novoc">➕ Cômodo</button></div></details>' +
      '<details class="cartao"><summary><b>🚪 Vistoria de saída (devolução)</b></summary><div class="aviso peq">Na devolução, tire as fotos de cada cômodo abaixo, no mesmo ângulo da entrada, para comparar.</div>' +
      V.comodos.map(function (m, i) {
        return '<div class="cartao" style="margin:8px 0"><b>' + esc(m.nome) + '</b> <span class="peq mudo">entrada ' + (m.fotos || []).length + " · saída " + (m.saida || []).length + '</span><div class="linha" data-al-gal="' + i + ':saida" style="flex-wrap:wrap;gap:6px"></div>' +
          '<div class="acoes"><button class="peq" data-al-foto="' + i + ':saida">📷 Fotos da saída</button></div></div>';
      }).join("") + "</details>" +
      '<div class="cartao"><b>📄 Contrato em PDF</b><div class="peq mudo">Contrato + Anexo I com as fotos da entrada, pronto para imprimir e assinar. Revisar com o advogado antes de usar.</div>' +
      '<div class="acoes"><button class="prim" id="al-pdf">👁 Prévia do contrato (PDF)</button><button class="peq" id="al-pdf-s">👁 Com vistoria de saída</button></div></div>';
    if (ab.length) $$("details", c).forEach(function (d, i) { if (ab[i] !== undefined) d.open = ab[i]; });
    if (ab.length) window.scrollTo(0, rol);
    // valores dos campos
    $$("[data-al]", c).forEach(function (e) {
      var val = getp(x, e.dataset.al); if (e.tagName === "SELECT") e.value = val === undefined ? e.options[0].value : val; else if (e.tagName !== "INPUT" || e.type !== "file") e.value = val === undefined || val === null ? "" : val;
      e.onchange = function () {
        var nv = e.value; if (e.type === "number" && nv !== "") nv = Number(nv);
        setp(x, e.dataset.al, nv);
        gravar().then(function () { if (/garantia|aluguel|inicio|meses|\.cpf$/.test(e.dataset.al) || /^status$/.test(e.dataset.al)) editar(c, x); }).catch(falha);
      };
    });
    $("#al-volta", c).onclick = function () { abertoId = null; lista(c); };
    $$("[data-al-rg]", c).forEach(function (b) { b.onclick = function () { lerDocumento(x, b.dataset.alRg, function () { editar(c, x); }); }; });
    $$("[data-al-delc]", c).forEach(function (b) { b.onclick = function () { if (!A.confirmar("Tirar este cômodo (e as fotos dele)?")) return; var m = V.comodos.splice(Number(b.dataset.alDelc), 1)[0], cams = (m.fotos || []).concat(m.saida || []).map(function (f) { return f.c; }); gravar().then(function () { if (cams.length) P.sb.storage.from("fotos").remove(cams); editar(c, x); }).catch(falha); }; });
    $("#al-novoc", c).onclick = function () { var n = (window.prompt("Nome do cômodo:") || "").trim(); if (!n) return; V.comodos.push({ id: A.uuid(), nome: n, fotos: [], saida: [] }); gravar().then(function () { editar(c, x); }).catch(falha); };
    $$("[data-al-foto]", c).forEach(function (b) {
      b.onclick = function () {
        var p = b.dataset.alFoto.split(":"), m = V.comodos[Number(p[0])], i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.multiple = true;
        i.onchange = function () { enviarFotos(x, m, p[1], Array.prototype.slice.call(i.files || []), p[1] === "saida" ? "SAÍDA" : "ENTRADA").then(function () { editar(c, x); }).catch(falha); };
        i.click();
      };
    });
    // miniaturas
    var cams = []; V.comodos.forEach(function (m) { cams = cams.concat((m.fotos || []).map(function (f) { return f.c; }), (m.saida || []).map(function (f) { return f.c; })); });
    urlsDe(cams).then(function () {
      $$("[data-al-gal]", c).forEach(function (g) {
        var p = g.dataset.alGal.split(":"), m = V.comodos[Number(p[0])];
        g.innerHTML = (m[p[1]] || []).map(function (f, k) {
          return '<span style="position:relative;display:inline-block"><img src="' + esc(urls[f.c] || "") + '" alt="foto" style="width:78px;height:78px;object-fit:cover;border-radius:6px"><button class="peq" data-al-tf="' + p[0] + ":" + p[1] + ":" + k + '" style="position:absolute;top:0;right:0;padding:0 5px">✖</button></span>';
        }).join("");
        $$("[data-al-tf]", g).forEach(function (b) {
          b.onclick = function () {
            var q = b.dataset.alTf.split(":"), mm = V.comodos[Number(q[0])], fo = (mm[q[1]] || []).splice(Number(q[2]), 1)[0];
            gravar().then(function () { if (fo) P.sb.storage.from("fotos").remove([fo.c]); editar(c, x); }).catch(falha);
          };
        });
      });
    }).catch(function () { /* sem miniaturas */ });
    function pdf(saida) {
      return function () {
        var b = this; A.ocupado(b, true, "Montando PDF…");
        montarPdf(x, { saida: saida }).then(function (blob) {
          A.ocupado(b, false);
          var nome = "Contrato-aluguel-" + A.isoLocal(new Date()) + ".pdf";
          function baixar() { var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); a.remove(); }
          P.previaPdf(blob, "👁 Prévia — contrato de aluguel", { enviar: function () { try { var arq = new File([blob], nome, { type: "application/pdf" }); if (navigator.canShare && navigator.canShare({ files: [arq] })) return navigator.share({ files: [arq], title: "Contrato de aluguel" }).catch(function () {}); } catch (e) { /* baixa */ } baixar(); }, baixar: baixar });
        }).catch(function (e) { A.ocupado(b, false); falha(e); });
      };
    }
    $("#al-pdf", c).onclick = pdf(false); $("#al-pdf-s", c).onclick = pdf(true);
  }

  function ver(c, painel) {
    P = painel; c.innerHTML = '<div class="cartao vazio">Carregando…</div>';
    carregar().then(function () {
      var x = abertoId && cont(abertoId); if (abertoId && !x) abertoId = null;
      if (x) editar(c, x); else lista(c);
    }).catch(function (e) { c.innerHTML = '<div class="aviso erro">' + esc(A.msgErro ? A.msgErro(e) : "Erro ao carregar") + "</div>"; });
  }
  window.AGE_ALUGUEL = { ver: ver, _lerRg: lerRg, _extenso: extenso, _texto: textoContrato, _novo: novoContrato, _faltas: faltas };
})();
