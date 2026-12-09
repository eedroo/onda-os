'use client'

import { useState } from 'react'
import { Heart, MessageCircle, Send, Bookmark, ThumbsUp, Share2, MoreHorizontal, ChevronLeft, ChevronRight, MapPin } from 'lucide-react'
import { CANAL_POR_ID, FORMATOS, type CanalId, type FormatoId, type MediaItem } from '@/lib/conteudo'
import { MediaThumb } from './MediaPreview'

// Simulação simplificada de como a publicação aparece em cada rede — serve
// para rever visualmente copy + media antes de enviar para aprovação.
export function PostMockup({
  canal, formato, clienteNome, copy, hashtags, cta, media, linkDestino,
}: {
  canal: CanalId
  formato: FormatoId
  clienteNome: string
  copy?: string
  hashtags?: string
  cta?: string
  media?: MediaItem[]
  linkDestino?: string
}) {
  const [idx, setIdx] = useState(0)
  const [expandido, setExpandido] = useState(false)
  const info = CANAL_POR_ID[canal]
  const vertical = ['reel', 'story', 'short'].includes(formato)
  const proporcao = canal === 'linkedin' || canal === 'facebook' || canal === 'google_business'
    ? (vertical ? '9 / 16' : formato === 'video' ? '16 / 9' : '1 / 1')
    : FORMATOS[formato]?.proporcao || '1 / 1'
  const lista = media || []
  const atual = lista[Math.min(idx, Math.max(lista.length - 1, 0))]
  const textoCompleto = [copy || '', hashtags ? `\n\n${hashtags}` : ''].join('')
  const longo = textoCompleto.length > 140
  const texto = !expandido && longo ? `${textoCompleto.slice(0, 140)}…` : textoCompleto
  const iniciais = clienteNome.split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase() || '··'
  const handle = clienteNome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '')

  const avatar = (
    <div style={{ width: 30, height: 30, borderRadius: '50%', flexShrink: 0, background: canal === 'instagram' ? 'linear-gradient(45deg,#f09433,#dc2743,#bc1888)' : info.cor, padding: 2 }}>
      <div style={{ width: '100%', height: '100%', borderRadius: '50%', backgroundColor: '#fff', color: '#111', fontSize: 10, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{iniciais}</div>
    </div>
  )

  const areaMedia = (
    <div style={{ position: 'relative', width: '100%', aspectRatio: proporcao, maxHeight: vertical ? 460 : undefined, backgroundColor: '#f1f1f1', overflow: 'hidden' }}>
      {atual ? <MediaThumb item={atual} style={{ objectFit: 'cover' }} /> : (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', fontSize: 11, color: '#999', padding: 12, textAlign: 'center' }}>
          Adiciona imagens/vídeos (ou um link do Drive) para ver a pré-visualização
        </div>
      )}
      {lista.length > 1 && (
        <>
          {idx > 0 && <button type="button" onClick={() => setIdx(i => i - 1)} style={setaStyle('left')}><ChevronLeft size={14} /></button>}
          {idx < lista.length - 1 && <button type="button" onClick={() => setIdx(i => i + 1)} style={setaStyle('right')}><ChevronRight size={14} /></button>}
          <div style={{ position: 'absolute', top: 8, right: 8, fontSize: 10, padding: '2px 7px', borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.6)', color: '#fff' }}>{idx + 1}/{lista.length}</div>
        </>
      )}
    </div>
  )

  const legenda = (
    <div style={{ fontSize: 12, color: '#111', whiteSpace: 'pre-wrap', lineHeight: 1.45, wordBreak: 'break-word' }}>
      {texto || <span style={{ color: '#999' }}>A copy aparece aqui…</span>}
      {longo && <button type="button" onClick={() => setExpandido(e => !e)} style={{ border: 'none', background: 'none', color: '#777', cursor: 'pointer', fontSize: 12, padding: '0 0 0 4px' }}>{expandido ? 'menos' : 'mais'}</button>}
    </div>
  )

  const moldura: React.CSSProperties = {
    width: '100%', maxWidth: 360, margin: '0 auto', backgroundColor: '#fff', color: '#111',
    borderRadius: 12, border: '1px solid #e5e5e5', overflow: 'hidden', fontFamily: 'system-ui, -apple-system, sans-serif',
  }

  if (canal === 'instagram' || canal === 'tiktok' || canal === 'pinterest' || canal === 'youtube') {
    return (
      <div style={moldura}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px' }}>
          {avatar}
          <div style={{ flex: 1, fontSize: 12, fontWeight: 600 }}>{handle || 'cliente'}</div>
          <MoreHorizontal size={16} />
        </div>
        {areaMedia}
        <div style={{ padding: '8px 10px 12px' }}>
          <div style={{ display: 'flex', gap: 12, marginBottom: 8 }}>
            <Heart size={18} /><MessageCircle size={18} /><Send size={18} />
            <div style={{ flex: 1 }} /><Bookmark size={18} />
          </div>
          <div style={{ fontSize: 12 }}><b style={{ marginRight: 5 }}>{handle || 'cliente'}</b></div>
          {legenda}
        </div>
      </div>
    )
  }

  if (canal === 'google_business') {
    return (
      <div style={moldura}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px' }}>
          <MapPin size={16} color="#34A853" />
          <div style={{ fontSize: 12, fontWeight: 600 }}>{clienteNome}</div>
        </div>
        {areaMedia}
        <div style={{ padding: 12 }}>
          {legenda}
          <div style={{ marginTop: 10, display: 'inline-block', fontSize: 12, fontWeight: 600, color: '#1a73e8', border: '1px solid #dadce0', borderRadius: 16, padding: '5px 14px' }}>{cta || 'Saber mais'}</div>
        </div>
      </div>
    )
  }

  if (canal === 'blog' || canal === 'newsletter') {
    return (
      <div style={moldura}>
        {areaMedia}
        <div style={{ padding: 14 }}>
          <div style={{ fontSize: 10, color: info.cor, fontWeight: 700, textTransform: 'uppercase', marginBottom: 6 }}>{info.label}</div>
          {legenda}
          {cta && <div style={{ marginTop: 10, display: 'inline-block', fontSize: 12, fontWeight: 600, color: '#fff', backgroundColor: info.cor, borderRadius: 6, padding: '6px 14px' }}>{cta}</div>}
        </div>
      </div>
    )
  }

  // Facebook, LinkedIn, X
  return (
    <div style={moldura}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px' }}>
        {avatar}
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 12, fontWeight: 600 }}>{clienteNome}</div>
          <div style={{ fontSize: 10, color: '#777' }}>{canal === 'x' ? `@${handle}` : 'Agora · 🌐'}</div>
        </div>
        <MoreHorizontal size={16} />
      </div>
      <div style={{ padding: '0 12px 10px' }}>{legenda}</div>
      {areaMedia}
      {linkDestino && <div style={{ padding: '6px 12px', fontSize: 10, color: '#777', backgroundColor: '#f3f3f3' }}>{linkDestino.replace(/^https?:\/\//, '').slice(0, 50)}</div>}
      <div style={{ display: 'flex', justifyContent: 'space-around', padding: '8px 0', borderTop: '1px solid #eee', color: '#555', fontSize: 11 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><ThumbsUp size={13} /> Gosto</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><MessageCircle size={13} /> Comentar</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Share2 size={13} /> Partilhar</span>
      </div>
    </div>
  )
}

function setaStyle(lado: 'left' | 'right'): React.CSSProperties {
  return {
    position: 'absolute', top: '50%', [lado]: 6, transform: 'translateY(-50%)',
    width: 24, height: 24, borderRadius: '50%', border: 'none', cursor: 'pointer',
    backgroundColor: 'rgba(255,255,255,0.9)', color: '#111',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  }
}
