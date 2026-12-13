"use client";

import { useState } from "react";
import { signOut } from "../app/actions";
import { statuses, type ActionResult, type Category, type Profile, type Status, type Ticket } from "../lib/types";
import { NewTicket, receivedDate, StatusPill, statusLabels, TicketDetail } from "./ticket-dialog";

type Props = { tickets: Ticket[]; categories: Category[]; profiles: Profile[]; viewer: Profile };
const pageSize = 10;
const unassigned = "_unassigned_";

function countStatuses(tickets: Ticket[]) {
  const count: Record<Status, number> = { nuevo: 0, en_curso: 0, esperando_cliente: 0, resuelto: 0 };
  for (const ticket of tickets) count[ticket.status]++;
  return count;
}

function personInitials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

function AdminInbox({ tickets, profiles, categories, onOpen }: Omit<Props, "viewer"> & { onOpen: (id: string) => void }) {
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [page, setPage] = useState(0);
  const owners = profiles.filter((profile) => profile.role === "owner");
  const counts = countStatuses(tickets);
  const filtered = tickets.filter((ticket) => (!status || ticket.status === status)
    && (!category || (ticket.category_id ?? unassigned) === category)
    && (!ownerId || (ticket.owner_id ?? unassigned) === ownerId));
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const pageTickets = filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const ownerCounts = new Map<string, number>();
  for (const ticket of tickets) {
    const key = ticket.owner_id ?? unassigned;
    ownerCounts.set(key, (ownerCounts.get(key) || 0) + 1);
  }
  function changeFilter(setter: (value: string) => void, value: string) {
    setter(value);
    setPage(0);
  }
  function reset() { setStatus(""); setCategory(""); setOwnerId(""); setPage(0); }
  const hasFilters = Boolean(status || category || ownerId);
  return <>
    <section className="desk-stats" aria-label="Resumen por estado">
      {statuses.map((key) => <button key={key} className={`desk-stat tone-${key}`} aria-pressed={status === key}
        onClick={() => changeFilter(setStatus, status === key ? "" : key)} aria-label={`Filtrar por estado ${statusLabels[key]}, ${counts[key]} tickets`}>
        <span className="stat-label"><i aria-hidden="true" />{statusLabels[key]}</span>
        <strong>{counts[key]}</strong>
      </button>)}
    </section>
    <div className="inbox-layout">
      <section className="inbox-panel">
        <div className="panel-title"><h2>Tickets</h2><span className="count-chip">{tickets.length}</span></div>
        <div className="inbox-filters">
          <label>Estado<select aria-label="Estado" value={status} onChange={(e) => changeFilter(setStatus, e.target.value)}>
            <option value="">Todos</option>
            {statuses.map((key) => <option key={key} value={key}>{statusLabels[key]}</option>)}
          </select></label>
          <label>Categoría<select aria-label="Categoría" value={category} onChange={(e) => changeFilter(setCategory, e.target.value)}>
            <option value="">Todas</option>
            {categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            <option value={unassigned}>Sin clasificar</option>
          </select></label>
          <label>Responsable<select aria-label="Responsable" value={ownerId} onChange={(e) => changeFilter(setOwnerId, e.target.value)}>
            <option value="">Todos</option>
            {owners.map((item) => <option key={item.id} value={item.id}>{item.display_name}</option>)}
            <option value={unassigned}>Sin asignar</option>
          </select></label>
          {hasFilters && <button className="quiet-button" onClick={reset}>Limpiar filtros</button>}
        </div>
        {pageTickets.length > 0 ? <div className="table-scroll" tabIndex={0} role="region" aria-label="Tabla de tickets">
          <table className="ticket-table">
            <thead><tr><th scope="col">Asunto y remitente</th><th scope="col">Categoría</th><th scope="col">Estado</th><th scope="col">Responsable</th></tr></thead>
            <tbody>{pageTickets.map((ticket) => <tr key={ticket.id}>
              <td><button className="subject-link" onClick={() => onOpen(ticket.id)}>{ticket.subject}</button>
                <span className="row-byline">{ticket.from_name || ticket.from_email} <span aria-hidden="true">·</span> <time dateTime={ticket.received_at}>{receivedDate(ticket.received_at)}</time></span>
              </td>
              <td><span className="mobile-field" aria-hidden="true">Categoría</span>{categories.find((item) => item.id === ticket.category_id)?.name ?? <span className="unclassified">Sin clasificar</span>}</td>
              <td><span className="mobile-field" aria-hidden="true">Estado</span><StatusPill status={ticket.status} /></td>
              <td><span className="mobile-field" aria-hidden="true">Responsable</span>{profiles.find((item) => item.id === ticket.owner_id)?.display_name ?? <span className="muted">Sin asignar</span>}</td>
            </tr>)}</tbody>
          </table>
        </div> : <div className="empty-table"><strong>{hasFilters ? "Ningún ticket coincide con los filtros" : "Todavía no hay tickets"}</strong>
          {hasFilters && <button className="quiet-button" onClick={reset}>Ver todos los tickets</button>}
        </div>}
        {filtered.length > 0 && <div className="pagination">
          <span aria-live="polite">{currentPage * pageSize + 1}–{Math.min((currentPage + 1) * pageSize, filtered.length)} de {filtered.length}</span>
          <div><button className="page-button" aria-label="Página anterior" onClick={() => setPage(currentPage - 1)} disabled={currentPage === 0}>‹</button>
            <button className="page-button" aria-label="Página siguiente" onClick={() => setPage(currentPage + 1)} disabled={currentPage >= pageCount - 1}>›</button></div>
        </div>}
      </section>
      <aside className="owner-summary">
        <h2>Por responsable</h2>
        <ul>{[...owners.map((item) => ({ id: item.id, name: item.display_name })), { id: unassigned, name: "Sin asignar" }].map((person) => {
          const count = ownerCounts.get(person.id) || 0;
          return <li key={person.id}><button className="owner-filter" aria-pressed={ownerId === person.id}
            onClick={() => changeFilter(setOwnerId, ownerId === person.id ? "" : person.id)}>
            <span className="owner-line"><span>{person.name}</span><strong>{count}</strong></span>
            <span className="meter"><i style={{width: `${tickets.length ? (count / tickets.length) * 100 : 0}%`}} /></span>
          </button></li>;
        })}</ul>
      </aside>
    </div>
  </>;
}

function OwnerBoard({ tickets, onOpen }: { tickets: Ticket[]; onOpen: (id: string) => void }) {
  return <section className="kanban-board" aria-label="Tablero de tickets">
    {statuses.map((status) => {
      const column = tickets.filter((ticket) => ticket.status === status);
      return <section key={status} className={`board-column tone-${status}`} aria-label={statusLabels[status]}>
        <div className="column-heading"><h2><i aria-hidden="true" />{statusLabels[status]}</h2><span className="count-chip">{column.length}</span></div>
        {column.length === 0 ? <p className="column-empty">Sin tickets</p> : <ul>
          {column.map((ticket) => <li key={ticket.id}><button className="board-card" onClick={() => onOpen(ticket.id)}>
            <span className="card-meta"><span className="ref-label">{ticket.source_id || "Alta manual"}</span><time dateTime={ticket.received_at}>{receivedDate(ticket.received_at)}</time></span>
            <strong>{ticket.subject}</strong>
            <span className="card-sender">{ticket.from_name || ticket.from_email}</span>
          </button></li>)}
        </ul>}
      </section>;
    })}
  </section>;
}

export function Dashboard({ tickets, categories, profiles, viewer }: Props) {
  const [opened, setOpened] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<ActionResult | null>(null);
  const isAdmin = viewer.role === "admin";
  const visible = tickets.filter((ticket) => isAdmin || ticket.owner_id === viewer.id)
    .sort((a, b) => Date.parse(b.received_at) - Date.parse(a.received_at) || a.id.localeCompare(b.id));
  const selected = visible.find((ticket) => ticket.id === opened);
  const pendingId = notice?.pendingTicketId;
  function openTicket(id: string) {
    if (pendingId === id) setNotice(null);
    setOpened(id);
  }
  return <div className="desk">
    <a className="skip-link" href="#desk-content">Ir al contenido</a>
    <header className="desk-header">
      <div className="desk-header-inner">
        <div className="desk-brand"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span><span>Nomadia</span></div>
        <span className="brand-area">Mesa de soporte</span>
        <div className="desk-account">
          <span className="account-avatar" aria-hidden="true">{personInitials(viewer.display_name)}</span>
          <span className="account-name">{viewer.display_name}<small>{isAdmin ? "Administración" : "Responsable"}</small></span>
          <form action={signOut}><button className="logout-button" aria-label="Cerrar sesión">Salir</button></form>
        </div>
      </div>
    </header>
    <main id="desk-content" className="desk-main">
      <div className="desk-heading">
        <div><h1>{isAdmin ? "Bandeja de tickets" : "Mi tablero"}</h1>
          <p>{isAdmin ? `${visible.length} recibidos · ${visible.filter((ticket) => !ticket.category_id).length} sin clasificar` : `${visible.length} ${visible.length === 1 ? "ticket asignado" : "tickets asignados"}`}</p>
        </div>
        {isAdmin && <button className="desk-button primary" onClick={() => {setNotice(null); setCreating(true);}}><span aria-hidden="true">+</span> Crear ticket</button>}
      </div>
      {notice && <div className="desk-notice" role={notice.ok ? "status" : "alert"}>
        <div>
          {notice.message}
          {pendingId && <button className="quiet-button" onClick={() => openTicket(pendingId)}>Abrir ticket para reintentar</button>}
        </div>
        <button className="square-button" aria-label="Descartar aviso" onClick={() => setNotice(null)}>×</button>
      </div>}
      {isAdmin ? <AdminInbox tickets={visible} categories={categories} profiles={profiles} onOpen={openTicket} /> : <OwnerBoard tickets={visible} onOpen={openTicket} />}
    </main>
    {selected && <TicketDetail key={selected.id} ticket={selected} categories={categories} owner={profiles.find((person) => person.id === selected.owner_id)} isAdmin={isAdmin} onClose={() => setOpened(null)} />}
    {isAdmin && creating && <NewTicket onClose={() => setCreating(false)} onCreated={(result) => { setCreating(false); setNotice(result); }} />}
  </div>;
}
