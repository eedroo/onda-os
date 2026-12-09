'use client'

import { useMemo, useState, type CSSProperties } from 'react'
import { toast } from 'sonner'
import {
  X, Loader2, Trash2, Copy, Sparkles, Plus, ArrowUp, ArrowDown, Link2, Check,
  MessageSquare, ListChecks, FileText, Image as ImageIcon, StickyNote, ExternalLink, CopyPlus,
} from 'lucide-react'
import { auth } from '@/lib/firebase'
import { useAuth } from '@/lib/auth'
import type { Cliente, Usuario } from '@/lib/db'
import {
  CANAIS, CANAL_POR_ID, FORMATOS, STATUS_PUBLICACAO, CHECKLIST_PADRAO,
  publicacoesService, detetarMedia, gerarId, copyDoCanal,
  type Publicacao, type PlanoConteudo, type CanalId, type FormatoId, type PublicacaoStatus, type MediaItem,
} from '@/lib/conteudo'
import { DatePicker } from '@/components/ui/DatePicker'
import { MediaPreview, MEDIA_TIPO_LABEL } from './MediaPreview'
import { PostMockup } from './PostMockup'

const labelStyle: CSSProperties = { fontSize: 10, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: 6 }

type Aba = 'conteudo' | 'media' | 'checklist' | 'comentarios' | 'notas'

