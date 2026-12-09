'use client'

import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { toast } from 'sonner'
import { X, Loader2, Plus, Trash2, Copy, Check, Sparkles, Send, ExternalLink } from 'lucide-react'
import { auth } from '@/lib/firebase'
import type { Cliente } from '@/lib/db'
import {
  CANAIS, CANAL_POR_ID, FORMATOS, CHECKLIST_PADRAO, MESES_PT, STATUS_POR_ID,
  planosConteudoService, aprovacoesService, publicacoesService, snapshotPublicacao, gerarId, formatarDataCurta,
  type PlanoConteudo, type Publicacao, type CanalId, type FormatoId, type AprovacaoLink, type MetaCanal,
} from '@/lib/conteudo'

const labelStyle: CSSProperties = { fontSize: 10, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: 6 }

export function Modal({ titulo, onClose, children, rodape, largura = 520 }: { titulo: ReactNode; onClose: () => void; children: ReactNode; rodape?: ReactNode; largura?: number }) {
  return (
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 950, padding: 16 }} onClick={onClose}>
      <div className="card" style={{ width: `min(${largura}px, 96vw)`, maxHeight: '92vh', display: 'flex', flexDirection: 'column' }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px', borderBottom: '1px solid var(--border-subtle)' }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>{titulo}</div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-faint)' }}><X size={16} /></button>
        </div>
        <div style={{ padding: 18, overflowY: 'auto', flex: 1 }}>{children}</div>
        {rodape && <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', padding: '12px 18px', borderTop: '1px solid var(--border-subtle)' }}>{rodape}</div>}
      </div>
    </div>
  )
}

