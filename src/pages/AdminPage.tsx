/**
 * AdminPage.tsx — Área administrativa (advogado do agronegócio / equipe NPL)
 * Login próprio da equipe (e-mail/senha, conta em AdminUser) — não é o login
 * do produtor. A chave administrativa compartilhada (ADMIN_API_KEY) continua
 * valendo como acesso de emergência no backend, sem tela própria aqui.
 * Permite cadastrar/editar o processo judicial de cada produtor e registrar
 * as movimentações processuais que aparecem no dashboard dele.
 */

import { useEffect, useState } from 'react'
import {
  Lock, Mail, Unlock, Search, Gavel, Plus, Trash2, Save, RefreshCw, ChevronLeft, LogOut, ShieldCheck, AlertCircle,
  UserPlus, X, Eye, EyeOff,
} from 'lucide-react'
import {
  adminApi, type AdminLeadSummary, type CaseType, type CrmCliente, type CrmEstado, type NewLeadInput,
  type ProcessMovement, type ProducerData,
} from '../services/api'
import { CrmSearchList, CrmVinculoCard } from '../components/CrmAndamento'
import { formularioDoCrm } from '../services/crmCliente'
import { TriagePanel } from '../components/TriagePanel'
import { SubscriptionsPanel } from '../components/SubscriptionsPanel'

type Section = 'triagem' | 'clientes' | 'assinaturas'

const SESSION_KEY = 'npl_admin_key'

const CASE_TYPES: { value: CaseType; label: string }[] = [
  { value: 'alongamento_divida_rural', label: 'Alongamento de Dívida Rural' },
  { value: 'revisional_contrato_bancario', label: 'Revisional de Contrato Bancário' },
  { value: 'execucao_judicial', label: 'Execução Judicial' },
  { value: 'outro', label: 'Outro' },
]

function goHome() {
  window.history.pushState(null, '', '/')
  window.dispatchEvent(new PopStateEvent('popstate'))
}

