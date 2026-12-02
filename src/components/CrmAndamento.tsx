/**
 * CrmAndamento.tsx — o processo do cliente, vindo do CRM AgroCredit IA
 *
 * Três peças da mesma ligação:
 *  - CrmCaseCard:    o que o PRODUTOR vê na tela "Status do Processo"
 *  - CrmVinculoCard: o que a EQUIPE vê no cadastro do produtor (casou? por que não?)
 *  - CrmSearchList:  clientes do CRM achados pela busca da aba "Clientes e processos"
 */

import { useState } from 'react'
import { CalendarClock, FileSignature, Handshake, Link2, Link2Off, Loader2, Pencil, Save, UserPlus } from 'lucide-react'
import type { CrmCliente, CrmEdicao, CrmEstado, CrmVinculo, ProducerData } from '../services/api'

const CONTRATO_LABEL: Record<string, string> = {
  pendente:    'Aguardando envio',
  enviado:     'Aguardando assinatura',
  visualizado: 'Visualizado',
  assinado:    'Assinado',
  recusado:    'Recusado',
}

function dia(iso?: string | null) {
  if (!iso) return null
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

function diaEHora(iso?: string | null) {
  if (!iso) return null
  return new Date(iso)
    .toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    .replace(',', ' às')
}

function dinheiro(v: number) {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0 })
}

function contratoTexto(c?: { status: string; assinadoEm: string | null } | null) {
  if (!c) return null
  const label = CONTRATO_LABEL[c.status] || c.status
  return c.status === 'assinado' && c.assinadoEm ? `${label} em ${dia(c.assinadoEm)}` : label
}

// ── Produtor ─────────────────────────────────────────────────────────────────

export function CrmCaseCard({ data }: { data: ProducerData }) {
  const crm = data.crm
  if (!crm) return null

  const reuniao = crm.consultoria?.data && new Date(crm.consultoria.data) > new Date() ? crm.consultoria.data : null
  const contrato = contratoTexto(crm.contrato)

  return (
    <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-9 h-9 rounded-xl bg-agro-green/10 flex items-center justify-center">
          <Handshake className="w-4 h-4 text-agro-green" />
        </div>
        <div>
          <h3 className="font-semibold text-gray-800 text-sm">Seu processo na NPL</h3>
          <p className="text-[11px] text-gray-400">Acompanhado pela equipe, atualizado direto do escritório</p>
        </div>
      </div>

      <dl className="divide-y divide-gray-100 text-sm">
        {crm.etapaLabel && (
          <div className="flex items-center justify-between gap-3 py-2">
            <dt className="text-gray-500">Etapa atual</dt>
            <dd className="font-semibold text-agro-dark text-right">{crm.etapaLabel}</dd>
          </div>
        )}
        {contrato && (
          <div className="flex items-start justify-between gap-3 py-2">
            <dt className="text-gray-500 flex items-center gap-1.5 shrink-0">
              <FileSignature className="w-3.5 h-3.5" />Contrato
            </dt>
            <dd className="font-medium text-gray-800 text-right">{contrato}</dd>
          </div>
        )}
        {reuniao && (
          <div className="flex items-start justify-between gap-3 py-2">
            <dt className="text-gray-500 flex items-center gap-1.5 shrink-0">
              <CalendarClock className="w-3.5 h-3.5" />Reunião marcada
            </dt>
            <dd className="font-medium text-gray-800 text-right">{diaEHora(reuniao)}</dd>
          </div>
        )}
        {crm.clienteDesde && (
          <div className="flex items-center justify-between gap-3 py-2">
            <dt className="text-gray-500">Em atendimento desde</dt>
            <dd className="font-medium text-gray-800 text-right">{dia(crm.clienteDesde)}</dd>
          </div>
        )}
      </dl>
    </div>
  )
}

// ── Equipe ───────────────────────────────────────────────────────────────────

const ESTADO_TEXTO: Record<Exclude<CrmEstado, 'ok'>, string> = {
  sem_chave:      'Falta a chave de integração no servidor do portal. Sem ela, o portal não consegue consultar o AgroCredit IA.',
  crm_sem_chave:  'Falta a chave de integração no servidor do AgroCredit IA.',
  chave_recusada: 'A chave de integração do portal é diferente da do AgroCredit IA.',
  fora_do_ar:     'O AgroCredit IA não respondeu agora. Tente de novo em instantes.',
}

const MOTIVO_TEXTO: Record<string, string> = {
  dados_incompletos: 'Este cadastro do portal está sem CPF/CNPJ ou sem WhatsApp com DDD.',
  nao_encontrado:    'Não há card no AgroCredit IA com o WhatsApp deste cadastro.',
  sem_cpf_no_crm:    'O card deste cliente no AgroCredit IA está sem CPF/CNPJ. Preencha o CPF no card para o andamento aparecer aqui.',
  cpf_diferente:     'O CPF/CNPJ do card no AgroCredit IA é diferente do deste cadastro. O andamento só aparece quando WhatsApp e CPF são iguais nos dois sistemas.',
  arquivado:         'O card deste cliente está arquivado no AgroCredit IA.',
  perdido:           'O card deste cliente está marcado como perdido no AgroCredit IA.',
  triagem:           'O contato ainda está em triagem no AgroCredit IA (não virou card).',
  outra_area:        'O card deste cliente não é da área de agronegócio — o portal mostra só o andamento de crédito rural.',
}