// ─── Plano de conteúdo do cliente ───────────────────────────────────────────
export function PlanoConteudoModal({ cliente, plano, onClose, onSaved }: {
  cliente: Cliente
  plano?: PlanoConteudo
  onClose: () => void
  onSaved: (p: PlanoConteudo) => void
}) {
  const [metas, setMetas] = useState<MetaCanal[]>(plano?.metas || [{ canal: 'instagram', quantidade: 12 }])
  const [pilares, setPilares] = useState<string[]>(plano?.pilares || ['Educativo', 'Institucional', 'Promocional', 'Bastidores'])
  const [novoPilar, setNovoPilar] = useState('')
  const [hashtagsPadrao, setHashtagsPadrao] = useState(plano?.hashtagsPadrao || '')
  const [tomDeVoz, setTomDeVoz] = useState(plano?.tomDeVoz || '')
  const [publicoAlvo, setPublicoAlvo] = useState(plano?.publicoAlvo || '')
  const [notas, setNotas] = useState(plano?.notas || '')
  const [checklist, setChecklist] = useState((plano?.checklistPadrao || CHECKLIST_PADRAO).join('\n'))
  const [salvando, setSalvando] = useState(false)

  const canaisLivres = CANAIS.filter(c => !metas.some(m => m.canal === c.id))

  async function guardar() {
    setSalvando(true)
    try {
      const novo: PlanoConteudo = {
        clienteId: cliente.id!, metas: metas.filter(m => m.quantidade > 0), pilares,
        hashtagsPadrao: hashtagsPadrao.trim() || undefined, tomDeVoz: tomDeVoz.trim() || undefined,
        publicoAlvo: publicoAlvo.trim() || undefined, notas: notas.trim() || undefined,
        checklistPadrao: checklist.split('\n').map(s => s.trim()).filter(Boolean),
      }
      await planosConteudoService.set(novo)
      onSaved(novo)
      toast.success('Plano de conteúdo guardado')
      onClose()
    } catch (e) { console.error(e); toast.error('Erro ao guardar') }
    finally { setSalvando(false) }
  }

  return (
    <Modal titulo={<>Plano de conteúdo — {cliente.empresa}</>} onClose={onClose} largura={620}
      rodape={<>
        <button onClick={onClose} className="btn btn-ghost">Cancelar</button>
        <button onClick={guardar} disabled={salvando} className="btn btn-primary">{salvando && <Loader2 size={12} className="animate-spin" />} Guardar</button>
      </>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <label style={labelStyle}>Metas mensais por canal</label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {metas.map((m, i) => (
              <div key={m.canal} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: CANAL_POR_ID[m.canal].cor }} />
                <span style={{ flex: 1, fontSize: 13, color: 'var(--text-secondary)' }}>{CANAL_POR_ID[m.canal].label}</span>
                <input className="input" type="number" min={0} value={m.quantidade} style={{ width: 80 }}
                  onChange={e => setMetas(metas.map((x, j) => j === i ? { ...x, quantidade: Number(e.target.value) } : x))} />
                <span style={{ fontSize: 11, color: 'var(--text-faint)', width: 70 }}>publicações</span>
                <button onClick={() => setMetas(metas.filter((_, j) => j !== i))} className="btn btn-ghost" style={{ padding: 5 }}><Trash2 size={11} /></button>
              </div>
            ))}
            {canaisLivres.length > 0 && (
              <select className="select" value="" onChange={e => { if (e.target.value) setMetas([...metas, { canal: e.target.value as CanalId, quantidade: 4 }]) }} style={{ width: 220 }}>
                <option value="">+ Adicionar canal…</option>
                {canaisLivres.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            )}
          </div>
        </div>

        <div>
          <label style={labelStyle}>Pilares de conteúdo</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
            {pilares.map(p => (
              <span key={p} className="pill pill-blue" style={{ fontSize: 11, padding: '3px 8px' }}>
                {p}<button onClick={() => setPilares(pilares.filter(x => x !== p))} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', padding: 0, display: 'flex' }}><X size={10} /></button>
              </span>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <input className="input" value={novoPilar} onChange={e => setNovoPilar(e.target.value)} placeholder="Novo pilar…"
              onKeyDown={e => { if (e.key === 'Enter' && novoPilar.trim()) { setPilares([...pilares, novoPilar.trim()]); setNovoPilar('') } }} />
            <button className="btn btn-ghost" onClick={() => { if (novoPilar.trim()) { setPilares([...pilares, novoPilar.trim()]); setNovoPilar('') } }}><Plus size={12} /></button>
          </div>
        </div>

        <div><label style={labelStyle}>Tom de voz</label><textarea className="input" rows={2} value={tomDeVoz} onChange={e => setTomDeVoz(e.target.value)} placeholder="ex: próximo, descontraído, trata o cliente por tu…" /></div>
        <div><label style={labelStyle}>Público-alvo</label><textarea className="input" rows={2} value={publicoAlvo} onChange={e => setPublicoAlvo(e.target.value)} placeholder="ex: famílias da zona de Lisboa, 30-50 anos…" /></div>
        <div><label style={labelStyle}>Hashtags padrão (aplicadas a novas publicações)</label><input className="input" value={hashtagsPadrao} onChange={e => setHashtagsPadrao(e.target.value)} placeholder="#marca #cidade" /></div>
        <div><label style={labelStyle}>Checklist padrão (um item por linha)</label><textarea className="input" rows={5} value={checklist} onChange={e => setChecklist(e.target.value)} /></div>
        <div><label style={labelStyle}>Notas</label><textarea className="input" rows={2} value={notas} onChange={e => setNotas(e.target.value)} placeholder="Datas importantes, restrições, referências…" /></div>
      </div>
    </Modal>
  )
}

// ─── Enviar para aprovação do cliente ───────────────────────────────────────
export function EnviarAprovacaoModal({ cliente, mes, ano, publicacoes, linksExistentes, onClose, onCriado, onApagado }: {
  cliente: Cliente
  mes: number
  ano: number
  publicacoes: Publicacao[]
  linksExistentes: AprovacaoLink[]
  onClose: () => void
  onCriado: (l: AprovacaoLink, idsEnviados: string[]) => void
  onApagado: (token: string) => void
}) {
  const elegiveis = publicacoes.filter(p => p.status !== 'PUBLICADO' && p.status !== 'IDEIA')
  const [selecionadas, setSelecionadas] = useState<Set<string>>(
    new Set(elegiveis.filter(p => !['APROVADO', 'AGENDADO'].includes(p.status)).map(p => p.id!))
  )
  const [mensagem, setMensagem] = useState(`Olá! Aqui está a proposta de conteúdos para ${MESES_PT[mes - 1].toLowerCase()}. Podes aprovar cada publicação ou deixar comentários com alterações. Obrigado!`)
  const [criando, setCriando] = useState(false)
  const [linkCriado, setLinkCriado] = useState<string | null>(null)
  const [copiado, setCopiado] = useState<string | null>(null)

  const origem = typeof window !== 'undefined' ? window.location.origin : ''

  async function criar() {
    const lista = elegiveis.filter(p => selecionadas.has(p.id!)).sort((a, b) => (a.data || '').localeCompare(b.data || ''))
    if (!lista.length) { toast.error('Seleciona pelo menos uma publicação'); return }
    setCriando(true)
    try {
      const dados = { clienteId: cliente.id!, clienteNome: cliente.empresa, mes, ano, mensagem: mensagem.trim() || undefined, publicacoes: lista.map(snapshotPublicacao) }
      const token = await aprovacoesService.criar(dados)
      const ids = lista.map(p => p.id!)
      await publicacoesService.atualizarStatusVarias(ids, 'APROVACAO_CLIENTE')
      onCriado({ ...dados, id: token, respostas: {}, status: 'PENDENTE' }, ids)
      setLinkCriado(`${origem}/aprovacao/${token}`)
    } catch (e) { console.error(e); toast.error('Erro ao criar link') }
    finally { setCriando(false) }
  }

  function copiar(url: string) {
    navigator.clipboard.writeText(url).then(() => { setCopiado(url); setTimeout(() => setCopiado(null), 1500) })
  }

  const doMes = linksExistentes.filter(l => l.clienteId === cliente.id).sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))

  return (
    <Modal titulo={<><Send size={14} /> Aprovação do cliente — {cliente.empresa}</>} onClose={onClose} largura={600}
      rodape={linkCriado ? <button onClick={onClose} className="btn btn-primary">Fechar</button> : <>
        <button onClick={onClose} className="btn btn-ghost">Cancelar</button>
        <button onClick={criar} disabled={criando || !selecionadas.size} className="btn btn-primary">{criando && <Loader2 size={12} className="animate-spin" />} Gerar link de aprovação</button>
      </>}>
      {linkCriado ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Link criado! Envia-o ao cliente (WhatsApp, email…). As respostas aparecem automaticamente no calendário.</div>
          <div style={{ display: 'flex', gap: 6 }}>
            <input className="input" readOnly value={linkCriado} onFocus={e => e.target.select()} />
            <button onClick={() => copiar(linkCriado)} className="btn btn-primary">{copiado === linkCriado ? <Check size={12} /> : <Copy size={12} />} Copiar</button>
          </div>
          {cliente.whatsappUrl && <a href={cliente.whatsappUrl} target="_blank" rel="noreferrer" className="btn btn-ghost" style={{ alignSelf: 'flex-start' }}><ExternalLink size={12} /> Abrir WhatsApp do cliente</a>}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <label style={{ ...labelStyle, marginBottom: 0 }}>Publicações de {MESES_PT[mes - 1]} a enviar ({selecionadas.size})</label>
              <button className="btn btn-ghost" style={{ fontSize: 10 }} onClick={() => setSelecionadas(selecionadas.size === elegiveis.length ? new Set() : new Set(elegiveis.map(p => p.id!)))}>
                {selecionadas.size === elegiveis.length ? 'Nenhuma' : 'Todas'}
              </button>
            </div>
            {elegiveis.length === 0 && <div style={{ fontSize: 12, color: 'var(--text-faint)', padding: 12, textAlign: 'center' }}>Sem publicações com data neste mês (ideias e publicadas não contam).</div>}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 260, overflowY: 'auto' }}>
              {elegiveis.sort((a, b) => (a.data || '').localeCompare(b.data || '')).map(p => (
                <label key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 6, backgroundColor: 'var(--bg-input)', cursor: 'pointer', fontSize: 12 }}>
                  <input type="checkbox" checked={selecionadas.has(p.id!)} onChange={() => { const s = new Set(selecionadas); if (s.has(p.id!)) s.delete(p.id!); else s.add(p.id!); setSelecionadas(s) }} />
                  <span style={{ width: 80, color: 'var(--text-faint)', fontSize: 10 }}>{formatarDataCurta(p.data)}</span>
                  <span style={{ flex: 1, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.titulo}</span>
                  <span style={{ fontSize: 10, color: STATUS_POR_ID[p.status].cor }}>{STATUS_POR_ID[p.status].label}</span>
                </label>
              ))}
            </div>
          </div>
          <div><label style={labelStyle}>Mensagem para o cliente</label><textarea className="input" rows={3} value={mensagem} onChange={e => setMensagem(e.target.value)} /></div>

          {doMes.length > 0 && (
            <div>
              <label style={labelStyle}>Links anteriores deste cliente</label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {doMes.map(l => {
                  const url = `${origem}/aprovacao/${l.id}`
                  const respondidas = Object.keys(l.respostas || {}).length
                  return (
                    <div key={l.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border-subtle)', fontSize: 11 }}>
                      <span style={{ flex: 1, color: 'var(--text-secondary)' }}>{MESES_PT[l.mes - 1]} {l.ano} · {l.publicacoes.length} publicações</span>
                      <span className={`pill ${respondidas >= l.publicacoes.length ? 'pill-green' : respondidas ? 'pill-amber' : 'pill-gray'}`}>{respondidas}/{l.publicacoes.length} respondidas</span>
                      <button className="btn btn-ghost" style={{ padding: 4 }} onClick={() => copiar(url)} title="Copiar link">{copiado === url ? <Check size={11} /> : <Copy size={11} />}</button>
                      <a className="btn btn-ghost" style={{ padding: 4 }} href={url} target="_blank" rel="noreferrer" title="Abrir"><ExternalLink size={11} /></a>
                      <button className="btn btn-ghost" style={{ padding: 4, color: 'var(--accent-red)' }} title="Apagar link"
                        onClick={async () => { await aprovacoesService.apagar(l.id!); onApagado(l.id!) }}><Trash2 size={11} /></button>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

// ─── Ideias com IA ──────────────────────────────────────────────────────────
interface Ideia { titulo: string; descricao: string; formato: string; canal: string; pilar?: string }

export function IdeiasIAModal({ cliente, plano, mes, ano, onClose, onCriadas }: {
  cliente: Cliente
  plano?: PlanoConteudo
  mes: number
  ano: number
  onClose: () => void
  onCriadas: (p: Publicacao[]) => void
}) {
  const canaisPlano = plano?.metas?.map(m => m.canal) || ['instagram' as CanalId]
  const [canais, setCanais] = useState<CanalId[]>(canaisPlano)
  const [quantidade, setQuantidade] = useState(plano?.metas?.reduce((s, m) => s + m.quantidade, 0) || 8)
  const [contexto, setContexto] = useState('')
  const [loading, setLoading] = useState(false)
  const [ideias, setIdeias] = useState<Ideia[]>([])
  const [escolhidas, setEscolhidas] = useState<Set<number>>(new Set())
  const [distribuir, setDistribuir] = useState(true)
  const [criando, setCriando] = useState(false)

  async function gerar() {
    if (!auth.currentUser) return
    setLoading(true)
    try {
      const token = await auth.currentUser.getIdToken()
      const res = await fetch('/api/conteudo/ia', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          modo: 'ideias', cliente: cliente.empresa, mes: `${MESES_PT[mes - 1]} ${ano}`, quantidade, canais,
          pilares: plano?.pilares, tomDeVoz: plano?.tomDeVoz, publicoAlvo: plano?.publicoAlvo, contexto: [contexto, plano?.notas].filter(Boolean).join('\n'),
        }),
      })
      const json = await res.json()
      if (!json.ok) throw new Error(json.erro)
      setIdeias(json.ideias || [])
      setEscolhidas(new Set((json.ideias || []).map((_: Ideia, i: number) => i)))
    } catch (e) { toast.error(`Não foi possível gerar: ${e instanceof Error ? e.message : 'erro'}`) }
    finally { setLoading(false) }
  }

  // Distribui as ideias pelos dias úteis do mês de forma uniforme.
  const datas = useMemo(() => {
    const n = escolhidas.size
    if (!n) return []
    const dias: string[] = []
    const total = new Date(ano, mes, 0).getDate()
    for (let d = 1; d <= total; d++) {
      const dt = new Date(ano, mes - 1, d)
      if (dt.getDay() !== 0) dias.push(`${ano}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`)
    }
    return Array.from({ length: n }, (_, i) => dias[Math.min(dias.length - 1, Math.floor((i * dias.length) / n))])
  }, [escolhidas, mes, ano])

  async function criar() {
    const lista = ideias.filter((_, i) => escolhidas.has(i))
    if (!lista.length) return
    setCriando(true)
    try {
      const novas: Omit<Publicacao, 'id'>[] = lista.map((ideia, i) => {
        const canal = (CANAL_POR_ID[ideia.canal as CanalId] ? ideia.canal : canais[0]) as CanalId
        const formato = (FORMATOS[ideia.formato as FormatoId] && CANAL_POR_ID[canal].formatos.includes(ideia.formato as FormatoId) ? ideia.formato : CANAL_POR_ID[canal].formatos[0]) as FormatoId
        return {
          clienteId: cliente.id!, clienteNome: cliente.empresa, titulo: ideia.titulo, canais: [canal], formato,
          status: distribuir ? 'RASCUNHO' : 'IDEIA', data: distribuir ? datas[i] : undefined, hora: distribuir ? '12:00' : undefined,
          pilar: ideia.pilar || undefined, notasInternas: ideia.descricao, hashtags: plano?.hashtagsPadrao,
          checklist: (plano?.checklistPadrao?.length ? plano.checklistPadrao : CHECKLIST_PADRAO).map(texto => ({ id: gerarId('ck'), texto, feito: false })),
          media: [], comentarios: [],
        }
      })
      await publicacoesService.criarVarias(novas)
      onCriadas(novas as Publicacao[])
      toast.success(`${novas.length} publicações criadas`)
      onClose()
    } catch (e) { console.error(e); toast.error('Erro ao criar publicações') }
    finally { setCriando(false) }
  }

  return (
    <Modal titulo={<><Sparkles size={14} style={{ color: 'var(--accent-purple)' }} /> Ideias com IA — {cliente.empresa} · {MESES_PT[mes - 1]}</>} onClose={onClose} largura={680}
      rodape={ideias.length ? <>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-muted)', marginRight: 'auto' }}>
          <input type="checkbox" checked={distribuir} onChange={e => setDistribuir(e.target.checked)} /> Distribuir pelas datas do mês (senão vão para o banco de ideias)
        </label>
        <button onClick={() => setIdeias([])} className="btn btn-ghost">Voltar</button>
        <button onClick={criar} disabled={criando || !escolhidas.size} className="btn btn-primary">{criando && <Loader2 size={12} className="animate-spin" />} Criar {escolhidas.size} publicações</button>
      </> : <>
        <button onClick={onClose} className="btn btn-ghost">Cancelar</button>
        <button onClick={gerar} disabled={loading || !canais.length} className="btn btn-primary">{loading ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} Gerar ideias</button>
      </>}>
      {!ideias.length ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={labelStyle}>Canais</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {CANAIS.map(c => {
                const ativo = canais.includes(c.id)
                return <button key={c.id} onClick={() => setCanais(ativo ? canais.filter(x => x !== c.id) : [...canais, c.id])}
                  style={{ fontSize: 11, padding: '4px 10px', borderRadius: 20, cursor: 'pointer', border: `1px solid ${ativo ? c.cor : 'var(--border-subtle)'}`, backgroundColor: ativo ? `color-mix(in srgb, ${c.cor} 15%, transparent)` : 'var(--bg-input)', color: ativo ? c.cor : 'var(--text-muted)' }}>{c.label}</button>
              })}
            </div>
          </div>
          <div><label style={labelStyle}>Quantidade de ideias</label><input className="input" type="number" min={1} max={30} value={quantidade} onChange={e => setQuantidade(Number(e.target.value))} style={{ width: 100 }} /></div>
          <div><label style={labelStyle}>Contexto do mês (promoções, eventos, lançamentos…)</label><textarea className="input" rows={4} value={contexto} onChange={e => setContexto(e.target.value)} placeholder="ex: campanha de Natal com 20% desconto, abertura de nova loja dia 15…" /></div>
          {plano ? (
            <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>Vai usar também os pilares, tom de voz e público-alvo do plano de conteúdo do cliente.</div>
          ) : (
            <div style={{ fontSize: 11, color: 'var(--accent-amber)' }}>Dica: define o plano de conteúdo do cliente (pilares, tom de voz) para ideias mais certeiras.</div>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {ideias.map((ideia, i) => {
            const canal = CANAL_POR_ID[ideia.canal as CanalId]
            const ativo = escolhidas.has(i)
            return (
              <label key={i} style={{ display: 'flex', gap: 10, padding: 10, borderRadius: 8, cursor: 'pointer', border: `1px solid ${ativo ? 'var(--brand)' : 'var(--border-subtle)'}`, backgroundColor: ativo ? 'var(--pill-blue-bg)' : 'var(--bg-input)' }}>
                <input type="checkbox" checked={ativo} onChange={() => { const s = new Set(escolhidas); if (s.has(i)) s.delete(i); else s.add(i); setEscolhidas(s) }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 3 }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>{ideia.titulo}</span>
                    {canal && <span className="pill" style={{ backgroundColor: `color-mix(in srgb, ${canal.cor} 15%, transparent)`, color: canal.cor }}>{canal.label}</span>}
                    <span className="pill pill-gray">{FORMATOS[ideia.formato as FormatoId]?.label || ideia.formato}</span>
                    {ideia.pilar && <span className="pill pill-purple">{ideia.pilar}</span>}
                    {distribuir && ativo && <span style={{ fontSize: 10, color: 'var(--text-faint)' }}>{formatarDataCurta(datas[Array.from(escolhidas).sort((a, b) => a - b).indexOf(i)])}</span>}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{ideia.descricao}</div>
                </div>
              </label>
            )
          })}
        </div>
      )}
    </Modal>
  )
}
