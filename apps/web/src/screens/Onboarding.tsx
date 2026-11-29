import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { Wordmark } from '../components/Chrome';
import { api, errorText } from '../lib/api';
import { useTitle } from '../lib/title';

/** One question before the dashboard: what the shop is called. */
export function Onboarding() {
  useTitle('Name your shop');
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const trimmed = name.trim();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!trimmed) {
      setError('Enter a name for your shop.');
      return;
    }
    setPending(true);
    setError(null);
    try {
      await api('/api/workspace', { method: 'POST', json: { name: trimmed } });
      await queryClient.invalidateQueries({ queryKey: ['me'] });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  };
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-[440px] flex-col justify-center px-6 py-16">
      <Wordmark />
      <h1 className="page-title mt-10">What is your shop called?</h1>
      <p className="mt-2 text-muted-foreground">Hosts see this name on their payslips. You can change it later.</p>
      <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
        <Field label="Shop or brand name" error={error} hint="Up to 80 characters.">
          {(id, d, invalid) => (
            <input
              id={id}
              className="control"
              required
              maxLength={80}
              autoComplete="organization"
              placeholder="For example: Nusa Fabrics"
              aria-describedby={d}
              aria-invalid={invalid || undefined}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </Field>
        <Button type="submit" variant="primary" size="lg" block pending={pending} disabled={!trimmed}>
          Continue to dashboard
        </Button>
      </form>
    </main>
  );
}
