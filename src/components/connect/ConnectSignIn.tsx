'use client';

import { Dialog, dialogStyles } from '@/components/ui/Dialog';
import { LinkedCardsIcon } from '@/components/ui/icons';
import { SignIn } from '@/components/sync/AccountDialog';
import { authClient, signOutAccount } from '@/lib/auth/client';

/** The parts of the page's query that Better Auth adds to sign it. Dropped when starting over. */
const SIGNATURE_PARAMS = ['sig', 'exp', 'ba_iat', 'ba_pl', 'ba_param', 'prompt'];

/** Goes back to the authorize step with the assistant's original request. Signed in, it moves on to consent. */
function continueAuthorize() {
  const params = new URLSearchParams(window.location.search);
  for (const name of SIGNATURE_PARAMS) params.delete(name);
  window.location.href = `/api/auth/oauth2/authorize?${params.toString()}`;
}

/**
 * /connect: where an assistant sends someone to sign in before connecting.
 * Signing in here carries the assistant's request along (oauthProviderClient), and Better Auth then
 * sends the browser on to /connect/allow. Already signed in, it asks whether to continue as that account.
 */
export function ConnectSignIn() {
  const session = authClient.useSession();
  const leave = () => {
    window.location.href = '/';
  };

  if (session.isPending) return null;

  const user = session.data?.user;
  if (user) {
    return (
      <Dialog
        title="Connect to StillTrue"
        subtitle={`Signed in as ${user.email}.`}
        icon={<LinkedCardsIcon size={20} />}
        onSubmit={continueAuthorize}
        onClose={leave}
        footer={
          <>
            <button type="button" className={dialogStyles.quiet} onClick={() => void signOutAccount(user.id)}>
              Use another account
            </button>
            <span className={dialogStyles.grow} />
            <button type="submit" className={dialogStyles.primary}>
              Continue
            </button>
          </>
        }
      >
        <p className={dialogStyles.subtitle}>Next, you choose whether to let the assistant use your map.</p>
      </Dialog>
    );
  }

  return (
    <SignIn
      onClose={leave}
      title="Sign in to connect"
      subtitle="An assistant wants to connect to your StillTrue map. Sign in first. Next, you choose whether to allow it."
    />
  );
}
