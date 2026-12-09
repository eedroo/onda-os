'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { Loader2, CheckCircle2, MessageSquareWarning, Check, PencilLine } from 'lucide-react'
import {
  aprovacoesService, CANAL_POR_ID, FORMATOS, MESES_PT, formatarDataCurta,
  type AprovacaoLink, type PublicacaoSnapshot, type DecisaoCliente,
} from '@/lib/conteudo'
import { PostMockup } from '@/components/conteudo/PostMockup'
import { MediaPreview } from '@/components/conteudo/MediaPreview'

export default function AprovacaoPublicaPage() {
  const { token } = useParams<{ token: string }>()
  const [link, setLink] = useState<AprovacaoLink | null>(null)
  const [loading, setLoading] = useState(true)
  const [naoEncontrado, setNaoEncontrado] = useState(false)

  useEffect(() => {
    aprovacoesService.getByToken(token)
      .then(l => { if (l) setLink(l); else setNaoEncontrado(true) })
      .catch(e => { console.error(e); setNaoEncontrado(true) })
      .finally(() => setLoading(false))
  }, [token])

  async function responder(pubId: string, decisao: DecisaoCliente, comentario: string) {
    if (!link) return
    const resposta = { decisao, comentario: comentario.trim() || undefined, data: new Date().toISOString() }
    await aprovacoesService.responder(token, pubId, JSON.parse(JSON.stringify(resposta)))
    const respostas = { ...link.respostas, [pubId]: { ...resposta, sincronizado: false } }
    const completo = link.publicacoes.every(p => respostas[p.id])
    if (completo && link.status !== 'RESPONDIDO') await aprovacoesService.concluir(token).catch(() => {})
    setLink({ ...link, respostas, status: completo ? 'RESPONDIDO' : link.status })
  }

  if (loading) return <div style={{ display: 'flex', minHeight: '100vh', alignItems: 'center', justifyContent: 'center' }}><Loader2 size={20} className="animate-spin" style={{ color: 'var(--accent-blue)' }} /></div>
  if (naoEncontrado || !link) {
    return (
      <div style={{ display: 'flex', minHeight: '100vh', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <div className="card" style={{ padding: 28, maxWidth: 420, textAlign: 'center' }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 6 }}>Link não encontrado</div>
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Este link de aprovação não existe ou foi removido. Pede um novo link à equipa.</div>
        </div>
      </div>
    )
  }

  const total = link.publicacoes.length
  const respondidas = link.publicacoes.filter(p => link.respostas?.[p.id]).length
  const aprovadas = link.publicacoes.filter(p => link.respostas?.[p.id]?.decisao === 'APROVADO').length

  return (
    <div style={{ minHeight: '100vh', backgroundColor: 'var(--bg-base)', padding: '32px 16px 60px' }}>
      <div style={{ maxWidth: 980, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div className="card" style={{ padding: 22 }}>
          <div style={{ fontSize: 11, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Aprovação de conteúdos</div>
          <div style={{ fontSize: 22, fontWeight: 600, color: 'var(--text-primary)', marginTop: 4 }}>{link.clienteNome} · {MESES_PT[link.mes - 1]} {link.ano}</div>
          {link.mensagem && <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginTop: 10, whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{link.mensagem}</div>}
          <div style={{ marginTop: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)', marginBottom: 5 }}>
              <span>{respondidas} de {total} revistas · {aprovadas} aprovadas</span>
              <span>{Math.round((respondidas / Math.max(total, 1)) * 100)}%</span>
            </div>
            <div style={{ height: 6, borderRadius: 3, backgroundColor: 'var(--bg-input)', overflow: 'hidden' }}>
              <div style={{ width: `${(respondidas / Math.max(total, 1)) * 100}%`, height: '100%', backgroundColor: 'var(--accent-green)', transition: 'width 0.3s' }} />
            </div>
          </div>
          {respondidas === total && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 14, padding: 12, borderRadius: 8, backgroundColor: 'var(--pill-green-bg)', color: 'var(--accent-green)', fontSize: 13 }}>
              <CheckCircle2 size={16} /> Obrigado! Revisão concluída — a equipa já recebeu as tuas respostas. Podes alterar qualquer resposta até a publicação sair.
            </div>
          )}
        </div>

        {link.publicacoes.map(p => (
          <CartaoAprovacao key={p.id} pub={p} clienteNome={link.clienteNome} resposta={link.respostas?.[p.id]} onResponder={(d, c) => responder(p.id, d, c)} />
        ))}

        <div style={{ textAlign: 'center', fontSize: 11, color: 'var(--text-faint)' }}>Onda Digital</div>
      </div>
    </div>
  )
}

function CartaoAprovacao({ pub, clienteNome, resposta, onResponder }: {
  pub: PublicacaoSnapshot
  clienteNome: string
  resposta?: { decisao: DecisaoCliente; comentario?: string }
  onResponder: (d: DecisaoCliente, comentario: string) => Promise<void>
}) {
  const [canal, setCanal] = useState(pub.canais[0])
  const [comentario, setComentario] = useState(resposta?.comentario || '')
  const [pedirAlteracao, setPedirAlteracao] = useState(false)
  const [editar, setEditar] = useState(!resposta)
  const [enviando, setEnviando] = useState(false)
  const [mediaAberta, setMediaAberta] = useState(false)

  async function enviar(d: DecisaoCliente) {
    if (d === 'ALTERACOES' && !comentario.trim()) return
    setEnviando(true)
    try { await onResponder(d, comentario); setEditar(false); setPedirAlteracao(false) }
    catch (e) { console.error(e); alert('Não foi possível enviar. Tenta novamente.') }
    finally { setEnviando(false) }
  }

  const corBorda = resposta?.decisao === 'APROVADO' ? 'var(--accent-green)' : resposta?.decisao === 'ALTERACOES' ? 'var(--accent-amber)' : 'var(--border-subtle)'
  const temPreviewDrive = (pub.media || []).some(m => m.tipo === 'drive_pasta' || m.tipo === 'video' || m.tipo === 'youtube' || m.tipo === 'drive_ficheiro')

  return (
    <div className="card onda-grid-stack" style={{ padding: 18, display: 'grid', gridTemplateColumns: 'minmax(0, 360px) minmax(0, 1fr)', gap: 22, borderColor: corBorda, borderWidth: resposta ? 2 : 1 }}>
      <div>
        {pub.canais.length > 1 && (
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 8 }}>
            {pub.canais.map(c => (
              <button key={c} onClick={() => setCanal(c)} style={{ fontSize: 11, padding: '3px 9px', borderRadius: 12, cursor: 'pointer', border: `1px solid ${canal === c ? CANAL_POR_ID[c].cor : 'var(--border-subtle)'}`, backgroundColor: canal === c ? `color-mix(in srgb, ${CANAL_POR_ID[c].cor} 14%, transparent)` : 'transparent', color: canal === c ? CANAL_POR_ID[c].cor : 'var(--text-muted)' }}>{CANAL_POR_ID[c].label}</button>
            ))}
          </div>
        )}
        <PostMockup key={canal} canal={canal} formato={pub.formato} clienteNome={clienteNome} copy={pub.copy} hashtags={pub.hashtags} cta={pub.cta} media={pub.media} />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
        <div>
          <div style={{ fontSize: 12, color: 'var(--text-faint)', textTransform: 'capitalize' }}>{formatarDataCurta(pub.data)}{pub.hora ? ` · ${pub.hora}` : ''}</div>
          <div style={{ fontSize: 17, fontWeight: 600, color: 'var(--text-primary)', marginTop: 2 }}>{pub.titulo}</div>
          <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
            {pub.canais.map(c => <span key={c} className="pill" style={{ backgroundColor: `color-mix(in srgb, ${CANAL_POR_ID[c].cor} 14%, transparent)`, color: CANAL_POR_ID[c].cor }}>{CANAL_POR_ID[c].label}</span>)}
            <span className="pill pill-gray">{FORMATOS[pub.formato]?.icon} {FORMATOS[pub.formato]?.label}</span>
          </div>
        </div>

        {pub.copy && (
          <div>
            <div style={{ fontSize: 10, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4 }}>Texto</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap', lineHeight: 1.5, padding: 12, borderRadius: 8, backgroundColor: 'var(--bg-input)' }}>
              {pub.copy}{pub.hashtags ? <><br /><br /><span style={{ color: 'var(--accent-blue)' }}>{pub.hashtags}</span></> : null}
            </div>
          </div>
        )}

        {temPreviewDrive && (
          <div>
            <button onClick={() => setMediaAberta(v => !v)} className="btn btn-ghost">{mediaAberta ? 'Esconder' : 'Ver'} ficheiros / vídeos em tamanho real</button>
            {mediaAberta && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>
                {(pub.media || []).map(m => <MediaPreview key={m.id} item={m} altura={m.tipo === 'imagem' ? 320 : 360} />)}
              </div>
            )}
          </div>
        )}

        <div style={{ marginTop: 'auto', paddingTop: 8, borderTop: '1px solid var(--border-subtle)' }}>
          {resposta && !editar ? (
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: resposta.decisao === 'APROVADO' ? 'var(--accent-green)' : 'var(--accent-amber)' }}>
                  {resposta.decisao === 'APROVADO' ? <><CheckCircle2 size={15} /> Aprovado</> : <><MessageSquareWarning size={15} /> Alterações pedidas</>}
                </div>
                {resposta.comentario && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4, whiteSpace: 'pre-wrap' }}>“{resposta.comentario}”</div>}
              </div>
              <button onClick={() => { setEditar(true); setPedirAlteracao(resposta.decisao === 'ALTERACOES') }} className="btn btn-ghost"><PencilLine size={12} /> Alterar resposta</button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(pedirAlteracao || comentario) && (
                <textarea className="input" rows={3} value={comentario} onChange={e => setComentario(e.target.value)}
                  placeholder={pedirAlteracao ? 'Descreve as alterações que pretendes… *' : 'Comentário (opcional)'} style={{ resize: 'vertical', fontSize: 13 }} autoFocus={pedirAlteracao} />
              )}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button onClick={() => enviar('APROVADO')} disabled={enviando} className="btn" style={{ backgroundColor: 'var(--accent-green)', borderColor: 'var(--accent-green)', color: '#fff', fontSize: 13, padding: '8px 16px' }}>
                  {enviando ? <Loader2 size={13} className="animate-spin" /> : <Check size={14} />} Aprovar
                </button>
                {pedirAlteracao ? (
                  <button onClick={() => enviar('ALTERACOES')} disabled={enviando || !comentario.trim()} className="btn" style={{ backgroundColor: 'var(--accent-amber)', borderColor: 'var(--accent-amber)', color: '#fff', fontSize: 13, padding: '8px 16px', opacity: comentario.trim() ? 1 : 0.6 }}>
                    Enviar pedido de alteração
                  </button>
                ) : (
                  <button onClick={() => setPedirAlteracao(true)} className="btn btn-ghost" style={{ fontSize: 13, padding: '8px 16px' }}><MessageSquareWarning size={14} /> Pedir alterações</button>
                )}
                {resposta && <button onClick={() => { setEditar(false); setPedirAlteracao(false); setComentario(resposta.comentario || '') }} className="btn btn-ghost" style={{ fontSize: 13 }}>Cancelar</button>}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
