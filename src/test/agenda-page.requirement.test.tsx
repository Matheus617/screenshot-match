import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
const f = vi.hoisted(() => ({ save: vi.fn(), invalidate: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: f.invalidate }),
}));
vi.mock("@/lib/agenda.functions", () => ({ saveAppointment: f.save, planRecurrence: vi.fn() }));
import { AppointmentEditor } from "@/components/central/appointment-editor";
import type { AgendaData } from "@/lib/agenda-options";
const tenant = "00000000-0000-4000-8000-000000000001",
  branch = "00000000-0000-4000-8000-000000000002",
  client = "00000000-0000-4000-8000-000000000003",
  professional = "00000000-0000-4000-8000-000000000004",
  service = "00000000-0000-4000-8000-000000000005";
const data: AgendaData = {
  recurrence: false,
  branches: [
    { id: branch, name: "Centro", active: true, read: true, write: true, manageHours: true },
  ],
  branch: { id: branch, name: "Centro", active: true, read: true, write: true, manageHours: true },
  appointments: [],
  hours: [],
  resources: {
    animals: [],
    clients: [{ id: client, name: "Clara", phone: "11999999999" }],
    professionals: [{ id: professional, name: "Ana", default_room: "Sala 1" }],
    services: [{ id: service, name: "Consulta", duration_minutes: 45, price: 125.5 }],
    schedules: [
      { professional_id: professional, weekday: 1, starts_at: "09:00:00", ends_at: "18:00:00" },
    ],
  },
};
function fill() {
  fireEvent.change(screen.getByLabelText("Cliente", { exact: true }), {
    target: { value: client },
  });
  fireEvent.change(screen.getByLabelText("Profissional", { exact: true }), {
    target: { value: professional },
  });
  fireEvent.change(screen.getByLabelText("Serviço", { exact: true }), {
    target: { value: service },
  });
}
beforeEach(() => {
  vi.clearAllMocks();
  f.invalidate.mockResolvedValue(undefined);
});
afterEach(cleanup);
describe("Não é permitido sobrepor visitas do mesmo profissional ou da mesma sala", () => {
  it("A recepção vê o conflito informado ao salvar e a visita não é apresentada como salva", async () => {
    f.save.mockRejectedValue(
      new Error("Horário ocupado: o profissional ou a sala já possui uma visita nesse intervalo."),
    );
    const done = vi.fn();
    render(
      <AppointmentEditor
        tenant={tenant}
        data={data}
        visit={null}
        date="2026-12-07"
        close={vi.fn()}
        done={done}
      />,
    );
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Salvar visita" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Horário ocupado");
    expect(done).not.toHaveBeenCalled();
    await waitFor(() => expect(f.save).toHaveBeenCalledTimes(1));
  });
});
describe("O término da visita é calculado pela duração do serviço", () => {
  it("A recepção vê 09h45 como término ao selecionar um serviço de 45 minutos às 09h", () => {
    render(
      <AppointmentEditor
        tenant={tenant}
        data={data}
        visit={null}
        date="2026-12-07"
        close={vi.fn()}
        done={vi.fn()}
      />,
    );
    fill();
    expect(screen.getByText(/09:00–09:45/)).toBeInTheDocument();
  });
});
