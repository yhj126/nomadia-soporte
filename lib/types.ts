export const statuses = ["nuevo", "en_curso", "esperando_cliente", "resuelto"] as const;
export type Status = (typeof statuses)[number];

export type Profile = {
  id: string;
  display_name: string;
  role: "admin" | "owner";
};

export type Category = {
  id: string;
  name: string;
  owner_id: string | null;
};

export type Ticket = {
  id: string;
  source_id: string | null;
  source: "manual" | "email";
  received_at: string;
  from_name: string;
  from_email: string;
  subject: string;
  body: string;
  status: Status;
  category_id: string | null;
  model_category_id: string | null;
  owner_id: string | null;
  confidence: number | null;
  reason: string | null;
};

export type ActionResult = {
  ok: boolean;
  message: string;
  pendingTicketId?: string;
};
