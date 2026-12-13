"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { changeStatus, correctCategory, createTicket, retryTicket } from "../app/actions";
import { statuses, type ActionResult, type Category, type Profile, type Status, type Ticket } from "../lib/types";

export const statusLabels = {
  nuevo: "Nuevo",
  en_curso: "En curso",
  esperando_cliente: "Esperando al cliente",
  resuelto: "Resuelto",
} satisfies Record<Status, string>;


export function receivedDate(datetime: string, full = false) {
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    day: "numeric",
    month: full ? "long" : "short",
    year: full ? "numeric" : undefined,
    hour: full ? "2-digit" : undefined,
    minute: full ? "2-digit" : undefined,
  }).format(new Date(datetime));
}

export function StatusPill({ status }: { status: Status }) {
  return <span className={`status-pill tone-${status}`}><i aria-hidden="true" />{statusLabels[status]}</span>;
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      el?.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);
  return (
    <dialog ref={ref} className="desk-modal" aria-labelledby="desk-dialog-title"
      onCancel={onClose} onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
      }}>
      <div className="modal-top">
        <h2 id="desk-dialog-title">{title}</h2>
        <button className="square-button close-button" onClick={onClose} aria-label="Cerrar ventana">×</button>
      </div>
      {children}
    </dialog>
  );
}

type Mutation = (form: FormData) => Promise<ActionResult>;
type ActionFormProps = {
  action: Mutation;
  heading?: string;
  children?: ReactNode;
  label: string;
  onSaved?: (result: ActionResult) => void;
};

function ActionForm({ action, heading, children, label, onSaved }: ActionFormProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const sending = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    const data = new FormData(event.currentTarget);
    setFeedback(null);
    setPending(true);
    try {
      const result = await action(data);
      if (result.ok || result.pendingTicketId) {
        router.refresh();
        if (onSaved) return onSaved(result);
      }
      setFeedback(result);
    } catch {
      setFeedback({ ok: false, message: "No se pudo confirmar la operación. Comprueba la bandeja antes de reintentar." });
    } finally {
      sending.current = false;
      setPending(false);
    }
  }
  return <form className="action-form" onSubmit={submit} aria-busy={pending}>
    {heading && <h3>{heading}</h3>}
    <fieldset disabled={pending}>
      {children}
      <button className="desk-button primary" type="submit">{pending ? "Procesando…" : label}</button>
    </fieldset>
    {feedback && <p className={feedback.ok ? "form-success" : "form-error"} role={feedback.ok ? "status" : "alert"}>{feedback.message}</p>}
  </form>;
}

export function NewTicket({ onClose, onCreated }: { onClose: () => void; onCreated: (result: ActionResult) => void }) {
  return <Modal title="Crear ticket" onClose={onClose}>
    <div className="modal-content">
      <ActionForm action={createTicket} label="Crear y clasificar" onSaved={onCreated}>
        <label>Nombre del remitente <small>(opcional)</small><input name="from_name" autoComplete="off" maxLength={200} /></label>
        <label>Correo del remitente<input name="from_email" type="email" autoComplete="off" required maxLength={320} /></label>
        <label>Asunto<input name="subject" required maxLength={500} /></label>
        <label>Mensaje<textarea name="body" required rows={7} maxLength={30000} /></label>
      </ActionForm>
    </div>
  </Modal>;
}

type TicketDetailProps = {
  ticket: Ticket; categories: Category[]; owner?: Profile; isAdmin: boolean; onClose: () => void;
};

export function TicketDetail({ ticket, categories, owner, isAdmin, onClose }: TicketDetailProps) {
  const [retryMessage, setRetryMessage] = useState("");
  const categoryName = (id: string | null) => categories.find((item) => item.id === id)?.name;
  return <Modal title={ticket.subject} onClose={onClose}>
    <div className="modal-content">
      <div className="detail-meta">
        <span className="ref-label">{ticket.source_id || "Alta manual"}</span>
        <StatusPill status={ticket.status} />
      </div>
      {retryMessage && <p className="form-success" role="status">{retryMessage}</p>}
      {isAdmin && !ticket.category_id && !retryMessage && <div className="detail-action">
        <ActionForm action={retryTicket} label="Reintentar clasificación" onSaved={(result) => setRetryMessage(result.message)}>
          <input type="hidden" name="id" value={ticket.id} />
        </ActionForm>
      </div>}
      <dl className="mail-meta">
        <div><dt>De</dt><dd>{ticket.from_name && ticket.from_name !== ticket.from_email && <strong>{ticket.from_name} </strong>}<span>{ticket.from_email}</span></dd></div>
        <div><dt>Recibido</dt><dd>{receivedDate(ticket.received_at, true)}</dd></div>
      </dl>
      <p className="mail-text" dir="auto">{ticket.body}</p>
      <section className="detail-section">
        <h3>Clasificación</h3>
        <dl className="class-grid">
          <div><dt>Categoría asignada</dt><dd>{categoryName(ticket.category_id) || "Sin clasificar"}</dd></div>
          <div><dt>Responsable</dt><dd>{owner?.display_name || "Sin asignar"}</dd></div>
          <div><dt>Propuesta del modelo</dt><dd>{categoryName(ticket.model_category_id) || "Sin propuesta"}</dd></div>
          <div><dt>Confianza del modelo</dt><dd>{ticket.confidence === null ? "Sin evaluar" : new Intl.NumberFormat("es-ES", {style: "percent", maximumFractionDigits: 1}).format(ticket.confidence)}</dd></div>
          {ticket.reason && <div className="wide"><dt>Motivo del modelo</dt><dd>{ticket.reason}</dd></div>}
        </dl>
      </section>
      {isAdmin ? (
        ticket.model_category_id && categories.length > 0 && <div className="detail-action">
          <ActionForm action={correctCategory} label="Guardar categoría">
            <input type="hidden" name="id" value={ticket.id} />
            <label>Corregir categoría<select aria-label="Corregir categoría" name="category_id" defaultValue={ticket.category_id || ""} key={ticket.category_id} required>
              <option value="" disabled>Selecciona una categoría</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select></label>
          </ActionForm>
        </div>
      ) : <div className="detail-action">
        <ActionForm action={changeStatus} label="Guardar estado">
          <input type="hidden" name="id" value={ticket.id} />
          <label>Mover ticket a<select aria-label="Mover ticket a" name="status" defaultValue={ticket.status} key={ticket.status}>
            {statuses.map((status) => <option value={status} key={status}>{statusLabels[status]}</option>)}
          </select></label>
        </ActionForm>
      </div>}
    </div>
  </Modal>;
}
