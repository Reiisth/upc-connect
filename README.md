# UPC Connect

[![UPC Connect — United Pentecostal Church Batangas City and Bauan](public/upc-connect-share.jpg)](https://www.upc-connect.org/)

UPC Connect serves United Pentecostal Church Batangas City and Bauan. The public site shares church announcements, a daily theme or Bible verse, and links to the church's Facebook page and livestream. Members, families, and church teams can sign in for the records and tools available to their accounts.

## What the system supports

- Member profiles, linked family accounts, branch assignments, and transfers or departures
- Service scheduling, QR and manual attendance, inactivity monitoring, and follow-ups
- Water and Holy Ghost baptism records and financial contributions
- Branch and date-based dashboards, exports, and optional AI-assisted decision support
- Historical data imports, staff roles and permissions, and system activity logs
- Administrator-managed announcements, daily messages, and livestream links

## Run locally

UPC Connect uses Next.js, TypeScript, Tailwind CSS, and Supabase for authentication and PostgreSQL.

1. Install dependencies with `npm ci`.
2. Copy [`.env.example`](.env.example) to `.env.local` and configure a development Supabase project. Keep the Supabase secret key server-side.
3. Apply the [database migrations](supabase/migrations) to your development database.
4. Run `npm run dev` and open [localhost:3000](http://localhost:3000).

Run `npm test` for the Node test suite and `npm run build` to check the production build.

## Links

- [UPC Connect](https://www.upc-connect.org/)
- [UPC Batangas City and Bauan on Facebook](https://www.facebook.com/UPCBatangasCityBauan)
- [Privacy Policy](https://www.upc-connect.org/privacy)
