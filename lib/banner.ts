import { lerMedida } from "./precos";

// Parâmetros do banner (ficam em Configurações > Banner; estes são só os valores iniciais)
export type BannerCfg = {
  rolo_preco: number;       // R$ do rolo de lona
  rolo_metros: number;      // comprimento do rolo (m)
  tira_larga: number;       // largura da tira larga (cm) — a que cabe na boca da impressora
  tira_larga_util: number;  // largura útil da tira larga (cm) — banner até aqui cabe na tira larga
  tira_estreita: number;    // largura da tira estreita (cm) — sobra do rolo
  kit_preco: number;        // R$ do kit de bastões + ponteiras
  kit_qtd: number;          // quantos bastões vêm no kit
  bastao_cm: number;        // tamanho de cada bastão do kit (cm)
  cordinha_metro: number;   // R$ por metro de cordinha
  caixa_preco: number;      // R$ do pacote de caixas de papelão (10x10x68)
  caixa_qtd: number;        // quantas caixas vêm no pacote
  tinta_m2: number;         // R$ de tinta por m² impresso
  mao_obra: number;         // R$ de mão de obra por banner
  fator: number;            // multiplicador do custo para medidas fora da tabela
};

export const BANNER_CFG_PADRAO: BannerCfg = {
  rolo_preco: 71.24, rolo_metros: 5,
  tira_larga: 60, tira_larga_util: 57, tira_estreita: 40,
  kit_preco: 78, kit_qtd: 20, bastao_cm: 100,
  cordinha_metro: 2.5, caixa_preco: 75, caixa_qtd: 20, tinta_m2: 1.86, mao_obra: 15, fator: 2.5,
};

export type BannerPreco = { tamanho: string; preco: number };
export type BannerDados = { cfg: BannerCfg; precos: BannerPreco[] };

// Preços fixos (largura 40) usados se a tabela ainda não existir no banco
export const BANNER_PRECOS_PADRAO: BannerPreco[] = [
  { tamanho: "40x40", preco: 45 },
  { tamanho: "40x50", preco: 48 },
  { tamanho: "40x60", preco: 60 },
  { tamanho: "40x80", preco: 65 },
  { tamanho: "40x100", preco: 90 },
];

export type BannerCusto = {
  largura: number;     // lado que atravessa a tira (cm)
  comprimento: number; // lado que corre ao longo da tira (cm)
  tira: "estreita" | "larga";
  lona: number; bastao: number; cordinha: number; caixa: number; tinta: number; mao_obra: number;
  total: number;       // custo de 1 banner
};

const r2 = (v: number) => Math.round(v * 100) / 100;

function custoOrientacao(cfg: BannerCfg, largura: number, comprimento: number): BannerCusto | null {
  let tira: "estreita" | "larga";
  if (largura <= cfg.tira_estreita) tira = "estreita";
  else if (largura <= cfg.tira_larga_util) tira = "larga";
  else return null; // não cabe na tira

  // custo do metro corrido do rolo, dividido entre as duas tiras na proporção da largura
  const metroRolo = cfg.rolo_preco / cfg.rolo_metros;
  const somaTiras = cfg.tira_larga + cfg.tira_estreita;
  const metroTira = metroRolo * ((tira === "larga" ? cfg.tira_larga : cfg.tira_estreita) / somaTiras);
  const lona = metroTira * (comprimento / 100);

  // bastão: largura + 2 cm (1 cm de cada lado p/ ponteira), 2 por banner (em cima e embaixo)
  const cmBastao = largura + 2;
  const reaisPorCm = cfg.kit_preco / cfg.kit_qtd / cfg.bastao_cm;
  const bastao = 2 * cmBastao * reaisPorCm;
  // cordinha: uma peça do tamanho do bastão
  const cordinha = (cmBastao / 100) * cfg.cordinha_metro;
  const tinta = ((largura * comprimento) / 10000) * cfg.tinta_m2;
  // caixa de papelão: 1 por banner (preço do pacote ÷ quantidade)
  const caixa = cfg.caixa_qtd > 0 ? cfg.caixa_preco / cfg.caixa_qtd : 0;
  const L = r2(lona), B = r2(bastao), C = r2(cordinha), X = r2(caixa), T = r2(tinta), M = r2(cfg.mao_obra);
  return { largura, comprimento, tira, lona: L, bastao: B, cordinha: C, caixa: X, tinta: T, mao_obra: M, total: r2(L + B + C + X + T + M) }; 
}

// Custo de 1 banner a×b cm. Testa os dois sentidos e fica com o mais barato. null = não cabe na tira.
export function custoBanner(cfg: BannerCfg, a: number, b: number): BannerCusto | null {
  const o = [custoOrientacao(cfg, a, b), custoOrientacao(cfg, b, a)].filter(Boolean) as BannerCusto[];
  if (!o.length) return null;
  return o.sort((x, y) => x.total - y.total)[0];
}

export type BannerPrecoCalc = {
  unitario: number;           // preço sugerido de 1 banner
  origem: "tabela" | "calculado";
  custo: BannerCusto;
};

// Preço sugerido de 1 banner: medida da tabela → preço fixo; fora da tabela → custo × fator.
export function precoBanner(dados: BannerDados, medida: string): BannerPrecoCalc | null {
  const m = lerMedida(medida);
  if (!m) return null;
  const custo = custoBanner(dados.cfg, m.a, m.b);
  if (!custo) return null;
  const chave = `${custo.largura}x${custo.comprimento}`;
  const fixo = dados.precos.find((p) => {
    const pm = lerMedida(p.tamanho);
    return pm && `${pm.a}x${pm.b}` === chave;
  });
  if (fixo) return { unitario: fixo.preco, origem: "tabela", custo };
  return { unitario: r2(custo.total * dados.cfg.fator), origem: "calculado", custo };
}
