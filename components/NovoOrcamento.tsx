"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { criarOrcamento, atualizarOrcamento } from "@/app/actions";
import { precoSugerido, lerMedida, type PrecoTabela } from "@/lib/precos";
import { SERVICOS } from "@/lib/constants";
import { precoBanner, type BannerDados } from "@/lib/banner";
import { calcularMetroLinear, lerMedidaML, PRECO_METRO_LINEAR } from "@/lib/metroLinear";

const brl = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v || 0);

type Item = {
  tipo: "etiqueta" | "manual" | "banner";
  servico: string;
  tamanho: string | null;
  quantidade: number;
  descricao: string | null;
  valor_unitario: number;
  valor_total: number;
  outra?: boolean;       // medida fora da tabela (ex: 5x3)
  medidaTxt?: string;    // o que foi digitado na medida livre
  sugerido?: number;     // preço total sugerido pela tabela
  manualTxt?: string;    // preço total digitado por você (vazio = usa o sugerido)
  qtdTxt?: string;
  custoTxt?: string;     // banner: resumo do custo estimado (só pra você ver)
  ml?: boolean;          // adesivo por metro linear
  precoMetroTxt?: string;
  mlInfo?: string;
  mlErro?: string;
};
const parseBR = (s: string) => {
  let t = String(s ?? "").trim().replace(/[R$\s]/g, "");
  if (!t) return 0;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  const x = Number(t);
  return isFinite(x) ? x : 0;
};
const r2 = (v: number) => Math.round(v * 100) / 100;
const resumoCusto = (unit: number, qtd: number) => `custo estimado ${brl(unit * (qtd || 1))}`;
const CAIXA_ENVIO = 2; // R$ por pedido (caixa custa R$1,50 → sobra R$0,50)

type Inicial = {
  id: number; cliente: string; data: string; validade_dias: number; prazo: string | null; pagamento: string | null;
  observacoes: string | null; bonificacao: string | null; producao_prioritaria: boolean;
  envio?: boolean; valor_envio?: number | null;
  itens: { tipo: "etiqueta" | "manual" | "banner"; servico: string; tamanho: string | null; quantidade: number; descricao: string | null; valor_unitario: number; valor_total: number }[];
};

