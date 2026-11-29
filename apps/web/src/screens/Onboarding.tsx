import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { RequireAuth } from '@/components/AppLayout';
import { Button } from '@/components/Button';
import { TextAreaField, TextField } from '@/components/Field';
import { SectionNum } from '@/components/PageHead';
import { InlineError } from '@/components/States';
import { api } from '@/lib/api';
import { ME_KEY, usePageTitle } from '@/lib/hooks';
import { wsPath } from '@/lib/workspace';

export function Onboarding() {
  usePageTitle('Set up your workspace');
  return <RequireAuth>{() => <OnboardingForm />}</RequireAuth>;
}

function OnboardingForm() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const [name, setName] = useState('');
  const [profile, setProfile] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);

  const done = async (wid: string) => {
    await qc.invalidateQueries({ queryKey: ME_KEY });
    navigate(wsPath(wid), { replace: true });
  };
  const create = useMutation({
    mutationFn: () => api.createWorkspace({ name: name.trim(), companyProfile: profile.trim() }),
    onSuccess: (w) => done(w.id),
  });
  const demo = useMutation({ mutationFn: api.createDemo, onSuccess: (r) => done(r.workspaceId) });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) return setNameError('Use at least 2 characters.');
    setNameError(null);
    create.mutate();
  }

  return (
    <div className="page-col">
      <div className="mx-auto max-w-[640px] py-14">
        <p className="eyebrow">Welcome to Exhibit</p>
        <h1 className="page-title mt-2">Set up your workspace</h1>
        <p className="page-lede">One workspace per company. Your evidence, questionnaires and answer library live here.</p>

        <div className="panel mt-8">
          <form className="panel__body flex flex-col gap-5" onSubmit={submit} noValidate>
            <SectionNum n={1}>Create a workspace</SectionNum>
            <TextField label="Company name" value={name} onChange={(e) => setName(e.target.value)} error={nameError} maxLength={80} autoFocus />
            <TextAreaField
              label="Company profile"
              value={profile}
              onChange={(e) => setProfile(e.target.value)}
              maxLength={2000}
              rows={5}
              placeholder="We are a 30-person B2B SaaS company. Our product runs on AWS in us-east-1, customer data is stored in Postgres…"
              hint="Given to the AI as context for every answer: what you sell, where you host, team size. Keep it factual; it is not quoted as evidence."
            />
            <InlineError error={create.error} />
            <div>
              <Button type="submit" variant="primary" size="lg" pending={create.isPending}>
                Create workspace
              </Button>
            </div>
          </form>
        </div>

        <div className={`panel mt-4${params.get('demo') === '1' ? ' border-[var(--signal)]' : ''}`}>
          <div className="panel__body flex flex-col gap-4">
            <SectionNum n={2}>Or look around first</SectionNum>
            <p className="text-muted-foreground">
              A demo workspace comes with sample policies, a SOC 2 summary and a questionnaire already drafted, so you
              can try the review screen right away.
            </p>
            <InlineError error={demo.error} />
            <div>
              <Button variant="outline" size="lg" pending={demo.isPending} onClick={() => demo.mutate()}>
                Explore a demo workspace
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