export function AdminPage() {
  const [adminKey, setAdminKey] = useState<string | null>(() => sessionStorage.getItem(SESSION_KEY))
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [nome, setNome] = useState('')
  const [confirmSenha, setConfirmSenha] = useState('')
  const [registerDone, setRegisterDone] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  const [showSenha, setShowSenha] = useState(false)

  const [leads, setLeads] = useState<AdminLeadSummary[]>([])
  const [loadingLeads, setLoadingLeads] = useState(false)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<ProducerData | null>(null)
  const [creating, setCreating] = useState(false)
  const [section, setSection] = useState<Section>('triagem')

  // Busca nos clientes do CRM AgroCredit IA — roda sozinha enquanto se digita
  const [crmResultado, setCrmResultado] = useState<{ termo: string; estado: CrmEstado; data: CrmCliente[] }>(
    { termo: '', estado: 'ok', data: [] },
  )
  const [doCrm, setDoCrm] = useState<CrmCliente | null>(null)
  const crmTermo = section === 'clientes' && search.replace(/\s/g, '').length >= 3 ? search.trim() : ''

  /** Usa um token (de sessão salva ou recém-emitido no login) pra carregar a lista. */
  async function carregarSessao(token: string) {
    setChecking(true)
    setAuthError(null)
    try {
      const res = await adminApi.listLeads(token)
      sessionStorage.setItem(SESSION_KEY, token)
      setAdminKey(token)
      setLeads(res.data)
    } catch (e) {
      sessionStorage.removeItem(SESSION_KEY)
      setAdminKey(null)
      setAuthError(e instanceof Error ? e.message : 'Sessão inválida — entre novamente')
    } finally {
      setChecking(false)
    }
  }

  async function doLogin() {
    setChecking(true)
    setAuthError(null)
    try {
      const res = await adminApi.login(email.trim(), senha)
      await carregarSessao(res.token)
    } catch (e) {
      setAuthError(e instanceof Error ? e.message : 'E-mail ou senha inválidos')
      setChecking(false)
    }
  }

  async function doRegister() {
    if (senha !== confirmSenha) {
      setAuthError('As senhas não coincidem')
      return
    }
    setChecking(true)
    setAuthError(null)
    try {
      await adminApi.registerFirstAdmin(nome.trim(), email.trim(), senha)
      setRegisterDone(true)
      setMode('login')
      setSenha('')
      setConfirmSenha('')
    } catch (e) {
      setAuthError(e instanceof Error ? e.message : 'Não foi possível criar a conta')
    } finally {
      setChecking(false)
    }
  }

  useEffect(() => {
    if (adminKey) carregarSessao(adminKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function refreshLeads() {
    if (!adminKey) return
    setLoadingLeads(true)
    try {
      const res = await adminApi.listLeads(adminKey)
      setLeads(res.data)
    } catch { /* mantém lista anterior */ } finally {
      setLoadingLeads(false)
    }
  }

  async function openLead(id: string) {
    if (!adminKey) return
    const res = await adminApi.getLead(adminKey, id)
    setSelected(res.data)
  }

  function logout() {
    sessionStorage.removeItem(SESSION_KEY)
    setAdminKey(null)
    setSelected(null)
    setLeads([])
  }

  // 401 disparado por qualquer chamada admin (token expirado ou conta
  // desativada enquanto já estava logado) — api.ts avisa por evento global
  // porque este login não usa o Zustand store do produtor.
  useEffect(() => {
    function onSessionExpired(e: Event) {
      const detail = (e as CustomEvent<{ message: string }>).detail
      logout()
      setAuthError(detail?.message || 'Sua sessão expirou. Faça login novamente.')
    }
    window.addEventListener('admin-session-expired', onSessionExpired)
    return () => window.removeEventListener('admin-session-expired', onSessionExpired)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!adminKey || !crmTermo) return
    // Espera a pessoa parar de digitar; resposta de busca antiga é descartada
    let valido = true
    const espera = setTimeout(async () => {
      try {
        const res = await adminApi.buscarNoCrm(adminKey, crmTermo)
        if (valido) setCrmResultado({ termo: crmTermo, estado: res.estado, data: res.data })
      } catch {
        if (valido) setCrmResultado({ termo: crmTermo, estado: 'fora_do_ar', data: [] })
      }
    }, 450)
    return () => { valido = false; clearTimeout(espera) }
  }, [crmTermo, adminKey])

  // Enquanto a busca nova não volta, a lista anterior continua na tela (sem piscar)
  const crmBuscando = Boolean(crmTermo) && crmResultado.termo !== crmTermo
  const crmClientes = crmTermo ? crmResultado.data : []
  const crmEstado: CrmEstado = crmBuscando ? 'ok' : crmResultado.estado

  if (!adminKey) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-agro-dark via-agro-green to-agro-lime flex items-center justify-center p-4">
        <div className="w-full max-w-sm">
          <button onClick={goHome} className="flex items-center gap-1 text-white/70 hover:text-white text-sm font-medium mb-6">
            <ChevronLeft className="h-4 w-4" />Voltar
          </button>
          <div className="bg-white rounded-2xl shadow-2xl p-8">
            <div className="flex items-center gap-2 mb-1">
              <ShieldCheck className="w-5 h-5 text-agro-green" />
              <h1 className="text-lg font-bold text-gray-800">{mode === 'login' ? 'Área Administrativa' : 'Criar conta de administrador'}</h1>
            </div>
            <p className="text-xs text-gray-500 mb-5">
              {mode === 'login'
                ? 'Acesso restrito à equipe NPL — processos judiciais e crédito rural'
                : 'Só funciona se ainda não existir nenhuma conta cadastrada.'}
            </p>

            {registerDone && mode === 'login' && (
              <div className="flex items-center gap-2 bg-green-50 text-green-700 rounded-xl px-3 py-2 text-xs mb-3">
                <ShieldCheck className="w-3.5 h-3.5 flex-shrink-0" />Conta criada — entre com seu e-mail e senha.
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={e => { e.preventDefault(); if (email.trim() && senha) doLogin() }} className="space-y-3">
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="E-mail"
                    className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-agro-green text-gray-800"
                    autoFocus
                  />
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type={showSenha ? 'text' : 'password'}
                    value={senha}
                    onChange={e => setSenha(e.target.value)}
                    placeholder="Senha"
                    className="w-full pl-10 pr-10 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-agro-green text-gray-800"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSenha(v => !v)}
                    aria-label={showSenha ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showSenha ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {authError && (
                  <div className="flex items-center gap-2 bg-red-50 text-red-700 rounded-xl px-3 py-2 text-xs">
                    <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />{authError}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={checking || !email.trim() || !senha}
                  className="w-full bg-agro-green hover:bg-agro-dark text-white font-semibold py-3 rounded-xl transition-colors disabled:opacity-60"
                >
                  {checking ? 'Verificando...' : 'Entrar'}
                </button>
                <button
                  type="button"
                  onClick={() => { setMode('register'); setAuthError(null) }}
                  className="w-full text-center text-xs text-gray-400 hover:text-agro-green pt-1"
                >
                  Ainda não tem conta? Criar conta de administrador
                </button>
              </form>
            ) : (
              <form onSubmit={e => { e.preventDefault(); if (nome.trim() && email.trim() && senha) doRegister() }} className="space-y-3">
                <input
                  value={nome}
                  onChange={e => setNome(e.target.value)}
                  placeholder="Seu nome"
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-agro-green text-gray-800"
                  autoFocus
                />
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="E-mail"
                    className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-agro-green text-gray-800"
                  />
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type={showSenha ? 'text' : 'password'}
                    value={senha}
                    onChange={e => setSenha(e.target.value)}
                    placeholder="Senha (mín. 8 caracteres)"
                    className="w-full pl-10 pr-10 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-agro-green text-gray-800"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSenha(v => !v)}
                    aria-label={showSenha ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showSenha ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type={showSenha ? 'text' : 'password'}
                    value={confirmSenha}
                    onChange={e => setConfirmSenha(e.target.value)}
                    placeholder="Confirmar senha"
                    className="w-full pl-10 pr-10 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-agro-green text-gray-800"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSenha(v => !v)}
                    aria-label={showSenha ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showSenha ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {authError && (
                  <div className="flex items-center gap-2 bg-red-50 text-red-700 rounded-xl px-3 py-2 text-xs">
                    <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />{authError}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={checking || !nome.trim() || !email.trim() || senha.length < 8 || !confirmSenha}
                  className="w-full bg-agro-green hover:bg-agro-dark text-white font-semibold py-3 rounded-xl transition-colors disabled:opacity-60"
                >
                  {checking ? 'Criando...' : 'Criar conta'}
                </button>
                <button
                  type="button"
                  onClick={() => { setMode('login'); setAuthError(null) }}
                  className="w-full text-center text-xs text-gray-400 hover:text-agro-green pt-1"
                >
                  Já tem conta? Entrar
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    )
  }

  // Cliente do CRM que já tem cadastro aqui entra na lista mesmo se o nome
  // digitado não bater letra a letra (o CRM acha "Morais" por "Moraes")
  const noPortalPeloCrm = new Map(crmClientes.filter(c => c.portalLeadId).map(c => [c.portalLeadId as string, c]))
  const filtered = leads.filter(l =>
    !search.trim() ||
    l.nome.toLowerCase().includes(search.toLowerCase()) ||
    (l.cpfCnpj || '').includes(search) ||
    l.whatsapp.includes(search) ||
    noPortalPeloCrm.has(l.id)
  )
  const crmSemCadastro = crmClientes.filter(c => !c.portalLeadId)

  return (
    <div className="min-h-screen bg-agro-cream">
      <header className="bg-agro-dark text-white sticky top-0 z-20 shadow-lg">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-agro-lime" />
            <p className="font-bold text-sm">Área Administrativa — NPL</p>
          </div>
          <button onClick={logout} className="flex items-center gap-1.5 text-xs text-white/60 hover:text-white">
            <LogOut className="w-3.5 h-3.5" />Sair
          </button>
        </div>
        <div className="max-w-5xl mx-auto px-4 flex border-t border-white/10">
          {([
            { key: 'triagem', label: 'Atendimento do Eduardo' },
            { key: 'clientes', label: 'Clientes e processos' },
            { key: 'assinaturas', label: 'Assinaturas FAZEND.AI' },
          ] as const).map(s => (
            <button
              key={s.key}
              onClick={() => setSection(s.key)}
              className={`px-1 py-3 mr-6 text-xs font-semibold border-b-2 transition-colors ${
                section === s.key ? 'text-agro-lime border-agro-lime' : 'text-white/50 border-transparent hover:text-white/80'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </header>

      {section === 'triagem' ? (
        <main className="max-w-5xl mx-auto px-4 py-6">
          <TriagePanel adminKey={adminKey} />
        </main>
      ) : section === 'assinaturas' ? (
        <main className="max-w-5xl mx-auto px-4 py-6">
          <SubscriptionsPanel adminKey={adminKey} />
        </main>
      ) : (
      <main className="max-w-5xl mx-auto px-4 py-6 grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4">
        {/* Lista de produtores */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 h-fit">
          <button
            onClick={() => { setDoCrm(null); setCreating(true); setSelected(null) }}
            className="w-full flex items-center justify-center gap-2 bg-agro-green hover:bg-agro-dark text-white text-sm font-semibold py-2.5 rounded-xl transition-colors mb-3"
          >
            <UserPlus className="w-4 h-4" />Cadastrar produtor
          </button>
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Buscar por nome, CPF ou WhatsApp"
                className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-agro-green"
              />
            </div>
            <button onClick={refreshLeads} className="p-2 rounded-lg hover:bg-gray-50 text-gray-400 flex-shrink-0">
              <RefreshCw className={`w-3.5 h-3.5 ${loadingLeads ? 'animate-spin' : ''}`} />
            </button>
          </div>
          <div className="space-y-1 max-h-[70vh] overflow-y-auto">
            {filtered.map(l => (
              <button
                key={l.id}
                onClick={() => { setCreating(false); openLead(l.id) }}
                className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors ${
                  selected?.id === l.id ? 'bg-agro-green text-white' : 'hover:bg-agro-cream'
                }`}
              >
                <p className={`text-sm font-semibold ${selected?.id === l.id ? 'text-white' : 'text-gray-800'}`}>{l.nome}</p>
                <p className={`text-[11px] ${selected?.id === l.id ? 'text-white/70' : 'text-gray-400'}`}>
                  {l.whatsapp} · {l.municipio}/{l.uf}
                </p>
                <div className="flex items-center gap-2 flex-wrap">
                  {l.temProcessoJudicial && (
                    <span className={`inline-flex items-center gap-1 mt-1 text-[10px] font-medium ${
                      selected?.id === l.id ? 'text-agro-lime' : 'text-agro-green'
                    }`}>
                      <Gavel className="w-3 h-3" />Processo judicial
                    </span>
                  )}
                  {l.portalBloqueado && (
                    <span className={`inline-flex items-center gap-1 mt-1 text-[10px] font-medium ${
                      selected?.id === l.id ? 'text-red-200' : 'text-red-600'
                    }`}>
                      <Lock className="w-3 h-3" />Bloqueado
                    </span>
                  )}
                  {noPortalPeloCrm.has(l.id) && (
                    <span className={`inline-flex items-center mt-1 text-[10px] font-medium ${
                      selected?.id === l.id ? 'text-agro-lime' : 'text-agro-green'
                    }`}>
                      AgroCredit IA: {noPortalPeloCrm.get(l.id)?.etapa.label}
                    </span>
                  )}
                </div>
              </button>
            ))}
            {filtered.length === 0 && (
              <p className="text-xs text-gray-400 text-center py-6">
                {search.trim() ? 'Nenhum produtor cadastrado no portal com essa busca.' : 'Nenhum produtor encontrado.'}
              </p>
            )}
            <CrmSearchList
              busca={search}
              buscando={crmBuscando}
              estado={crmEstado}
              semCadastro={crmSemCadastro}
              onCadastrar={c => { setDoCrm(c); setSelected(null); setCreating(true) }}
            />
          </div>
        </div>

        {/* Detalhe / edição / cadastro */}
        {creating ? (
          <NewLeadForm
            key={doCrm?.crmLeadId || 'novo'}
            adminKey={adminKey}
            doCrm={doCrm}
            onCancel={() => { setCreating(false); setDoCrm(null) }}
            onCreated={async (lead) => {
              setCreating(false)
              setDoCrm(null)
              setCrmResultado(r => ({
                ...r,
                data: r.data.map(c => c.crmLeadId === doCrm?.crmLeadId ? { ...c, portalLeadId: lead.id } : c),
              }))
              await refreshLeads()
              openLead(lead.id)
            }}
          />
        ) : selected ? (
          <LeadEditor
            key={selected.id}
            lead={selected}
            adminKey={adminKey}
            onUpdated={() => { openLead(selected.id); refreshLeads() }}
            onDeleted={() => { setSelected(null); refreshLeads() }}
          />
        ) : (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-10 text-center text-gray-400">
            Selecione um produtor na lista para editar o processo judicial e as movimentações,
            ou cadastre um novo produtor.
          </div>
        )}
      </main>
      )}
    </div>
  )
}

function NewLeadForm({
  adminKey, doCrm, onCancel, onCreated,
}: { adminKey: string; doCrm?: CrmCliente | null; onCancel: () => void; onCreated: (lead: ProducerData) => void }) {
  const [form, setForm] = useState<NewLeadInput>(() => doCrm ? formularioDoCrm(doCrm) : {
    nome: '', cpfCnpj: '', whatsapp: '', email: '', municipio: '', uf: '', linhaCredito: '', valorCredito: 0,
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set = (k: keyof NewLeadInput) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [k]: k === 'valorCredito' ? Number(e.target.value) || 0 : e.target.value })

  const digits = (v: string) => v.replace(/\D/g, '')
  const canSubmit = form.nome.trim() && digits(form.cpfCnpj).length >= 11 && digits(form.whatsapp).length >= 10

  async function submit() {
    if (!canSubmit) return
    setSaving(true)
    setError(null)
    try {
      const res = await adminApi.createLead(adminKey, form)
      onCreated(res.data)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao cadastrar produtor')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
      <div className="flex items-center justify-between mb-1">
        <h2 className="font-bold text-gray-800 flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-agro-green" />Cadastrar produtor
        </h2>
        <button onClick={onCancel} className="p-1.5 rounded-lg hover:bg-gray-50 text-gray-400">
          <X className="w-4 h-4" />
        </button>
      </div>
      <p className="text-xs text-gray-400 mb-4">
        Após o cadastro, o produtor faz o <strong>primeiro acesso</strong> no portal usando o CPF/CNPJ e o WhatsApp informados aqui.
      </p>
      {doCrm && (
        <div className="bg-agro-cream border border-agro-lime/40 rounded-xl px-3 py-2 text-xs text-gray-600 mb-4">
          Dados trazidos do card <strong>{doCrm.nome}</strong> no AgroCredit IA ({doCrm.etapa.label}). Confira antes de
          cadastrar: o andamento do processo aparece para o cliente quando CPF/CNPJ e WhatsApp daqui são os mesmos do card.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-gray-600 mb-1">Nome completo *</label>
          <input value={form.nome} onChange={set('nome')} placeholder="Nome do produtor"
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-agro-green" />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">CPF ou CNPJ *</label>
          <input value={form.cpfCnpj} onChange={set('cpfCnpj')} placeholder="000.000.000-00"
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-agro-green" />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">WhatsApp (com DDD) *</label>
          <input value={form.whatsapp} onChange={set('whatsapp')} placeholder="(91) 98888-7777"
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-agro-green" />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-gray-600 mb-1">E-mail</label>
          <input value={form.email} onChange={set('email')} placeholder="produtor@email.com"
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-agro-green" />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Município</label>
          <input value={form.municipio} onChange={set('municipio')} placeholder="Ex.: Belém"
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-agro-green" />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">UF</label>
          <input value={form.uf} onChange={set('uf')} placeholder="PA" maxLength={2}
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-agro-green uppercase" />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Linha de crédito</label>
          <input value={form.linhaCredito} onChange={set('linhaCredito')} placeholder="Ex.: Pronaf"
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-agro-green" />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Valor pleiteado (R$)</label>
          <input type="number" value={form.valorCredito || ''} onChange={set('valorCredito')} placeholder="250000"
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-agro-green" />
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 bg-red-50 text-red-700 rounded-xl px-3 py-2 text-xs mt-3">
          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />{error}
        </div>
      )}

      <div className="flex items-center gap-2 mt-4">
        <button
          onClick={submit}
          disabled={saving || !canSubmit}
          className="inline-flex items-center gap-2 bg-agro-green hover:bg-agro-dark text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />{saving ? 'Cadastrando...' : 'Cadastrar produtor'}
        </button>
        <button onClick={onCancel} className="text-sm text-gray-500 hover:text-gray-700 px-3 py-2">Cancelar</button>
      </div>
    </div>
  )
}

function LeadEditor({
  lead, adminKey, onUpdated, onDeleted,
}: { lead: ProducerData; adminKey: string; onUpdated: () => void; onDeleted: () => void }) {
  const [temProcessoJudicial, setTemProcessoJudicial] = useState(lead.temProcessoJudicial ?? false)
  const [tipoAcao, setTipoAcao] = useState<CaseType | ''>(lead.tipoAcao || '')
  const [numeroProcesso, setNumeroProcesso] = useState(lead.numeroProcesso || '')
  const [vara, setVara] = useState(lead.vara || '')
  const [comarca, setComarca] = useState(lead.comarca || '')
  const [faseProcessual, setFaseProcessual] = useState(lead.faseProcessual || '')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const [movements, setMovements] = useState<ProcessMovement[]>(lead.movements || [])
  const [newDate, setNewDate] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [addingMovement, setAddingMovement] = useState(false)

  const [portalBloqueado, setPortalBloqueado] = useState(lead.portalBloqueado ?? false)
  const [togglingAccess, setTogglingAccess] = useState(false)

  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  async function handleDelete() {
    setDeleting(true)
    setDeleteError(null)
    try {
      await adminApi.deleteLead(adminKey, lead.id)
      onDeleted()
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : 'Erro ao apagar produtor')
      setConfirmingDelete(false)
    } finally {
      setDeleting(false)
    }
  }

  async function toggleAccess() {
    const next = !portalBloqueado
    setTogglingAccess(true)
    try {
      await adminApi.updateAccess(adminKey, lead.id, next)
      setPortalBloqueado(next)
      onUpdated()
    } finally {
      setTogglingAccess(false)
    }
  }

  async function saveProcess() {
    setSaving(true)
    setSaved(false)
    try {
      await adminApi.updateProcess(adminKey, lead.id, {
        temProcessoJudicial,
        tipoAcao: tipoAcao || null,
        numeroProcesso: numeroProcesso.trim() || null,
        vara: vara.trim() || null,
        comarca: comarca.trim() || null,
        faseProcessual: faseProcessual.trim() || null,
      })
      setSaved(true)
      onUpdated()
      setTimeout(() => setSaved(false), 2500)
    } finally {
      setSaving(false)
    }
  }

  async function addMovement() {
    if (!newDate || !newTitle.trim()) return
    setAddingMovement(true)
    try {
      const res = await adminApi.addMovement(adminKey, lead.id, {
        data: newDate, titulo: newTitle.trim(), descricao: newDesc.trim() || undefined,
      })
      setMovements([res.data, ...movements])
      setNewDate(''); setNewTitle(''); setNewDesc('')
    } finally {
      setAddingMovement(false)
    }
  }

  async function removeMovement(id: string) {
    await adminApi.deleteMovement(adminKey, id)
    setMovements(movements.filter(m => m.id !== id))
  }

  return (
    <div className="space-y-4">
      <CrmVinculoCard
        key={lead.crmVinculo?.resumo?.atualizadoEm || 'sem-vinculo'}
        vinculo={lead.crmVinculo}
        temSenha={lead.temSenha}
        onSalvar={async mudancas => (await adminApi.atualizarCrm(adminKey, lead.id, mudancas)).data}
      />
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
        <div className="flex items-center justify-between mb-1">
          <h2 className="font-bold text-gray-800">{lead.nome}</h2>
          <label className="flex items-center gap-2 text-xs font-medium text-gray-600 cursor-pointer">
            <input
              type="checkbox"
              checked={temProcessoJudicial}
              onChange={e => setTemProcessoJudicial(e.target.checked)}
              className="w-4 h-4 accent-agro-green"
            />
            Tem processo judicial
          </label>
        </div>
        <p className="text-xs text-gray-400 mb-4">{lead.cpfCnpj} · {lead.whatsapp}</p>

        <div className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 mb-4 ${
          portalBloqueado ? 'bg-red-50' : 'bg-agro-cream'
        }`}>
          <div className="flex items-center gap-2">
            {portalBloqueado ? (
              <Lock className="w-4 h-4 text-red-600 flex-shrink-0" />
            ) : (
              <Unlock className="w-4 h-4 text-agro-green flex-shrink-0" />
            )}
            <div>
              <p className={`text-sm font-semibold ${portalBloqueado ? 'text-red-700' : 'text-gray-800'}`}>
                {portalBloqueado ? 'Acesso ao portal bloqueado' : 'Acesso ao portal liberado'}
              </p>
              <p className="text-[11px] text-gray-500">
                {portalBloqueado
                  ? 'O produtor não consegue mais entrar, mesmo com a senha correta.'
                  : 'O produtor consegue entrar normalmente no portal.'}
              </p>
            </div>
          </div>
          <button
            onClick={toggleAccess}
            disabled={togglingAccess}
            className={`flex-shrink-0 text-xs font-semibold px-3 py-2 rounded-lg transition-colors disabled:opacity-60 ${
              portalBloqueado
                ? 'bg-agro-green hover:bg-agro-dark text-white'
                : 'bg-red-600 hover:bg-red-700 text-white'
            }`}
          >
            {togglingAccess ? 'Aguarde...' : portalBloqueado ? 'Liberar acesso' : 'Bloquear acesso'}
          </button>
        </div>

        {temProcessoJudicial && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Tipo de ação</label>
              <select
                value={tipoAcao}
                onChange={e => setTipoAcao(e.target.value as CaseType)}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-agro-green"
              >
                <option value="">Selecione...</option>
                {CASE_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Número do processo</label>
              <input value={numeroProcesso} onChange={e => setNumeroProcesso(e.target.value)}
                placeholder="0000000-00.0000.0.00.0000"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-agro-green" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Vara</label>
              <input value={vara} onChange={e => setVara(e.target.value)} placeholder="Ex.: 2ª Vara Cível"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-agro-green" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Comarca</label>
              <input value={comarca} onChange={e => setComarca(e.target.value)} placeholder="Ex.: Belém/PA"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-agro-green" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Fase processual atual</label>
              <input value={faseProcessual} onChange={e => setFaseProcessual(e.target.value)}
                placeholder="Ex.: Aguardando audiência de conciliação"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-agro-green" />
            </div>
          </div>
        )}

        <button
          onClick={saveProcess}
          disabled={saving}
          className="inline-flex items-center gap-2 bg-agro-green hover:bg-agro-dark text-white text-sm font-semibold px-4 py-2 rounded-xl transition-colors disabled:opacity-60"
        >
          <Save className="w-3.5 h-3.5" />{saving ? 'Salvando...' : saved ? 'Salvo ✓' : 'Salvar dados do processo'}
        </button>
      </div>

      {temProcessoJudicial && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <h3 className="font-bold text-gray-800 text-sm mb-3 flex items-center gap-2">
            <Gavel className="w-4 h-4 text-agro-green" />Movimentações processuais
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-2 mb-2">
            <input type="date" value={newDate} onChange={e => setNewDate(e.target.value)}
              className="px-3 py-2 border border-gray-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-agro-green" />
            <input value={newTitle} onChange={e => setNewTitle(e.target.value)} placeholder="Título (ex.: Audiência designada)"
              className="px-3 py-2 border border-gray-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-agro-green" />
          </div>
          <textarea value={newDesc} onChange={e => setNewDesc(e.target.value)} placeholder="Descrição (opcional)" rows={2}
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-xs mb-2 focus:outline-none focus:ring-2 focus:ring-agro-green resize-none" />
          <button
            onClick={addMovement}
            disabled={addingMovement || !newDate || !newTitle.trim()}
            className="inline-flex items-center gap-1.5 bg-agro-dark hover:bg-black text-white text-xs font-semibold px-3 py-2 rounded-lg transition-colors disabled:opacity-50 mb-4"
          >
            <Plus className="w-3.5 h-3.5" />Adicionar movimentação
          </button>

          <div className="space-y-2 border-t border-gray-100 pt-3">
            {movements.length === 0 && <p className="text-xs text-gray-400">Nenhuma movimentação registrada.</p>}
            {movements.map(m => (
              <div key={m.id} className="flex items-start justify-between gap-2 bg-agro-cream/50 rounded-lg px-3 py-2">
                <div className="min-w-0">
                  <p className="text-[11px] text-gray-400">{new Date(m.data).toLocaleDateString('pt-BR')}</p>
                  <p className="text-xs font-semibold text-gray-800">{m.titulo}</p>
                  {m.descricao && <p className="text-xs text-gray-500">{m.descricao}</p>}
                </div>
                <button onClick={() => removeMovement(m.id)} className="text-gray-300 hover:text-red-500 flex-shrink-0 p-1">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Zona de risco — só apaga se não houver nenhum histórico associado */}
      <div className="bg-white rounded-2xl border border-red-100 shadow-sm p-5">
        <h3 className="font-bold text-red-700 text-sm mb-1 flex items-center gap-2">
          <Trash2 className="w-4 h-4" />Apagar produtor
        </h3>
        <p className="text-xs text-gray-400 mb-3">
          Remove o cadastro definitivamente. Só funciona se não houver histórico (mensagens, documentos,
          tarefas etc.) — nesse caso, use "Bloquear acesso" em vez de apagar.
        </p>
        {deleteError && (
          <div className="flex items-start gap-2 bg-red-50 text-red-700 rounded-xl px-3 py-2 text-xs mb-3">
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />{deleteError}
          </div>
        )}
        {!confirmingDelete ? (
          <button
            onClick={() => setConfirmingDelete(true)}
            className="inline-flex items-center gap-1.5 text-red-600 hover:text-white hover:bg-red-600 border border-red-200 text-xs font-semibold px-3 py-2 rounded-lg transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />Apagar produtor
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-gray-700">Apagar {lead.nome} definitivamente?</span>
            <button
              onClick={handleDelete}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors disabled:opacity-60"
            >
              {deleting ? 'Apagando...' : 'Sim, apagar'}
            </button>
            <button
              onClick={() => setConfirmingDelete(false)}
              disabled={deleting}
              className="text-gray-500 hover:text-gray-700 text-xs font-medium px-2 py-1.5"
            >
              Cancelar
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
