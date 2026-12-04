# finanx web

Next.js 15 front end for `../ledger-backend`. Route handlers under `src/app/api/*` forward to the Go backend with the signed-in session as a bearer token, kept in an httpOnly cookie.

## Run locally

```
npm install
cp .env.example .env.local   # fill in values
npm run dev
```

- `API_BASE_URL`: the backend including its prefix, e.g. `http://localhost:8081/finance/api`.
- Sign in with a username or email and a password (Neon Auth). The backend checks them; create logins with its `cmd/setlogin`.

The last API replies are kept in the browser's localStorage (up to a day) so pages open at once and then refresh. They are removed on sign-out and when the login page opens; see `src/lib/query-cache.ts`.

Pages: Dashboard, Accounts, Cards, Transactions, Categories, Vendors.
