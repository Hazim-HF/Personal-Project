# Career

Private job-hunt notes behind the same login as the other apps: companies to
apply to and their perks, recruitment agencies, job sites, and one-to-one prep.
Everything is stored by the API (`/api/career`, tables `career_*`), never in
this repo.

## Run locally

1. Start the API in `services/api` (`npm run dev`). Its `CLIENT_URL` must
   include `http://localhost:3005`.
2. Here, copy `.env.example` to `.env.local`, then:

   ```bash
   npm install
   npm run dev
   ```

3. Open http://localhost:3005 and sign in.

## Deploy

- Vercel project with root directory `apps/career`, domain
  `career.hazimfitri.com`, and `NEXT_PUBLIC_API_URL=https://api.hazimfitri.com`.
- On the API host, add `https://career.hazimfitri.com` to `CLIENT_URL`.