export default function NovoOrcamento({ precos, banner, inicial }: { precos: PrecoTabela[]; banner: BannerDados; inicial?: Inicial }) {
  const tamanhos = [...new Set(precos.map((p) => p.tamanho))].sort((a, b) => parseFloat(a) - parseFloat(b));
  const tamanhosBanner = banner.precos.map((p) => p.tamanho);
  const router = useRouter();
  const editando = !!inicial;
  const [cliente, setCliente] = useState(inicial?.cliente ?? "");
  const [itens, setItens] = useState<Item[]>(() =>
    (inicial?.itens ?? []).map((it) => {
      if (it.tipo === "banner") {
        const tam = it.tamanho ?? "";
        const outra = !tamanhosBanner.includes(tam);
        const calc = tam ? precoBanner(banner, tam) : null;
        return {
          ...it, outra, medidaTxt: outra ? tam : "", qtdTxt: String(it.quantidade),
          sugerido: calc ? r2(calc.unitario * it.quantidade) : 0,
          custoTxt: calc ? resumoCusto(calc.custo.total, it.quantidade) : "",
          manualTxt: it.valor_total.toFixed(2).replace(".", ","),
        };
      }
      if (it.tipo !== "etiqueta") return { ...it };
      const tam = it.tamanho ?? "";
      const outra = !tamanhos.includes(tam);
      // mantém o preço que já estava no orçamento
      return {
        ...it, outra, medidaTxt: outra ? tam : "", qtdTxt: String(it.quantidade),
        sugerido: tam ? r2(precoSugerido(precos, tam, it.quantidade)) : 0,
        manualTxt: it.valor_total.toFixed(2).replace(".", ","),
      };
    })
  );
  const [caixa, setCaixa] = useState(false);
  // envio pelos Correios: o valor soma no total do cliente, mas não aparece no PDF nem no faturamento
  const [envio, setEnvio] = useState<"sim" | "nao">(inicial?.envio ? "sim" : "nao");
  const [envioTxt, setEnvioTxt] = useState(inicial?.envio && inicial.valor_envio ? String(inicial.valor_envio).replace(".", ",") : "");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  function addEtiqueta() {
    const tamanho = tamanhos[0] ?? "5x5";
    const quantidade = 100;
    const sug = r2(precoSugerido(precos, tamanho, quantidade));
    setItens((v) => [...v, {
      tipo: "etiqueta", servico: "Etiquetas", tamanho, quantidade, descricao: null,
      valor_unitario: quantidade ? sug / quantidade : 0, valor_total: sug,
      outra: false, medidaTxt: "", sugerido: sug, manualTxt: "", qtdTxt: String(quantidade),
    }]);
  }
  function addBanner() {
    const tamanho = tamanhosBanner[0] ?? "40x40";
    const quantidade = 1;
    const calc = precoBanner(banner, tamanho);
    const sug = calc ? r2(calc.unitario * quantidade) : 0;
    setItens((v) => [...v, {
      tipo: "banner", servico: "Banners/Faixas", tamanho, quantidade, descricao: null,
      valor_unitario: sug, valor_total: sug,
      outra: false, medidaTxt: "", sugerido: sug, manualTxt: "", qtdTxt: String(quantidade),
      custoTxt: calc ? resumoCusto(calc.custo.total, quantidade) : "",
    }]);
  }
  function addManual() {
    setItens((v) => [...v, { tipo: "manual", servico: SERVICOS[0], tamanho: null, quantidade: 1, descricao: "", valor_unitario: 0, valor_total: 0 }]);
  }
  function addMetroLinear() {
    setItens((v) => [...v, {
      tipo: "manual", servico: SERVICOS.find((s) => /adesiv/i.test(s)) ?? SERVICOS[0], tamanho: null, quantidade: 1,
      descricao: "", valor_unitario: 0, valor_total: 0,
      ml: true, medidaTxt: "", qtdTxt: "1", precoMetroTxt: String(PRECO_METRO_LINEAR),
    }]);
  }
  function remover(i: number) {
    setItens((v) => v.filter((_, idx) => idx !== i));
  }
  function atualizar(i: number, patch: Partial<Item>) {
    setItens((v) => {
      const novo = [...v];
      const it = { ...novo[i], ...patch };
      if (it.tipo === "etiqueta") {
        if (patch.qtdTxt !== undefined) it.quantidade = Math.max(0, Math.round(parseBR(patch.qtdTxt)));
        if (it.outra) {
          const med = lerMedida(it.medidaTxt ?? "");
          it.tamanho = med ? med.texto : (it.medidaTxt ?? "").trim() || null;
        }
        it.sugerido = it.tamanho ? r2(precoSugerido(precos, it.tamanho, it.quantidade)) : 0;
        const manual = (it.manualTxt ?? "").trim() ? parseBR(it.manualTxt!) : null;
        it.valor_total = r2(manual ?? it.sugerido);
        it.valor_unitario = it.quantidade ? it.valor_total / it.quantidade : 0;
      } else if (it.tipo === "banner") {
        if (patch.qtdTxt !== undefined) it.quantidade = Math.max(0, Math.round(parseBR(patch.qtdTxt)));
        if (it.outra) {
          const med = lerMedida(it.medidaTxt ?? "");
          it.tamanho = med ? med.texto : (it.medidaTxt ?? "").trim() || null;
        }
        const calc = it.tamanho ? precoBanner(banner, it.tamanho) : null;
        it.sugerido = calc ? r2(calc.unitario * it.quantidade) : 0;
        it.custoTxt = calc ? resumoCusto(calc.custo.total, it.quantidade) : "";
        const manual = (it.manualTxt ?? "").trim() ? parseBR(it.manualTxt!) : null;
        it.valor_total = r2(manual ?? it.sugerido);
        it.valor_unitario = it.quantidade ? it.valor_total / it.quantidade : 0;
      } else if (it.tipo === "manual") {
        it.valor_total = it.valor_unitario * (it.quantidade || 1);
      }
      if (it.ml) {
        const med = lerMedidaML(it.medidaTxt ?? "");
        const qtd = Math.max(1, Math.round(parseBR(it.qtdTxt ?? "1")));
        const preco = parseBR(it.precoMetroTxt ?? "") || PRECO_METRO_LINEAR;
        it.quantidade = qtd;
        it.mlErro = ""; it.mlInfo = ""; it.valor_total = 0;
        if (med) {
          const r = calcularMetroLinear(med[0], med[1], qtd, preco);
          if (r.ok) {
            const cm = (x: number) => String(Math.round(x * 1000) / 10).replace(".", ",");
            const mt = String(r.metros).replace(".", ",");
            it.valor_total = r.total;
            it.mlInfo = `${mt} m lineares · ${r.porLinha} por linha · ${r.orientacao}`;
            it.descricao = `Adesivo ${cm(med[0])} x ${cm(med[1])} cm (${mt} m lineares)`;
          } else it.mlErro = r.erro;
        }
        it.valor_unitario = it.valor_total / qtd;
      }
      novo[i] = it;
      return novo;
    });
  }

  const total = itens.reduce((s, i) => s + i.valor_total, 0) + (caixa ? CAIXA_ENVIO : 0);
  const valorEnvio = envio === "sim" ? Math.max(0, parseBR(envioTxt)) : 0;
  const totalGeral = r2(total + valorEnvio);

  async function salvar() {
    if (!cliente.trim()) return setErro("Informe o cliente.");
    if (!itens.length) return setErro("Adicione ao menos um item.");
    if (itens.some((i) => i.tipo === "etiqueta" && (!i.tamanho || !lerMedida(i.tamanho)))) return setErro("Informe a medida da etiqueta (ex: 5x3).");
    if (itens.some((i) => i.tipo === "etiqueta" && !i.quantidade)) return setErro("Informe a quantidade da etiqueta.");
    if (itens.some((i) => i.tipo === "banner" && (!i.tamanho || !lerMedida(i.tamanho)))) return setErro("Informe a medida do banner (ex: 40x100).");
    if (itens.some((i) => i.tipo === "banner" && !i.quantidade)) return setErro("Informe a quantidade do banner.");
    if (itens.some((i) => i.tipo === "banner" && !(i.valor_total > 0))) return setErro("Banner sem preço: essa medida não cabe na tira, digite o seu preço total.");
    if (itens.some((i) => i.ml && !(i.valor_total > 0))) return setErro("Adesivo metro linear: informe uma medida válida (ex: 0,27x0,70).");
    if (envio === "sim" && !(parseBR(envioTxt) > 0)) return setErro("Informe o valor do envio ou marque \"Não\".");
    setErro("");
    setSalvando(true);
    const fd = new FormData(formRef.current!);
    // Caixa de envio: não aparece como item; os R$2 são somados direto no valor do primeiro item (etiqueta, se houver)
    const alvo = Math.max(0, itens.findIndex((i) => i.tipo === "etiqueta"));
    const itensFinal: Item[] = caixa
      ? itens.map((it, idx) => {
          if (idx !== alvo) return it;
          const vt = r2(it.valor_total + CAIXA_ENVIO);
          return { ...it, valor_total: vt, valor_unitario: vt / (it.quantidade || 1) };
        })
      : itens;
    fd.set("itens", JSON.stringify(itensFinal));
    try {
      if (editando) {
        fd.set("id", String(inicial!.id));
        await atualizarOrcamento(fd);
        router.push("/orcamentos");
        return;
      }
      await criarOrcamento(fd);
      setCliente("");
      setItens([]);
      setCaixa(false);
      setEnvio("nao"); setEnvioTxt("");
      formRef.current?.reset();
    } catch (e: any) {
      setErro(e.message ?? "Erro ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form ref={formRef} className="space-y-4" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="col-span-2">
          <label className="rotulo" htmlFor="cliente">Cliente</label>
          <input id="cliente" name="cliente" value={cliente} onChange={(e) => setCliente(e.target.value)} required className="campo" placeholder="Nome do cliente" />
        </div>
        <div>
          <label className="rotulo" htmlFor="data">Data</label>
          <input id="data" name="data" type="date" defaultValue={inicial?.data ?? new Date().toISOString().slice(0, 10)} className="campo" />
        </div>
        <div>
          <label className="rotulo" htmlFor="validade_dias">Validade (dias)</label>
          <input id="validade_dias" name="validade_dias" defaultValue={String(inicial?.validade_dias ?? 15)} inputMode="numeric" className="campo" />
        </div>
        <div className="col-span-2">
          <label className="rotulo" htmlFor="prazo">Prazo de produção</label>
          <input id="prazo" name="prazo" defaultValue={inicial ? inicial.prazo ?? "" : "5 dias úteis após aprovação da arte"} className="campo" />
        </div>
        <div className="col-span-2">
          <label className="rotulo" htmlFor="pagamento">Forma de pagamento</label>
          <input id="pagamento" name="pagamento" defaultValue={inicial ? inicial.pagamento ?? "" : "50% na aprovação e 50% na entrega | PIX"} className="campo" />
        </div>
        <div className="col-span-2 md:col-span-4">
          <div className="rotulo">É para envio (Correios)?</div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="radio" name="envio" value="nao" checked={envio === "nao"} onChange={() => setEnvio("nao")} className="h-4 w-4 accent-ciano" />
              <span>Não</span>
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="envio" value="sim" checked={envio === "sim"} onChange={() => setEnvio("sim")} className="h-4 w-4 accent-ciano" />
              <span>Sim</span>
            </label>
          </div>
          {envio === "sim" && (
            <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-4">
              <div>
                <label className="rotulo" htmlFor="valor_envio">Valor do envio (R$)</label>
                <input id="valor_envio" name="valor_envio" className="campo" inputMode="decimal" value={envioTxt} onChange={(e) => setEnvioTxt(e.target.value)} placeholder="0,00" />
              </div>
              <p className="col-span-2 flex items-end pb-2 text-xs text-mute">Soma no total que o cliente paga. Não aparece como linha no PDF e não entra no faturamento.</p>
            </div>
          )}
        </div>
        <label className="flex items-end gap-2 pb-2 text-sm">
          <input type="checkbox" name="producao_prioritaria" defaultChecked={inicial ? inicial.producao_prioritaria : true} className="h-4 w-4 accent-ciano" />
          Oferecer produção prioritária (+R$35, 48h)
        </label>
        <div className="col-span-2 md:col-span-2">
          <label className="rotulo" htmlFor="bonificacao">Bonificação (opcional)</label>
          <input
            id="bonificacao"
            name="bonificacao"
            defaultValue={inicial?.bonificacao ?? ""}
            className="campo"
            placeholder="Ex: serão enviadas algumas etiquetas a mais, sem alteração no valor"
          />
        </div>
        <div className="col-span-2 md:col-span-4">
          <label className="rotulo" htmlFor="observacoes">Observações (opcional)</label>
          <input id="observacoes" name="observacoes" defaultValue={inicial?.observacoes ?? ""} className="campo" />
        </div>
      </div>

      <div className="rounded-lg border border-line">
        <div className="flex items-center justify-between border-b border-line p-3">
          <span className="text-sm font-semibold text-ink">Itens do orçamento</span>
          <div className="flex gap-2">
            <button type="button" onClick={addEtiqueta} className="botao2 py-1 text-xs">+ Etiqueta (tabela)</button>
            <button type="button" onClick={addBanner} className="botao2 py-1 text-xs">+ Banner</button>
            <button type="button" onClick={addMetroLinear} className="botao2 py-1 text-xs">+ Adesivo (metro linear)</button>
            <button type="button" onClick={addManual} className="botao2 py-1 text-xs">+ Item manual</button>
          </div>
        </div>
        {itens.length === 0 ? (
          <p className="p-4 text-sm text-mute">Nenhum item ainda. Adicione etiquetas (preço automático) ou um item manual (preço digitado).</p>
        ) : (
          <ul className="divide-y divide-line">
            {itens.map((it, i) => (
              <li key={i} className="grid grid-cols-2 gap-2 p-3 md:grid-cols-6">
                {it.ml ? (
                  <>
                    <div>
                      <label className="rotulo">Medida (m ou cm)</label>
                      <input className="campo" autoFocus value={it.medidaTxt ?? ""} onChange={(e) => atualizar(i, { medidaTxt: e.target.value })} placeholder="Ex: 0,27x0,70" />
                    </div>
                    <div>
                      <label className="rotulo">Quantidade</label>
                      <input className="campo" inputMode="numeric" value={it.qtdTxt ?? "1"} onChange={(e) => atualizar(i, { qtdTxt: e.target.value })} />
                    </div>
                    <div>
                      <label className="rotulo">R$ por metro linear</label>
                      <input className="campo" inputMode="decimal" value={it.precoMetroTxt ?? ""} onChange={(e) => atualizar(i, { precoMetroTxt: e.target.value })} placeholder="38,00" />
                    </div>
                    <div className="col-span-2 text-[11px] text-mute">
                      {it.mlErro ? <span className="text-magenta">{it.mlErro}</span> : it.mlInfo || "Digite a medida: o sistema calcula os metros lineares gastos na bobina."}
                    </div>
                  </>
                ) : it.tipo === "banner" ? (
                  <>
                    <div>
                      <label className="rotulo">Medida (largura x altura)</label>
                      <select
                        className="campo"
                        value={it.outra ? "__outra" : it.tamanho ?? ""}
                        onChange={(e) =>
                          e.target.value === "__outra"
                            ? atualizar(i, { outra: true, medidaTxt: "" })
                            : atualizar(i, { outra: false, tamanho: e.target.value })
                        }
                      >
                        {tamanhosBanner.map((t) => <option key={t} value={t}>{t} cm</option>)}
                        <option value="__outra">Outra medida…</option>
                      </select>
                      {it.outra && (
                        <input
                          className="campo mt-1.5"
                          autoFocus
                          value={it.medidaTxt ?? ""}
                          onChange={(e) => atualizar(i, { medidaTxt: e.target.value })}
                          placeholder="Ex: 50x120"
                        />
                      )}
                    </div>
                    <div>
                      <label className="rotulo">Quantidade</label>
                      <input className="campo" inputMode="numeric" value={it.qtdTxt ?? String(it.quantidade)} onChange={(e) => atualizar(i, { qtdTxt: e.target.value })} />
                    </div>
                    <div className="col-span-2">
                      <label className="rotulo">Descrição (opcional)</label>
                      <input className="campo" value={it.descricao ?? ""} onChange={(e) => atualizar(i, { descricao: e.target.value })} placeholder="Ex: lona com bastão e cordinha" />
                    </div>
                    <div>
                      <label className="rotulo">Seu preço total (R$)</label>
                      <input
                        className="campo"
                        inputMode="decimal"
                        value={it.manualTxt ?? ""}
                        onChange={(e) => atualizar(i, { manualTxt: e.target.value })}
                        placeholder={(it.sugerido ?? 0).toFixed(2).replace(".", ",")}
                      />
                      <div className="mt-1 text-[11px] text-mute">
                        {it.sugerido ? (
                          <>
                            Sugerido: {brl(it.sugerido)}
                            {(it.manualTxt ?? "").trim() && (
                              <button type="button" onClick={() => atualizar(i, { manualTxt: "" })} className="ml-1 text-ciano underline">usar</button>
                            )}
                            {it.custoTxt && <span className="block">{it.custoTxt}</span>}
                          </>
                        ) : it.outra && !lerMedida(it.medidaTxt ?? "") ? "Digite a medida (ex: 50x120)" : "Não cabe na tira de 60 cm: digite o preço"}
                      </div>
                    </div>
                  </>
                ) : it.tipo === "etiqueta" ? (
                  <>
                    <div>
                      <label className="rotulo">Medida</label>
                      <select
                        className="campo"
                        value={it.outra ? "__outra" : it.tamanho ?? ""}
                        onChange={(e) =>
                          e.target.value === "__outra"
                            ? atualizar(i, { outra: true, medidaTxt: "" })
                            : atualizar(i, { outra: false, tamanho: e.target.value })
                        }
                      >
                        {tamanhos.map((t) => <option key={t} value={t}>{t} cm</option>)}
                        <option value="__outra">Outra medida…</option>
                      </select>
                      {it.outra && (
                        <input
                          className="campo mt-1.5"
                          autoFocus
                          value={it.medidaTxt ?? ""}
                          onChange={(e) => atualizar(i, { medidaTxt: e.target.value })}
                          placeholder="Ex: 5x3"
                        />
                      )}
                    </div>
                    <div>
                      <label className="rotulo">Quantidade</label>
                      <input className="campo" inputMode="numeric" value={it.qtdTxt ?? String(it.quantidade)} onChange={(e) => atualizar(i, { qtdTxt: e.target.value })} />
                    </div>
                    <div className="col-span-2">
                      <label className="rotulo">Descrição (opcional)</label>
                      <input className="campo" value={it.descricao ?? ""} onChange={(e) => atualizar(i, { descricao: e.target.value })} placeholder="Ex: colorida, fosco" />
                    </div>
                    <div>
                      <label className="rotulo">Seu preço total (R$)</label>
                      <input
                        className="campo"
                        inputMode="decimal"
                        value={it.manualTxt ?? ""}
                        onChange={(e) => atualizar(i, { manualTxt: e.target.value })}
                        placeholder={(it.sugerido ?? 0).toFixed(2).replace(".", ",")}
                      />
                      <div className="mt-1 text-[11px] text-mute">
                        {it.sugerido ? (
                          <>
                            Sugerido{it.outra ? " (estimado pela área)" : ""}: {brl(it.sugerido)}
                            {(it.manualTxt ?? "").trim() && (
                              <button type="button" onClick={() => atualizar(i, { manualTxt: "" })} className="ml-1 text-ciano underline">usar</button>
                            )}
                          </>
                        ) : it.outra ? "Digite a medida (ex: 5x3)" : "Sem preço na tabela"}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="rotulo">Serviço</label>
                      <select className="campo" value={it.servico} onChange={(e) => atualizar(i, { servico: e.target.value })}>
                        {SERVICOS.map((s) => <option key={s}>{s}</option>)}
                      </select>
                    </div>
                    <div className="col-span-2">
                      <label className="rotulo">Descrição</label>
                      <input className="campo" value={it.descricao ?? ""} onChange={(e) => atualizar(i, { descricao: e.target.value })} placeholder="O que é o item" />
                    </div>
                    <div>
                      <label className="rotulo">Quantidade</label>
                      <input className="campo" inputMode="numeric" value={it.quantidade} onChange={(e) => atualizar(i, { quantidade: Number(e.target.value) || 1 })} />
                    </div>
                    <div>
                      <label className="rotulo">Valor unitário (R$)</label>
                      <input
                        className="campo"
                        inputMode="decimal"
                        value={it.valor_unitario || ""}
                        onChange={(e) => {
                          const v = Number(e.target.value.replace(",", ".")) || 0;
                          atualizar(i, { valor_unitario: v });
                        }}
                        placeholder="0,00"
                      />
                    </div>
                  </>
                )}
                <div className="flex items-end justify-between gap-2">
                  <span className="font-display font-semibold text-ciano">
                    {brl(it.valor_total)}
                    {(it.tipo === "etiqueta" || it.tipo === "banner") && it.quantidade > 0 && (
                      <span className="block text-[11px] font-normal text-mute">{brl(it.valor_unitario)}/un</span>
                    )}
                  </span>
                  <button type="button" onClick={() => remover(i)} className="rounded p-1.5 text-mute hover:bg-magenta/15 hover:text-magenta" aria-label="Remover item">
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.8}><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {itens.length > 0 && !editando && (
          <label className="flex items-center gap-2 border-t border-line p-3 text-sm">
            <input type="checkbox" checked={caixa} onChange={(e) => setCaixa(e.target.checked)} className="h-4 w-4 accent-ciano" />
            Enviar em caixa (+{brl(CAIXA_ENVIO)}, já somado no valor) — desmarcado = saquinho
          </label>
        )}
        {itens.length > 0 && (
          <div className="space-y-1 border-t border-line p-3">
            {valorEnvio > 0 && (
              <>
                <div className="flex items-center justify-between text-sm text-mute">
                  <span>Itens</span>
                  <span>{brl(total)}</span>
                </div>
                <div className="flex items-center justify-between text-sm text-mute">
                  <span>Envio (não aparece no PDF)</span>
                  <span>{brl(valorEnvio)}</span>
                </div>
              </>
            )}
            <div className="flex items-center justify-between">
              <span className="text-sm text-mute">Total do orçamento</span>
              <span className="font-display text-lg font-bold text-ink">{brl(totalGeral)}</span>
            </div>
          </div>
        )}
      </div>

      {erro && <p className="text-sm text-magenta">{erro}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={salvando} className="botao disabled:opacity-60">
          {salvando ? "Salvando..." : editando ? "Salvar alterações" : "Salvar orçamento"}
        </button>
        {editando && <a href="/orcamentos" className="botao2">Cancelar</a>}
      </div>
    </form>
  );
}
