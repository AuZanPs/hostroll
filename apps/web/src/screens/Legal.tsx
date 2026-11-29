import { Link } from 'react-router';
import { useTitle } from '../lib/title';

const PAGES = {
  terms: {
    title: 'Terms of service',
    body: (
      <>
        <p>These terms apply to shop owners and their teams using Hostroll.</p>
        <h2>Your account and data</h2>
        <p>
          You are responsible for your account and what you enter into it, including host details and GMV figures. Hostroll
          works out pay from the data you enter, so check each payslip before you pay a host.
        </p>
        <h2>Paid plans</h2>
        <ul>
          <li>Paid plans are bought for 30 days at a time and do not renew automatically.</li>
          <li>When a plan ends, your shop goes back to the free plan. Your data is not deleted.</li>
          <li>Prices may change; a change never affects a period you have already paid for.</li>
        </ul>
        <h2>What you may not do</h2>
        <p>Do not use Hostroll to store unlawful data, or other people’s personal data without a lawful basis.</p>
      </>
    ),
  },
  privacy: {
    title: 'Privacy policy',
    body: (
      <>
        <p>We keep as little data as we can, in line with Indonesia’s Personal Data Protection Law.</p>
        <h2>What we store</h2>
        <ul>
          <li>The account owner’s name and email.</li>
          <li>Host names, optional WhatsApp numbers, pay schemes, schedules and the live results you enter.</li>
          <li>Your plan payment history. Card and bank details are handled by Midtrans and never stored by Hostroll.</li>
        </ul>
        <h2>Payslip links</h2>
        <p>Anyone who has a payslip link can open it. Only send a link to the host it belongs to.</p>
        <h2>Deleting your data</h2>
        <p>
          You can delete hosts and sessions at any time. To delete your whole account and shop, use the danger zone in
          Settings; it removes everything at once.
        </p>
      </>
    ),
  },
  refunds: {
    title: 'Refund policy',
    body: (
      <>
        <p>Plans are bought for 30 days without automatic renewal, so you are never charged for something you did not approve.</p>
        <ul>
          <li>You can ask for a full refund within 7 days of your first payment for a plan.</li>
          <li>Duplicate payments caused by a system fault are always refunded.</li>
          <li>Refunds go back to the original payment method through Midtrans within 14 working days.</li>
        </ul>
      </>
    ),
  },
} as const;

export function Legal({ page }: { page: keyof typeof PAGES }) {
  const { title, body } = PAGES[page];
  useTitle(title);
  return (
    <main className="mx-auto max-w-[760px] px-6 py-16 md:px-11">
      <h1 className="page-title">{title}</h1>
      <div className="prose-legal mt-6">{body}</div>
    </main>
  );
}

export function NotFound({ inApp = false }: { inApp?: boolean }) {
  useTitle('Page not found');
  const content = (
    <>
      <h1 className="page-title">Page not found</h1>
      <p className="mt-3 text-muted-foreground">This link may have a typo, or it is no longer in use.</p>
      <Link to={inApp ? '/app' : '/'} className="mt-6 inline-flex min-h-11 items-center font-medium underline underline-offset-4">
        {inApp ? 'Back to overview' : 'Back to the homepage'}
      </Link>
    </>
  );
  if (inApp) return <div className="py-12">{content}</div>;
  return <main className="mx-auto max-w-[760px] px-6 py-24 md:px-11">{content}</main>;
}
