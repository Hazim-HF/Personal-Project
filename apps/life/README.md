# Life

A private page for my own targets and the habits behind them, doa and hajat,
a wishlist, a bucket list and free notes, behind the same login as the other
apps. Everything is stored by the API (`/api/life`, tables `life_*`), never in
this repo.

- **Today**: tick off today's habits, a doa for the day, weight against the
  target, hajat, wishlist and bucket list at a glance, and pinned notes.
- **Targets**: a target with a start and end date and a system of daily habits.
  Each target has a week-by-week tick grid, a note per week, a weekly log
  (days kept out of 7) and free notes for reviews.
- **Health**: weigh-ins against a target weight (chart, change, BMI with
  Malaysian cut-offs), and fitness tests (push-ups, sit-ups, 2.4 km run)
  against the standards table for your age group, kept in `lib/fitness.ts`.
- **Doa**: Arabic, rumi, maksud and rujukan, by category, with favourites.
  **Hajat**: what I'm asking for, and the date each one was granted.
- **Wishlist**: price, priority and status; once bought, when, what it cost and
  whether it was worth it.
- **Bucket list**: by category, ticked off with the date.
- **Notes**: anything else, with tags and pins.

## Run locally

1. Start the API in `services/api` (`npm run dev`). Its `CLIENT_URL` must
   include `http://localhost:3006`.
2. Here, copy `.env.example` to `.env.local`, then:

   ```bash
   npm install
   npm run dev
   ```

3. Open http://localhost:3006 and sign in.

## Deploy

- Vercel project with root directory `apps/life`, domain
  `life.hazimfitri.com`, and `NEXT_PUBLIC_API_URL=https://api.hazimfitri.com`.
- On the API host, add `https://life.hazimfitri.com` to `CLIENT_URL` and run
  `npm run prisma:deploy` for the `life_*` tables.
