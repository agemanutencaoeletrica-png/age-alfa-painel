// Painel do dono — 💰 PAGAMENTOS da equipe (Pix):
// o comprovante do app do banco (imagem, PDF ou texto, pelo "Compartilhar" ou escolhendo o arquivo)
// é lido pelo app: valor, data, hora e quem recebeu. Você confere, ele guarda com o comprovante e
// monta o relatório por semana com o total de cada funcionário. Usa as funções do admin.js (P).
(function () {
  "use strict";
  var A = window.AGE, esc = A.esc, $ = A.$, $$ = A.$$;
  var P = null;
  var filtro = { periodo: "4sem", func: "", equipe: "", de: "", ate: "", forma: "", agrupar: "semana" };
  var AGRUPAR = { semana: "Por semana", quinzena: "Por quinzena", mes: "Por mês" };
  var TIPOS = { diaria: "Diária", salario: "Salário", adiantamento: "Adiantamento", vale: "Vale", reembolso: "Reembolso (material/combustível)", combustivel: "Combustível (posto)", outro: "Outro" };
  var MESES = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
  var TESS = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/";
  var PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/";

  function semAcento(t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); }
  function dois(n) { return String(n).padStart(2, "0"); }
  function dinheiro(v) { return A.dinheiro(Number(v) || 0); }

  // ---------------- leitura do comprovante ----------------
  var ROT_DEST = /^(destino|destinat[aá]rio|para|recebedor|favorecido|quem recebeu|dados do recebedor|dados de quem recebeu|pago para|transferido para|enviado para)\b[:\s-]*/i;
  var ROT_FIM = /^(origem|pagador|quem pagou|dados do pagador)\b|^de\s*:?\s*$/i;   // "De" sozinho é o rótulo; "de Paula" é continuação do nome
  var NAO_NOME = /cpf|cnpj|institui|banco|ag[eê]ncia|conta|chave|tipo|valor|data|hor[aá]rio|autentica|transa|identifica|comprovante|pix|\d{3}|\*{2}|•/i;
  function limpar(n) { return String(n || "").replace(/\s+/g, " ").replace(/[^A-Za-zÀ-ú.' ]/g, "").trim().slice(0, 120); }
  function pareceNome(x) { return !NAO_NOME.test(x) && /[A-ZÀ-Ú]/.test(x) && /^[A-Za-zÀ-ú][A-Za-zÀ-ú.' ]*\s+[A-Za-zÀ-ú.' ]+$/.test(x.trim()); }   // sem maiúscula nenhuma = rótulo mal lido ("do nu ebedor"), não é nome
  // nome que o comprovante quebrou em 2 linhas ("MATEUS HENRIQUE SILVA DE" / "PAULA")
  function comContinuacao(ls, k, nome) {
    var prox = ls[k + 1];
    if (prox && /^[A-ZÀ-Ú][A-ZÀ-Ú' ]{1,40}$/.test(prox) && !NAO_NOME.test(prox) && !ROT_FIM.test(prox) && nome === nome.toUpperCase()) return nome + " " + prox;
    if (prox && /^(de|da|do|dos|das|e)\s+[A-Za-zÀ-ú]+(\s+[A-Za-zÀ-ú]+)?$/i.test(prox) && !NAO_NOME.test(prox) && !/^de$/i.test(prox)) return nome + " " + prox;   // "Mateus Henrique Silva" + "de Paula"
    return nome;
  }
  function favorecido(ls) {
    for (var i = 0; i < ls.length; i++) {
      var m = ls[i].match(ROT_DEST);
      if (!m) continue;
      var resto = ls[i].slice(m[0].length).replace(/^nome\b[:\s]*/i, "").trim();
      if (resto && pareceNome(resto)) return limpar(resto);
      for (var k = i + 1; k < Math.min(ls.length, i + 8); k++) {
        var x = ls[k];
        if (ROT_FIM.test(x)) break;
        if (/^nome\b/i.test(x)) {
          var v = x.replace(/^nome\b[:\s]*/i, "");
          if (v && pareceNome(v)) return limpar(comContinuacao(ls, k, v));
          if (ls[k + 1] && pareceNome(ls[k + 1])) return limpar(comContinuacao(ls, k + 1, ls[k + 1]));
          continue;
        }
        if (pareceNome(x)) return limpar(comContinuacao(ls, k, x));
      }
    }
    return "";
  }
  // Pix pago por outra pessoa (ex.: o Antonio, pelo PicPay dele): anota "Pago por ..." na descrição, para não se perder quem bancou
  function comPagador(it) {
    if (it.pagador && !/^age\b/i.test(it.pagador) && !it.descricao) it.descricao = "Pago por " + it.pagador;
    return it;
  }
  // texto do comprovante -> { valor, data (aaaa-mm-dd), hora (hh:mm), favorecido, id }
  function lerPix(texto) {
    // alguns PDFs (PicPay) trocam ":" e "-" por um símbolo especial da fonte (caractere privado): vira ":" para ler a hora (15:26:51)
    var t = String(texto || "").replace(/\r/g, "").replace(/[\uE000-\uF8FF]/g, ":"), ls = t.split("\n").map(function (x) { return x.trim(); }).filter(Boolean), r = {};
    var mv = t.match(/valor[^\n\d]{0,40}?R\s?[$S5]?\s*(\d{1,3}(?:\.\d{3})*,\d{2})/i) || t.match(/R\s?[$S5]\s*(\d{1,3}(?:\.\d{3})*,\d{2})/) || t.match(/\b(\d{1,3}(?:\.\d{3})*,\d{2})\b/);
    if (mv) r.valor = A.lerNumero(mv[1]);
    // primeira data dd/mm/aaaa que existe de verdade e é recente (leitura de foto erra dígitos: não aceita 45/13/2026)
    var md = null, reD = /(\d{2})\/(\d{2})\/(\d{4})(?:[^\d\n]{1,8}(\d{2})[:h](\d{2}))?/g, mx, ano = new Date().getFullYear();
    while ((mx = reD.exec(t))) {
      var dd = +mx[1], mo = +mx[2], aa = +mx[3];
      if (dd >= 1 && dd <= 31 && mo >= 1 && mo <= 12 && aa >= ano - 3 && aa <= ano + 1) { md = mx; break; }
    }
    var mm = semAcento(t).match(/(\d{1,2})\s*[\/-]?\s*(?:de\s+)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\.?\s*[\/-]?\s*(?:de\s+)?(\d{4})(?:[^\d\n]{1,10}(\d{2})[:h](\d{2}))?/);
    var hc = !md && mm && !mm[4] && semAcento(t).match(/(?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\.?\s*[\/-]?\s*(?:de\s+)?\d{4}\s*[-\u2013,]?\s*([01]\d|2[0-3])([0-5]\d)([0-5]\d)\b/);   // PicPay: "28/out/2026 - 152651"
    if (hc) { mm[4] = hc[1]; mm[5] = hc[2]; }
    if (md) { r.data = md[3] + "-" + md[2] + "-" + md[1]; if (md[4]) r.hora = md[4] + ":" + md[5]; }
    else if (mm) { r.data = mm[3] + "-" + dois(MESES[mm[2]]) + "-" + dois(mm[1]); if (mm[4]) r.hora = mm[4] + ":" + mm[5]; }
    if (!r.hora) { var mh = t.match(/\b([01]\d|2[0-3])[:h]([0-5]\d)(?::[0-5]\d)?\b/); if (mh) r.hora = mh[1] + ":" + mh[2]; }
    var mi = t.replace(/\s/g, "").match(/E\d{8}[0-9A-Za-z]{23}/);
    if (mi) r.id = mi[0];
    else {
      // "ID da transação" / "Autenticação": o código pode vir quebrado em várias linhas
      // primeiro o "ID da transação" (só números: o leitor de imagem acerta mais), depois a autenticação
      var rotulos = [/^(id da transa|identificador|codigo da transa)/, /^autentica/];
      for (var q = 0; q < rotulos.length && !r.id; q++) for (var i = 0; i < ls.length && !r.id; i++) {
        if (!rotulos[q].test(semAcento(ls[i]))) continue;
        var cod = ls[i].replace(/^[^:]*:?/, "").replace(/[^0-9A-Za-z]/g, "");
        for (var k = i + 1; k < ls.length && /^[0-9A-Za-z ]{6,}$/.test(ls[k]) && !/[a-z]{4,}/.test(ls[k]); k++) cod += ls[k].replace(/\s/g, "");
        if (cod.length >= 16) r.id = cod.slice(0, 80);
      }
    }
    // chave Pix e CPF de quem recebeu (parte "para"): é por eles que o app acha o funcionário
    for (var ic = 0; ic < ls.length; ic++) {
      if (!/^chave\b/i.test(ls[ic])) continue;
      var vc = ls[ic].replace(/^chave(\s+pix)?(\s+d[oea]s?\s+(recebedor|destinat[a\u00e1]rio|favorecido|destino))?\s*[:-]?\s*/i, "").trim();
      if (!vc && ls[ic + 1]) vc = ls[ic + 1].trim();
      if (vc) { r.chave = (/^:\d/.test(vc) ? "+" + vc.slice(1) : vc).slice(0, 120); break; }   // o "+" do telefone pode vir como símbolo da fonte
    }
    var noDestino = false;
    ls.forEach(function (x) {
      if (ROT_DEST.test(x)) noDestino = true; else if (ROT_FIM.test(x)) noDestino = false;
      // CPF mascarado ("***.832.066-**"): guarda só os dígitos que aparecem
      var mmask = noDestino && !r.cpf && x.match(/^[*\u2022]{3}\.(\d{3})\.(\d{3})/);
      if (mmask) r.cpf = mmask[1] + mmask[2];
      var mcpf = noDestino && x.match(/cpf\b(.*)$/i);
      if (mcpf && !r.cpf) { var vis = mcpf[1].replace(/^[^\d*•"]*/, "").replace(/\D/g, ""); if (vis.length >= 5) r.cpf = vis; }
      var mcnpj = noDestino && x.match(/cnpj\b(.*)$/i);   // CNPJ do recebedor (parceiro com empresa), só para o 📄 Demonstrativos
      if (mcnpj && !r.cnpj) { var vc = mcnpj[1].replace(/^[^\d*•"]*/, "").replace(/\D/g, ""); if (vc.length >= 5) r.cnpj = vc; }
    });
    r.favorecido = favorecido(ls);
    // quem pagou (quando o comprovante mostra): "De" / "Quem pagou" / "Origem" + nome
    for (var ip = 0; ip < ls.length; ip++) {
      if (!/^(de|quem pagou|origem|pagador|dados do pagador)\b[:\s-]*$/i.test(ls[ip])) continue;
      for (var kp = ip + 1; kp < Math.min(ls.length, ip + 4); kp++) { if (pareceNome(ls[kp])) { r.pagador = limpar(comContinuacao(ls, kp, ls[kp])); break; } }
      if (r.pagador) break;
    }
    return r;
  }
  // nome do comprovante -> funcionário da equipe (primeiro nome igual ou dois nomes em comum)
  // 1º pela chave Pix cadastrada, 2º pelo CPF parcial, 3º pelo telefone, 4º pelo nome. Devolve { f, por }
  function soDig(x) { return String(x || "").replace(/\D/g, ""); }
  function mesmaChave(a, b) {
    a = String(a || "").trim().toLowerCase(); b = String(b || "").trim().toLowerCase();
    if (!a || !b) return false;
    if (a.indexOf("@") >= 0 || b.indexOf("@") >= 0 || /[a-f0-9]{8}-[a-f0-9]{4}/.test(a)) return a.replace(/\s/g, "") === b.replace(/\s/g, "");
    var da = soDig(a), db = soDig(b);
    return da.length >= 8 && db.length >= 8 && (da === db || da.slice(-8) === db.slice(-8) && Math.min(da.length, db.length) <= 13);
  }
  function cpfConfere(visiveis, cpf) {
    var v = soDig(visiveis), d = soDig(cpf);
    return d.length === 11 && v.length >= 5 && (v === d || d.indexOf(v) >= 0);
  }
  function acharFunc(nome, chave, cpf) {
    var fs = P.S.func;
    var f = chave && fs.filter(function (x) { return x.pix && mesmaChave(x.pix, chave); })[0];
    if (f) return { f: f, por: "chave Pix" };
    f = cpf && fs.filter(function (x) { return x.pix && cpfConfere(cpf, x.pix); })[0];
    if (f) return { f: f, por: "CPF" };
    var fim = soDig(chave).slice(-8);
    f = fim.length === 8 && fs.filter(function (x) { return soDig(x.telefone).slice(-8) === fim; })[0];
    if (f) return { f: f, por: "telefone" };
    f = acharPorNome(nome);
    return f ? { f: f, por: "nome" } : null;
  }
  function acharPorNome(nome) {
    var tk = semAcento(nome).split(/[^a-z]+/).filter(function (w) { return w.length >= 3 && !/^(dos|das)$/.test(w); });
    if (!tk.length) return null;
    var melhor = null, nota = 0;
    P.S.func.forEach(function (f) {
      var fk = semAcento(f.nome).split(/[^a-z]+/).filter(function (w) { return w.length >= 3; });
      var n = tk.filter(function (w) { return fk.indexOf(w) >= 0; }).length, primeiro = fk[0] === tk[0];
      var sc = n + (primeiro ? 1 : 0);
      if (sc > nota && (n >= 2 || primeiro)) { nota = sc; melhor = f; }
    });
    return melhor;
  }

  // ---------------- arquivos: imagem (OCR), PDF ou texto ----------------
  var scripts = {};
  function carregarScript(url, pronto) {
    if (pronto()) return Promise.resolve();
    if (!scripts[url]) scripts[url] = new Promise(function (ok, falha) {
      var sc = document.createElement("script");
      sc.src = url;
      sc.onload = function () { pronto() ? ok() : falha(new Error("Falha ao carregar o leitor.")); };
      sc.onerror = function () { delete scripts[url]; sc.remove(); falha(new Error("Sem internet para ler o comprovante. Tente de novo.")); };
      document.head.appendChild(sc);
    });
    return scripts[url];
  }
  var leitor = null, progresso = null;
  // op: { psm: "6" (bloco, padrão do tesseract.js) ou "3"/"4" (página/colunas), endireitar: true (corrige foto torta), cinza: true (sem preto e branco), giro: 0/90/270 já conhecido }
  // devolve { texto, giro }
  function ocr(f, op) {
    op = op || {};
    return carregarScript(TESS + "tesseract.min.js", function () { return !!window.Tesseract; }).then(function () {
      if (!leitor) leitor = window.Tesseract.createWorker("por", 1, {
        workerPath: TESS + "worker.min.js", corePath: "https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1",
        langPath: "https://cdn.jsdelivr.net/npm/@tesseract.js-data/por@1.0.0/4.0.0_best_int",
        logger: function (m) { if (progresso && m.status === "recognizing text") progresso(Math.round(m.progress * 100)); }
      }).catch(function (e) { leitor = null; throw e; });
      return leitor;
    }).then(function (w) {
      // foto deitada (comum em nota grande): se a leitura sai ruim, tenta girada para os dois lados e fica com a melhor
      var ler = function (giro) {
        return w.setParameters({ tessedit_pageseg_mode: op.psm || "6" }).then(function () { return realcar(f, giro, op.cinza, op.endireitar); })
          .then(function (img) { return w.recognize(img); }).then(function (r) { return { texto: r.data.text || "", giro: giro }; });
      };
      if (op.giro !== undefined) return ler(op.giro);
      return ler(0).then(function (t0) {
        if (qualidade(t0.texto) >= 20) return t0;
        return ler(90).then(function (t1) {
          return ler(270).then(function (t2) {
            return [t0, t1, t2].sort(function (a, b) { return qualidade(b.texto) - qualidade(a.texto); })[0];
          });
        });
      });
    });
  }
  // nota de leitura: valores em reais e palavras de verdade
  // nota da leitura: valores em dinheiro e palavras de verdade de nota/comprovante (foto deitada dá só "letras soltas", que não contam)
  var VOCAB = /^(valor|total|nota|fiscal|data|emissao|cnpj|cpf|produto|produtos|descricao|quantidade|quant|unitario|unit|rua|avenida|bairro|cep|municipio|endereco|telefone|fone|pagamento|pix|cartao|dinheiro|troco|documento|eletronica|consumidor|chave|acesso|protocolo|serie|item|codigo|desconto|icms|frete|inscricao|estadual|razao|social|destinatario|emitente|transferencia|comprovante|para|nome|instituicao|banco|agencia|conta|horario|tipo|cupom|venda|cliente|vencimento|fatura|natureza|operacao|tributos|forma|pagto|danfe|saida|entrada|autorizacao|transacao|enviado|recebido|realizado|origem|destino|subtotal|qtde|qtd|vendedor|pedido)$/;
  function qualidade(t) {
    var pal = (semAcento(t).match(/[a-z]+/g) || []).filter(function (x) { return VOCAB.test(x); }).length;
    return (String(t).match(/\d,\d{2}\b/g) || []).length * 2 + pal * 3;
  }
  // foto de papel (sombra, inclinação): amplia, passa para preto e branco pela claridade de cada região. Melhora muito a leitura de notas.
  // foto um pouco torta (papel inclinado): mede o ângulo das linhas de texto (-6° a 6°) pela projeção dos pontos escuros
  // em cada ângulo; o melhor é o que deixa as linhas mais "cheias" e as entrelinhas mais vazias
  function inclinacao(cv) {
    var k = Math.min(1, 900 / Math.max(cv.width, cv.height)), w = Math.round(cv.width * k), h = Math.round(cv.height * k);
    var c2 = document.createElement("canvas"); c2.width = w; c2.height = h;
    var x2 = c2.getContext("2d"); x2.drawImage(cv, 0, 0, w, h);
    var px = x2.getImageData(0, 0, w, h).data, g = new Float32Array(w * h), i;
    for (i = 0; i < w * h; i++) g[i] = px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114;
    // só o texto: ponto bem mais escuro que a vizinhança, em fundo claro (o papel), sem a mesa escura em volta
    var I = new Float64Array((w + 1) * (h + 1)), xs = [], ys = [], r = Math.max(6, Math.round(Math.max(w, h) / 40)), x, y;
    for (y = 0; y < h; y++) { var sl = 0; for (x = 0; x < w; x++) { sl += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + sl; } }
    for (y = 0; y < h; y++) {
      var y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
      for (x = 0; x < w; x++) {
        var x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), m = (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
        if (m > 110 && g[y * w + x] < m - 30) { xs.push(x - w / 2); ys.push(y); }
      }
    }
    if (xs.length < 500) return 0;
    var melhor = 0, nota = -1;
    for (var a = -6; a <= 6.001; a += 0.25) {
      var t = a * Math.PI / 180, sn = Math.sin(t), cs = Math.cos(t), hist = new Float64Array(h * 2 + 2), n = 0;
      for (i = 0; i < xs.length; i++) { var yy = Math.round(ys[i] * cs - xs[i] * sn) + h; if (yy >= 0 && yy < hist.length) hist[yy]++; }
      for (i = 0; i < hist.length; i++) n += hist[i] * hist[i];
      if (n > nota * 1.0005) { nota = n; melhor = a; }   // empate: fica com o menor giro
    }
    return Math.abs(melhor) >= 0.5 ? melhor : 0;
  }
  function realcar(f, giro, cinza, endireitar) {
    if (!window.createImageBitmap) return Promise.resolve(f);
    return createImageBitmap(f).then(function (bmp) {
      var k = Math.min(2, 3200 / Math.max(bmp.width, bmp.height)), w0 = Math.round(bmp.width * k), h0 = Math.round(bmp.height * k);
      var deitar = giro === 90 || giro === 270, W = deitar ? h0 : w0, H = deitar ? w0 : h0;
      var cv = document.createElement("canvas"); cv.width = W; cv.height = H;
      var cx = cv.getContext("2d");
      if (giro) { cx.translate(W / 2, H / 2); cx.rotate(giro * Math.PI / 180); cx.drawImage(bmp, -w0 / 2, -h0 / 2, w0, h0); cx.setTransform(1, 0, 0, 1, 0, 0); }
      else cx.drawImage(bmp, 0, 0, W, H);
      if (bmp.close) bmp.close();
      // endireita a foto torta (leitura extra da nota): as colunas de preço não "sobem" para a linha do material de cima
      var ang = endireitar ? inclinacao(cv) : 0;
      if (ang) {
        var cr = document.createElement("canvas"); cr.width = W; cr.height = H;
        var xr = cr.getContext("2d"); xr.fillStyle = "#fff"; xr.fillRect(0, 0, W, H);
        xr.translate(W / 2, H / 2); xr.rotate(-ang * Math.PI / 180); xr.drawImage(cv, -W / 2, -H / 2);
        cv = cr; cx = xr; cx.setTransform(1, 0, 0, 1, 0, 0);
      }
      var d = cx.getImageData(0, 0, W, H), px = d.data, g = new Float32Array(W * H), I = new Float64Array((W + 1) * (H + 1)), x, y;
      for (var i = 0; i < W * H; i++) g[i] = px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114;
      if (cinza) {   // só tons de cinza (a 2ª leitura de nota usa assim)
        for (i = 0; i < W * H; i++) px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = g[i];
        cx.putImageData(d, 0, 0);
        return new Promise(function (ok) { cv.toBlob(function (b) { ok(b || f); }, "image/png"); });
      }
      for (y = 0; y < H; y++) { var sl = 0; for (x = 0; x < W; x++) { sl += g[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + sl; } }
      var r = Math.max(8, Math.round(Math.max(W, H) / 60));
      for (y = 0; y < H; y++) {
        var y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
        for (x = 0; x < W; x++) {
          var x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1);
          var m = (I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0]) / ((x1 - x0) * (y1 - y0));
          var v = g[y * W + x] < m - 12 ? 0 : 255, o = (y * W + x) * 4;
          px[o] = px[o + 1] = px[o + 2] = v;
        }
      }
      cx.putImageData(d, 0, 0);
      return new Promise(function (ok) { cv.toBlob(function (b) { ok(b || f); }, "image/png"); });
    }).catch(function () { return f; });
  }
  // tabela de materiais de um PDF digital (orçamento ou nota gerada pelo sistema da loja): usa a POSIÇÃO de cada texto na
  // página. Acha o cabeçalho (Descrição, Quantidade, Unidade, Valor unitário, Total), põe cada número na sua coluna e junta
  // a descrição que a loja quebrou em 2 linhas. Devolve { itens, total } ou null se não achar a tabela.
  function tabelaDoPdf(pecas) {
    var P = pecas.filter(function (p) { return p.s.trim(); });
    var acha = function (re) { return P.filter(function (p) { return re.test(p.s.trim()); }); };
    var cab = null;
    acha(/^descri[cç][aã]o|^produto|^material|^mercadoria/i).some(function (d) {
      // cabeçalho em até 3 linhas (ex.: "R$ / UNIT." e "R$ / TOTAL" embaixo de "QTD."): o título mais perto da linha da Descrição
      var mesma = function (re) { return P.filter(function (p) { return Math.abs(p.y - d.y) < 14 && re.test(p.s.trim()); }).sort(function (a, b) { return Math.abs(a.y - d.y) - Math.abs(b.y - d.y); })[0] || null; };
      var q = mesma(/^(quant|qtd|qtde|qde)/i), t = mesma(/^(valor\s*)?total|^vl\.?\s*total|^subtotal/i);
      if (q && t) { cab = { y: Math.min(d.y, q.y, t.y), desc: d, qtd: q, tot: t, cod: mesma(/^(c[oó]d(igo|\.)?|refer[eê]ncia|ref\.?)$/i), un: mesma(/^(un|und|unid|unidade|u\.?m\.?)\.?$/i), unit: mesma(/unit|^valor\s*un|^vl\.?\s*un|^pre[cç]o|^v\.?\s*un/i),
        extra: mesma(/^desc\.\s*\/|acr[eé]sc|^desconto$|^ipi$|^icms$/i) };   // "extra": coluna que não interessa, mas recebe números
        return true;
      }
      return false;
    });
    if (!cab) return null;
    var num = /^-?\d{1,3}(?:\.\d{3})*(?:,\d{1,4})?$|^-?\d+(?:,\d{1,4})?$/;
    var colunas = ["qtd", "un", "unit", "extra", "tot"].filter(function (k) { return cab[k]; }).map(function (k) { return { k: k, c: cab[k].x + cab[k].w / 2 }; });
    var fimY = -1e9;   // a tabela acaba no primeiro "Total ..." abaixo do cabeçalho que não é a coluna Total
    P.forEach(function (p) { if (p.y < cab.y - 4 && /^(total|valor total|sub[\s-]?total|desconto|forma de pag|observa)/i.test(p.s.trim()) && p.y > fimY && p !== cab.tot) fimY = p.y; });
    var corpo = P.filter(function (p) { return p.y < cab.y - 4 && p.y > fimY + 2; });
    // onde começa a descrição: depois da coluna do código (a loja pode alinhar o nome bem à esquerda do título "Descrição")
    var iniDesc = cab.cod && cab.cod.x < cab.desc.x ? cab.cod.x + cab.cod.w : cab.desc.x - 25;
    // linhas: onde há quantidade na coluna "Quantidade"
    var colDe = function (p) { var cx = p.x + p.w / 2, m = null, dm = 1e9; colunas.forEach(function (c) { var d = Math.abs(c.c - cx); if (d < dm) { dm = d; m = c.k; } }); return m; };
    var linhas = [];
    corpo.forEach(function (p) {
      var s = p.s.trim();
      // só número que está mesmo embaixo de "Quantidade" (não um código no meio da descrição)
      if (num.test(s) && colDe(p) === "qtd" && p.x + p.w > cab.qtd.x - 10 && !linhas.some(function (l) { return Math.abs(l.y - p.y) < 2; })) linhas.push({ y: p.y, qtd: A.lerNumero(s), desc: [] });
    });
    if (!linhas.length) return null;
    linhas.sort(function (a, b) { return b.y - a.y; });
    var gaps = linhas.slice(1).map(function (l, i) { return linhas[i].y - l.y; }).sort(function (x, y) { return x - y; });
    var passo = gaps.length ? Math.max(6, gaps[Math.floor(gaps.length / 2)]) : 12;   // espaço típico entre linhas (mediana)
    var maisPerto = function (y) { var m = null, dm = 1e9; linhas.forEach(function (l) { var d = Math.abs(l.y - y); if (d < dm) { dm = d; m = l; } }); return dm <= passo * 0.75 ? m : null; };
    corpo.forEach(function (p) {
      var s = p.s.trim(), l = maisPerto(p.y); if (!l) return;
      var limiteDesc = Math.min(cab.qtd.x, cab.un && cab.un.x > cab.desc.x ? cab.un.x - 6 : 1e9) - 2;   // a unidade pode vir antes da quantidade
      if (/[A-Za-zÀ-ú]/.test(s) && p.x >= iniDesc && p.x < limiteDesc) { l.desc.push(p); return; }
      if (cab.un && colDe(p) === "un" && /^[A-Za-z²³]{1,5}\.?$/.test(s)) { l.un = s.toLowerCase().replace(/\.$/, ""); return; }
      if (num.test(s)) { var k = colDe(p); if (k === "unit" && l.unit == null) l.unit = A.lerNumero(s); else if (k === "tot") l.valor = A.lerNumero(s); }
    });
    var itens = linhas.map(function (l) {
      var item = l.desc.sort(function (a, b) { return b.y - a.y || a.x - b.x; }).map(function (p) { return p.s.trim(); }).join(" ").replace(/\s+/g, " ").replace(/=+$/, "").trim();
      var r = { item: item.slice(0, 160), qtd: l.qtd, un: l.un || "un", unit: l.unit != null ? Math.round(l.unit * 100) / 100 : null, valor: l.valor != null ? l.valor : null };
      if (r.valor == null && r.unit) r.valor = Math.round(r.qtd * r.unit * 100) / 100;
      if (r.unit == null && r.valor && r.qtd) r.unit = Math.round(r.valor / r.qtd * 100) / 100;
      return r;
    }).filter(function (r) { return r.item && r.qtd > 0; });
    if (!itens.length) return null;
    // total a pagar: "Total líquido" / "Total a pagar" / "Valor total" e o número logo abaixo (ou ao lado)
    var total = null;
    acha(/total\s*l[ií]quido|total\s*a\s*pagar|valor\s*total\s*(da\s*nota|a\s*pagar)?$|^total\s*geral|^total\s*da\s*(nota|venda|proposta)/i).some(function (h) {
      if (h.y >= cab.y - 4) return false;
      var rs = function (p) { return p.s.trim().replace(/^R\$\s*/, ""); };   // "R$ 7.903,92" num pedaço só
      var cand = P.filter(function (p) { return num.test(rs(p)) && /,\d{2}$/.test(rs(p)) && ((p.y < h.y && h.y - p.y < 25 && Math.abs((p.x + p.w) - (h.x + h.w)) < 60) || (Math.abs(p.y - h.y) < 4 && p.x > h.x + h.w - 2)); })
        .sort(function (a, b) { return Math.abs(a.y - h.y) - Math.abs(b.y - h.y) || a.x - b.x; });
      if (cand.length) { total = A.lerNumero(rs(cand[0])); return true; }
      return false;
    });
    return { itens: itens, total: total };
  }
  function lerPdf(f) {
    return carregarScript(PDFJS + "pdf.min.js", function () { return !!window.pdfjsLib; }).then(function () {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + "pdf.worker.min.js";
      return f.arrayBuffer();
    }).then(function (buf) { return window.pdfjsLib.getDocument({ data: buf, isEvalSupported: false }).promise; }).then(function (doc) {
      return doc.getPage(Math.min(f.__pagina || 1, doc.numPages)).then(function (pg) {   // __pagina: um pedido de um PDF com vários (Bling)
        return pg.getTextContent().then(function (tc) {
          // junta os pedaços por linha (mesma altura na página)
          var linhas = [], ultY = null;
          tc.items.forEach(function (it) {
            var y = Math.round(it.transform[5]);
            if (ultY === null || Math.abs(y - ultY) > 3) linhas.push(it.str); else linhas[linhas.length - 1] += " " + it.str;
            ultY = y;
          });
          // e a tabela pela posição na página (orçamento de loja com as colunas fora de ordem no texto)
          var tabela = null, pecas = tc.items.map(function (it) { return { s: it.str, x: it.transform[4], y: it.transform[5], w: it.width || 0 }; });
          try { tabela = tabelaDoPdf(pecas); } catch (e) { tabela = null; }
          // a primeira página vira imagem para guardar como comprovante
          var vp = pg.getViewport({ scale: 1.6 }), cv = document.createElement("canvas");
          cv.width = vp.width; cv.height = vp.height;
          return pg.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise.then(function () {
            return new Promise(function (ok) { cv.toBlob(function (b) { ok({ texto: linhas.join("\n"), imagem: b, tabela: tabela, pecas: pecas }); }, "image/jpeg", 0.85); });
          }).then(function (r) {
            // PDF sem camada de texto (guias da prefeitura, scans): o texto está desenhado como imagem. Renderiza a página maior e lê por OCR.
            if (String(r.texto || "").replace(/\s+/g, "").length >= 60) return r;
            var vp2 = pg.getViewport({ scale: 3 }), cv2 = document.createElement("canvas"); cv2.width = vp2.width; cv2.height = vp2.height;
            return pg.render({ canvasContext: cv2.getContext("2d"), viewport: vp2 }).promise.then(function () {
              return new Promise(function (ok) { cv2.toBlob(function (b2) { ok(b2); }, "image/png"); });
            }).then(function (b2) {
              var arq = new File([b2], (f.name || "pagina") + ".png", { type: "image/png" });
              return ocr(arq, { psm: "4", giro: 0 }).then(function (o) { r.texto = o.texto || ""; r.porOcr = true; return r; });
            }).catch(function () { return r; });
          });
        });
      });
    });
  }
  // arquivo sem extensão ou com tipo vazio (ex.: baixado do WhatsApp como "167 - EMPRESA S.A"): descobre pelo começo do conteúdo e devolve o File com nome/tipo certos
  function tipoReal(f) {
    if (!f || !f.slice) return Promise.resolve(f);
    var nome = f.name || "", ok = /\.(pdf|jpe?g|png|webp|heic|xml|txt|csv|xlsx|xls|docx?)$/i.test(nome) && f.type;
    if (ok) return Promise.resolve(f);
    return f.slice(0, 8).arrayBuffer().then(function (ab) {
      var b = new Uint8Array(ab), h = String.fromCharCode.apply(null, Array.prototype.slice.call(b, 0, 5));
      var tipo = "", ext = "";
      if (h === "%PDF-") { tipo = "application/pdf"; ext = ".pdf"; }
      else if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) { tipo = "image/jpeg"; ext = ".jpg"; }
      else if (b[0] === 0x89 && h.slice(1, 4) === "PNG") { tipo = "image/png"; ext = ".png"; }
      else if (h.slice(0, 4) === "RIFF") { tipo = "image/webp"; ext = ".webp"; }
      else if (/^<\?xml|^<\w/.test(h)) { tipo = "text/xml"; ext = ".xml"; }
      else if (b[0] === 0x50 && b[1] === 0x4B) return f.arrayBuffer().then(function (ab) { if (ehXlsx(new Uint8Array(ab))) return new File([f], nome.replace(/\.(zip|xlsx?)$/i, "") + ".xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }); return ehDocx(new Uint8Array(ab)) ? new File([f], nome.replace(/\.(zip|docx?)$/i, "") + ".docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }) : f; }, function () { return f; });
      if (!tipo) return f;
      return new File([f], (/\.[A-Za-z0-9]{1,5}$/.test(nome) && /\.(pdf|jpe?g|png|webp|xml)$/i.test(nome) ? nome.replace(/\.[A-Za-z0-9]+$/, "") : nome) + ext, { type: tipo });
    }, function () { return f; });
  }
  // ---- Word (.docx): é um zip; lê o texto de word/document.xml (cabeçalho e rodapé também) no próprio aparelho, sem biblioteca externa ----
  function zipEntradas(bytes) {
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), fim = -1, i;
    for (i = bytes.length - 22; i >= Math.max(0, bytes.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { fim = i; break; }
    if (fim < 0) throw new Error("arquivo zip inválido");
    var n = dv.getUint16(fim + 10, true), pos = dv.getUint32(fim + 16, true), saida = {};
    for (i = 0; i < n; i++) {
      if (dv.getUint32(pos, true) !== 0x02014b50) break;
      var met = dv.getUint16(pos + 10, true), comp = dv.getUint32(pos + 20, true), nl = dv.getUint16(pos + 28, true), el = dv.getUint16(pos + 30, true), cl = dv.getUint16(pos + 32, true), lo = dv.getUint32(pos + 42, true);
      var nome = new TextDecoder().decode(bytes.subarray(pos + 46, pos + 46 + nl));
      saida[nome] = { met: met, comp: comp, lo: lo };
      pos += 46 + nl + el + cl;
    }
    return saida;
  }
  function zipLer(bytes, ent) {
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), lo = ent.lo;
    if (dv.getUint32(lo, true) !== 0x04034b50) return Promise.reject(new Error("arquivo zip inválido"));
    var ini = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true), dados = bytes.subarray(ini, ini + ent.comp);
    if (ent.met === 0) return Promise.resolve(dados);
    if (ent.met !== 8 || typeof DecompressionStream === "undefined") return Promise.reject(new Error("este navegador não abre Word (.docx): use o Chrome atualizado ou salve o arquivo como PDF"));
    var ds = new DecompressionStream("deflate-raw");
    return new Response(new Blob([dados]).stream().pipeThrough(ds)).arrayBuffer().then(function (ab) { return new Uint8Array(ab); });
  }
  function xmlParaTexto(xml) {
    var t = String(xml).replace(/<w:tab\b[^>]*\/>/g, "\t").replace(/<w:(?:br|cr)\b[^>]*\/>/g, "\n").replace(/<\/w:p>/g, "\n").replace(/<\/w:tc>/g, "\t").replace(/<[^>]+>/g, "");
    return t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, function (m, d) { return String.fromCharCode(Number(d)); }).replace(/&amp;/g, "&")
      .replace(/[ \u00a0]+/g, " ").replace(/\n[ \t]*\n+/g, "\n").trim();
  }
  function ehDocx(bytes) {
    try { var e = zipEntradas(bytes); return !!e["word/document.xml"]; } catch (x) { return false; }
  }
  function lerDocx(f) {
    return f.arrayBuffer().then(function (ab) {
      var bytes = new Uint8Array(ab), e = zipEntradas(bytes);
      if (!e["word/document.xml"]) throw new Error("não é um documento do Word (.docx)");
      var nomes = ["word/document.xml"].concat(Object.keys(e).filter(function (k) { return /^word\/(header|footer)\d*\.xml$/.test(k); }));
      return Promise.all(nomes.map(function (k) { return zipLer(bytes, e[k]).then(function (b) { return xmlParaTexto(new TextDecoder().decode(b)); }); }));
    }).then(function (partes) { return { texto: partes.join("\n").trim() }; });
  }
  // ---- Excel (.xlsx): zip com xl/sharedStrings.xml + xl/worksheets/sheet*.xml; vira texto com colunas separadas por tabulação (uma linha por linha da planilha) ----
  function ehXlsx(bytes) {
    try { var e = zipEntradas(bytes); return !!e["xl/workbook.xml"]; } catch (x) { return false; }
  }
  function xmlTxt(x) { return String(x || "").replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, function (m, d) { return String.fromCharCode(Number(d)); }).replace(/&amp;/g, "&"); }
  function colNum(ref) { var l = String(ref).replace(/\d/g, ""), n = 0; for (var i = 0; i < l.length; i++) n = n * 26 + (l.charCodeAt(i) - 64); return n - 1; }
  function lerXlsx(f) {
    return f.arrayBuffer().then(function (ab) {
      var bytes = new Uint8Array(ab), e = zipEntradas(bytes);
      if (!e["xl/workbook.xml"]) throw new Error("não é uma planilha do Excel (.xlsx)");
      var ler = function (k) { return e[k] ? zipLer(bytes, e[k]).then(function (b) { return new TextDecoder().decode(b); }) : Promise.resolve(""); };
      var folhas = Object.keys(e).filter(function (k) { return /^xl\/worksheets\/sheet\d+\.xml$/.test(k); }).sort(function (a, b) { return parseInt(a.match(/(\d+)\.xml/)[1], 10) - parseInt(b.match(/(\d+)\.xml/)[1], 10); }).slice(0, 3);
      return Promise.all([ler("xl/sharedStrings.xml"), ler("xl/styles.xml")].concat(folhas.map(ler))).then(function (r) {
        var ss = (r[0].match(/<si\b[\s\S]*?<\/si>/g) || []).map(function (x) { return xmlTxt((x.match(/<t\b[^>]*>[\s\S]*?<\/t>/g) || []).join("")); });
        // quais estilos são de data (formatos 14–22, 45–47 ou personalizado com d/m/a)
        var custom = {}; (r[1].match(/<numFmt\b[^>]*>/g) || []).forEach(function (n) { var id = n.match(/numFmtId="(\d+)"/), fc = n.match(/formatCode="([^"]*)"/); if (id && fc && /[dmy]/i.test(fc[1].replace(/"[^"]*"|\[[^\]]*\]/g, ""))) custom[id[1]] = 1; });
        var xfs = ((r[1].match(/<cellXfs\b[\s\S]*?<\/cellXfs>/) || [""])[0].match(/<xf\b[^>]*>/g) || []).map(function (x) { var m = x.match(/numFmtId="(\d+)"/); var id = m ? parseInt(m[1], 10) : 0; return (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || !!custom[id]; });
        var dataBr = function (n) { var d = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 864e5); return ("0" + d.getUTCDate()).slice(-2) + "/" + ("0" + (d.getUTCMonth() + 1)).slice(-2) + "/" + d.getUTCFullYear(); };
        var linhas = [];
        r.slice(2).forEach(function (xml) {
          (xml.match(/<row\b[\s\S]*?<\/row>/g) || []).forEach(function (row) {
            var cels = [];
            (row.match(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []).forEach(function (c) {
              var ref = c.match(/\br="([A-Z]+\d+)"/), t = c.match(/\bt="(\w+)"/), st = c.match(/\bs="(\d+)"/), v = c.match(/<v>([\s\S]*?)<\/v>/), val = "";
              if (t && t[1] === "s" && v) val = ss[parseInt(v[1], 10)] || "";
              else if (t && t[1] === "inlineStr") val = xmlTxt(c);
              else if (v) val = (!t || t[1] === "n") && st && xfs[parseInt(st[1], 10)] && isFinite(Number(v[1])) ? dataBr(Number(v[1])) : xmlTxt(v[1]);
              if (ref) cels[colNum(ref[1])] = val;
            });
            for (var i = 0; i < cels.length; i++) if (cels[i] == null) cels[i] = "";
            if (cels.some(function (x) { return String(x).trim(); })) linhas.push(cels.join("\t"));
          });
        });
        return { texto: linhas.join("\n") };
      });
    });
  }
  function textoDoArquivo(f, op) {
    if (/\.docx$/i.test(f.name || "") || /wordprocessingml/i.test(f.type || "")) return lerDocx(f);
    if (/\.xlsx$/i.test(f.name || "") || /spreadsheetml/i.test(f.type || "")) return lerXlsx(f);
    if (!(/pdf|image\//.test(f.type) || /\.(pdf|jpe?g|png|webp|heic|xml|txt|csv)$/i.test(f.name || ""))) return tipoReal(f).then(function (g) { return g === f ? (/\.(xls|doc|zip|rar|7z)$/i.test(f.name || "") ? Promise.reject(new Error("não sei ler este tipo de arquivo: use PDF, foto, Word (.docx), Excel (.xlsx) ou texto")) : f.text().then(function (t) { return { texto: t }; })) : textoDoArquivo(g, op); });
    if (/pdf/.test(f.type) || /\.pdf$/i.test(f.name || "")) return lerPdf(f);
    if (/^image\//.test(f.type)) return ocr(f, op).then(function (o) { return { texto: o.texto, imagem: f, giro: o.giro }; });
    return f.text().then(function (t) { return { texto: t, xml: /xml/i.test(f.type) || /\.xml$/i.test(f.name || "") || /<infNFe/i.test(t) }; });
  }

  // ---------------- conferir e salvar ----------------
  // entrada: { arquivos: [File], texto } (do Compartilhar, do botão ou colado)
  function receber(rc, ctx) {
    if (window.AGE_DEMO) window.AGE_DEMO.carregar(ctx).catch(function () { /* sem a configuração: só reconhece parceiro por CNPJ/nome */ });
    P = ctx;
    if (P.S.semPag) { A.avisar("Rode de novo o supabase.sql no Supabase para usar os pagamentos.", "erro"); return; }
    var itens = [], fila = (rc.arquivos || []).slice(0, 20);
    var titulo = rc.especie ? "💵 Pagamento em dinheiro" : rc.manual ? "✍️ Pagamento à mão" : "💰 Registrar pagamento Pix";
    var j = A.janela('<div id="pg-st" class="peq"></div><div id="pg-resumo"></div><div id="pg-itens"></div><div id="pg-erro"></div>' +
      '<div class="acoes"><button class="prim" id="pg-salvar" disabled>Salvar pagamentos</button></div>', { titulo: titulo, larga: true, fixa: true });
    var el = j.el;
    function status(t) { $("#pg-st", el).innerHTML = t; }
    var feitos = 0;
    var pLer = fila.reduce(function (pr, f, i) {
      return pr.then(function () {
        progresso = function (n) { status("📖 Lendo o comprovante " + (i + 1) + " de " + fila.length + "... " + n + "%"); };
        status("📖 Lendo o comprovante " + (i + 1) + " de " + fila.length + "... (a 1ª vez demora um pouco)");
        return textoDoArquivo(f).then(function (r) { itens.push(comPagador(Object.assign(lerPix(r.texto), { imagem: r.imagem, texto: r.texto }))); },
          function (e) { itens.push({ erro: A.msgErro(e), nome: f.name, imagem: /^image\//.test(f.type) ? f : null }); });
      }).then(function () { feitos++; });
    }, Promise.resolve());
    pLer.then(function () {
      // texto sem arquivo (comprovante compartilhado como texto ou colado)
      if (rc.texto && !fila.length) itens.push(comPagador(Object.assign(lerPix(rc.texto), { texto: rc.texto })));
      if (rc.especie || rc.manual) { var ag = new Date(); itens.push({ forma: rc.especie ? "especie" : "pix", data: A.isoLocal(ag), hora: dois(ag.getHours()) + ":" + dois(ag.getMinutes()) }); }
      progresso = null;
      status(rc.manual ? "Preencha o pagamento (a forma pode ser trocada para dinheiro)." : rc.especie ? "Preencha o pagamento feito em dinheiro." : itens.length ? "Confira os dados lidos e corrija o que precisar." : "Nada para ler.");
      desenhar();
    });
    function desenhar() {
      $("#pg-itens", el).innerHTML = itens.map(function (it, i) {
        // aberto pela 👷 Equipe: já vem com o funcionário e o tipo (ex.: adiantamento)
        if (it.tipo === undefined && rc.tipo) it.tipo = rc.tipo;
        if (it.funcionario_id === undefined && rc.funcionario_id) { it.funcionario_id = rc.funcionario_id; it.achadoPor = ""; }
        if (window.AGE_DEMO && it.dm_dest === undefined) {   // 📄 Demonstrativos: parceiro (CNPJ/nome) ou cônjuge cadastrado
          it.dm_dest = it.forma === "especie" || rc.funcionario_id ? null : window.AGE_DEMO.achar(it);
          if (it.dm_dest && it.funcionario_id === undefined) {
            if (it.dm_dest.tipo === "func") { it.funcionario_id = it.dm_dest.id; it.achadoPor = "cônjuge (" + (it.dm_dest.conjNome || "") + ")"; }
            else { it.funcionario_id = ""; it.achadoPor = ""; }
          }
        }
        if (it.funcionario_id === undefined) { var ac = it.forma === "especie" ? null : acharFunc(it.favorecido, it.chave, it.cpf); it.funcionario_id = ac ? ac.f.id : ""; it.achadoPor = ac ? ac.por : ""; }
        var f = P.porId(P.S.func, it.funcionario_id);
        // pagamento de uma nota de compra (loja/fornecedor): reconhece a nota não quitada e já deixa marcado para quitar
        if (it.nota === undefined) {
          var nt = it.forma !== "especie" && window.AGE_COMPRAS && P.S.compras ? window.AGE_COMPRAS.notaDoComprovante(it, P.S) : null;
          it.nota = nt ? nt.id : ""; it.quita = !!nt && !it.achadoPor;
        }
        var nota = it.nota ? P.porId(P.S.compras, it.nota) : null;
        var dup = it.quita ? null : duplicado(it);
        return '<div class="cartao" data-it="' + i + '">' +
          (it.imagem ? '<img alt="Comprovante" data-zoom="' + i + '" title="Toque para ampliar" src="' + URL.createObjectURL(it.imagem) + '" style="max-height:70vh;max-width:100%;display:block;margin:0 auto 6px;border-radius:6px;cursor:zoom-in"><div class="peq mudo" style="text-align:center;margin-bottom:6px">🔍 Toque na imagem para ampliar e conferir</div>' : "") +
          (it.erro ? '<div class="aviso erro">Não consegui ler “' + esc(it.nome || "") + "”: " + esc(it.erro) + ". Preencha à mão.</div>" : "") +
          (dup ? '<div class="aviso erro">⚠️ Parece já registrado: ' + esc(P.nomeFunc(dup.funcionario_id) || dup.favorecido || "") + " · " + dinheiro(dup.valor) + " · " + esc(A.dataHora(dup.pago_em)) + ". Desmarque se for repetido.</div>" : "") +
          (nota ? '<div class="aviso" style="border-left:4px solid var(--critico)">🧾 Bate com a nota não quitada de <b>' + esc(nota.fornecedor || "loja") + "</b> · " + dinheiro(nota.valor) +
            " · compra " + esc(A.dataSimples(nota.comprado_em)) + (nota.vencimento ? " · vence " + esc(A.dataSimples(nota.vencimento)) : "") +
            '<label class="marca-linha" style="margin-top:4px"><input type="checkbox" data-k="quita"' + (it.quita ? " checked" : "") + "> ✔ Quitar esta nota (marca como paga; não lança como pagamento de funcionário)</label></div>" : "") +
          '<label class="marca-linha"><input type="checkbox" data-k="ok"' + (it.ok === false || (it.ok === undefined && dup) ? "" : " checked") + "> Salvar este</label>" +
          (it.forma !== "especie" && (it.favorecido || it.chave) ? '<div class="peq mudo">Para: <b>' + esc(it.favorecido || "") + "</b>" + (it.chave ? " · chave " + esc(it.chave) : "") +
            (f && rc.funcionario_id && it.funcionario_id === rc.funcionario_id ? "" : f && it.achadoPor ? ' · <span class="selo bom">reconhecido pelo ' + esc(it.achadoPor) + "</span>" : f || it.quita ? "" : ' · <span class="selo atencao">não achei na equipe: escolha abaixo e cadastre a chave Pix dele</span>') + "</div>" : "") +
          (window.AGE_DEMO ? window.AGE_DEMO.cartao(it, rc.funcionario_id) + window.AGE_DEMO.avisoAberto(it) : "") +
          '<div class="duas"><div><label>Funcionário</label><select data-k="funcionario_id"><option value="">— escolha —</option>' +
          P.S.func.map(function (x) { return '<option value="' + x.id + '"' + (x.id === it.funcionario_id ? " selected" : "") + ">" + esc(x.nome) + "</option>"; }).join("") + "</select></div>" +
          '<div><label>Valor (R$)</label><input data-k="valor" inputmode="decimal" value="' + (it.valor ? Number(it.valor).toFixed(2).replace(".", ",") : "") + '"></div></div>' +
          '<div class="duas"><div><label>Data</label><input type="date" data-k="data" value="' + esc(it.data || "") + '">' + (it.data ? "" : '<div class="peq" style="color:var(--critico)">⚠ Não consegui ler a data: confira na imagem e digite.</div>') + '</div>' +
          '<div><label>Horário</label><input type="time" data-k="hora" value="' + esc(it.hora || "") + '"></div></div>' +
          '<div class="duas"><div><label>Forma</label><select data-k="forma"><option value="pix"' + (it.forma !== "especie" ? " selected" : "") + '>Pix</option><option value="especie"' + (it.forma === "especie" ? " selected" : "") + ">💵 Dinheiro (espécie)</option></select></div><div></div></div>" +
          '<div class="duas"><div><label>Tipo</label><select data-k="tipo">' + Object.keys(TIPOS).map(function (k) { return '<option value="' + k + '"' + ((it.tipo || "diaria") === k ? " selected" : "") + ">" + TIPOS[k] + "</option>"; }).join("") + "</select></div>" +
          '<div><label>Observação</label><input data-k="descricao" maxlength="300" value="' + esc(it.descricao || "") + '"></div></div>' +
          (window.AGE_FAT && !P.S.semReceitas ? '<label>Obra / cliente (entra no resultado da obra)</label><input data-k="obra" list="pg-dl-obras" maxlength="200" placeholder="Ex.: DEVA IVECO (contagem) — deixe vazio se for de várias" value="' + esc(it.obra || "") + '">' : "") + "</div>";
      }).join("");
      $$("[data-it]", el).forEach(function (card) {
        var it = itens[Number(card.dataset.it)], zm = $("[data-zoom]", card);
        if (zm) zm.onclick = function () {
          var jz = A.janela('<div style="text-align:center"><img alt="Comprovante" src="' + zm.src + '" style="width:100%;max-width:900px;height:auto"></div><p class="mudo peq">Compare a data, o valor, o nome e o ID com os campos do lançamento.</p>', { titulo: "🔍 Comprovante ampliado", larga: true, semRascunho: true });
          return jz;
        };
        $$("[data-k]", card).forEach(function (inp) {
          inp.onchange = inp.oninput = function () {
            var k = inp.dataset.k;
            if (k === "ok") it.ok = inp.checked;
            else if (k === "quita") { it.quita = inp.checked; desenhar(); return; }
            else if (k === "funcionario_id" && window.AGE_DEMO) { it.funcionario_id = inp.value; it.achadoPor = ""; it.dm_conj = false; desenhar(); return; }
            else if (k.indexOf("dm_") === 0) { it[k] = inp.type === "checkbox" ? inp.checked : inp.value; if (k === "dm_serv") it.dm_pag = undefined; desenhar(); return; }
            else if (k === "valor") it.valor = A.lerNumero(inp.value);
            else it[k] = inp.value;
            resumo();
          };
        });
      });
      if (window.AGE_FAT && !P.S.semReceitas && !$("#pg-dl-obras", el)) $("#pg-itens", el).insertAdjacentHTML("afterend", window.AGE_FAT.datalist(P, "pg-dl-obras"));
      $("#pg-salvar", el).disabled = !itens.length;
      resumo();
    }
    // separado por destinatário: quanto vai para cada um
    function resumo() {
      if (itens.length < 2) { $("#pg-resumo", el).innerHTML = ""; return; }
      var t = {};
      itens.forEach(function (it) { if (it.ok === false) return; var k = it.parc_id ? "p:" + it.parc_id : (it.funcionario_id || "-"); t[k] = t[k] || { n: 0, v: 0 }; t[k].n++; t[k].v += Number(it.valor) || 0; });
      $("#pg-resumo", el).innerHTML = '<div class="cartao peq"><b>Por destinatário:</b> ' + Object.keys(t).map(function (k) {
        return esc(k === "-" ? "não reconhecido" : k.indexOf("p:") === 0 ? "🤝 " + ((P.porId(P.S.parceiros || [], k.slice(2)) || {}).nome || "parceiro") : P.nomeFunc(k)) + " — " + t[k].n + " · <b>" + dinheiro(t[k].v) + "</b>";
      }).join(" · ") + "</div>";
    }
    $("#pg-salvar", el).onclick = function () {
      var b = this, sel = itens.filter(function (it) { return it.ok !== false && !(it.ok === undefined && duplicado(it)); });
      var abertos = window.AGE_DEMO ? sel.filter(function (it) { return window.AGE_DEMO.terceiro(it); }) : [];
      var falta = sel.filter(function (it) { return !(it.quita && it.nota) && !it.parc_id && (!it.funcionario_id || !(it.valor > 0) || !it.data); });
      var quitadas = 0, alvos = [];
      if (!sel.length) { $("#pg-erro", el).innerHTML = '<div class="aviso erro">Marque pelo menos um pagamento.</div>'; return; }
      if (abertos.length) { $("#pg-erro", el).innerHTML = '<div class="aviso erro">🔒 ' + abertos.length + ' comprovante(s) em aberto: o recebedor não é a pessoa nem o cônjuge. Marque "💍 É o cônjuge" (só cônjuge vale) ou desmarque "Salvar este".</div>'; return; }
      if (falta.length) { $("#pg-erro", el).innerHTML = '<div class="aviso erro">Preencha funcionário, valor e data em todos os marcados.</div>'; return; }
      if (window.AGE_SOC && window.AGE_SOC.usar) window.AGE_SOC.usar(P);
      var sc = window.AGE_SOC && sel.filter(function (it) { var fu = !(it.quita && it.nota) ? P.porId(P.S.func, it.funcionario_id) : null; return fu && window.AGE_SOC.achar(fu.nome, [fu.pix], false); })[0];
      if (sc) { var fs0 = P.porId(P.S.func, sc.funcionario_id); $("#pg-erro", el).innerHTML = '<div class="aviso erro">⛔ <b>' + esc(fs0.nome) + '</b> é <b>SÓCIO</b>: lance na aba <b>👔 Sócios</b> (repasse), e não nos pagamentos da equipe. Troque o funcionário ou desmarque este.</div>'; return; }
      $("#pg-erro", el).innerHTML = ""; A.ocupado(b, true, "Salvando...");
      sel.reduce(function (pr, it) {
        return pr.then(function () {
          if (it.parc_id) return window.AGE_DEMO.gravarParceiro(it).then(function () { alvos.push({ tipo: "parc", id: it.parc_id }); });
          if (it.quita && it.nota) return window.AGE_COMPRAS.quitar(it.nota, P, new Date((it.data || A.isoLocal(new Date())) + "T" + (it.hora || "12:00") + ":00")).then(function () { quitadas++; });
          var pComp = !it.imagem ? Promise.resolve(null) : A.prepararFoto(it.imagem, [], 1600).then(function (bl) {
            var cam = "admin/pagamentos/" + it.data + "-" + A.uuid() + ".jpg";
            return P.q(P.sb.storage.from("fotos").upload(cam, bl, { contentType: "image/jpeg" })).then(function () { return cam; });
          }).catch(function () { return null; });   // sem o comprovante, o pagamento ainda é salvo
          return pComp.then(function (cam) {
            var novo = {
              funcionario_id: it.funcionario_id, valor: it.valor, pago_em: new Date(it.data + "T" + (it.hora || "12:00") + ":00").toISOString(),
              tipo: it.tipo || "diaria", forma: it.forma === "especie" ? "especie" : "pix", favorecido: it.favorecido || null, id_transacao: it.id || null, descricao: it.descricao || null, comprovante: cam
            };
            if (it.obra && window.AGE_FAT) Object.assign(novo, window.AGE_FAT.resolver(P, it.obra));   // obra/cliente do pagamento (resultado da obra)
            // o mesmo Pix já entrou pelo EXTRATO (sem hora nem ID): o comprovante completa aquele lançamento em vez de duplicar
            var doExtrato = (P.S.pag || []).filter(function (x) {
              return String(x.id_transacao || "").indexOf("extrato|") === 0 && x.funcionario_id === novo.funcionario_id && Math.abs(Number(x.valor) - novo.valor) < 0.005 &&
                diasEntre(A.isoLocal(new Date(x.pago_em)), it.data) <= 4;
            })[0];
            if (doExtrato) {
              var up = { pago_em: novo.pago_em, forma: novo.forma };
              if (novo.id_transacao) up.id_transacao = novo.id_transacao;
              if (novo.comprovante) up.comprovante = novo.comprovante;
              if (novo.descricao) up.descricao = novo.descricao;   // ex.: "Pago por ..."
              if (novo.tipo && novo.tipo !== "diaria") up.tipo = novo.tipo;
              return P.q(P.sb.from("pagamentos").update(up).eq("id", doExtrato.id).select().single()).then(function (n) { P.trocar(P.S.pag, n); });
            }
            return P.q(P.sb.from("pagamentos").insert(novo).select().single()).then(function (n) {
              P.S.pag.unshift(n); alvos.push({ tipo: "func", id: n.funcionario_id });
              if (window.AGE_DEMO) window.AGE_DEMO.auditar(P, { acao: "pagamento lançado (" + (it.id ? "comprovante Pix" : "manual") + ")", tipo: "func", id: n.funcionario_id, nome: P.nomeFunc(n.funcionario_id) || "", depois: { tipo: n.tipo, valor: n.valor, pago_em: n.pago_em, recebedor_no_comprovante: it.favorecido || "", id_transacao: n.id_transacao || "", cônjuge: it.dm_conj ? "sim" : "" } });
              if (it.dm_conj && window.AGE_DEMO) return window.AGE_DEMO.registrarConjuge("func", n.funcionario_id, it);
            });
          });
        });
      }, Promise.resolve()).then(function () {
        j.fechar();
        var np = sel.length - quitadas;
        if (rc.depois) { A.avisar("💰 " + np + " pagamento" + (np > 1 ? "s registrados" : " registrado"), "ok"); rc.depois(); return; }
        A.avisar((np ? "💰 " + np + " pagamento" + (np > 1 ? "s registrados" : " registrado") : "") + (np && quitadas ? " · " : "") +
          (quitadas ? "🧾 " + quitadas + (quitadas > 1 ? " notas quitadas (agora estão como pagas)" : " nota quitada (agora está como paga)") : ""), "ok");
        if (!rc.funcionario_id && np && window.AGE_DEMO && window.AGE_DEMO.aposLancar(P, alvos)) { A.avisar("📄 Abrindo o demonstrativo da pessoa destinada", "ok"); P.rota(); return; }
        location.hash = np ? "#pagamentos" : "#compras"; P.rota();
      }).catch(function (e) { A.ocupado(b, false); $("#pg-erro", el).innerHTML = '<div class="aviso erro">' + esc(A.msgErro(e)) + "</div>"; });
    };
  }
  // já existe: mesma transação Pix, ou mesmo funcionário, valor e horário
  function duplicado(it) {
    return P.S.pag.filter(function (p) {
      if (it.id && p.id_transacao === it.id) return true;
      if (!it.valor || !it.data) return false;
      var d = new Date(p.pago_em), mesmoDia = A.isoLocal(d) === it.data, hora = dois(d.getHours()) + ":" + dois(d.getMinutes());
      return mesmoDia && Number(p.valor) === Number(it.valor) && (!it.hora || hora === it.hora) && (!it.funcionario_id || p.funcionario_id === it.funcionario_id);
    })[0] || null;
  }

  // ---------------- relatório por semana ----------------
  function inicioSemana(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  function periodo() {
    var hoje = new Date(), s = inicioSemana(hoje), de, ate;
    var dia = 864e5;
    if (filtro.periodo === "semana") { de = s; ate = new Date(s.getTime() + 7 * dia); }
    else if (filtro.periodo === "passada") { de = new Date(s.getTime() - 7 * dia); ate = s; }
    else if (filtro.periodo === "4sem") { de = new Date(s.getTime() - 21 * dia); ate = new Date(s.getTime() + 7 * dia); }
    else if (filtro.periodo === "mes") { de = new Date(hoje.getFullYear(), hoje.getMonth(), 1); ate = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 1); }
    else if (filtro.periodo === "mespassado") { de = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1); ate = new Date(hoje.getFullYear(), hoje.getMonth(), 1); }
    else if (filtro.periodo === "tudo") { de = new Date(2000, 0, 1); ate = new Date(2100, 0, 1); }
    else { de = filtro.de ? new Date(filtro.de + "T00:00:00") : new Date(2000, 0, 1); ate = filtro.ate ? new Date(new Date(filtro.ate + "T00:00:00").getTime() + dia) : new Date(2100, 0, 1); }
    return { de: de, ate: ate };
  }
  // equipe: quem trabalha na elétrica, na pintura ou nas duas ("ambos" aparece nas duas equipes)
  function naEquipe(f, eq) { eq = eq === undefined ? filtro.equipe : eq; return !eq || (f && (f.area === eq || f.area === "ambos")); }
  function funcsDaEquipe() { return (P.S.func || []).filter(function (f) { return naEquipe(f); }); }
  function lista() {
    var pr = periodo();
    return P.S.pag.filter(function (p) {
      var d = new Date(p.pago_em);
      return d >= pr.de && d < pr.ate && (!filtro.func || p.funcionario_id === filtro.func) && (!filtro.equipe || naEquipe(funcDe(p.funcionario_id))) &&
        (!filtro.forma || (filtro.forma === "especie") === (p.forma === "especie"));
    }).sort(function (a, b) { return new Date(a.pago_em) - new Date(b.pago_em); });
  }
  function porSemana(ps) {
    var sem = {}, ordem = [];
    ps.forEach(function (p) {
      var k = A.isoLocal(inicioSemana(new Date(p.pago_em)));
      if (!sem[k]) { sem[k] = []; ordem.push(k); }
      sem[k].push(p);
    });
    return ordem.sort().reverse().map(function (k) { return { inicio: k, pags: sem[k] }; });
  }
  // agrupa por semana, quinzena (1–15 e 16–fim) ou mês, do mais novo para o mais antigo
  function porGrupo(ps, modo) {
    if (modo !== "quinzena" && modo !== "mes") modo = "semana";
    var g = {}, ordem = [];
    ps.forEach(function (p) {
      var d = new Date(p.pago_em), de = modo === "semana" ? inicioSemana(d) : faixa(modo, d).de, k = A.isoLocal(de);
      if (!g[k]) { g[k] = { chave: k, de: de, pags: [], rotulo: modo === "semana" ? rotuloSemana(k) : rotuloFaixa(modo, faixa(modo, d)) }; ordem.push(k); }
      g[k].pags.push(p);
    });
    return ordem.sort().reverse().map(function (k) { return g[k]; });
  }
  // resumo em texto de um funcionário (para mandar no WhatsApp)
  function textoFunc(f, ps, modo) {
    var meus = ps.filter(function (p) { return p.funcionario_id === f.id; }), t = "*" + ((A.CFG.EMPRESA || {}).nome || "AGE") + " — Pagamentos de " + f.nome + "*\n";
    var pago = meus.filter(function (p) { return p.tipo !== "reembolso"; }), d = Number(f.diaria) || 0;
    t += "\n*Total recebido: " + dinheiro(soma(pago)) + "*" + (d ? " (diária " + dinheiro(d) + ")" : "") + "\n";
    porGrupo(meus, modo).forEach(function (s) {
      var pg = s.pags.filter(function (p) { return p.tipo !== "reembolso"; }), nd = d ? soma(pg.filter(function (p) { return p.tipo === "diaria"; })) / d : 0;
      t += "\n📅 " + s.rotulo + " — " + dinheiro(soma(pg)) + (nd ? " · " + String(Math.round(nd * 10) / 10).replace(".", ",") + " diária(s)" : "") + "\n";
      s.pags.sort(function (a, b) { return new Date(a.pago_em) - new Date(b.pago_em); }).forEach(function (p) { var dt = new Date(p.pago_em); t += A.data(dt).slice(0, 5) + " " + A.hora(dt) + " · " + (TIPOS[p.tipo] || "") + " · " + (ehPix(p) ? "Pix" : "Dinheiro") + " · " + dinheiro(p.valor) + "\n"; });
    });
    var cp = calcPonto[f.id];
    if (cp) {
      var fa = Math.round((cp.dev - cp.pago) * 100) / 100;
      t += "\n🧮 *Conta do período* (" + A.data(cp.de).slice(0, 5) + " a " + A.data(new Date(cp.ate.getTime() - 864e5)).slice(0, 5) + "): " + (cp.modo === "dia" ? cp.dias + " dia(s) × " + dinheiro(d) : fh(cp.horas) + " × " + dinheiro(Math.round(d / JORNADA * 100) / 100) + "/h") +
        " = " + dinheiro(cp.dev) + " · pago " + dinheiro(cp.pago) + " · " + (fa > 0.005 ? "*falta " + dinheiro(fa) + "*" : fa < -0.005 ? "pago a mais " + dinheiro(-fa) : "*em dia*") + "\n";
    }
    return t + "\nSe algum valor estiver diferente do que você recebeu, fale comigo.";
  }
  function totaisPorFunc(ps) {
    var t = {};
    ps.forEach(function (p) { var k = p.funcionario_id || "-"; t[k] = (t[k] || 0) + Number(p.valor); });
    return Object.keys(t).map(function (k) { return { func: k, total: t[k] }; }).sort(function (a, b) { return b.total - a.total; });
  }
  function ehPix(p) { return p.forma !== "especie"; }
  function ps0() { return lista(); }
  // ---------------- 🧮 a pagar pelo ponto: diária × dias ou (diária ÷ 8 h) × horas ----------------
  var JORNADA = 8, CHAVE_CALC = "age_pgcalc_v1", calcPonto = {};
  function lerCalc() { try { return JSON.parse(localStorage.getItem(CHAVE_CALC) || "{}") || {}; } catch (e) { return {}; } }
  function guardarCalc(o) { try { localStorage.setItem(CHAVE_CALC, JSON.stringify(o)); } catch (e) { /* sem armazenamento */ } }
  function modoCalc() { try { return localStorage.getItem(CHAVE_CALC + "_modo") === "dia" ? "dia" : "hora"; } catch (e) { return "hora"; } }
  // pontos de um funcionário -> { dias, horas (decimal), semSaida }: cada chegada → saída conta as horas do dia da chegada
  function horasDoPonto(pontos) {
    var dias = {}, inicio = null, semSaida = 0, lista = [];
    pontos.slice().sort(function (a, b) { return new Date(a.criado_em) - new Date(b.criado_em); }).forEach(function (pt) {
      var t = new Date(pt.criado_em).getTime(), k;
      if (pt.tipo === "chegada") {
        if (inicio !== null) { semSaida++; lista.push({ dia: A.isoLocal(new Date(inicio)), ini: inicio, fim: null, h: 0 }); }   // chegada sem saída antes dela
        inicio = t; k = A.isoLocal(new Date(t)); dias[k] = dias[k] || 0;
      } else if (pt.tipo === "saida" && inicio !== null) {
        k = A.isoLocal(new Date(inicio)); var h = (t - inicio) / 36e5; dias[k] = (dias[k] || 0) + h; lista.push({ dia: k, ini: inicio, fim: t, h: h }); inicio = null;
      }
    });
    if (inicio !== null) { semSaida++; lista.push({ dia: A.isoLocal(new Date(inicio)), ini: inicio, fim: null, h: 0 }); }
    return { dias: Object.keys(dias).length, horas: Object.keys(dias).reduce(function (t, k) { return t + dias[k]; }, 0), semSaida: semSaida, lista: lista };
  }
  // "acertado até": o que veio antes dessa data já foi pago/combinado e não entra na conta (coluna funcionarios.conta_desde; sem ela, neste aparelho)
  var CHAVE_DESDE = "age_contadesde_v1";
  function contaDesde(f) {
    if (f && f.conta_desde) return String(f.conta_desde).slice(0, 10);
    try { return (JSON.parse(localStorage.getItem(CHAVE_DESDE) || "{}") || {})[f.id] || ""; } catch (e) { return ""; }
  }
  function acertar(f, depois) {
    var d = new Date(); d.setDate(d.getDate() + 1); var desde = A.isoLocal(d);
    if (!A.confirmar("Marcar tudo de " + f.nome + " como acertado até hoje?\nA conta passa a contar do ponto e dos pagamentos a partir de amanhã (" + A.data(d) + ").")) return;
    function local() { try { var o = JSON.parse(localStorage.getItem(CHAVE_DESDE) || "{}") || {}; o[f.id] = desde; localStorage.setItem(CHAVE_DESDE, JSON.stringify(o)); } catch (e) { /* sem armazenamento */ } depois(); }
    Promise.resolve(P.sb.from("funcionarios").update({ conta_desde: desde }).eq("id", f.id).select().single()).then(function (r) {
      if (r.error) throw r.error; P.trocar(P.S.func, r.data); depois();
    }).catch(function (e) {
      if (/conta_desde/.test(String((e && (e.message || e.code)) || e))) { A.avisar("Guardado só neste aparelho: rode o supabase.sql no Supabase (coluna conta_desde dos funcionários) para valer em todos.", "erro"); local(); }
      else A.avisar(A.msgErro ? A.msgErro(e) : e.message, "erro");
    });
  }
  function fh(h) { var m = Math.round(h * 60); return Math.floor(m / 60) + "h" + (m % 60 ? dois(m % 60) : ""); }
  function aPagar(ps) {
    var box = $("#pg-pagar"); if (!box) return;
    var fs = funcsDaEquipe().filter(function (f) { return Number(f.diaria) > 0 && (!filtro.func || f.id === filtro.func); });
    if (!fs.length) { box.innerHTML = ""; return; }
    var pr = periodo(), de = pr.de, ate = pr.ate;
    if (filtro.periodo === "tudo" || (ate - de) > 400 * 864e5) { de = new Date(Date.now() - 62 * 864e5); ate = new Date(Date.now() + 864e5); }   // ponto: no máximo ~2 meses
    box.innerHTML = '<div class="cartao"><div class="linha"><h3 style="margin:0">🧮 A pagar pelo ponto</h3><span class="dir mudo peq">carregando...</span></div></div>';
    var modo = modoCalc(), todos = P.S.pag;
    Promise.resolve(P.sb.from("pontos").select("funcionario_id,tipo,criado_em").gte("criado_em", de.toISOString()).lt("criado_em", ate.toISOString()).order("criado_em").limit(5000))
      .then(function (r) { if (r.error) throw r.error; return r.data || []; })
      .then(function (pts) {
        var man = lerCalc(), lin = fs.map(function (f) {
          var desde = contaDesde(f), deF = desde && new Date(desde + "T00:00:00") > de ? new Date(desde + "T00:00:00") : de;
          var mine = pts.filter(function (x) { return x.funcionario_id === f.id && new Date(x.criado_em) >= deF; }), h = horasDoPonto(mine), ch = f.id + "|" + A.isoLocal(deF) + "|" + A.isoLocal(ate), m = man[ch] || {};
          var dias = m.dias !== undefined && m.dias !== "" ? Number(m.dias) : h.dias, horas = m.horas !== undefined && m.horas !== "" ? Number(m.horas) : Math.round(h.horas * 100) / 100;
          var diaria = Number(f.diaria), vh = diaria / JORNADA, dev = modo === "dia" ? dias * diaria : horas * vh;
          var pago = todos.filter(function (p) { var d = new Date(p.pago_em); return p.funcionario_id === f.id && p.tipo !== "reembolso" && d >= deF && d < ate; }).reduce(function (t, p) { return t + Number(p.valor); }, 0);
          dev = Math.round(dev * 100) / 100; calcPonto[f.id] = { dev: dev, pago: pago, dias: dias, horas: horas, modo: modo, de: deF, ate: ate };
          return { f: f, ch: ch, h: h, dias: dias, horas: horas, vh: vh, dev: dev, pago: pago, edit: m.dias !== undefined || m.horas !== undefined, desde: desde && deF > de ? desde : "" };
        });
        box.innerHTML = '<div class="cartao"><div class="linha"><h3 style="margin:0">🧮 A pagar pelo ponto</h3><span class="dir"><select id="pg-calc-modo" aria-label="Como calcular"><option value="hora">Por hora trabalhada (diária ÷ ' + JORNADA + ' h)</option><option value="dia">Por dia (diária inteira)</option></select></span></div>' +
          '<p class="mudo peq" style="margin:2px 0 6px">Período: ' + esc(A.data(de)) + " a " + esc(A.data(new Date(ate.getTime() - 864e5))) + ". Horas e dias vêm do <b>Cartão de ponto</b> (chegada → saída); só se faltar ponto, corrija os números à mão. Reembolso não entra.</p>" +
          '<div class="tabela-caixa"><table><thead><tr><th>Funcionário</th><th class="num">Dias</th><th class="num">Horas</th><th class="num">A pagar</th><th class="num">Pago</th><th class="num">Falta</th></tr></thead><tbody>' +
          lin.map(function (x) {
            var falta = Math.round((x.dev - x.pago) * 100) / 100;
            return "<tr><td>" + esc(x.f.nome) + '<div class="mudo peq">diária ' + dinheiro(x.f.diaria) + " · hora " + dinheiro(Math.round(x.vh * 100) / 100) + (x.h.semSaida ? ' · <span style="color:var(--critico)">' + x.h.semSaida + " chegada(s) sem saída</span>" : "") + (x.h.dias === 0 && !x.edit ? ' · <span style="color:var(--atencao)">sem ponto no período</span>' : "") + (x.desde ? " · contando desde " + esc(A.data(new Date(x.desde + "T12:00:00"))) : "") + '<div><button class="peq" data-acertar="' + x.f.id + '" title="Marca tudo até hoje como acertado: a conta recomeça de amanhã">✅ Acertado até hoje</button></div></div></td>' +
              '<td class="num"><input data-pc="' + x.ch + '" data-c="dias" inputmode="decimal" value="' + String(x.dias).replace(".", ",") + '" style="width:60px;text-align:right"></td>' +
              '<td class="num"><input data-pc="' + x.ch + '" data-c="horas" inputmode="decimal" value="' + String(x.horas).replace(".", ",") + '" style="width:70px;text-align:right" title="' + fh(x.horas) + '"></td>' +
              '<td class="num"><b>' + dinheiro(x.dev) + '</b></td><td class="num">' + dinheiro(x.pago) + '</td><td class="num"><b style="color:' + (falta > 0.005 ? "var(--critico)" : "var(--bom)") + '">' + (falta > 0.005 ? "falta " + dinheiro(falta) : falta < -0.005 ? "a mais " + dinheiro(-falta) : "em dia ✔") + "</b></td></tr>";
          }).join("") + "</tbody></table></div>" +
          lin.map(function (x) {
            return '<details style="margin-top:6px"><summary class="peq"><b>📅 Cartão de ponto de ' + esc(x.f.nome.split(" ")[0]) + "</b> · " + x.h.dias + " dia(s), " + fh(x.h.horas) + (x.h.semSaida ? " · " + x.h.semSaida + " sem saída" : "") + "</summary>" +
              (x.h.lista.length ? '<div class="tabela-caixa"><table><thead><tr><th>Dia</th><th>Chegada</th><th>Saída</th><th class="num">Horas</th></tr></thead><tbody>' + x.h.lista.map(function (l) {
                return "<tr><td>" + esc(A.data(new Date(l.ini))) + "</td><td>" + esc(A.hora(new Date(l.ini))) + "</td><td>" + (l.fim ? esc(A.hora(new Date(l.fim))) : '<span style="color:var(--critico)">sem saída</span>') + '</td><td class="num">' + (l.fim ? fh(l.h) : "—") + "</td></tr>";
              }).join("") + "</tbody></table></div>" : '<p class="mudo peq">Nenhum ponto neste período. A conta vem do <b>Cartão de ponto</b>: peça para ' + esc(x.f.nome.split(" ")[0]) + " bater <b>chegada</b> e <b>saída</b> pelo link dele, ou digite os dias e as horas acima.</p>") +
              '<div class="acoes"><a class="botao peq" href="#ponto">🕒 Abrir o Cartão de ponto</a></div></details>';
          }).join("") + "</div>";
        $$("[data-acertar]", box).forEach(function (bt) { bt.onclick = function () { acertar(funcDe(bt.dataset.acertar), function () { aPagar(ps); }); }; });
        $("#pg-calc-modo", box).value = modo;
        $("#pg-calc-modo", box).onchange = function () { try { localStorage.setItem(CHAVE_CALC + "_modo", this.value); } catch (e) { /* sem armazenamento */ } aPagar(ps); };
        $$("[data-pc]", box).forEach(function (inp) {
          inp.onchange = function () {
            var o = lerCalc(); o[inp.dataset.pc] = o[inp.dataset.pc] || {}; var v = inp.value.trim();
            if (v === "") delete o[inp.dataset.pc][inp.dataset.c]; else o[inp.dataset.pc][inp.dataset.c] = A.lerNumero(v) || 0;
            guardarCalc(o); aPagar(ps);
          };
        });
      }).catch(function (e) { box.innerHTML = '<div class="cartao"><div class="aviso">Não consegui ler o ponto agora: ' + esc(A.msgErro ? A.msgErro(e) : e.message) + "</div></div>"; });
  }
  function funcDe(id) { return (P.S.func || []).filter(function (f) { return f.id === id; })[0] || null; }
  // link pessoal do funcionário para ele conferir o que já recebeu (página meus-pagamentos.html)
  function linkPagamentos(f, modo) { return new URL("meus-pagamentos.html", location.href).href.split("#")[0].split("?")[0] + "#t=" + f.token + (modo && modo !== "semana" ? "&v=" + modo : ""); }
  // "diária R$ 150,00 · 3,5 diárias pagas" (só quando o valor da diária foi informado na Equipe)
  function diariasTxt(id, ps, html) {
    var f = funcDe(id), d = f ? Number(f.diaria) || 0 : 0; if (!d) return "";
    var pago = ps.filter(function (p) { return (p.funcionario_id || "-") === id && p.tipo === "diaria"; }).reduce(function (t, p) { return t + Number(p.valor); }, 0);
    var t = "diária " + dinheiro(d) + (pago ? " · " + String(Math.round(pago / d * 10) / 10).replace(".", ",") + " diária(s) paga(s)" : "");
    return html ? '<div class="mudo peq">' + esc(t) + "</div>" : " (" + t + ")";
  }
  function soma(ps) { return ps.reduce(function (t, p) { return t + Number(p.valor); }, 0); }
  function fimSemana(ini) { var d = new Date(ini + "T12:00:00"); d.setDate(d.getDate() + 6); return d; }
  function rotuloSemana(ini) { return "Semana de " + A.dataSimples(ini) + " a " + A.data(fimSemana(ini)); }

  function ver(c, ctx) {
    P = ctx;
    if (P.S.semPag) {
      c.innerHTML = '<div class="cab-secao"><h2>💰 Pagamentos</h2></div><div class="aviso">Para usar esta área, rode de novo o arquivo <b>supabase.sql</b> no Supabase ' +
        "(SQL Editor → colar tudo → Run) e depois rode também: <code>notify pgrst, 'reload schema';</code> Ele cria a tabela de pagamentos sem apagar nada. Depois toque em ↻." +
        (P.S.erroPag ? '<div class="peq mudo" style="margin-top:6px">Erro do banco: ' + esc(P.S.erroPag) + "</div>" : "") + "</div>";
      return;
    }
    var din = filtro.forma === "especie";
    c.innerHTML = '<div class="cab-secao"><h2>💰 Pagamentos da equipe</h2><span>' +
      (din ? '<button class="prim" id="pg-especie">💵 Novo pagamento em dinheiro</button> <button id="pg-add">📥 Comprovante Pix</button>'
        : '<button class="prim" id="pg-add">📥 Comprovante Pix</button> <button id="pg-especie">💵 Em dinheiro</button>') + ' <button id="pg-colar">📝 Colar texto</button> <button id="pg-mao">✍️ Lançar à mão</button> <button id="pg-extrato">🏦 Ler extrato do banco</button></span></div>' +
      '<div class="filtros" id="pg-formas">' + [["", "Todos"], ["pix", "Pix"], ["especie", "💵 Dinheiro (espécie)"]].map(function (x) {
        return '<button class="' + (filtro.forma === x[0] ? "prim" : "") + '" data-forma="' + x[0] + '">' + x[1] + "</button>";
      }).join("") + "</div>" +
      '<input type="file" id="pg-arq" accept="image/*,application/pdf,.pdf,.zip,application/zip,.docx" multiple class="oculto">' +
      '<p class="mudo peq" style="margin-top:-4px">No celular: no app do banco, abra o comprovante, toque em <b>Compartilhar → AGE Painel</b>. Ou toque em 📥 e escolha a imagem/PDF.</p>' +
      '<div class="filtros"><select id="pg-per" aria-label="Período"><option value="semana">Esta semana</option><option value="passada">Semana passada</option><option value="4sem">Últimas 4 semanas</option>' +
      '<option value="mes">Este mês</option><option value="mespassado">Mês passado</option><option value="tudo">Tudo</option><option value="datas">Escolher datas</option></select>' +
      '<select id="pg-agr" aria-label="Agrupar">' + Object.keys(AGRUPAR).map(function (k) { return '<option value="' + k + '">' + AGRUPAR[k] + "</option>"; }).join("") + '</select>' +
      '<select id="pg-eq" aria-label="Equipe"><option value="">Todas as equipes</option><option value="eletrica">⚡ Equipe Elétrica</option><option value="pintura">🎨 Equipe Pintura</option></select>' +
      '<select id="pg-func" aria-label="Funcionário"><option value="">Todos os funcionários</option>' + funcsDaEquipe().map(function (f) { return '<option value="' + f.id + '">' + esc(f.nome) + "</option>"; }).join("") + "</select>" +
      '<input type="date" id="pg-de" aria-label="De" class="' + (filtro.periodo === "datas" ? "" : "oculto") + '"><input type="date" id="pg-ate" aria-label="Até" class="' + (filtro.periodo === "datas" ? "" : "oculto") + '"></div>' +
      '<div id="pg-pagar"></div><div id="pg-res"></div>';
    if (filtro.func && !funcsDaEquipe().some(function (f) { return f.id === filtro.func; })) filtro.func = "";
    $("#pg-per").value = filtro.periodo; $("#pg-eq").value = filtro.equipe; $("#pg-func").value = filtro.func; $("#pg-agr").value = filtro.agrupar; $("#pg-de").value = filtro.de; $("#pg-ate").value = filtro.ate;
    ["#pg-per", "#pg-agr", "#pg-eq", "#pg-func", "#pg-de", "#pg-ate"].forEach(function (id) {
      $(id).onchange = function () { filtro.equipe = $("#pg-eq").value; filtro.agrupar = $("#pg-agr").value; filtro.periodo = $("#pg-per").value; filtro.func = $("#pg-func").value; filtro.de = $("#pg-de").value; filtro.ate = $("#pg-ate").value; ver(c, P); };
    });
    $$("[data-forma]", c).forEach(function (b) { b.onclick = function () { filtro.forma = b.dataset.forma; ver(c, P); }; });
    $("#pg-especie").onclick = function () { receber({ arquivos: [], texto: "", especie: true }, P); };
    $("#pg-mao").onclick = function () { receber({ arquivos: [], texto: "", manual: true }, P); };
    $("#pg-extrato").onclick = function () { escolherExtrato(P); };
    $("#pg-add").onclick = function () { $("#pg-arq").value = ""; $("#pg-arq").click(); };
    $("#pg-arq").onchange = function () {
      if (!this.files.length) return;
      A.abrirZips(this.files).then(function (fs) { if (fs.length) receber({ arquivos: fs, texto: "" }, P); else A.avisar("O ZIP não tem comprovantes (foto ou PDF).", "erro"); })
        .catch(function (e) { A.avisar(A.msgErro(e), "erro"); });
    };
    $("#pg-colar").onclick = function () {
      var jj = A.janela('<label for="pg-txt">Cole o texto do comprovante</label><textarea id="pg-txt" rows="8"></textarea><div class="acoes"><button class="prim" id="pg-ler">Ler</button></div>', { titulo: "📝 Colar comprovante" });
      $("#pg-ler", jj.el).onclick = function () { var t = $("#pg-txt", jj.el).value; jj.fechar(); if (t.trim()) receber({ arquivos: [], texto: t }, P); };
    };
    aPagar(ps0());
    var ps = lista(), r = $("#pg-res");
    if (!ps.length) { r.innerHTML = '<div class="cartao vazio">Nenhum pagamento ' + (filtro.forma === "especie" ? "em dinheiro " : filtro.forma === "pix" ? "por Pix " : "") + "neste período.</div>"; return; }
    var tf = totaisPorFunc(ps);
    r.innerHTML = '<div class="cartao"><div class="linha"><h3 style="margin:0">Total do período' + (filtro.forma === "especie" ? " · 💵 dinheiro" : filtro.forma === "pix" ? " · Pix" : "") + '</h3><span class="dir" style="font-size:1.3em;font-weight:700">' + dinheiro(soma(ps)) + "</span></div>" +
      '<div class="peq mudo">' + ps.length + " pagamento" + (ps.length > 1 ? "s" : "") + " · Pix: <b>" + dinheiro(soma(ps.filter(ehPix))) + "</b> · 💵 Dinheiro: <b>" + dinheiro(soma(ps.filter(function (p) { return !ehPix(p); }))) + "</b></div>" +
      '<div class="tabela-caixa" style="margin-top:6px"><table><thead><tr><th>Funcionário</th><th class="num">Pagamentos</th><th class="num">Total</th><th></th></tr></thead><tbody>' +
      (function () {
        var ar = function (id) { var fu = funcDe(id); return fu && fu.area ? fu.area : "sem"; }, ordem = { eletrica: 0, pintura: 1, ambos: 2, sem: 3 }, ult = null;
        tf = tf.slice().sort(function (a, b) { return (ordem[ar(a.func)] - ordem[ar(b.func)]) || (b.total - a.total); });
        return tf.map(function (x) {
          var cab = "";
          if (!filtro.equipe && ar(x.func) !== ult) {
            ult = ar(x.func); var sub = tf.filter(function (y) { return ar(y.func) === ult; }).reduce(function (t, y) { return t + y.total; }, 0);
            cab = '<tr><td colspan="4" style="background:var(--sup2);font-weight:700">' + (ult === "eletrica" ? "⚡ Equipe Elétrica" : ult === "pintura" ? "🎨 Equipe Pintura" : ult === "ambos" ? "⚡🎨 Elétrica e pintura" : "Sem funcionário") + " · " + dinheiro(sub) + "</td></tr>";
          }
          return cab + "<tr><td>" + esc(P.nomeFunc(x.func) || "—") + diariasTxt(x.func, ps, true) + '</td><td class="num">' + ps.filter(function (p) { return (p.funcionario_id || "-") === x.func; }).length + '</td><td class="num"><b>' + dinheiro(x.total) + "</b></td><td>" +
            (funcDe(x.func) && funcDe(x.func).token ? '<button class="peq" data-pg-link="' + x.func + '" title="Copia o link de pagamentos deste funcionário">🔗 Link</button>' : "") + "</td></tr>";
        }).join("");
      })() +
      "</tbody></table></div>" +
      '<div class="acoes"><button id="pg-csv">⬇ Planilha (CSV)</button><button id="pg-comp">📤 Compartilhar relatório</button></div></div>' +
      porGrupo(ps, filtro.agrupar).map(function (s) {
        return '<div class="cab-secao" style="margin-top:14px"><h2>📅 ' + esc(s.rotulo) + '</h2><span><b>' + dinheiro(soma(s.pags)) + "</b></span></div>" +
          '<div class="peq mudo" style="margin:-6px 0 6px">' + totaisPorFunc(s.pags).map(function (x) { return esc(P.nomeFunc(x.func) || "—") + ": <b>" + dinheiro(x.total) + "</b>"; }).join(" · ") + "</div>" +
          '<div class="tabela-caixa"><table><thead><tr><th>Data</th><th>Horário</th><th>Funcionário</th><th>Forma</th><th>Tipo</th><th class="num">Valor</th><th></th></tr></thead><tbody>' +
          s.pags.map(function (p) {
            var d = new Date(p.pago_em);
            return "<tr><td>" + esc(A.data(d)) + "</td><td>" + esc(A.hora(d)) + "</td><td>" + esc(P.nomeFunc(p.funcionario_id) || p.favorecido || "—") + "</td><td>" + (ehPix(p) ? "Pix" : "💵 Dinheiro") + "</td><td>" + esc(TIPOS[p.tipo] || p.tipo || "") +
              (p.descricao ? '<div class="mudo peq">' + esc(p.descricao) + "</div>" : "") + (window.AGE_FAT && (p.obra_id || p.destino) ? '<div class="peq">📍 ' + esc(window.AGE_FAT.rotuloDe(P, p)) + "</div>" : "") + '</td><td class="num"><b>' + dinheiro(p.valor) + "</b></td><td>" +
              (p.comprovante ? '<button class="peq" data-pg-comp="' + p.id + '">🧾</button> ' : "") + '<button class="peq" data-pg-ed="' + p.id + '">Editar</button></td></tr>';
          }).join("") + "</tbody></table></div>";
      }).join("");
    $$("[data-pg-link]", r).forEach(function (b) {
      b.onclick = function () {
        var f = funcDe(b.dataset.pgLink), nome1 = String(f.nome).split(" ")[0];
        var jj = A.janela('<p>Como enviar para <b>' + esc(f.nome) + '</b>?</p>' +
          '<label for="pl-modo">Mostrar os valores</label><select id="pl-modo">' + Object.keys(AGRUPAR).map(function (k) { return '<option value="' + k + '">' + AGRUPAR[k] + "</option>"; }).join("") + "</select>" +
          '<p class="mudo peq" style="margin:4px 0 0"><b>Link</b>: o funcionário abre no celular e vê tudo, sempre atualizado. <b>Resumo</b>: texto com os valores do período que está na tela (' + esc($("#pg-per").selectedOptions[0].textContent) + ").</p>" +
          '<div class="acoes"><button class="prim" id="pl-link">🔗 Copiar link</button>' + (f.telefone ? '<a class="botao zap" id="pl-zl" target="_blank" rel="noopener">📲 Link no WhatsApp</a>' : "") + "</div>" +
          '<div class="acoes"><button id="pl-txt">📋 Copiar resumo</button>' + (f.telefone ? '<a class="botao zap" id="pl-zt" target="_blank" rel="noopener">📲 Resumo no WhatsApp</a>' : "") + "</div>", { titulo: "Enviar pagamentos" }), el = jj.el;
        $("#pl-modo", el).value = filtro.agrupar;
        function link() { return linkPagamentos(f, $("#pl-modo", el).value); }
        function texto() { return textoFunc(f, ps, $("#pl-modo", el).value); }
        function copiarTxt(t, aviso) {
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { A.avisar(aviso, "ok"); }, function () { window.prompt("Copie:", t); });
          else window.prompt("Copie:", t);
        }
        function zaps() {
          if ($("#pl-zl", el)) $("#pl-zl", el).href = A.linkZap(f.telefone, "Olá, " + nome1 + "! Aqui você confere os pagamentos que já fizemos para você:\n" + link());
          if ($("#pl-zt", el)) $("#pl-zt", el).href = A.linkZap(f.telefone, texto());
        }
        $("#pl-modo", el).onchange = zaps; zaps();
        $("#pl-link", el).onclick = function () { copiarTxt(link(), "Link copiado"); };
        $("#pl-txt", el).onclick = function () { copiarTxt(texto(), "Resumo copiado"); };
      };
    });
    $("#pg-csv").onclick = function () { baixarCsv(ps); };
    $("#pg-comp").onclick = function () { A.compartilhar({ titulo: "Pagamentos da equipe", texto: textoRelatorio(ps) }); };
    $$("[data-pg-comp]", r).forEach(function (b) {
      b.onclick = function () {
        var p = P.porId(P.S.pag, b.dataset.pgComp);
        P.infoFoto[p.comprovante] = "Comprovante · " + esc(P.nomeFunc(p.funcionario_id) || "") + " · " + dinheiro(p.valor) + " · " + A.dataHora(p.pago_em);
        var jj = A.janela('<div class="fotos">' + P.htmlFoto(p.comprovante, "comprovante") + "</div>", { titulo: "🧾 Comprovante" });
        P.hidratarFotos(jj.el);
      };
    });
    $$("[data-pg-ed]", r).forEach(function (b) { b.onclick = function () { editar(P.porId(P.S.pag, b.dataset.pgEd), c); }; });
  }
  function editar(p, c, depois) {
    var d = new Date(p.pago_em);
    var j = A.janela('<label for="pe-func">Funcionário</label><select id="pe-func">' + P.S.func.map(function (f) { return '<option value="' + f.id + '">' + esc(f.nome) + "</option>"; }).join("") + "</select>" +
      '<div class="duas"><div><label for="pe-valor">Valor (R$)</label><input id="pe-valor" inputmode="decimal" value="' + Number(p.valor).toFixed(2).replace(".", ",") + '"></div>' +
      '<div><label for="pe-tipo">Tipo</label><select id="pe-tipo">' + Object.keys(TIPOS).map(function (k) { return '<option value="' + k + '">' + TIPOS[k] + "</option>"; }).join("") + "</select></div></div>" +
      '<div class="duas"><div><label for="pe-data">Data</label><input type="date" id="pe-data" value="' + A.isoLocal(d) + '"></div><div><label for="pe-hora">Horário</label><input type="time" id="pe-hora" value="' + dois(d.getHours()) + ":" + dois(d.getMinutes()) + '"></div></div>' +
      '<label for="pe-forma">Forma</label><select id="pe-forma"><option value="pix">Pix</option><option value="especie">💵 Dinheiro (espécie)</option></select>' +
      '<label for="pe-desc">Observação</label><input id="pe-desc" maxlength="300" value="' + esc(p.descricao || "") + '">' +
      (window.AGE_FAT && !P.S.semReceitas ? '<label for="pe-obra">Obra / cliente (entra no resultado da obra)</label><input id="pe-obra" list="pe-dl-obras" maxlength="200" value="' + esc(window.AGE_FAT.rotuloDe(P, p)) + '">' + window.AGE_FAT.datalist(P, "pe-dl-obras") : "") +
      '<div class="acoes"><button class="prim" id="pe-salvar">Salvar</button><button class="perigo" id="pe-apagar">Apagar</button></div>', { titulo: "Pagamento" });
    var el = j.el;
    $("#pe-func", el).value = p.funcionario_id || ""; $("#pe-tipo", el).value = p.tipo || "outro"; $("#pe-forma", el).value = p.forma === "especie" ? "especie" : "pix";
    $("#pe-salvar", el).onclick = function () {
      var v = A.lerNumero($("#pe-valor", el).value);
      if (!(v > 0)) { A.avisar("Valor inválido.", "erro"); return; }
      var up = { funcionario_id: $("#pe-func", el).value || null, valor: v, tipo: $("#pe-tipo", el).value, forma: $("#pe-forma", el).value, descricao: $("#pe-desc", el).value.trim() || null,
        pago_em: new Date($("#pe-data", el).value + "T" + ($("#pe-hora", el).value || "12:00") + ":00").toISOString() };
      if ($("#pe-obra", el) && ($("#pe-obra", el).value.trim() || p.obra_id || p.destino)) Object.assign(up, window.AGE_FAT.resolver(P, $("#pe-obra", el).value));
      P.q(P.sb.from("pagamentos").update(up).eq("id", p.id).select().single())
        .then(function (n) { P.trocar(P.S.pag, n); j.fechar(); if (depois) depois(); else ver(c, P); }).catch(P.falhou);
    };
    $("#pe-apagar", el).onclick = function () {
      if (!A.confirmar("Apagar este pagamento?")) return;
      P.q(P.sb.from("pagamentos").delete().eq("id", p.id)).then(function () { P.tirar(P.S.pag, p.id); j.fechar(); if (depois) depois(); else ver(c, P); }).catch(P.falhou);
    };
  }
  function textoRelatorio(ps) {
    var t = "*" + ((A.CFG.EMPRESA || {}).nome || "AGE") + " — Pagamentos da equipe*\n";
    var pr = periodo();
    if (filtro.periodo !== "tudo") t += A.data(pr.de) + " a " + A.data(new Date(pr.ate.getTime() - 864e5)) + "\n";
    t += "\n*Total: " + dinheiro(soma(ps)) + "*\n" + totaisPorFunc(ps).map(function (x) { return "• " + (P.nomeFunc(x.func) || "—") + ": " + dinheiro(x.total) + diariasTxt(x.func, ps, false); }).join("\n") + "\n";
    porGrupo(ps, filtro.agrupar).forEach(function (s) {
      t += "\n📅 " + s.rotulo + " — " + dinheiro(soma(s.pags)) + "\n";
      s.pags.forEach(function (p) { var d = new Date(p.pago_em); t += A.data(d).slice(0, 5) + " " + A.hora(d) + " · " + (P.nomeFunc(p.funcionario_id) || "—") + " · " + (ehPix(p) ? "Pix" : "Dinheiro") + " · " + (TIPOS[p.tipo] || "") + " · " + dinheiro(p.valor) + "\n"; });
    });
    return t;
  }
  function baixarCsv(ps) {
    var cel = function (x) { x = String(x === null || x === undefined ? "" : x); return /[;"\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
    var linhas = [["Semana", "Data", "Horário", "Funcionário", "Forma", "Tipo", "Valor", "Observação", "Nome no comprovante", "ID da transação"]];
    ps.forEach(function (p) {
      var d = new Date(p.pago_em);
      linhas.push([rotuloSemana(A.isoLocal(inicioSemana(d))), A.data(d), A.hora(d), P.nomeFunc(p.funcionario_id) || "", ehPix(p) ? "Pix" : "Dinheiro", TIPOS[p.tipo] || p.tipo || "",
        String(Number(p.valor).toFixed(2)).replace(".", ","), p.descricao || "", p.favorecido || "", p.id_transacao || ""]);
    });
    var csv = "﻿" + linhas.map(function (l) { return l.map(cel).join(";"); }).join("\r\n");
    P.baixar(new Blob([csv], { type: "text/csv;charset=utf-8" }), "pagamentos-" + A.isoLocal(new Date()) + ".csv");
  }

  // ---------------- 👷 extrato de um funcionário (aba Equipe) ----------------
  // comprovantes em ordem de data e o fechamento da semana, da quinzena e do mês (adiantamentos e vales entram no total;
  // reembolso de material/combustível fica à parte, porque não é pagamento do serviço)
  var modoExtrato = "mes";
  function faixa(modo, ref) {
    var d = new Date(ref); d.setHours(0, 0, 0, 0);
    if (modo === "semana") { var s = inicioSemana(d); return { de: s, ate: new Date(s.getFullYear(), s.getMonth(), s.getDate() + 7) }; }
    if (modo === "quinzena") return d.getDate() <= 15 ? { de: new Date(d.getFullYear(), d.getMonth(), 1), ate: new Date(d.getFullYear(), d.getMonth(), 16) }
      : { de: new Date(d.getFullYear(), d.getMonth(), 16), ate: new Date(d.getFullYear(), d.getMonth() + 1, 1) };
    return { de: new Date(d.getFullYear(), d.getMonth(), 1), ate: new Date(d.getFullYear(), d.getMonth() + 1, 1) };
  }
  function rotuloFaixa(modo, fx) {
    var fim = new Date(fx.ate.getTime() - 864e5);
    if (modo === "mes") { var m = fx.de.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }); return m.charAt(0).toUpperCase() + m.slice(1); }
    return (modo === "semana" ? "Semana " : (fx.de.getDate() === 1 ? "1ª" : "2ª") + " quinzena · ") + A.data(fx.de).slice(0, 5) + " a " + A.data(fim);
  }
  function resumoPags(ps) {
    var r = { total: 0, adiant: 0, nAdiant: 0, servico: 0, reemb: 0, nReemb: 0 };
    ps.forEach(function (p) {
      var v = Number(p.valor) || 0;
      if (p.tipo === "reembolso") { r.reemb += v; r.nReemb++; return; }
      r.total += v;
      if (p.tipo === "adiantamento" || p.tipo === "vale") { r.adiant += v; r.nAdiant++; } else r.servico += v;
    });
    return r;
  }
  function extrato(f, ctx) {
    P = ctx;
    if (P.S.semPag) { A.avisar("Rode de novo o supabase.sql no Supabase para usar os pagamentos.", "erro"); return; }
    var ref = new Date();
    var j = A.janela(
      '<div class="acoes" style="margin-top:0"><button class="prim" id="ex-pix">📎 Comprovante de pagamento</button><button id="ex-adi">📎 Comprovante de adiantamento</button>' +
      '<button id="ex-din">💵 Pago em dinheiro</button></div>' +
      '<input type="file" id="ex-arq" accept="image/*,application/pdf,.pdf" multiple class="oculto">' +
      '<p class="peq mudo" style="margin:4px 0 8px">Escolha a foto/PDF do comprovante, ou copie o print e aperte <b>Ctrl+V</b> aqui. O app lê o valor e a data e guarda o comprovante junto.</p>' +
      '<div class="filtros" id="ex-modos">' + [["semana", "Semana"], ["quinzena", "Quinzena"], ["mes", "Mês"]].map(function (m) { return '<button class="peq" data-exm="' + m[0] + '">' + m[1] + "</button>"; }).join("") + "</div>" +
      '<div class="linha" style="justify-content:space-between;margin:6px 0"><button class="peq" id="ex-ant" aria-label="Período anterior">◀</button><b id="ex-rot"></b><button class="peq" id="ex-prox" aria-label="Próximo período">▶</button></div>' +
      '<div id="ex-res"></div>', { titulo: "💰 Pagamentos · " + f.nome, larga: true,
        aoFechar: function () { document.removeEventListener("paste", colar); if (location.hash.slice(1) === "equipe") P.rota(); } });
    var el = j.el, tipoNovo = "diaria";
    function dele() { return P.S.pag.filter(function (p) { return p.funcionario_id === f.id; }); }
    function abrir(rc) { rc.funcionario_id = f.id; rc.depois = desenhar; receber(rc, P); }
    function desenhar() {
      if (!document.body.contains(el)) return;
      $$("[data-exm]", el).forEach(function (b) { b.classList.toggle("prim", b.dataset.exm === modoExtrato); });
      var fx = faixa(modoExtrato, ref), todos = dele();
      var ps = todos.filter(function (p) { var d = new Date(p.pago_em); return d >= fx.de && d < fx.ate; }).sort(function (a, b) { return String(a.pago_em).localeCompare(String(b.pago_em)); });
      var r = resumoPags(ps);
      $("#ex-rot", el).textContent = rotuloFaixa(modoExtrato, fx);
      // meses com pagamento (o mais novo primeiro), para comparar
      var meses = {};
      todos.forEach(function (p) { var k = String(A.isoLocal(new Date(p.pago_em))).slice(0, 7); (meses[k] = meses[k] || []).push(p); });
      var ks = Object.keys(meses).sort().reverse().slice(0, 12);
      $("#ex-res", el).innerHTML =
        '<div class="grade"><div class="ladrilho"><div class="r">Total do fechamento</div><div class="v" style="font-size:1.4em">' + dinheiro(r.total) + '</div><div class="d">' + ps.filter(function (p) { return p.tipo !== "reembolso"; }).length + " pagamento(s)</div></div>" +
        '<div class="ladrilho"><div class="r">Diárias / salário</div><div class="v" style="font-size:1.2em">' + dinheiro(r.servico) + "</div></div>" +
        '<div class="ladrilho"><div class="r">Adiantamentos e vales</div><div class="v" style="font-size:1.2em">' + dinheiro(r.adiant) + '</div><div class="d">' + r.nAdiant + " no período (já somados no total)</div></div>" +
        (r.reemb ? '<div class="ladrilho"><div class="r">Reembolsos (à parte)</div><div class="v" style="font-size:1.2em">' + dinheiro(r.reemb) + '</div><div class="d">material / combustível</div></div>' : "") + "</div>" +
        (ps.length ? '<div class="tabela-caixa" style="margin-top:10px"><table><thead><tr><th>Data</th><th>Hora</th><th>Tipo</th><th>Forma</th><th class="num">Valor</th><th></th></tr></thead><tbody>' +
          ps.map(function (p) {
            var d = new Date(p.pago_em);
            return "<tr><td>" + esc(A.data(d)) + "</td><td>" + esc(A.hora(d)) + "</td><td>" + esc(TIPOS[p.tipo] || p.tipo || "") + (p.descricao ? '<div class="mudo peq">' + esc(p.descricao) + "</div>" : "") +
              "</td><td>" + (ehPix(p) ? "Pix" : "💵 Dinheiro") + '</td><td class="num"><b>' + dinheiro(p.valor) + "</b></td><td>" +
              (p.comprovante ? '<button class="peq" data-exc="' + p.id + '">🧾 Ver</button> ' : '<span class="peq mudo">sem comprovante</span> ') + '<button class="peq" data-exe="' + p.id + '">Editar</button></td></tr>';
          }).join("") + '</tbody><tfoot><tr><td colspan="4"><b>Total</b></td><td class="num"><b>' + dinheiro(r.total) + "</b></td><td></td></tr></tfoot></table></div>"
          : '<div class="cartao vazio peq" style="margin-top:10px">Nenhum pagamento neste período.</div>') +
        '<div class="acoes"><button class="peq" id="ex-comp">📤 Enviar o fechamento</button></div>' +
        (ks.length ? '<h3 style="margin:14px 0 6px">📅 Fechamento por mês</h3><div class="tabela-caixa"><table><thead><tr><th>Mês</th><th class="num">Pagamentos</th><th class="num">Adiantamentos</th><th class="num">Total</th></tr></thead><tbody>' +
          ks.map(function (k) {
            var rm = resumoPags(meses[k]), nm = new Date(k + "-15T12:00:00").toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
            return '<tr class="clic" data-exmes="' + k + '" style="cursor:pointer"><td>' + esc(nm.charAt(0).toUpperCase() + nm.slice(1)) + '</td><td class="num">' + meses[k].length + '</td><td class="num">' + dinheiro(rm.adiant) + '</td><td class="num"><b>' + dinheiro(rm.total) + "</b></td></tr>";
          }).join("") + "</tbody></table></div>" : "");
      $$("[data-exc]", el).forEach(function (b) {
        b.onclick = function () {
          var p = P.porId(P.S.pag, b.dataset.exc);
          P.infoFoto[p.comprovante] = "Comprovante · " + esc(f.nome) + " · " + dinheiro(p.valor) + " · " + A.dataHora(p.pago_em);
          var jj = A.janela('<div class="fotos">' + P.htmlFoto(p.comprovante, "comprovante") + "</div>", { titulo: "🧾 Comprovante" });
          P.hidratarFotos(jj.el);
        };
      });
      $$("[data-exe]", el).forEach(function (b) { b.onclick = function () { editar(P.porId(P.S.pag, b.dataset.exe), null, desenhar); }; });
      $$("[data-exmes]", el).forEach(function (t) { t.onclick = function () { modoExtrato = "mes"; ref = new Date(t.dataset.exmes + "-15T12:00:00"); desenhar(); }; });
      $("#ex-comp", el).onclick = function () {
        var t = "*" + ((A.CFG.EMPRESA || {}).nome || "AGE") + " — Pagamentos de " + f.nome + "*\n" + rotuloFaixa(modoExtrato, fx) + "\n\n" +
          ps.map(function (p) { var d = new Date(p.pago_em); return A.data(d).slice(0, 5) + " · " + (TIPOS[p.tipo] || "") + " · " + (ehPix(p) ? "Pix" : "Dinheiro") + " · " + dinheiro(p.valor); }).join("\n") +
          "\n\nDiárias / salário: " + dinheiro(r.servico) + "\nAdiantamentos e vales: " + dinheiro(r.adiant) + "\n*Total: " + dinheiro(r.total) + "*" + (r.reemb ? "\nReembolsos (à parte): " + dinheiro(r.reemb) : "");
        A.compartilhar({ titulo: "Pagamentos de " + f.nome, texto: t });
      };
    }
    $$("[data-exm]", el).forEach(function (b) { b.onclick = function () { modoExtrato = b.dataset.exm; desenhar(); }; });
    $("#ex-ant", el).onclick = function () { var fx = faixa(modoExtrato, ref); ref = new Date(fx.de.getTime() - 864e5); desenhar(); };
    $("#ex-prox", el).onclick = function () { var fx = faixa(modoExtrato, ref); ref = new Date(fx.ate.getTime() + 3600e3); desenhar(); };
    $("#ex-pix", el).onclick = function () { tipoNovo = "diaria"; $("#ex-arq", el).value = ""; $("#ex-arq", el).click(); };
    $("#ex-adi", el).onclick = function () { tipoNovo = "adiantamento"; $("#ex-arq", el).value = ""; $("#ex-arq", el).click(); };
    $("#ex-din", el).onclick = function () { abrir({ especie: true, tipo: "diaria" }); };
    $("#ex-arq", el).onchange = function () { if (this.files.length) abrir({ arquivos: Array.prototype.slice.call(this.files), tipo: tipoNovo }); };
    // Ctrl+V com o print do comprovante (ou o texto dele)
    function colar(ev) {
      if (!document.body.contains(el)) { document.removeEventListener("paste", colar); return; }
      if ($$(".fundo-modal").pop() !== el.closest(".fundo-modal")) return;   // outra janela por cima
      var dt = ev.clipboardData; if (!dt) return;
      var fs = Array.prototype.slice.call(dt.files || []).filter(function (x) { return /^image\/|pdf/.test(x.type); });
      var tx = dt.getData("text") || "";
      if (fs.length) { ev.preventDefault(); abrir({ arquivos: fs, tipo: "diaria" }); }
      else if (/\d,\d{2}/.test(tx) && /pix|comprovante|transfer|valor/i.test(tx)) { ev.preventDefault(); abrir({ texto: tx, tipo: "diaria" }); }
    }
    document.addEventListener("paste", colar);
    desenhar();
  }


  // ---------------- 🏦 extrato do banco (PDF): os Pix enviados viram pagamentos da equipe, as entradas dão baixa nas notas ----------------
  function escolherExtrato(ctx) {
    P = ctx;
    var inp = document.createElement("input"); inp.type = "file"; inp.accept = "application/pdf,.pdf"; inp.style.display = "none";
    document.body.appendChild(inp);
    inp.onchange = function () { var f = inp.files[0]; inp.remove(); if (f) importarExtrato(P, f); };
    inp.click();
  }
  function nomeLimpo(n) { return String(n || "").replace(/^[\d.\/\-\s]+(?=[A-Za-zÀ-ú])/, "").replace(/\s+\d{8,}\s*$/, "").replace(/\s+/g, " ").trim(); }
  function dataBr2(iso) { var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? m[3] + "/" + m[2] + "/" + m[1] : String(iso || ""); }
  function diasEntre(a, b) { return Math.abs((new Date(a + "T12:00:00") - new Date(b + "T12:00:00")) / 864e5); }
  // funcionário de quem recebeu o Pix: 1º pela chave Pix/CPF cadastrados, 2º pelo nome COMPLETO (nome igual, ou o cadastro é o começo do nome do extrato).
  // Sobrenome em comum NÃO basta (família com o mesmo sobrenome não vira o mesmo funcionário).
  function letras(n) { return semAcento(n).replace(/\b(da|de|do|dos|das|e)\b/g, " ").replace(/[^a-z]/g, ""); }
  function acharNoExtrato(g) {
    var fs = P.S.func, f, i;
    for (i = 0; i < g.docs.length; i++) {
      var d = soDig(g.docs[i]);
      f = fs.filter(function (x) { return x.pix && (mesmaChave(x.pix, d) || cpfConfere(d, x.pix)); })[0];
      if (f) return { f: f, por: "CPF/chave Pix" };
    }
    var nome = letras(g.nome);
    f = fs.filter(function (x) { var l = letras(x.nome); return l && (l === nome || (l.length >= 10 && nome.indexOf(l) === 0) || (g.cortado && nome.length >= 9 && l.indexOf(nome) === 0)); })[0];
    return f ? { f: f, por: "nome" } : null;
  }
  // notas de material em aberto (Compras → "a pagar") que o extrato pagou: o valor do débito é a soma exata de 1 ou mais notas da mesma loja
  var SEM_TOKEN = /^(ltda|eireli|comercio|comercial|materiais|material|construcao|loja|casa|pedido|nota)$/;
  function tokens(n) { return semAcento(n).split(/[^a-z]+/).filter(function (w) { return w.length >= 4 && !SEM_TOKEN.test(w); }); }
  function mesmaLoja(debito, compra) {
    var dc = soDig(debito.doc), cc = soDig(compra.cnpj);
    if (dc && cc && dc === cc) return true;
    var a = tokens(nomeLimpo(debito.nome)), b = tokens(compra.fornecedor || "");
    if (!a.length || !b.length) return false;
    var comum = a.filter(function (w) { return b.indexOf(w) >= 0; }).length;
    return comum >= 1 && comum / Math.min(a.length, b.length) >= 0.5;
  }
  function somaExata(cands, alvo, max) {
    var achou = null, n = Math.min(cands.length, 14);
    (function ir(i, acc, soma) {
      if (achou || acc.length > max) return;
      if (Math.abs(soma - alvo) < 0.005 && acc.length) { achou = acc.slice(); return; }
      if (i >= n || soma > alvo + 0.005) return;
      acc.push(cands[i]); ir(i + 1, acc, soma + Number(cands[i].valor)); acc.pop();
      ir(i + 1, acc, soma);
    })(0, [], 0);
    return achou;
  }
  function quitacoes(ex, jaUsados) {
    if (!window.AGE_COMPRAS || !window.AGE_COMPRAS.naoQuitadas) return [];
    var abertas = window.AGE_COMPRAS.naoQuitadas(P.S), usadas = {}, out = [];
    ex.saidas.slice().sort(function (a, b) { return a.data < b.data ? -1 : 1; }).forEach(function (s) {
      if (jaUsados.indexOf(s) >= 0) return;
      var cands = abertas.filter(function (c) { return !usadas[c.id] && mesmaLoja(s, c) && String(c.comprado_em) <= s.data; });
      var achou = cands.length ? somaExata(cands, s.valor, 6) : null;
      if (achou) { achou.forEach(function (c) { usadas[c.id] = 1; }); out.push({ s: s, compras: achou }); }
    });
    return out;
  }
  function importarExtrato(ctx, f) {
    P = ctx;
    if (!window.AGE_FAT || !window.AGE_FAT.lerExtrato) { A.avisar("Leitor de extrato indisponível. Atualize o app.", "erro"); return; }
    var j = A.janela('<div id="ex-st" class="peq">📖 Lendo o extrato...</div><div id="ex-res"></div>', { titulo: "🏦 Extrato do banco", larga: true, fixa: true, semRascunho: true });
    var el = j.el;
    window.AGE_FAT.lerExtrato(P, f).then(function (ex) {
      if (!ex) { $("#ex-st", el).innerHTML = '<div class="aviso erro">Não consegui ler as colunas deste extrato. Use o PDF do extrato do app do banco (Itaú, Nubank, Inter...).</div>'; return; }
      // quem recebeu os Pix: agrupa pelo nome (sem número de CNPJ grudado)
      var grupos = {}, ordem = [];
      ex.saidas.filter(function (s) { return /pix/i.test(s.desc) && s.valor > 0 && s.data && !(s.cortado && /^\d{2}\.\d{3}\.\d{3}\b/.test(s.nome)); }).forEach(function (s) {
        var nome = nomeLimpo(s.nome), k = semAcento(nome).replace(/[^a-z ]/g, "").trim();
        if (!k) return;
        if (!grupos[k]) { grupos[k] = { k: k, nome: nome, docs: [], itens: [], cortado: !!s.cortado }; ordem.push(k); }
        if (s.doc && grupos[k].docs.indexOf(s.doc) < 0) grupos[k].docs.push(s.doc);
        grupos[k].itens.push(s);
      });
      // Pix antigo com o CNPJ cortado no lugar do nome ("52.799.167 E"): entra no grupo de quem tem esse CNPJ
      ex.saidas.filter(function (s) { return /pix/i.test(s.desc) && s.valor > 0 && s.data && s.cortado && /^\d{2}\.\d{3}\.\d{3}\b/.test(s.nome); }).forEach(function (s) {
        var raiz = soDig(s.nome.match(/^\d{2}\.\d{3}\.\d{3}/)[0]);
        var alvo = ordem.map(function (k) { return grupos[k]; }).filter(function (g) { return g.docs.some(function (d) { return soDig(d).indexOf(raiz) === 0; }); })[0];
        if (alvo) { alvo.itens.push(s); return; }
        var k2 = "cnpj " + raiz;
        if (!grupos[k2]) { grupos[k2] = { k: k2, nome: "CNPJ " + s.nome.replace(/\s+\S*$/, "") + " (nome cortado no extrato)", docs: [], itens: [], cortado: true }; ordem.push(k2); }
        grupos[k2].itens.push(s);
      });
      var G = ordem.map(function (k) { return grupos[k]; });
      var proprios = [soDig((A.CFG.EMPRESA || {}).documento), ex.titular].filter(Boolean);
      G = G.filter(function (g) { return !g.docs.some(function (d) { return proprios.indexOf(soDig(d)) >= 0; }); });   // Pix para a própria empresa não é pagamento
      G.forEach(function (g) {
        g.total = g.itens.reduce(function (s, x) { return s + x.valor; }, 0);
        // repasse a sócio (ou a conta ligada a ele, ex.: esposa) NÃO é pagamento de funcionário: vai para 👔 Sócios
        if (window.AGE_SOC && window.AGE_SOC.usar) window.AGE_SOC.usar(P);
        g.socio = window.AGE_SOC ? window.AGE_SOC.achar(g.nome, g.docs, g.cortado) : null;
        var ach = g.socio ? null : acharNoExtrato(g);
        g.f = ach ? ach.f : null; g.por = g.socio ? "sócio" : ach ? ach.por : "";
        g.itens.sort(function (a, b) { return a.data < b.data ? -1 : a.data > b.data ? 1 : 0; });
        var ja = g.f ? (P.S.pag || []).filter(function (x) { return x.funcionario_id === g.f.id; }) : g.socio ? (P.S.socRep || []).filter(function (x) { return x.socio_id === g.socio.id; }) : [];
        g.itens.forEach(function (s, i) {
          s.ja = ja.some(function (x) { return Math.abs(Number(x.valor) - s.valor) < 0.01 && diasEntre(A.isoLocal(new Date(x.pago_em)), s.data) <= 4; });
          var rep = g.itens.slice(0, i).filter(function (y) { return y.data === s.data && Math.abs(y.valor - s.valor) < 0.01; }).length;
          s.chave = "extrato|" + s.data + "|" + s.valor.toFixed(2) + "|" + soDig(g.docs[0] || g.k) + "|" + rep;
        });
        g.usar = !!g.f || !!g.socio;
        g.novos = g.itens.filter(function (s) { return !s.ja; }).length;
      });
      G.sort(function (a, b) { return (b.f ? 1 : 0) - (a.f ? 1 : 0) || b.itens.length - a.itens.length || b.total - a.total; });
      var entradas = ex.creditos.length;
      var Q = quitacoes(ex, []);
      var per = ex.saidas.concat(ex.creditos).map(function (x) { return x.data; }).filter(Boolean).sort();
      $("#ex-st", el).innerHTML = "🏦 <b>" + esc(f.name || "extrato") + "</b>" + (per.length ? " · " + dataBr2(per[0]) + " a " + dataBr2(per[per.length - 1]) : "") + " · <b>" + ex.saidas.length + "</b> saída(s) (" + G.reduce(function (s, g) { return s + g.itens.length; }, 0) + " Pix enviados para " + G.length + " pessoas/empresas) · <b>" + entradas + "</b> entrada(s)";
      var tipos = Object.keys(TIPOS).map(function (k) { return '<option value="' + k + '">' + esc(TIPOS[k]) + "</option>"; }).join("");
      $("#ex-res", el).innerHTML =
        '<div class="aviso">Marque <b>só quem é da equipe</b>. O que for loja, posto, padaria ou fornecedor deixe desmarcado. Pagamentos que já estão lançados (mesmo valor, até 4 dias de diferença) ficam de fora.</div>' +
        '<div class="duas"><div><label for="ex-tipo">Tipo dos pagamentos</label><select id="ex-tipo">' + tipos + '</select></div>' +
        '<div><label for="ex-area">Área dos funcionários novos</label><select id="ex-area"><option value="ambos">Elétrica e pintura</option><option value="eletrica">Elétrica</option><option value="pintura">Pintura</option></select></div></div>' +
        '<div id="ex-lista">' + G.map(function (g, i) {
          var opcoes = (window.AGE_SOC ? window.AGE_SOC.lista() : []).map(function (so) { return '<option value="socio:' + so.id + '">👔 Repasse ao sócio ' + esc(so.nome) + "</option>"; }).join("") +
            '<option value="">➕ Criar funcionário “' + esc(g.nome) + '”</option>' + P.S.func.map(function (x) { return '<option value="' + x.id + '">' + esc(x.nome) + "</option>"; }).join("");
          return '<div class="cartao" data-g="' + i + '"><label class="marca-linha" style="font-weight:600"><input type="checkbox" class="ex-uso"' + (g.usar ? " checked" : "") + '> ' + esc(g.nome) + "</label>" +
            '<div class="peq mudo">' + g.itens.length + " Pix · " + dinheiro(g.total) + (g.novos !== g.itens.length ? " · " + (g.itens.length - g.novos) + " já lançado(s)" : "") + (g.docs.length ? " · " + esc(g.docs.join(" / ")) : "") + (g.f ? " · reconhecido por " + esc(g.por) : "") + "</div>" +
            '<div class="peq" style="margin:4px 0">' + g.itens.map(function (s) { return '<span style="' + (s.ja ? "text-decoration:line-through;opacity:.6" : "") + '">' + s.data.slice(8) + "/" + s.data.slice(5, 7) + " " + dinheiro(s.valor) + "</span>"; }).join(" · ") + "</div>" +
            '<label class="peq">Funcionário</label><select class="ex-func">' + opcoes + "</select></div>";
        }).join("") + "</div>" +
        (Q.length ? '<h3 style="margin:14px 0 4px">🧾 Notas de material que este extrato pagou</h3><div class="peq mudo">O valor pago é a soma exata de notas que estavam <b>a pagar</b> na mesma loja. Marcadas, elas passam a <b>pagas</b>, na data do extrato.</div>' +
          Q.map(function (q, i) { return '<div class="cartao" data-q="' + i + '"><label class="marca-linha" style="font-weight:600"><input type="checkbox" class="ex-q" checked> ' + dataBr2(q.s.data) + " · " + esc(nomeLimpo(q.s.nome)) + " · " + dinheiro(q.s.valor) + "</label>" +
            '<div class="peq">= ' + q.compras.map(function (c) { return "nota " + dataBr2(String(c.comprado_em).slice(0, 10)) + " " + dinheiro(c.valor); }).join(" + ") + "</div></div>"; }).join("") : "") +
        '<div class="acoes"><button class="prim" id="ex-ok">✔ Lançar o que está marcado</button>' +
        (entradas ? '<button id="ex-notas">💼 Dar baixa nas notas pelas ' + entradas + " entrada(s)</button>" : "") + '<button id="ex-fim">Fechar</button></div><div id="ex-msg" class="peq"></div>';
      $$(".ex-func", el).forEach(function (s, i) { s.value = G[i].socio ? "socio:" + G[i].socio.id : G[i].f ? G[i].f.id : ""; });
      $("#ex-fim", el).onclick = function () { j.fechar(); };
      if ($("#ex-notas", el)) $("#ex-notas", el).onclick = function () { j.fechar(); window.AGE_FAT.baixaPelasEntradas(P, f, function () { if (P.rota) P.rota(); }); };
      $("#ex-ok", el).onclick = function () {
        var b = this, sel = [];
        $$("[data-g]", el).forEach(function (d) {
          var g = G[Number(d.dataset.g)];
          if ($(".ex-uso", d).checked) sel.push({ g: g, fid: $(".ex-func", d).value });
        });
        var qs = []; $$("[data-q]", el).forEach(function (d) { if ($(".ex-q", d).checked) qs.push(Q[Number(d.dataset.q)]); });
        if (!sel.length && !qs.length) { A.avisar("Marque quem é da equipe ou as notas pagas.", "erro"); return; }
        var tipo = $("#ex-tipo", el).value, area = $("#ex-area", el).value, total = 0, n = 0, quitadas = 0, nSoc = 0, totalSoc = 0;
        A.ocupado(b, true, "Lançando...");
        qs.reduce(function (pr, q) {
          return pr.then(function () {
            return q.compras.reduce(function (p2, c) { return p2.then(function () { return window.AGE_COMPRAS.quitar(c.id, P, q.s.data + "T12:00:00").then(function () { quitadas++; }); }); }, Promise.resolve());
          });
        }, Promise.resolve()).then(function () { return sel.reduce(function (pr, x) {
          return pr.then(function () {
            if (/^socio:/.test(x.fid)) {
              var sid = x.fid.slice(6), rowsS = x.g.itens.filter(function (s) { return !s.ja; }).map(function (s) {
                return { socio_id: sid, pago_em: new Date(s.data + "T12:00:00").toISOString(), valor: s.valor, tipo: "repasse", favorecido: x.g.nome, id_transacao: s.chave, descricao: "Importado do extrato do banco" };
              });
              if (!rowsS.length) return;
              return P.q(P.sb.from("socio_repasses").insert(rowsS).select()).then(function (novos) { (novos || []).forEach(function (r) { P.S.socRep.unshift(r); nSoc++; totalSoc += Number(r.valor); }); });
            }
            var quando = x.fid ? Promise.resolve(P.S.func.filter(function (y) { return y.id === x.fid; })[0]) :
              P.q(P.sb.from("funcionarios").insert({ nome: x.g.nome.toLowerCase().replace(/(^|\s)\S/g, function (c) { return c.toUpperCase(); }), area: area, pix: x.g.docs[0] || null }).select().single()).then(function (nf) { P.S.func.push(nf); return nf; });
            return quando.then(function (fn) {
              var rows = x.g.itens.filter(function (s) { return !s.ja; }).map(function (s) {
                return { funcionario_id: fn.id, valor: s.valor, pago_em: new Date(s.data + "T12:00:00").toISOString(), tipo: tipo, forma: "pix", favorecido: x.g.nome, id_transacao: s.chave, descricao: "Importado do extrato do banco" };
              });
              if (!rows.length) return;
              return P.q(P.sb.from("pagamentos").insert(rows).select()).then(function (novos) {
                (novos || []).forEach(function (r) { P.S.pag.unshift(r); total += Number(r.valor); n++; });
              });
            });
          });
        }, Promise.resolve()); }).then(function () {
          A.avisar("✅ " + [n ? n + " pagamento(s) da equipe: " + dinheiro(total) : "", nSoc ? nSoc + " repasse(s) a sócio: " + dinheiro(totalSoc) : "", quitadas ? quitadas + " nota(s) de material pagas" : ""].filter(Boolean).join(" · "), "ok");
          j.fechar(); if (P.rota) P.rota();
        }).catch(function (e) { A.ocupado(b, false); $("#ex-msg", el).innerHTML = '<div class="aviso erro">' + esc(A.msgErro(e)) + (n ? " (já foram lançados " + n + ")" : "") + "</div>"; });
      };
    }).catch(function (e) { $("#ex-st", el).innerHTML = '<div class="aviso erro">' + esc(A.msgErro(e)) + "</div>"; });
  }

  window.AGE_PAG = { ver: ver, receber: receber, lerPix: lerPix, lerArquivo: textoDoArquivo, tipoReal: tipoReal, extrato: extrato, importarExtrato: importarExtrato, escolherExtrato: escolherExtrato,
    carregarPdfjs: function () { return carregarScript(PDFJS + "pdf.min.js", function () { return !!window.pdfjsLib; }).then(function () { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + "pdf.worker.min.js"; }); } };
})();
