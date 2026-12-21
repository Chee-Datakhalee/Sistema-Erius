import Cabecalho from "@/components/Cabecalho";
import Excluir from "@/components/Excluir";
import Enviar from "@/components/Enviar";
import FormReset from "@/components/FormReset";
import Calculadora from "@/components/Calculadora";
import { carregar, carregarPrecos, carregarBanner } from "@/lib/data";
import { precoBanner } from "@/lib/banner";
import { carregarEnvelopes } from "@/lib/assessor";
import { brl } from "@/lib/format";
import { CATEGORIAS_GASTO } from "@/lib/constants";
import { salvarConfig, criarFixa, alternarFixa, excluirFixa, salvarPreco, salvarAssessor, atualizarFixa, salvarBannerConfig, salvarBannerPreco, excluirBannerPreco } from "../actions";
import Editar, { Campo } from "@/components/Editar";
import { paraCampo } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function Config() {
  const [b, precos, envelopes, banner] = await Promise.all([carregar(), carregarPrecos(), carregarEnvelopes(), carregarBanner()]);
  const bc = banner.cfg;
  const somaPct = (envelopes ?? []).reduce((t, e) => t + e.pct, 0);
  const c = b.config;
  const tamanhos = [...new Set(precos.map((p) => p.tamanho))].sort((x, y) => parseFloat(x) - parseFloat(y));
  const qtds = [...new Set(precos.map((p) => p.quantidade))].sort((x, y) => x - y);
  const mapa = new Map(precos.map((p) => [`${p.tamanho}|${p.quantidade}`, p.preco]));
  const fmt = (v: number) => v.toFixed(2).replace(".", ",");

  return (
    <>
      <Cabecalho titulo="Configurações" sub="Caixa, despesas fixas e preços" />
      <div className="space-y-4 p-4 lg:p-5">
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <section className="painel p-5">
            <h2 className="titulo mb-4">Geral</h2>
            <form action={salvarConfig} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="rotulo" htmlFor="caixa_inicial">Caixa inicial (R$)</label>
                <input id="caixa_inicial" name="caixa_inicial" defaultValue={fmt(c.caixa_inicial)} inputMode="decimal" className="campo" />
              </div>
              <div>
                <label className="rotulo" htmlFor="adicional_prioridade">Adicional 48h (R$)</label>
                <input id="adicional_prioridade" name="adicional_prioridade" defaultValue={fmt(c.adicional_prioridade)} inputMode="decimal" className="campo" />
              </div>
              <div>
                <label className="rotulo" htmlFor="markup_revenda">Markup revenda (%)</label>
                <input id="markup_revenda" name="markup_revenda" defaultValue={fmt(c.markup_revenda)} inputMode="decimal" className="campo" />
              </div>
              <div className="sm:col-span-3"><Enviar>Salvar configurações</Enviar></div>
            </form>
          </section>

          <section className="painel p-5">
            <h2 className="titulo mb-3">Despesas fixas mensais</h2>
            <table className="tabela">
              <tbody>
                {b.fixas.map((f) => (
                  <tr key={f.id} className={f.ativo ? "" : "opacity-50"}>
                    <td className="px-0">{f.nome}<div className="text-xs text-mute">{f.categoria}</div></td>
                    <td className="text-right">{brl(f.valor)}</td>
                    <td className="w-24 text-right">
                      <form action={alternarFixa}>
                        <input type="hidden" name="id" value={f.id} />
                        <input type="hidden" name="ativo" value={String(f.ativo)} />
                        <button className="botao2 py-1 text-xs">{f.ativo ? "Pausar" : "Ativar"}</button>
                      </form>
                    </td>
                    <td className="w-16 px-0">
                      <div className="flex items-center justify-end">
                        <Editar titulo="Editar despesa fixa" action={atualizarFixa}>
                          <input type="hidden" name="id" value={f.id} />
                          <Campo nome="nome" rotulo="Nome" valor={f.nome} largo />
                          <Campo nome="categoria" rotulo="Categoria" valor={f.categoria} opcoes={CATEGORIAS_GASTO} />
                          <Campo nome="valor" rotulo="Valor (R$)" valor={paraCampo(f.valor)} decimal />
                        </Editar>
                        <Excluir action={excluirFixa} id={f.id} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <FormReset action={criarFixa} className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <input name="nome" required placeholder="Nova despesa" className="campo col-span-2 sm:col-span-1" aria-label="Nome" />
              <select name="categoria" className="campo" aria-label="Categoria">{CATEGORIAS_GASTO.map((x) => <option key={x}>{x}</option>)}</select>
              <input name="valor" required inputMode="decimal" placeholder="R$" className="campo" aria-label="Valor" />
              <Enviar className="botao col-span-2 sm:col-span-1">Adicionar</Enviar>
            </FormReset>
          </section>
        </div>

        <section className="painel p-5">
          <h2 className="titulo mb-1">Meu Assessor</h2>
          <p className="mb-4 text-xs text-mute">Quanto de cada real recebido vai para cada envelope.</p>
          {envelopes ? (
            <form action={salvarAssessor} className="space-y-4">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                {envelopes.map((e) => (
                  <div key={e.id}>
                    <input type="hidden" name="env_id" value={e.id} />
                    <label className="rotulo" htmlFor={`pct_${e.id}`}>{e.nome} (%)</label>
                    <input id={`pct_${e.id}`} name={`pct_${e.id}`} defaultValue={fmt(e.pct)} inputMode="decimal" className="campo" />
                    <div className="mt-1 text-[11px] text-mute">sai de "{e.categoria}"</div>
                  </div>
                ))}
              </div>
              <p className={`text-sm ${Math.abs(somaPct - 100) > 0.01 ? "text-magenta" : "text-mute"}`}>
                Soma atual: {somaPct.toLocaleString("pt-BR")}%{Math.abs(somaPct - 100) > 0.01 ? " · precisa fechar 100%" : ""}
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="rotulo" htmlFor="das_mensal">Imposto DAS mensal (R$) · 0 = desligado</label>
                  <input id="das_mensal" name="das_mensal" defaultValue={fmt(c.das_mensal)} inputMode="decimal" className="campo" />
                </div>
                <div>
                  <label className="rotulo" htmlFor="assessor_inicio">Começar a contar em</label>
                  <input id="assessor_inicio" name="assessor_inicio" type="date" defaultValue={c.assessor_inicio} className="campo" />
                </div>
                <div className="flex items-end"><Enviar>Salvar assessor</Enviar></div>
              </div>
            </form>
          ) : (
            <p className="text-sm text-mute">Rode o arquivo supabase/assessor.sql no Supabase para ativar.</p>
          )}
        </section>


        <section className="painel p-5">
          <h2 className="titulo mb-1">Banner</h2>
          <p className="mb-4 text-xs text-mute">
            Custos do banner e preços fixos das medidas do dropdown. Medida fora da tabela: o sistema calcula o custo e multiplica pelo fator.
            O banner é feito em tira de lona: largura até {fmt(bc.tira_estreita)} cm usa a tira estreita; até {fmt(bc.tira_larga_util)} cm usa a tira larga ({fmt(bc.tira_larga)} cm).
          </p>
          <form action={salvarBannerConfig} className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div><label className="rotulo" htmlFor="rolo_preco">Rolo de lona (R$)</label><input id="rolo_preco" name="rolo_preco" defaultValue={fmt(bc.rolo_preco)} inputMode="decimal" className="campo" /></div>
            <div><label className="rotulo" htmlFor="rolo_metros">Metros do rolo</label><input id="rolo_metros" name="rolo_metros" defaultValue={fmt(bc.rolo_metros)} inputMode="decimal" className="campo" /></div>
            <div><label className="rotulo" htmlFor="tira_larga">Tira larga (cm)</label><input id="tira_larga" name="tira_larga" defaultValue={fmt(bc.tira_larga)} inputMode="decimal" className="campo" /></div>
            <div><label className="rotulo" htmlFor="tira_larga_util">Largura útil da tira larga (cm)</label><input id="tira_larga_util" name="tira_larga_util" defaultValue={fmt(bc.tira_larga_util)} inputMode="decimal" className="campo" /></div>
            <div><label className="rotulo" htmlFor="tira_estreita">Tira estreita (cm)</label><input id="tira_estreita" name="tira_estreita" defaultValue={fmt(bc.tira_estreita)} inputMode="decimal" className="campo" /></div>
            <div><label className="rotulo" htmlFor="kit_preco">Kit de bastões (R$)</label><input id="kit_preco" name="kit_preco" defaultValue={fmt(bc.kit_preco)} inputMode="decimal" className="campo" /></div>
            <div><label className="rotulo" htmlFor="kit_qtd">Bastões no kit</label><input id="kit_qtd" name="kit_qtd" defaultValue={String(bc.kit_qtd)} inputMode="numeric" className="campo" /></div>
            <div><label className="rotulo" htmlFor="bastao_cm">Tamanho do bastão (cm)</label><input id="bastao_cm" name="bastao_cm" defaultValue={fmt(bc.bastao_cm)} inputMode="decimal" className="campo" /></div>
            <div><label className="rotulo" htmlFor="cordinha_metro">Cordinha (R$ por metro)</label><input id="cordinha_metro" name="cordinha_metro" defaultValue={fmt(bc.cordinha_metro)} inputMode="decimal" className="campo" /></div>
            <div><label className="rotulo" htmlFor="caixa_preco">Pacote de caixas (R$)</label><input id="caixa_preco" name="caixa_preco" defaultValue={fmt(bc.caixa_preco)} inputMode="decimal" className="campo" /></div>
            <div><label className="rotulo" htmlFor="caixa_qtd">Caixas no pacote</label><input id="caixa_qtd" name="caixa_qtd" defaultValue={String(bc.caixa_qtd)} inputMode="numeric" className="campo" /></div>
            <div><label className="rotulo" htmlFor="tinta_m2">Tinta (R$ por m²)</label><input id="tinta_m2" name="tinta_m2" defaultValue={fmt(bc.tinta_m2)} inputMode="decimal" className="campo" /></div>
            <div><label className="rotulo" htmlFor="mao_obra">Mão de obra (R$ por banner)</label><input id="mao_obra" name="mao_obra" defaultValue={fmt(bc.mao_obra)} inputMode="decimal" className="campo" /></div>
            <div><label className="rotulo" htmlFor="fator">Fator p/ outras medidas (x)</label><input id="fator" name="fator" defaultValue={fmt(bc.fator)} inputMode="decimal" className="campo" /></div>
            <div className="col-span-2 flex items-end"><Enviar>Salvar custos do banner</Enviar></div>
          </form>

          <h3 className="mb-2 mt-6 text-sm font-semibold text-ink">Preços fixos (aparecem no dropdown)</h3>
          <table className="tabela">
            <thead><tr><th>Medida (largura x altura)</th><th className="text-right">Seu preço</th><th className="text-right">Custo</th><th className="text-right">Vezes o custo</th><th /></tr></thead>
            <tbody>
              {banner.precos.map((p) => {
                const calc = precoBanner({ cfg: bc, precos: [] }, p.tamanho);
                const custo = calc?.custo.total ?? 0;
                return (
                  <tr key={p.tamanho}>
                    <td>{p.tamanho} cm</td>
                    <td className="text-right">{brl(p.preco)}</td>
                    <td className="text-right text-mute">{calc ? brl(custo) : "não cabe na tira"}</td>
                    <td className="text-right text-mute">{custo ? `${(p.preco / custo).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}x` : "—"}</td>
                    <td className="w-12 px-0 text-right">
                      <form action={excluirBannerPreco}>
                        <input type="hidden" name="tamanho" value={p.tamanho} />
                        <button className="rounded p-1.5 text-mute hover:bg-vermelho/15 hover:text-vermelho" aria-label="Excluir" title="Excluir">
                          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.8}><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>
                        </button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <FormReset action={salvarBannerPreco} className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <input name="tamanho" required placeholder="Medida (ex: 40x120)" className="campo" aria-label="Medida" />
            <input name="preco" required inputMode="decimal" placeholder="Preço R$" className="campo" aria-label="Preço" />
            <Enviar>Salvar preço</Enviar>
          </FormReset>
          <p className="mt-1.5 text-xs text-mute">Se a medida já existir, o preço é atualizado. Rode supabase/banner.sql no Supabase uma vez pra poder salvar aqui.</p>
        </section>

        <section className="painel p-5">
          <h2 className="titulo mb-4">Calculadora de preço</h2>
          <Calculadora precos={precos} markup={c.markup_revenda} />
        </section>

        <section className="painel overflow-x-auto p-5">
          <h2 className="titulo mb-1">Tabela de etiquetas</h2>
          <p className="mb-3 text-xs text-mute">Preço total do lote por tamanho e quantidade.</p>
          <table className="tabela min-w-[760px]">
            <thead>
              <tr><th>Qtd</th>{tamanhos.map((t) => <th key={t} className="text-right">{t} cm</th>)}</tr>
            </thead>
            <tbody>
              {qtds.map((q) => (
                <tr key={q}>
                  <td className="text-mute">{q}</td>
                  {tamanhos.map((t) => {
                    const v = mapa.get(`${t}|${q}`);
                    return <td key={t} className="text-right">{v !== undefined ? brl(v) : "—"}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <FormReset action={salvarPreco} className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <input name="tamanho" required placeholder="Tamanho (ex: 7x7)" className="campo" aria-label="Tamanho" />
            <input name="quantidade" required inputMode="numeric" placeholder="Quantidade" className="campo" aria-label="Quantidade" />
            <input name="preco" required inputMode="decimal" placeholder="Preço R$" className="campo" aria-label="Preço" />
            <Enviar>Salvar preço</Enviar>
          </FormReset>
          <p className="mt-1.5 text-xs text-mute">Se o tamanho e a quantidade já existirem, o preço é atualizado.</p>
        </section>
      </div>
    </>
  );
}
