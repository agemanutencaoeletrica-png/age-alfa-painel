// ⛽ Leitor de comprovante de abastecimento (cupom do posto, NFC-e, comprovante da maquininha): texto -> { litros, preco, total, tipo, confere }.
// Usado no app do funcionário ("📷 Ler o comprovante do posto") depois do OCR/PDF de AGE_PAG.lerArquivo. Só dados; o arquivo não é guardado.
(function () {
  "use strict";
  function num(s) { s = String(s || "").replace(/\s/g, ""); if (!s) return 0; if (s.indexOf(",") >= 0) s = s.replace(/\./g, "").replace(",", "."); var n = Number(s); return isFinite(n) ? n : 0; }
  function r2(n) { return Math.round(n * 100) / 100; }
  var VAL = "(\\d{1,3}(?:\\.\\d{3})*,\\d{2,3}|\\d+,\\d{2,3})";
  function ler(texto) {
    var t = String(texto || "").replace(/\r/g, "").replace(/[ \t]+/g, " "), r = { litros: 0, preco: 0, total: 0, tipo: "", ehPosto: /posto|distribuidora|petr[oó]leo|combust[ií]vel|gasolina|etanol|alcool|álcool|diesel|gnv|bomba/i.test(t) };
    var tp = t.match(/gasolina\s*(aditivada|comum)?|etanol|[aá]lcool|diesel(?:\s*s-?\d+)?|gnv/i); if (tp) r.tipo = tp[0].replace(/\s+/g, " ").trim();
    // total: último "valor total / total a pagar / valor pago / total" com valor; senão "R$ xx,xx" que mais aparece
    var tot = [], re = new RegExp("(?:valor\\s*da\\s*transa[çc][ãa]o|valor\\s*do\\s*documento|valor\\s*total|total\\s*a\\s*pagar|vl\\.?\\s*total|valor\\s*pago|total\\s*r\\$|total)[^\\d\\n]{0,18}(?:R\\$\\s*)?" + VAL, "ig"), m;
    while ((m = re.exec(t))) { var v = num(m[1]); if (v > 0 && v < 5000) tot.push(v); }
    if (tot.length) { var cont = {}; tot.forEach(function (v) { cont[v] = (cont[v] || 0) + 1; }); r.total = Number(Object.keys(cont).sort(function (a, b) { return cont[b] - cont[a] || b - a; })[0]); }
    // litros: "17,230 L", "LITROS 17,23", "QTD 17,230"
    var ml = t.match(new RegExp(VAL + "\\s*(?:L|LT|LTS|LTR|LITROS?)\\b", "i")) || t.match(new RegExp("(?:litros?|quant(?:idade)?\\.?|qtd\\.?|qtde\\.?)[^\\d\\n]{0,14}" + VAL, "i"));
    if (ml) r.litros = num(ml[1]);
    // preço por litro: "PREÇO/L", "VL UNIT", "x 5,79"
    var mp = t.match(new RegExp("(?:pre[çc]o(?:\\s*\\/?\\s*l(?:itro)?)?|vl\\.?\\s*unit(?:[aá]rio)?|unit[aá]rio|r\\$\\s*\\/\\s*l)[^\\d\\n]{0,14}" + VAL, "i")) || t.match(new RegExp("\\bx\\s*" + VAL, "i"));
    if (mp) r.preco = num(mp[1]);
    // completa o que falta com as outras duas medidas
    if (!r.total && r.litros && r.preco) r.total = r2(r.litros * r.preco);
    if (!r.preco && r.total && r.litros) r.preco = Math.round(r.total / r.litros * 1000) / 1000;
    if (!r.litros && r.total && r.preco) r.litros = r2(r.total / r.preco);
    r.confere = !!(r.total && r.litros && r.preco && Math.abs(r.litros * r.preco - r.total) <= Math.max(0.2, r.total * 0.02));
    // litros ou preço fora do razoável: descarta para o dono digitar
    if (r.litros && (r.litros < 0.5 || r.litros > 300)) { r.litros = 0; r.confere = false; }
    if (r.preco && (r.preco < 0.5 || r.preco > 30)) { r.preco = 0; r.confere = false; }
    return r;
  }
  window.AGE_ABAST = { ler: ler };
})();
