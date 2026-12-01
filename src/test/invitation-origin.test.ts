// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const fixtures = vi.hoisted(() => ({
  request: new Request("http://localhost:8080"),
  invite: vi.fn(),
  insert: vi.fn(),
  context: {
    userId: "00000000-0000-4000-8000-000000000001",
    supabase: {
      rpc: vi.fn(),
      from: vi.fn(),
    },
  },
}));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validator: { parse: (data: unknown) => unknown } | undefined;
    const builder = {
      middleware: () => builder,
      inputValidator: (schema: { parse: (data: unknown) => unknown }) => {
        validator = schema;
        return builder;
      },
      handler: (handler: (args: { data: unknown; context: unknown }) => unknown) =>
        (args: { data?: unknown } = {}) =>
          handler({ data: validator?.parse(args.data), context: fixtures.context }),
    };
    return builder;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@tanstack/react-start/server", () => ({ getRequest: () => fixtures.request }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => ({ insert: fixtures.insert }),
    auth: { admin: { inviteUserByEmail: fixtures.invite } },
  },
}));

import { sendInvitation } from "@/lib/central.functions";

const publicOrigin = "https://id-preview--1a0cea30-8a95-46c6-99d9-838801983e53.lovable.app";
const invitation = {
  tenant_id: "00000000-0000-4000-8000-000000000002",
  email: "owner@example.test",
  role: "owner" as const,
  origin: publicOrigin,
};

describe("Invitation return address regression", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fixtures.context.supabase.rpc.mockResolvedValue({ data: true });
    fixtures.context.supabase.from.mockReturnValue({
      select: () => ({ eq: () => ({ single: async () => ({ data: { status: "active" } }) }) }),
    });
    fixtures.insert.mockReturnValue({
      select: () => ({ single: async () => ({ data: { id: "invitation-test" }, error: null }) }),
    });
    fixtures.invite.mockResolvedValue({ error: null });
  });

  it("Creates an invitation on the public preview behind the internal proxy", async () => {
    fixtures.request = new Request("http://localhost:8080/_serverFn/test", {
      headers: { origin: publicOrigin },
    });
    const result = await sendInvitation({ data: invitation });
    expect(result.emailSent).toBe(true);
    expect(result.url.startsWith(`${publicOrigin}/invite?token=`)).toBe(true);
    expect(fixtures.invite).toHaveBeenCalledWith(invitation.email, { redirectTo: result.url });
  });

  it("Rejects a return address different from the browser request origin", async () => {
    fixtures.request = new Request("http://localhost:8080/_serverFn/test", {
      headers: { origin: publicOrigin },
    });
    await expect(sendInvitation({ data: { ...invitation, origin: "https://other.example.test" } }))
      .rejects.toThrow("Origem do convite inválida.");
    expect(fixtures.insert).not.toHaveBeenCalled();
  });

  it("Sends an owner invitation from this project's editor when the proxy rewrites Origin", async () => {
    fixtures.request = new Request("http://localhost:8080/_serverFn/test", {
      headers: { origin: "http://localhost:8080" },
    });
    const result = await sendInvitation({ data: {
      ...invitation,
      origin: "https://1a0cea30-8a95-46c6-99d9-838801983e53.lovableproject.com",
    } });
    expect(result.emailSent).toBe(true);
    expect(result.url.startsWith(`${publicOrigin}/invite?token=`)).toBe(true);
    expect(fixtures.invite).toHaveBeenCalledWith(invitation.email, { redirectTo: result.url });
  });

  it("Rejects another project's editor origin even behind the proxy", async () => {
    fixtures.request = new Request("http://localhost:8080/_serverFn/test", {
      headers: { origin: "http://localhost:8080" },
    });
    await expect(sendInvitation({ data: {
      ...invitation, origin: "https://another-project.lovableproject.com",
    } })).rejects.toThrow("Origem do convite inválida.");
    expect(fixtures.insert).not.toHaveBeenCalled();
  });

  it("Uses the direct request origin when no browser Origin header is present", async () => {
    fixtures.request = new Request("http://localhost:8080/_serverFn/test");
    const result = await sendInvitation({ data: { ...invitation, origin: "http://localhost:8080" } });
    expect(result.url.startsWith("http://localhost:8080/invite?token=")).toBe(true);
  });
});