<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application architecture
- Keep public entry and invite/recovery pages outside the client-only authenticated layout; protected server functions independently validate bearer credentials because UI gates are not security boundaries.
- Store global roles separately from profiles and tenant roles in protected memberships; enforce membership, subscription and action permissions in PostgreSQL RLS to prevent cross-tenant requests.
- Use tenant-aware server functions and Query caches for protected screens; administrative invitations use privileged clients only after explicit role checks.
- Provision the first global administrator only through trusted operator tooling, never through a public application endpoint.
- Validate invitation return origins against the request or this project's exact editor/preview aliases; proxies may rewrite both Origin and URL, and editor invites must return to the public preview, never the editor host.
- Team changes use an atomic tenant-validated database RPC and a tenant-keyed Query cache; protected owner/self memberships cannot be reassigned through team editing.
- Read team contact details only through the manager-scoped directory RPC; never expose authentication records to the browser.
- Deduplicate access audit events by verified JWT session ID (or user and verified issuance time when absent) in PostgreSQL; workspace entry records login and explicit sign-out records logout without persisting credentials.
- Operational catalogs use tenant-keyed queries and branch-scoped RLS; professional schedules are replaced atomically after validating every affected unit to prevent partial or cross-tenant changes.
- Appointments store unit-local wall times and service snapshots; database triggers calculate duration and validate availability, while exclusion constraints prevent concurrent professional/room overlaps. Agenda resources expose only scoped scheduling fields, never broadened catalog access.
- Product sales and visits snapshot price and commission at sale/booking time via database triggers; commission reports read only completed visits so later catalog edits never change history.
- Recurring series are created by one invoker-rights RPC: a dry run reports each session's conflicts without saving, and confirmation inserts all sessions atomically so recurrences never create conflicts silently.
- Animals belong to a tutor (client) in the same tenant and to one branch; appointments may reference an animal and a trigger rejects animals not owned by the visit's tutor in that branch, so history stays consistent.
- Finance entries are branch-scoped and accounts tenant-scoped under the finance module; every change, including deletion, is audited and history is read through a scoped RPC so audit logs stay manager-only.

- Clinical records use explicit clinical permissions and branch-scoped RLS; responses are append-only snapshots with database-validated answers, and clinical audit events contain no sensitive payload to prevent manager audit access from exposing medical data.
- Clinical files use a private size/type-restricted bucket with tenant/branch/client paths; signed reads require registered metadata and clinical permission, while owners explicitly opt in and other users use protected team grants.
- Consent terms are tenant-authored and versioned (new row per edit, previous deactivated); client consents are append-only snapshots of the accepted text, so legal history never changes.
- Tenant logos live in a private bucket under `<tenant_id>/`, written only by tenant managers and shown via short-lived signed URLs (public buckets are blocked).
- Commercial packages are super-admin templates that only prefill the tenant form; tenants keep their own amounts/modules so editing a package never changes existing contracts.
