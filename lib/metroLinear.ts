// Adesivo por METRO LINEAR (impressão própria da Érius).
// O preço é por comprimento corrido consumido da bobina. A largura útil da bobina limita o que cabe "de lado".
// Ex.: peça 0,27 x 0,70 → o lado de 0,27 vai na largura (cabe), gasta 0,70 m de comprimento → 0,70 × R$ 38 = R$ 26,60.

export const PRECO_METRO_LINEAR = 38;  // R$ por metro linear (cada orçamento pode alterar)
export const LARGURA_UTIL = 0.6;       // m — área útil de impressão da bobina (60 cm)

export type ResultadoML = {
  ok: boolean;
  erro?: string;
  metros: number;      // metros lineares consumidos
  total: number;       // metros × preço
  porLinha: number;    // quantas peças cabem lado a lado na largura útil
  linhas: number;      // quantas linhas de peças ao longo da bobina
  orientacao: string;  // texto explicando como a peça foi posicionada
};

const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

/** Lê "0,27x0,70", "0,80x100", "27x70cm". Cada número: acima de 3 = cm, até 3 = metros. Com "cm" ou "m" no fim vale para os dois. Devolve [lado1, lado2] em metros ou null. */
export function lerMedidaML(txt: string): [number, number] | null {
  const t = String(txt ?? "").toLowerCase().replace(/\s/g, "").replace(/,/g, ".");
  const m = t.match(/^(\d+(?:\.\d+)?)(cm|m)?[x×*](\d+(?:\.\d+)?)(cm|m)?$/);
  if (!m) return null;
  const un = m[4] || m[2] || "";
  const conv = (n: number, u: string) => (u === "cm" ? n / 100 : u === "m" ? n : n > 3 ? n / 100 : n);
  const a = conv(parseFloat(m[1]), m[2] || un);
  const b = conv(parseFloat(m[3]), un);
  return a > 0 && b > 0 ? [a, b] : null;
}

/** Calcula metros lineares para `qtd` peças de a×b, escolhendo a orientação que gasta menos bobina. */
export function calcularMetroLinear(a: number, b: number, qtd: number, preco = PRECO_METRO_LINEAR, larguraUtil = LARGURA_UTIL): ResultadoML {
  const falha = (erro: string): ResultadoML => ({ ok: false, erro, metros: 0, total: 0, porLinha: 0, linhas: 0, orientacao: "" });
  if (!(a > 0 && b > 0) || !(qtd > 0)) return falha("Informe a medida e a quantidade.");
  const eps = 1e-9;
  const opcoes: { metros: number; porLinha: number; linhas: number; across: number; along: number }[] = [];
  for (const [across, along] of [[a, b], [b, a]] as const) {
    if (across > larguraUtil + eps) continue; // não cabe na largura da bobina nesse sentido
    const porLinha = Math.max(1, Math.floor((larguraUtil + eps) / across));
    const linhas = Math.ceil(qtd / porLinha);
    opcoes.push({ metros: linhas * along, porLinha, linhas, across, along });
  }
  if (!opcoes.length) {
    // Não cabe nos 60 cm: precisa de emenda. Cobra pelo comprimento (lado maior) × quantidade × preço do metro.
    const along = Math.max(a, b);
    const across = Math.min(a, b);
    const metros = r3(along * qtd);
    return {
      ok: true, metros, total: r2(metros * preco), porLinha: 1, linhas: qtd,
      orientacao: `largura de ${String(r3(across)).replace(".", ",")} m passa dos ${Math.round(larguraUtil * 100)} cm da bobina: precisa de emenda (cobrado pelo comprimento)`,
    };
  }
  opcoes.sort((x, y) => x.metros - y.metros);
  const o = opcoes[0];
  const metros = r3(o.metros);
  return {
    ok: true,
    metros,
    total: r2(metros * preco),
    porLinha: o.porLinha,
    linhas: o.linhas,
    orientacao: `lado de ${String(r3(o.across)).replace(".", ",")} m na largura, ${String(r3(o.along)).replace(".", ",")} m ao longo da bobina`,
  };
}
