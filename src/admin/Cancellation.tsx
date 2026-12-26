import { useState } from 'react';
import { dateLabel, money, naturalSlotLabel, retainedPayments, type Appointment } from './domain';

type Props = {
  booking: Appointment;
  refundOnly: boolean;
  busy: boolean;
  stale: boolean;
  back: () => void;
  save: (ids: string[]) => void;
};

export function Cancellation({ booking, refundOnly, busy, stale, back, save }: Props) {
  const [ids, setIds] = useState<string[]>([]);
  const receipts = retainedPayments(booking);
  const total = receipts.reduce((n, p) => n + (ids.includes(p.id) ? p.amount : 0), 0);

  return (
    <div className="lm-cancellation">
      <div>
        <strong>{booking.name}</strong>
        <p>{booking.serviceName} · {dateLabel(booking.date)} · {naturalSlotLabel(booking.time)}</p>
      </div>
      {!refundOnly && <p>A vaga será liberada. A reserva sairá da agenda e das contagens de atendimentos. Para consultar depois, use Filtros → Cancelado.</p>}
      {receipts.length ? (
        <>
          <div className="lm-refunds">
            {receipts.map((p) => (
              <label key={p.id}>
                <input
                  type="checkbox"
                  checked={ids.includes(p.id)}
                  disabled={busy || stale}
                  onChange={(e) => setIds(e.target.checked
                    ? [...ids, p.id]
                    : ids.filter((id) => id !== p.id))}
                />
                <span>
                  <strong>Já devolvi {money(p.amount)}</strong>
                  <small>{p.method} · Recebido em {dateLabel(p.date)}</small>
                </span>
              </label>
            ))}
          </div>
          <p aria-live="polite">
            {ids.length
              ? 'O valor de ' + money(total) + ' sairá do caixa e do gráfico.'
              : 'Sem marcar, o valor continua no caixa e no gráfico.'}
            {' '}O painel não faz Pix.
          </p>
        </>
      ) : (
        <p>Não há valor a descontar. O histórico será mantido.</p>
      )}
      {stale && <p role="alert">A reserva mudou. Feche e abra novamente para conferir.</p>}
      <div className="lm-cancel-actions">
        <button className="adm-button" disabled={busy} onClick={back}>Voltar</button>
        <button
          className="adm-button primary"
          disabled={busy || stale || (refundOnly && !ids.length)}
          onClick={() => save(ids)}
        >
          {busy ? 'Salvando…' : refundOnly ? 'Confirmar devolução' : 'Confirmar cancelamento'}
        </button>
      </div>
    </div>
  );
}
