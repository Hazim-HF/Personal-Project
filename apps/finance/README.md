This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## What's in the app

Besides accounts, transactions, budgets, reports, the tax page and the health
score:

- **Work hours** (`/hours`): shows amounts as hours of work, from your take-home
  pay less unpaid time and job costs. Pay is kept by month, so old purchases
  keep the rate of their time. The clock in the header flips it. Tax and loan
  figures always stay in RM.
- **Edit anything** (`/transactions`): open a transaction to change, copy, split,
  claim or delete it, or press Select to change many at once. Tap the face to
  say how a purchase felt.
- **Split bills and claims** (`/owed`): a bill counts in full until money comes
  back. Money back is saved as an income row marked `isPayback` in the
  purchase's own category, so it comes off spending and isn't income.
- **Planned and owing** (`/commitments`): planned payments, instalments (the ones
  in card statements are found by themselves) and loans.
- **Albums**, **things you own** (cost per day) and **your own categories**.
- **Card bills**: set a statement day and due date on a card to see what's due.
- **Months from payday**: budgets and monthly reports can start on any day.

Payments marked as paid aren't added to an account unless you ask, because a
statement import would bring the same one in again.

## Future enhancements

1. **Auto capture from notifications.** Record a transaction as soon as a bank or
   e-wallet payment notification arrives, instead of waiting for the monthly
   statement import. Each one gets an amount, merchant, account and category,
   is matched against later statement imports so nothing is counted twice, and
   shows up on the tax page if it looks claimable. Needs a small companion on
   the phone to forward notifications to the API (Android can read them; iOS
   can't, so it would rely on Shortcuts automations or email alerts).
2. **Scan receipts directly.** Take a photo of a receipt or upload one from the
   tax claim form, read the shop, date and total from it (or from its
   e-invoice QR code), suggest the relief, and keep the image with the claim.
   Needs file storage for the images, kept for seven years for LHDN, and the
   claims export would then include each receipt.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
