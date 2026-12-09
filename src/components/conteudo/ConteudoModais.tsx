'use client'

import { useState, type CSSProperties, type ReactNode } from 'react'
import { toast } from 'sonner'
import { X, Loader2, Plus, Trash2 } from 'lucide-react'
import type { Cliente } from '@/lib/db'
import {
  CANAIS, CANAL_POR_ID, CHECKLIST_PADRAO, planosConteudoService,
  type PlanoConteudo, type CanalId, type MetaCanal,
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