interface VinculoProps {
  vinculo?: CrmVinculo
  temSenha?: boolean
  /** Grava no card do CRM e devolve o vínculo atualizado. Sem ela, o cartão é só leitura. */
  onSalvar?: (mudancas: CrmEdicao) => Promise<CrmVinculo>
}

const CAMPO = 'w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-agro-green'

export function CrmVinculoCard({ vinculo: inicial, temSenha, onSalvar }: VinculoProps) {
  const [vinculo, setVinculo] = useState(inicial)
  const [editando, setEditando] = useState(false)
  const [form, setForm] = useState({ etapa: '', linhaCredito: '', valorCredito: '', honorarios: '', bankStatus: '' })
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [salvo, setSalvo] = useState(false)

  if (!vinculo) return null
  const r = vinculo.resumo
  const regua = vinculo.regua || []

  function abrirEdicao() {
    if (!r) return
    setForm({
      etapa:        r.etapa.slug,
      linhaCredito: r.linhaCredito || '',
      valorCredito: r.valorCredito ? String(r.valorCredito) : '',
      honorarios:   r.honorarios ? String(r.honorarios) : '',
      bankStatus:   r.bankStatus || '',
    })
    setErro(null)
    setSalvo(false)
    setEditando(true)
  }

  async function salvar() {
    if (!r || !onSalvar) return
    // Só vai o que mudou: campo intocado não é regravado no card
    const mudancas: CrmEdicao = {}
    if (form.etapa !== r.etapa.slug) mudancas.etapa = form.etapa
    if (form.linhaCredito.trim() !== (r.linhaCredito || '')) mudancas.linhaCredito = form.linhaCredito.trim()
    if ((Number(form.valorCredito) || 0) !== r.valorCredito) mudancas.valorCredito = Number(form.valorCredito) || 0
    if ((Number(form.honorarios) || 0) !== r.honorarios) mudancas.honorarios = Number(form.honorarios) || 0
    if (form.bankStatus.trim() !== (r.bankStatus || '')) mudancas.bankStatus = form.bankStatus.trim()
    if (Object.keys(mudancas).length === 0) { setEditando(false); return }

    setSalvando(true)
    setErro(null)
    try {
      setVinculo(await onSalvar(mudancas))
      setEditando(false)
      setSalvo(true)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível salvar')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className={`rounded-2xl border shadow-sm p-5 ${r ? 'bg-white border-agro-lime/40' : 'bg-white border-gray-100'}`}>
      <div className="flex items-center justify-between gap-2 mb-1">
        <h3 className="font-bold text-gray-800 text-sm flex items-center gap-2">
          {r ? <Link2 className="w-4 h-4 text-agro-green" /> : <Link2Off className="w-4 h-4 text-gray-400" />}
          Processo no AgroCredit IA
        </h3>
        <div className="flex items-center gap-2">
          {temSenha !== undefined && (
            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
              temSenha ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'
            }`}>
              {temSenha ? 'Já criou a senha do portal' : 'Ainda não entrou no portal'}
            </span>
          )}
          {r && onSalvar && !editando && (
            <button
              onClick={abrirEdicao}
              className="inline-flex items-center gap-1 text-xs font-semibold text-agro-green hover:text-agro-dark border border-agro-green/30 hover:border-agro-green px-2.5 py-1 rounded-lg transition-colors"
            >
              <Pencil className="w-3 h-3" />Editar
            </button>
          )}
        </div>
      </div>

      {!r ? (
        <p className="text-xs text-gray-500 mt-1">
          {vinculo.estado !== 'ok'
            ? ESTADO_TEXTO[vinculo.estado]
            : MOTIVO_TEXTO[vinculo.motivo || ''] || 'Este cadastro não está ligado a nenhum card do AgroCredit IA.'}
        </p>
      ) : editando ? (
        <>
          <p className="text-xs text-gray-400 mb-3">
            O que você salvar aqui é gravado no card <strong className="text-gray-600">{r.nome}</strong> do AgroCredit IA
            e aparece para o cliente na hora.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Etapa</label>
              <select value={form.etapa} onChange={e => setForm({ ...form, etapa: e.target.value })} className={CAMPO}>
                {!regua.some(e => e.slug === form.etapa) && <option value={form.etapa}>{r.etapa.label}</option>}
                {regua.map(e => <option key={e.slug} value={e.slug}>{e.label}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Linha de crédito</label>
              <input value={form.linhaCredito} onChange={e => setForm({ ...form, linhaCredito: e.target.value })}
                placeholder="Ex.: FCO Rural" className={CAMPO} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Valor do crédito (R$)</label>
              <input type="number" min="0" value={form.valorCredito} onChange={e => setForm({ ...form, valorCredito: e.target.value })}
                placeholder="450000" className={CAMPO} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Honorários (R$)</label>
              <input type="number" min="0" value={form.honorarios} onChange={e => setForm({ ...form, honorarios: e.target.value })}
                placeholder="58500" className={CAMPO} />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Situação no banco (texto que o cliente lê)</label>
              <input value={form.bankStatus} onChange={e => setForm({ ...form, bankStatus: e.target.value })}
                placeholder="Ex.: Proposta em análise na agência" className={CAMPO} />
            </div>
          </div>
          {erro && (
            <p className="text-xs text-red-700 bg-red-50 rounded-lg px-3 py-2 mt-3">{erro}</p>
          )}
          <div className="flex items-center gap-2 mt-4">
            <button
              onClick={salvar}
              disabled={salvando}
              className="inline-flex items-center gap-2 bg-agro-green hover:bg-agro-dark text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />{salvando ? 'Salvando...' : 'Salvar'}
            </button>
            <button onClick={() => setEditando(false)} disabled={salvando} className="text-sm text-gray-500 hover:text-gray-700 px-3 py-2">
              Cancelar
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-xs text-gray-400 mb-3">
            Ligado ao card <strong className="text-gray-600">{r.nome}</strong>. É isto que o cliente vê ao entrar no portal.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <p className="text-gray-400">Etapa</p>
              <p className="font-semibold text-gray-800">{r.etapa.label}</p>
            </div>
            <div>
              <p className="text-gray-400">Linha de crédito</p>
              <p className="font-semibold text-gray-800">{r.linhaCredito || '—'}</p>
            </div>
            <div>
              <p className="text-gray-400">Valor</p>
              <p className="font-semibold text-gray-800">{r.valorCredito > 0 ? dinheiro(r.valorCredito) : '—'}</p>
            </div>
            <div>
              <p className="text-gray-400">Contrato</p>
              <p className="font-semibold text-gray-800">{contratoTexto(r.contrato) || '—'}</p>
            </div>
            <div>
              <p className="text-gray-400">Honorários</p>
              <p className="font-semibold text-gray-800">{r.honorarios > 0 ? dinheiro(r.honorarios) : '—'}</p>
            </div>
            <div>
              <p className="text-gray-400">Situação no banco</p>
              <p className="font-semibold text-gray-800">{r.bankStatus || '—'}</p>
            </div>
          </div>
          {salvo ? (
            <p className="text-[11px] font-medium text-green-700 bg-green-50 rounded-lg px-3 py-2 mt-3">
              Salvo no AgroCredit IA. O cliente já vê a alteração ao abrir ou atualizar o portal.
            </p>
          ) : (
            <p className="text-[11px] text-gray-400 mt-3">
              Card atualizado em {diaEHora(r.atualizadoEm) || '—'}. Contrato e reunião vêm sozinhos do AgroCredit IA.
            </p>
          )}
        </>
      )}
    </div>
  )
}

interface SearchListProps {
  busca: string
  buscando: boolean
  estado: CrmEstado
  /** só os clientes do CRM que ainda NÃO têm cadastro no portal */
  semCadastro: CrmCliente[]
  onCadastrar: (c: CrmCliente) => void
}

export function CrmSearchList({ busca, buscando, estado, semCadastro, onCadastrar }: SearchListProps) {
  if (busca.trim().replace(/\s/g, '').length < 3) return null

  return (
    <div className="mt-3 pt-3 border-t border-gray-100">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400 mb-2 flex items-center gap-1.5">
        No AgroCredit IA
        {buscando && <Loader2 className="w-3 h-3 animate-spin" />}
      </p>

      {estado !== 'ok' ? (
        <p className="text-[11px] text-amber-700 bg-amber-50 rounded-lg px-3 py-2">{ESTADO_TEXTO[estado]}</p>
      ) : semCadastro.length === 0 ? (
        !buscando && <p className="text-[11px] text-gray-400">Nenhum cliente do AgroCredit IA fora do portal com essa busca.</p>
      ) : (
        <div className="space-y-2">
          {semCadastro.map(c => (
            <div key={c.crmLeadId} className="rounded-xl border border-agro-lime/40 bg-agro-cream/40 px-3 py-2.5">
              <p className="text-sm font-semibold text-gray-800">{c.nome}</p>
              <p className="text-[11px] text-gray-500">
                {c.etapa.label}{c.municipio ? ` · ${c.municipio}/${c.uf}` : ''}
              </p>
              {c.situacao !== 'ativo' && (
                <p className="text-[10px] font-medium text-amber-700 mt-0.5">Card {c.situacao} no AgroCredit IA</p>
              )}
              {!c.cpfCnpj && (
                <p className="text-[10px] text-amber-700 mt-0.5">Sem CPF/CNPJ no card — preencha lá também, senão o andamento não aparece.</p>
              )}
              <button
                onClick={() => onCadastrar(c)}
                className="mt-2 inline-flex items-center gap-1.5 bg-agro-green hover:bg-agro-dark text-white text-[11px] font-semibold px-2.5 py-1.5 rounded-lg transition-colors"
              >
                <UserPlus className="w-3 h-3" />Cadastrar no portal
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
