import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { Wordmark } from '../components/Chrome';
import { api, errorText } from '../lib/api';

/** One question before the dashboard: what the shop is called. */
export function Onboarding() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      await api('/api/workspace', { method: 'POST', json: { name } });
      await queryClient.invalidateQueries({ queryKey: ['me'] });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  };
  return (
    <main className="mx-auto flex min-h-dvh max-w-[440px] flex-col justify-center px-6 py-16">
      <Wordmark />
      <h1 className="page-title mt-10">Apa nama toko kamu?</h1>
      <p className="mt-2 text-muted-foreground">Nama ini muncul di slip gaji host. Bisa diganti nanti.</p>
      <form onSubmit={submit} className="mt-8 space-y-5">
        <Field label="Nama toko atau brand" error={error}>
          {(id) => (
            <input
              id={id}
              className="control"
              required
              maxLength={80}
              placeholder="Contoh: Toko Kain Nusa"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </Field>
        <Button type="submit" variant="primary" size="lg" block pending={pending} disabled={!name.trim()}>
          Lanjut ke dasbor
        </Button>
      </form>
    </main>
  );
}
