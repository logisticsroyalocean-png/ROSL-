# Royal Ocean client portal

| Page | Path | Who uses it |
|---|---|---|
| Login | `portal/index.html` | Clients and staff. The "Client Login" button on royalosl.com links here |
| Client dashboard | `portal/dashboard.html` | Clients: shipments, live tracking, documents, rebooking, finance |
| Admin panel | `portal/admin/index.html` | Staff: overview, jobs, booking requests, client logins, finance, team |

## Demo logins

| Role | Email | Password |
|---|---|---|
| Client | demo@client.com | client123 |
| Admin (Mujtaba) | mujtaba@royalosl.com | admin123 |
| Staff (Raahim) | raahim@royalosl.com | staff123 |

## Demo mode: read before using real client data

All data lives in the visitor's browser (`localStorage`), so the portal can be clicked through with no server.
This is **not secure**, and nothing is shared between different computers.

To go live, replace the `Auth` and `DB` objects in `js/store.js` with a real backend
(recommended: Supabase Auth + Postgres with row-level security so each client only sees its own rows,
and Supabase Storage for B/L and invoice PDFs). The pages only call `Auth` and `DB`, so the UI stays as is.
