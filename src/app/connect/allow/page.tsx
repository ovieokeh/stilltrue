import { verifyOAuthQueryParams } from '@better-auth/oauth-provider';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { AllowAssistant } from '@/components/connect/AllowAssistant';
import styles from '@/components/connect/Connect.module.css';
import { SiteHeader } from '@/components/site/SiteHeader';
import { getAuth } from '@/lib/auth/server';
import { clientSummary } from '@/lib/server/connections';

export const metadata: Metadata = { title: 'Allow an assistant · StillTrue' };

/**
 * The consent page Better Auth sends people to. It checks the request's signature, then names the
 * assistant by what it registered and, more reliably, by where its sign-in returns to.
 */
export default async function AllowPage({ searchParams }: PageProps<'/connect/allow'>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    for (const item of Array.isArray(value) ? value : [value]) if (item !== undefined) params.append(key, item);
  }
  const auth = await getAuth();
  const valid = await verifyOAuthQueryParams(params.toString(), (await auth.$context).secret);
  const client = valid ? clientSummary(params.get('client_id') ?? '') : null;
  const session = await auth.api.getSession({ headers: await headers() });

  return (
    <div className={styles.page}>
      <SiteHeader />
      {client && session?.user ? (
        <AllowAssistant name={client.name} host={client.host} email={session.user.email} userId={session.user.id} />
      ) : (
        <main style={{ padding: '48px 24px', maxWidth: '60ch', margin: '0 auto' }}>
          <h1>This link has expired</h1>
          <p>Go back to the assistant and connect to StillTrue again.</p>
        </main>
      )}
    </div>
  );
}
