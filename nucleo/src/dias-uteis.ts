// Dias úteis entre duas datas AAAA-MM-DD, para dizer se o preço da cota está atrasado.
// Uma gestora publica o valor da cota em dias úteis: o preço de sexta continua em dia
// no sábado, no domingo e na segunda. Feriados não entram (a demo não tem calendário).

function lerDia(iso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
}

/**
 * Quantos dias de segunda a sexta existem depois de `deISO` até `ateISO`, inclusive.
 * Mesmo dia ou data no futuro: 0. Data inválida: NaN.
 */
export function diasUteisEntre(deISO: string, ateISO: string): number {
  const de = lerDia(deISO);
  const ate = lerDia(ateISO);
  if (Number.isNaN(de) || Number.isNaN(ate)) return NaN;
  let dias = 0;
  for (let t = de + 86_400_000; t <= ate; t += 86_400_000) {
    const semana = new Date(t).getUTCDay();
    if (semana !== 0 && semana !== 6) dias += 1;
  }
  return dias;
}