export function PublicacaoEditor({
  inicial, clientes, planos, usuarios, onClose, onSaved, onDeleted,
}: {
  inicial: Partial<Publicacao>
  clientes: Cliente[]
  planos: Record<string, PlanoConteudo>
  usuarios: Usuario[]
  onClose: () => void
  onSaved: (p: Publicacao, novo: boolean) => void
  onDeleted: (id: string) => void
}) {
  const { perfil } = useAuth()
  const novo = !inicial.id
  const [pub, setPub] = useState<Partial<Publicacao>>(() => {
    const plano = inicial.clienteId ? planos[inicial.clienteId] : undefined
    return {
      canais: ['instagram'], formato: 'post', status: 'RASCUNHO', media: [], comentarios: [],
      checklist: novo ? (plano?.checklistPadrao?.length ? plano.checklistPadrao : CHECKLIST_PADRAO).map(texto => ({ id: gerarId('ck'), texto, feito: false })) : [],
      hashtags: novo ? plano?.hashtagsPadrao : undefined,
      ...inicial,
    }
  })
  const [aba, setAba] = useState<Aba>('conteudo')
  const [canalCopy, setCanalCopy] = useState<CanalId | 'geral'>('geral')
  const [canalPreview, setCanalPreview] = useState<CanalId>((inicial.canais?.[0]) || 'instagram')
  const [novoLink, setNovoLink] = useState('')
  const [novoItem, setNovoItem] = useState('')
  const [novoComentario, setNovoComentario] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [confirmarApagar, setConfirmarApagar] = useState(false)
  const [iaLoading, setIaLoading] = useState(false)
  const [variacoes, setVariacoes] = useState<{ copy: string; hashtags: string; cta: string }[]>([])

  const cliente = clientes.find(c => c.id === pub.clienteId)
  const plano = pub.clienteId ? planos[pub.clienteId] : undefined
  const canais = pub.canais || []
  const formatosDisponiveis = useMemo(() => {
    const set = new Set<FormatoId>()
    canais.forEach(c => CANAL_POR_ID[c].formatos.forEach(f => set.add(f)))
    return set.size ? Array.from(set) : (Object.keys(FORMATOS) as FormatoId[])
  }, [canais])

  function set<K extends keyof Publicacao>(k: K, v: Publicacao[K]) { setPub(p => ({ ...p, [k]: v })) }

  function toggleCanal(id: CanalId) {
    const atual = pub.canais || []
    const proximo = atual.includes(id) ? atual.filter(c => c !== id) : [...atual, id]
    set('canais', proximo)
    if (proximo.length && !proximo.includes(canalPreview)) setCanalPreview(proximo[0])
    if (!atual.includes(id)) setCanalPreview(id)
    if (canalCopy !== 'geral' && !proximo.includes(canalCopy)) setCanalCopy('geral')
  }

  const copyAtual = canalCopy === 'geral' ? (pub.copy || '') : (pub.copyPorCanal?.[canalCopy] ?? '')
  function setCopyAtual(v: string) {
    if (canalCopy === 'geral') set('copy', v)
    else set('copyPorCanal', { ...(pub.copyPorCanal || {}), [canalCopy]: v })
  }
  const textoTotal = `${copyAtual}${pub.hashtags ? `\n\n${pub.hashtags}` : ''}`
  const limites = (canalCopy === 'geral' ? canais : [canalCopy]).map(c => CANAL_POR_ID[c]).filter(c => c.limiteCopy)
  const limiteMin = limites.length ? Math.min(...limites.map(c => c.limiteCopy!)) : null
  const nHashtags = (pub.hashtags || '').split(/\s+/).filter(h => h.startsWith('#')).length

  function adicionarMedia() {
    const urls = novoLink.split(/\s+/).map(s => s.trim()).filter(Boolean)
    const validos: MediaItem[] = []
    for (const url of urls) {
      try { new URL(url) } catch { toast.error(`Link inválido: ${url.slice(0, 40)}`); continue }
      validos.push({ id: gerarId('m'), tipo: detetarMedia(url), url })
    }
    if (!validos.length) return
    set('media', [...(pub.media || []), ...validos])
    setNovoLink('')
  }
  function moverMedia(i: number, dir: -1 | 1) {
    const lista = [...(pub.media || [])]
    const j = i + dir
    if (j < 0 || j >= lista.length) return
    ;[lista[i], lista[j]] = [lista[j], lista[i]]
    set('media', lista)
  }

  async function gerarCopyIA() {
    if (!pub.titulo?.trim()) { toast.error('Escreve primeiro o título/tema da publicação'); return }
    if (!auth.currentUser) return
    setIaLoading(true)
    setVariacoes([])
    try {
      const token = await auth.currentUser.getIdToken()
      const res = await fetch('/api/conteudo/ia', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          modo: 'copy', cliente: cliente?.empresa || pub.clienteNome || '', titulo: pub.titulo,
          briefing: [pub.notasInternas, pub.copy].filter(Boolean).join('\n'),
          canais: (canalCopy === 'geral' ? canais : [canalCopy]).map(c => CANAL_POR_ID[c].label),
          formato: FORMATOS[pub.formato as FormatoId]?.label, pilar: pub.pilar,
          tomDeVoz: plano?.tomDeVoz, publicoAlvo: plano?.publicoAlvo, cta: pub.cta,
        }),
      })
      const json = await res.json()
      if (!json.ok) throw new Error(json.erro)
      setVariacoes(json.variacoes || [])
    } catch (e) {
      toast.error(`Não foi possível gerar: ${e instanceof Error ? e.message : 'erro'}`)
    } finally { setIaLoading(false) }
  }

  function adicionarComentario() {
    if (!novoComentario.trim()) return
    set('comentarios', [...(pub.comentarios || []), {
      id: gerarId('c'), autor: perfil?.nome || 'Equipa', texto: novoComentario.trim(), origem: 'equipa', data: new Date().toISOString(),
    }])
    setNovoComentario('')
  }

  const valido = !!pub.clienteId && !!pub.titulo?.trim() && canais.length > 0

  async function guardar(fechar = true) {
    if (!valido) { toast.error('Preenche cliente, título e pelo menos um canal'); return }
    setSalvando(true)
    try {
      const dados = {
        ...pub,
        clienteNome: cliente?.empresa || pub.clienteNome || '',
        titulo: pub.titulo!.trim(),
        formato: formatosDisponiveis.includes(pub.formato as FormatoId) ? pub.formato : formatosDisponiveis[0],
      } as Publicacao
      if (novo) {
        const { id: _i, ...semId } = dados
        const id = await publicacoesService.create(semId)
        onSaved({ ...dados, id }, true)
      } else {
        await publicacoesService.update(pub.id!, dados)
        onSaved(dados, false)
      }
      toast.success('Publicação guardada')
      if (fechar) onClose()
    } catch (e) {
      console.error(e)
      toast.error('Erro ao guardar')
    } finally { setSalvando(false) }
  }

  async function duplicar() {
    if (!valido) return
    const { id: _i, createdAt: _c, updatedAt: _u, comentarios: _cm, ...resto } = pub as Publicacao
    const copia = { ...resto, titulo: `${pub.titulo} (cópia)`, status: 'RASCUNHO' as PublicacaoStatus, comentarios: [], clienteNome: cliente?.empresa || pub.clienteNome || '' }
    const id = await publicacoesService.create(copia)
    onSaved({ ...copia, id }, true)
    toast.success('Publicação duplicada')
  }

  async function apagar() {
    if (!pub.id) return
    await publicacoesService.delete(pub.id)
    onDeleted(pub.id)
    toast.success('Publicação apagada')
    onClose()
  }

  function copiarTexto() {
    const t = `${copyDoCanal(pub as Publicacao, canalPreview)}${pub.hashtags ? `\n\n${pub.hashtags}` : ''}`
    navigator.clipboard.writeText(t).then(() => toast.success('Copy copiada'))
  }

  const checklist = pub.checklist || []
  const feitos = checklist.filter(c => c.feito).length

  const abas: { id: Aba; label: string; icon: typeof FileText; badge?: string }[] = [
    { id: 'conteudo', label: 'Conteúdo', icon: FileText },
    { id: 'media', label: 'Media', icon: ImageIcon, badge: pub.media?.length ? String(pub.media.length) : undefined },
    { id: 'checklist', label: 'Checklist', icon: ListChecks, badge: checklist.length ? `${feitos}/${checklist.length}` : undefined },
    { id: 'comentarios', label: 'Comentários', icon: MessageSquare, badge: pub.comentarios?.length ? String(pub.comentarios.length) : undefined },
    { id: 'notas', label: 'Notas', icon: StickyNote },
  ]

  return (
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 900, padding: 16 }} onClick={onClose}>
      <div className="card" style={{ width: 'min(1100px, 98vw)', height: 'min(860px, 94vh)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }} onClick={e => e.stopPropagation()}>
        {/* Cabeçalho */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderBottom: '1px solid var(--border-subtle)' }}>
          <input className="input" value={pub.titulo || ''} onChange={e => set('titulo', e.target.value)} placeholder="Título / tema da publicação *"
            style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', backgroundColor: 'transparent', border: '1px solid transparent', flex: 1 }} autoFocus={novo} />
          <select className="select" value={pub.status} onChange={e => set('status', e.target.value as PublicacaoStatus)} style={{ width: 180 }}>
            {STATUS_PUBLICACAO.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-faint)' }}><X size={18} /></button>
        </div>

        <div className="onda-grid-stack" style={{ flex: 1, display: 'grid', gridTemplateColumns: '1.35fr 1fr', minHeight: 0, overflow: 'auto' }}>
          {/* Coluna esquerda — formulário */}
          <div style={{ padding: 16, overflowY: 'auto', borderRight: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="onda-grid-stack" style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 0.8fr', gap: 10 }}>
              <div>
                <label style={labelStyle}>Cliente *</label>
                <select className="select" value={pub.clienteId || ''} onChange={e => set('clienteId', e.target.value)} disabled={!novo && !!pub.clienteId}>
                  <option value="">Selecionar…</option>
                  {clientes.map(c => <option key={c.id} value={c.id}>{c.empresa}</option>)}
                </select>
              </div>
              <div><label style={labelStyle}>Data</label><DatePicker value={pub.data} onChange={v => set('data', v || undefined)} placeholder="Banco de ideias" /></div>
              <div><label style={labelStyle}>Hora</label><input className="input" type="time" value={pub.hora || ''} onChange={e => set('hora', e.target.value || undefined)} /></div>
            </div>

            <div>
              <label style={labelStyle}>Canais *</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {CANAIS.map(c => {
                  const ativo = canais.includes(c.id)
                  return (
                    <button key={c.id} type="button" onClick={() => toggleCanal(c.id)} style={{
                      fontSize: 11, padding: '4px 10px', borderRadius: 20, cursor: 'pointer',
                      border: `1px solid ${ativo ? c.cor : 'var(--border-subtle)'}`,
                      backgroundColor: ativo ? `color-mix(in srgb, ${c.cor} 15%, transparent)` : 'var(--bg-input)',
                      color: ativo ? c.cor : 'var(--text-muted)', fontWeight: ativo ? 600 : 400,
                    }}>{c.label}</button>
                  )
                })}
              </div>
            </div>

            <div className="onda-grid-stack" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
              <div>
                <label style={labelStyle}>Formato</label>
                <select className="select" value={formatosDisponiveis.includes(pub.formato as FormatoId) ? pub.formato : formatosDisponiveis[0]} onChange={e => set('formato', e.target.value as FormatoId)}>
                  {formatosDisponiveis.map(f => <option key={f} value={f}>{FORMATOS[f].icon} {FORMATOS[f].label}</option>)}
                </select>
              </div>
              <div>
                <label style={labelStyle}>Pilar</label>
                <input className="input" list="pilares-conteudo" value={pub.pilar || ''} onChange={e => set('pilar', e.target.value || undefined)} placeholder="ex: Educativo" />
                <datalist id="pilares-conteudo">{(plano?.pilares || []).map(p => <option key={p} value={p} />)}</datalist>
              </div>
              <div>
                <label style={labelStyle}>Responsável</label>
                <select className="select" value={pub.responsavel || ''} onChange={e => set('responsavel', e.target.value || undefined)}>
                  <option value="">—</option>
                  {usuarios.filter(u => u.role !== 'PENDENTE').map(u => <option key={u.id} value={u.nome}>{u.nome}</option>)}
                </select>
              </div>
            </div>

            {/* Abas */}
            <div style={{ display: 'flex', gap: 2, borderBottom: '1px solid var(--border-subtle)', overflowX: 'auto', flexShrink: 0 }}>
              {abas.map(a => (
                <button key={a.id} type="button" onClick={() => setAba(a.id)} style={{
                  display: 'flex', alignItems: 'center', gap: 5, padding: '7px 10px', fontSize: 12, cursor: 'pointer',
                  background: 'none', border: 'none', borderBottom: `2px solid ${aba === a.id ? 'var(--brand)' : 'transparent'}`,
                  color: aba === a.id ? 'var(--text-primary)' : 'var(--text-muted)', fontWeight: aba === a.id ? 500 : 400, whiteSpace: 'nowrap',
                }}>
                  <a.icon size={12} /> {a.label}
                  {a.badge && <span className="pill pill-gray">{a.badge}</span>}
                </button>
              ))}
            </div>

            {aba === 'conteudo' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6, gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      <ChipCopy ativo={canalCopy === 'geral'} onClick={() => setCanalCopy('geral')} label="Copy geral" />
                      {canais.length > 1 && canais.map(c => (
                        <ChipCopy key={c} ativo={canalCopy === c} onClick={() => setCanalCopy(c)} label={CANAL_POR_ID[c].label} cor={CANAL_POR_ID[c].cor}
                          marcado={!!pub.copyPorCanal?.[c]?.trim()} />
                      ))}
                    </div>
                    <button type="button" onClick={gerarCopyIA} disabled={iaLoading} className="btn btn-ghost" style={{ color: 'var(--accent-purple)' }}>
                      {iaLoading ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} Gerar com IA
                    </button>
                  </div>
                  <textarea className="input" rows={9} value={copyAtual} onChange={e => setCopyAtual(e.target.value)}
                    placeholder={canalCopy === 'geral' ? 'Escreve a copy da publicação…' : `Copy específica para ${CANAL_POR_ID[canalCopy].label} (vazio = usa a copy geral)`}
                    style={{ resize: 'vertical', lineHeight: 1.5 }} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-faint)', marginTop: 4 }}>
                    <span>{nHashtags} hashtags · {copyAtual.split(/\s+/).filter(Boolean).length} palavras</span>
                    <span style={{ color: limiteMin && textoTotal.length > limiteMin ? 'var(--accent-red)' : undefined }}>
                      {textoTotal.length}{limiteMin ? ` / ${limiteMin.toLocaleString('pt-PT')}` : ''} caracteres
                    </span>
                  </div>
                </div>

                {variacoes.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 10, borderRadius: 8, backgroundColor: 'var(--pill-purple-bg)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent-purple)' }}>Sugestões da IA — clica para usar</span>
                      <button type="button" onClick={() => setVariacoes([])} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--accent-purple)' }}><X size={12} /></button>
                    </div>
                    {variacoes.map((v, i) => (
                      <button key={i} type="button" onClick={() => { setCopyAtual(v.copy); set('hashtags', v.hashtags); if (!pub.cta) set('cta', v.cta); setVariacoes([]) }}
                        style={{ textAlign: 'left', fontSize: 11, padding: 10, borderRadius: 6, border: '1px solid var(--border-subtle)', backgroundColor: 'var(--bg-card)', color: 'var(--text-secondary)', cursor: 'pointer', whiteSpace: 'pre-wrap', lineHeight: 1.45 }}>
                        {v.copy}
                        <div style={{ marginTop: 6, color: 'var(--accent-blue)' }}>{v.hashtags}</div>
                        <div style={{ marginTop: 4, color: 'var(--text-faint)' }}>CTA: {v.cta}</div>
                      </button>
                    ))}
                  </div>
                )}

                <div><label style={labelStyle}>Hashtags</label><textarea className="input" rows={2} value={pub.hashtags || ''} onChange={e => set('hashtags', e.target.value)} placeholder="#marketing #portugal" style={{ resize: 'vertical' }} /></div>
                <div className="onda-grid-stack" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div><label style={labelStyle}>CTA</label><input className="input" value={pub.cta || ''} onChange={e => set('cta', e.target.value)} placeholder="ex: Reserva já" /></div>
                  <div><label style={labelStyle}>Link de destino</label><input className="input" value={pub.linkDestino || ''} onChange={e => set('linkDestino', e.target.value)} placeholder="https://…" /></div>
                </div>
                <div className="onda-grid-stack" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div><label style={labelStyle}>Campanha</label><input className="input" value={pub.campanha || ''} onChange={e => set('campanha', e.target.value || undefined)} placeholder="ex: Black Friday" /></div>
                  <div><label style={labelStyle}>Link da publicação (após publicar)</label><input className="input" value={pub.linkPublicado || ''} onChange={e => set('linkPublicado', e.target.value || undefined)} placeholder="https://instagram.com/p/…" /></div>
                </div>
              </div>
            )}

            {aba === 'media' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <label style={labelStyle}>Pasta / ficheiro principal no Google Drive</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input className="input" value={pub.driveUrl || ''} onChange={e => set('driveUrl', e.target.value || undefined)} placeholder="https://drive.google.com/drive/folders/…" />
                    {pub.driveUrl && <a href={pub.driveUrl} target="_blank" rel="noreferrer" className="btn btn-ghost"><ExternalLink size={12} /></a>}
                  </div>
                  {!pub.driveUrl && cliente?.driveUrl && (
                    <button type="button" onClick={() => set('driveUrl', cliente.driveUrl)} className="btn btn-ghost" style={{ marginTop: 6, fontSize: 11 }}>Usar a pasta Drive do cliente</button>
                  )}
                </div>

                <div>
                  <label style={labelStyle}>Adicionar imagens / vídeos (links)</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input className="input" value={novoLink} onChange={e => setNovoLink(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); adicionarMedia() } }}
                      placeholder="Cola um ou mais links: Drive, imagem, vídeo, YouTube…" />
                    <button type="button" onClick={adicionarMedia} className="btn btn-primary"><Plus size={12} /> Adicionar</button>
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-faint)', marginTop: 5, lineHeight: 1.5 }}>
                    Dica: no Google Drive, clica com o botão direito no ficheiro → <b>Partilhar → Copiar link</b> e garante que o acesso está em
                    “Qualquer pessoa com o link”, caso contrário a pré-visualização não aparece. Cada imagem do carrossel é um link.
                  </div>
                </div>

                {(pub.media || []).length === 0 && (
                  <div style={{ fontSize: 12, color: 'var(--text-faint)', textAlign: 'center', padding: 24, border: '1px dashed var(--border-subtle)', borderRadius: 8 }}>
                    Ainda sem media
                  </div>
                )}
                {(pub.media || []).map((m, i) => (
                  <div key={m.id} style={{ padding: 10, border: '1px solid var(--border-subtle)', borderRadius: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                      <span className="pill pill-blue">{i + 1}</span>
                      <span className="pill pill-gray">{MEDIA_TIPO_LABEL[m.tipo]}</span>
                      <input className="input" value={m.label || ''} placeholder="Legenda (opcional)" style={{ padding: '3px 8px', fontSize: 11 }}
                        onChange={e => set('media', (pub.media || []).map(x => x.id === m.id ? { ...x, label: e.target.value } : x))} />
                      <button type="button" onClick={() => moverMedia(i, -1)} className="btn btn-ghost" style={{ padding: 4 }} title="Subir"><ArrowUp size={11} /></button>
                      <button type="button" onClick={() => moverMedia(i, 1)} className="btn btn-ghost" style={{ padding: 4 }} title="Descer"><ArrowDown size={11} /></button>
                      <button type="button" onClick={() => set('media', (pub.media || []).filter(x => x.id !== m.id))} className="btn btn-ghost" style={{ padding: 4, color: 'var(--accent-red)' }} title="Remover"><Trash2 size={11} /></button>
                    </div>
                    <MediaPreview item={m} altura={m.tipo === 'drive_pasta' ? 300 : 220} />
                  </div>
                ))}
              </div>
            )}

            {aba === 'checklist' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {checklist.length > 0 && (
                  <div style={{ height: 4, borderRadius: 2, backgroundColor: 'var(--bg-input)', overflow: 'hidden', marginBottom: 4 }}>
                    <div style={{ width: `${(feitos / checklist.length) * 100}%`, height: '100%', backgroundColor: 'var(--accent-green)', transition: 'width 0.2s' }} />
                  </div>
                )}
                {checklist.map(item => (
                  <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 6, backgroundColor: 'var(--bg-input)' }}>
                    <button type="button" onClick={() => set('checklist', checklist.map(c => c.id === item.id ? { ...c, feito: !c.feito } : c))}
                      style={{ width: 16, height: 16, borderRadius: 4, flexShrink: 0, cursor: 'pointer', border: `1px solid ${item.feito ? 'var(--accent-green)' : 'var(--border-strong)'}`, backgroundColor: item.feito ? 'var(--accent-green)' : 'transparent', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {item.feito && <Check size={11} />}
                    </button>
                    <span style={{ flex: 1, fontSize: 12, color: item.feito ? 'var(--text-faint)' : 'var(--text-secondary)', textDecoration: item.feito ? 'line-through' : 'none' }}>{item.texto}</span>
                    <button type="button" onClick={() => set('checklist', checklist.filter(c => c.id !== item.id))} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-faint)' }}><X size={12} /></button>
                  </div>
                ))}
                <div style={{ display: 'flex', gap: 6 }}>
                  <input className="input" value={novoItem} onChange={e => setNovoItem(e.target.value)} placeholder="Novo item…"
                    onKeyDown={e => { if (e.key === 'Enter' && novoItem.trim()) { set('checklist', [...checklist, { id: gerarId('ck'), texto: novoItem.trim(), feito: false }]); setNovoItem('') } }} />
                  <button type="button" className="btn btn-ghost" onClick={() => { if (novoItem.trim()) { set('checklist', [...checklist, { id: gerarId('ck'), texto: novoItem.trim(), feito: false }]); setNovoItem('') } }}><Plus size={12} /></button>
                </div>
              </div>
            )}

            {aba === 'comentarios' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(pub.comentarios || []).length === 0 && <div style={{ fontSize: 12, color: 'var(--text-faint)', textAlign: 'center', padding: 16 }}>Sem comentários. Os comentários do cliente na página de aprovação aparecem aqui.</div>}
                {(pub.comentarios || []).map(c => (
                  <div key={c.id} style={{ padding: '8px 10px', borderRadius: 8, backgroundColor: c.origem === 'cliente' ? 'var(--pill-amber-bg)' : 'var(--bg-input)', borderLeft: `2px solid ${c.origem === 'cliente' ? 'var(--accent-amber)' : 'var(--accent-blue)'}` }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-faint)', marginBottom: 3 }}>
                      <span><b style={{ color: 'var(--text-secondary)' }}>{c.autor}</b>{c.origem === 'cliente' ? ' · cliente' : ''}</span>
                      <span>{new Date(c.data).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>{c.texto}</div>
                  </div>
                ))}
                <div style={{ display: 'flex', gap: 6 }}>
                  <textarea className="input" rows={2} value={novoComentario} onChange={e => setNovoComentario(e.target.value)} placeholder="Escrever comentário…" style={{ resize: 'vertical' }} />
                  <button type="button" className="btn btn-primary" onClick={adicionarComentario} style={{ alignSelf: 'flex-end' }}>Enviar</button>
                </div>
              </div>
            )}

            {aba === 'notas' && (
              <div>
                <label style={labelStyle}>Notas internas / briefing de design (não são enviadas ao cliente)</label>
                <textarea className="input" rows={10} value={pub.notasInternas || ''} onChange={e => set('notasInternas', e.target.value)} placeholder="Referências, indicações para o designer, ideias de visual…" style={{ resize: 'vertical' }} />
              </div>
            )}
          </div>

          {/* Coluna direita — pré-visualização */}
          <div style={{ padding: 16, overflowY: 'auto', backgroundColor: 'var(--bg-input)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <div className="sec-title" style={{ marginBottom: 0 }}>Pré-visualização</div>
              <button type="button" onClick={copiarTexto} className="btn btn-ghost" style={{ fontSize: 11 }}><Copy size={11} /> Copiar copy</button>
            </div>
            {canais.length > 1 && (
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 10 }}>
                {canais.map(c => <ChipCopy key={c} ativo={canalPreview === c} onClick={() => setCanalPreview(c)} label={CANAL_POR_ID[c].label} cor={CANAL_POR_ID[c].cor} />)}
              </div>
            )}
            {canais.length > 0 ? (
              <PostMockup
                key={canalPreview}
                canal={canais.includes(canalPreview) ? canalPreview : canais[0]}
                formato={(pub.formato as FormatoId) || 'post'}
                clienteNome={cliente?.empresa || pub.clienteNome || 'Cliente'}
                copy={copyDoCanal(pub as Publicacao, canais.includes(canalPreview) ? canalPreview : canais[0])}
                hashtags={pub.hashtags} cta={pub.cta} media={pub.media} linkDestino={pub.linkDestino}
              />
            ) : <div style={{ fontSize: 12, color: 'var(--text-faint)', textAlign: 'center', padding: 30 }}>Escolhe pelo menos um canal</div>}
            {pub.linkPublicado && (
              <a href={pub.linkPublicado} target="_blank" rel="noreferrer" className="btn btn-ghost" style={{ marginTop: 12, width: '100%', justifyContent: 'center' }}><Link2 size={12} /> Ver publicação online</a>
            )}
          </div>
        </div>

        {/* Rodapé */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 16px', borderTop: '1px solid var(--border-subtle)', flexWrap: 'wrap' }}>
          {!novo && (confirmarApagar ? (
            <>
              <span style={{ fontSize: 12, color: 'var(--accent-red)' }}>Apagar definitivamente?</span>
              <button onClick={apagar} className="btn btn-danger">Sim, apagar</button>
              <button onClick={() => setConfirmarApagar(false)} className="btn btn-ghost">Não</button>
            </>
          ) : (
            <button onClick={() => setConfirmarApagar(true)} className="btn btn-ghost" style={{ color: 'var(--accent-red)' }}><Trash2 size={12} /> Apagar</button>
          ))}
          {!novo && <button onClick={duplicar} className="btn btn-ghost"><CopyPlus size={12} /> Duplicar</button>}
          <div style={{ flex: 1 }} />
          <button onClick={onClose} className="btn btn-ghost">Cancelar</button>
          <button onClick={() => guardar(true)} disabled={!valido || salvando} className="btn btn-primary" style={{ opacity: (!valido || salvando) ? 0.6 : 1 }}>
            {salvando && <Loader2 size={12} className="animate-spin" />} Guardar
          </button>
        </div>
      </div>
    </div>
  )
}

function ChipCopy({ ativo, onClick, label, cor, marcado }: { ativo: boolean; onClick: () => void; label: string; cor?: string; marcado?: boolean }) {
  const c = cor || 'var(--text-secondary)'
  return (
    <button type="button" onClick={onClick} style={{
      fontSize: 10, padding: '3px 8px', borderRadius: 12, cursor: 'pointer',
      border: `1px solid ${ativo ? c : 'var(--border-subtle)'}`,
      backgroundColor: ativo ? `color-mix(in srgb, ${c} 14%, transparent)` : 'var(--bg-card)',
      color: ativo ? c : 'var(--text-muted)', fontWeight: ativo ? 600 : 400,
    }}>{label}{marcado ? ' •' : ''}</button>
  )
}
