/**
 * LogoMuda.tsx — a marca do portal: a muda de três folhas sobre o solo, o
 * mesmo desenho do ícone do app (padronizado com o NPL Tráfego IA).
 *
 * LogoMuda é o desenho em SVG, sem fundo — serve sobre fundo escuro e aceita
 * outras cores (o login usa isso para o efeito 3D por camadas). O anel do
 * ícone não entra: quem usa já costuma ter uma moldura em volta.
 *
 * LogoApp é o ícone completo (PNG, com o fundo verde) — para fundo claro,
 * onde as folhas brancas do SVG sumiriam.
 */
import type { CSSProperties } from 'react'

export type CoresMuda = { clara: string; creme: string; verde: string }

const CORES_DO_ICONE: CoresMuda = {
  clara: 'rgb(255, 255, 255)',
  creme: 'rgb(234, 241, 226)',
  verde: 'rgb(127, 168, 74)',
}

export function LogoMuda({ className = '', style, cores = CORES_DO_ICONE }: {
  className?: string
  style?: CSSProperties
  cores?: CoresMuda
}) {
  return (
    <svg viewBox="106 112 300 300" className={className} style={style} fill="none" aria-hidden="true">
      {/* caule */}
      <path d="M256 240V335" stroke={cores.clara} strokeWidth="12" strokeLinecap="round" />
      {/* folha esquerda */}
      <path d="M153 205C190 196 232 208 250 278C205 286 163 256 153 205Z" fill={cores.clara} />
      {/* folha direita */}
      <path d="M359 205C322 196 280 208 262 278C307 286 349 256 359 205Z" fill={cores.creme} />
      {/* folha do meio */}
      <path d="M256 125C231 172 235 232 256 264C277 232 281 172 256 125Z" fill={cores.verde} />
      {/* solo */}
      <path d="M165 333Q256 362 347 333" stroke={cores.creme} strokeWidth="9" strokeLinecap="round" />
      <path d="M186 367Q256 388 326 367" stroke={cores.creme} strokeWidth="9" strokeLinecap="round" strokeOpacity="0.65" />
      <path d="M210 398Q256 411 302 398" stroke={cores.creme} strokeWidth="9" strokeLinecap="round" strokeOpacity="0.45" />
    </svg>
  )
}

export function LogoApp({ className = '' }: { className?: string }) {
  return <img src="/icons/icon-192x192.png" alt="" aria-hidden="true" className={className} />
}
