import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { PLANS, formatDateId, wibDate } from '@hostroll/shared';
import { Button } from '../components/Button';
import { PageHead } from '../components/Chrome';
import { AlertDialog } from '../components/Dialog';
import { Field } from '../components/Field';
import { useToast } from '../components/Toast';
import { LogOutIcon, TrashIcon } from '../components/icons';
import { api, errorText } from '../lib/api';
import { signOut } from '../lib/auth-client';
import { useMe } from '../lib/queries';
import { useTitle } from '../lib/title';

export function Settings() {
  useTitle('Settings');
  const me = useMe();
  const workspace = me.data?.workspace;
  const user = me.data?.user;
  if (!workspace || !user) return null;
  const plan = PLANS[workspace.effectivePlan];
  return (
    <>
      <PageHead title="Settings" description="Your shop, your account, and how to leave." />
      <div className="max-w-[720px] divide-y divide-[var(--line)] border-t border-border">
        <section className="py-8" aria-labelledby="shop-heading">
          <h2 id="shop-heading" className="section-title">
            Shop
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Hosts see this name at the top of their payslips.</p>
          <ShopNameForm key={workspace.name} current={workspace.name} />
        </section>

        <section className="py-8" aria-labelledby="plan-heading">
          <h2 id="plan-heading" className="section-title">
            Plan
          </h2>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p>
              <span className="font-medium">{plan.name}</span>
              <span className="text-muted-foreground">
                {workspace.effectivePlan !== 'free' && workspace.planUntil
                  ? `, active until ${formatDateId(wibDate(workspace.planUntil))}`
                  : `, up to ${plan.hostLimit} active hosts`}
              </span>
            </p>
            <Link to="/app/billing" className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">
              Manage billing
            </Link>
          </div>
        </section>

        <section className="py-8" aria-labelledby="account-heading">
          <h2 id="account-heading" className="section-title">
            Account
          </h2>
          <dl className="mt-4">
            <dt className="text-sm text-muted-foreground">Signed in as</dt>
            <dd className="mt-0.5 font-medium break-all">{user.email}</dd>
          </dl>
          <SignOutButton />
        </section>

        <section className="py-8" aria-labelledby="danger-heading">
          <h2 id="danger-heading" className="section-title text-error">
            Delete account
          </h2>
          <DangerZone shopName={workspace.name} />
        </section>
      </div>
    </>
  );
}

function ShopNameForm({ current }: { current: string }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState(current);
  const [error, setError] = useState<string | null>(null);
  const trimmed = name.trim();
  const fieldError = trimmed ? null : 'Enter a name for your shop.';
  const changed = trimmed !== current;
  const save = useMutation({
    mutationFn: () => api('/api/workspace', { method: 'PATCH', json: { name: trimmed } }),
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      toast('Shop name saved.');
    },
    onError: (err) => setError(errorText(err)),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (fieldError || !changed) return;
    save.mutate();
  };
  return (
    <form onSubmit={submit} className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-start" noValidate>
      <Field label="Shop or brand name" className="min-w-0 flex-1" error={fieldError ?? error}>
        {(id, d, invalid) => (
          <input
            id={id}
            className="control"
            maxLength={80}
            autoComplete="organization"
            aria-describedby={d}
            aria-invalid={invalid || undefined}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
          />
        )}
      </Field>
      <Button type="submit" variant="primary" className="sm:mt-[26px]" pending={save.isPending} disabled={!changed || !!fieldError}>
        Save name
      </Button>
    </form>
  );
}

function SignOutButton() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  return (
    <Button
      variant="secondary"
      className="mt-5"
      pending={pending}
      onClick={async () => {
        setPending(true);
        await signOut();
        queryClient.clear();
        navigate('/');
      }}
    >
      <LogOutIcon />
      Sign out
    </Button>
  );
}

function DangerZone({ shopName }: { shopName: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);
  const matches = typed.trim().toLowerCase() === shopName.trim().toLowerCase();
  const remove = useMutation({
    mutationFn: () => api<{ ok: true }>('/api/account', { method: 'DELETE', json: { confirm: typed.trim() } }),
    onSuccess: async () => {
      setOpen(false);
      queryClient.clear();
      try {
        await signOut();
      } catch {
        /* the server already cleared the session cookies */
      }
      navigate('/', { replace: true });
      toast('Your account and shop data have been deleted.');
    },
    onError: (err) => setError(errorText(err)),
  });
  const close = () => {
    if (remove.isPending) return;
    setOpen(false);
    setTyped('');
    setError(null);
  };
  return (
    <div className="danger-zone mt-4">
      <p className="max-w-[60ch]">
        This deletes your account, your shop, every host, the whole schedule and all payslips. Payslip links you sent stop
        working. It cannot be undone.
      </p>
      <Button variant="danger" className="mt-5" onClick={() => setOpen(true)}>
        <TrashIcon />
        Delete account
      </Button>
      <AlertDialog
        open={open}
        onClose={close}
        onConfirm={() => {
          if (matches) remove.mutate();
        }}
        pending={remove.isPending}
        confirmDisabled={!matches}
        error={error}
        title="Delete your account?"
        description="Everything in your shop is removed for good. There is no way to bring it back."
        confirmLabel="Delete account"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (matches && !remove.isPending) remove.mutate();
          }}
          noValidate
        >
          <Field label={`Type “${shopName}” to confirm`}>
            {(id) => (
              <input
                id={id}
                className="control"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                data-autofocus
                value={typed}
                onChange={(e) => {
                  setTyped(e.target.value);
                  setError(null);
                }}
              />
            )}
          </Field>
        </form>
      </AlertDialog>
    </div>
  );
}
