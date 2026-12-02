import type { CrmCliente, NewLeadInput } from './api'

/** WhatsApp do CRM (55 + DDD + número) no formato que o cadastro do portal guarda */
export function semCodigoDoPais(whatsapp: string) {
  const d = whatsapp.replace(/\D/g, '')
  return d.startsWith('55') && d.length >= 12 ? d.slice(2) : d
}

/** Formulário "Cadastrar produtor" já preenchido com o card do CRM */
export function formularioDoCrm(c: CrmCliente): NewLeadInput {
  return {
    nome:         c.nome,
    cpfCnpj:      c.cpfCnpj || '',
    whatsapp:     semCodigoDoPais(c.whatsapp),
    email:        c.email || '',
    municipio:    c.municipio || '',
    uf:           c.uf || '',
    linhaCredito: c.linhaCredito || '',
    valorCredito: c.valorCredito || 0,
  }
}
