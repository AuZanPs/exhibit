import { useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import type { Citation } from '@exhibit/shared';
import { ConfidenceChip, FlagBadge, Stamp, YesNoPill } from '@/components/Badges';
import { button } from '@/components/button-variants';
import { ExhibitCard } from '@/components/ExhibitCard';
import { ArrowUpRightIcon, CheckIcon, ChevronRightIcon } from '@/components/icons';
import { SectionNum } from '@/components/PageHead';
import { QualityFigures, ReportMeta, headlineMetrics } from '@/components/QualityFigures';
import { Skeleton } from '@/components/States';
import { useMe, usePageTitle } from '@/lib/hooks';
import { PLAN_LIST } from '@/lib/plans';
import { useQuality } from '@/lib/queries';

const SAMPLE_CITATIONS: Citation[] = [
  {
    chunkId: 'c1',
    documentId: 'd1',
    documentTitle: 'Information Security Policy v3.2',
    heading: '7.1 Encryption at rest',
    page: 12,
    quote: 'All customer data stored in production databases and object storage is encrypted at rest using AES-256.',
    verified: true,
    stale: false,
  },
  {
    chunkId: 'c2',
    documentId: 'd2',
    documentTitle: 'SOC 2 Type II Report (2026)',
    heading: 'CC6.1 Logical access',
    page: 41,
    quote: 'Encryption keys are managed by the cloud provider key management service and rotated annually.',
    verified: true,
    stale: false,
  },
];

const FORMATS = ['SIG Lite', 'CAIQ v4', 'HECVAT', 'VSA', 'Custom spreadsheets', 'CSV', 'XLSX'];

const STEPS = [
  {
    title: 'Upload your evidence',
    body: 'Security policies, the SOC 2 report, a pentest summary, architecture notes. PDF, Word, Markdown or text. Each file is split into passages and indexed.',
  },
  {
    title: 'Import the questionnaire',
    body: 'Drop in the customer’s CSV or XLSX. Exhibit finds the question, section and answer columns for you, and you confirm the mapping.',
  },
  {
    title: 'Review cited drafts',
    body: 'Every answer arrives with the exact quotes behind it and a confidence level. Approve, edit, reject or redraft with a hint. Keyboard first.',
  },
  {
    title: 'Export and send',
    body: 'Download the customer’s own spreadsheet with answers filled in, plus an evidence column. Approved answers go to your library for next time.',
  },
];

const TRUST = [
  {
    tag: 'Verified',
    title: 'Every quote is checked against your documents',
    body: 'A citation is kept only if its words appear in the passage it points to. Quotes that do not match are dropped and the answer is flagged.',
  },
  {
    tag: 'Abstains',
    title: 'It says “not found” instead of guessing',
    body: 'When nothing in your evidence answers a question, Exhibit abstains and asks for a person. A blank is cheaper than a wrong yes.',
  },
  {
    tag: 'Stale check',
    title: 'Old evidence is flagged',
    body: 'Give each document a review-by date. Answers that lean on a document past its date are marked stale before they reach a customer.',
  },
  {
    tag: 'Private',
    title: 'Nothing trains on your data',
    body: 'Model providers are configured for zero data retention. Your policies and answers are never used to train anyone’s model.',
  },
];

const FAQ = [
  {
    q: 'Which questionnaires does Exhibit handle?',
    a: 'Any questionnaire that arrives as a spreadsheet: SIG Lite, CAIQ, HECVAT, and the home-grown sheets most procurement teams send. You can also paste rows straight from Excel or Google Sheets.',
  },
  {
    q: 'What happens when my evidence does not cover a question?',
    a: 'The agent abstains. The item is marked “Needs review” with the reason, so a person answers it or adds the missing document. It never invents a control you do not have.',
  },
  {
    q: 'How is the AI spend kept under control?',
    a: 'Each workspace has a monthly AI budget that you set. Runs pause when it is reached, and every answer shows its own cost. Approved answers are reused without a model call, so repeat questions cost nothing.',
  },
  {
    q: 'Is my data used to train models?',
    a: 'No. Model providers are configured with zero data retention and no training on inputs. Your documents are stored in your workspace and deleted on request.',
  },
  {
    q: 'Do I need a SOC 2 report to use it?',
    a: 'No. Teams often start with their security policy and a short architecture note. Exhibit drafts what that evidence supports and tells you which questions need more.',
  },
  {
    q: 'Can my whole team review answers?',
    a: 'Yes. Owners manage settings and billing, editors review and approve, and viewers can read. Starter includes five members and Team fifteen.',
  },
];

function HeroMock() {
  return (
    <div className="mock" aria-label="Example: a drafted answer with its evidence attached" role="img">
      <div className="mock__shadow" aria-hidden="true">
        <span className="label-mono">Q-022 · Privacy</span>
        <span className="flag flag--warn">Abstained</span>
      </div>
      <article className="mock__card" aria-hidden="true">
        <header className="mock__bar">
          <span className="label-mono">Q-014 · Encryption</span>
          <Stamp tone="approved" tilt>
            Approved
          </Stamp>
        </header>
        <p className="mock__q">Is customer data encrypted at rest? Describe key management.</p>
        <div className="mock__answer">
          <YesNoPill value="yes" />
          <p>
            Yes. All customer data in production databases and object storage is encrypted at rest with AES-256.
            Keys are held in the cloud provider’s key management service and rotated every year.
          </p>
        </div>
        <div className="mock__exhibits">
          <ExhibitCard citation={SAMPLE_CITATIONS[0]!} label="Exhibit A-01" />
          <ExhibitCard citation={SAMPLE_CITATIONS[1]!} label="Exhibit B-02" />
        </div>
        <footer className="mock__foot">
          <ConfidenceChip level="high" />
          <FlagBadge flag="reused" />
          <span className="mono ml-auto text-[12px] text-muted-foreground">2 quotes verified · $0.004 · 1.8 s</span>
        </footer>
      </article>
    </div>
  );
}

function LiveQuality() {
  const quality = useQuality();
  return (
    <section className="home-section page-col" aria-labelledby="quality-title">
      <SectionNum n={3}>Measured, not promised</SectionNum>
      <div className="home-split mt-8">
        <div>
          <h2 id="quality-title" className="home-h2">
            We publish our evaluation. Every release.
          </h2>
          <p className="home-p mt-4">
            Exhibit is tested against a fixed set of real questionnaire questions and a sample company’s evidence. These
            are the numbers from the latest run, served live.
          </p>
          <Link to="/quality" className="home-link mt-6">
            Read the full quality report <ChevronRightIcon size={16} />
          </Link>
        </div>
        <div className="min-w-0">
          {quality.isPending ? (
            <div className="figures" aria-label="Loading quality numbers" role="status">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="figure">
                  <Skeleton lines={2} />
                </div>
              ))}
            </div>
          ) : quality.data ? (
            <>
              <QualityFigures metrics={headlineMetrics(quality.data)} />
              <div className="mt-3">
                <ReportMeta report={quality.data} />
              </div>
            </>
          ) : (
            <div className="note">
              <span>
                The live quality numbers are not available right now.{' '}
                <button type="button" className="link-button min-h-0" onClick={() => void quality.refetch()}>
                  Try again
                </button>
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function Home() {
  usePageTitle(null);
  const me = useMe();
  const signedIn = Boolean(me.data);
  const location = useLocation();

  useEffect(() => {
    if (!location.hash) return;
    const el = document.getElementById(location.hash.slice(1));
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [location.hash]);

  return (
    <div className="home">
      <section className="hero page-col">
        <div className="hero__copy">
          <p className="eyebrow">Security questionnaires · for B2B SaaS teams of 10 to 50</p>
          <h1 className="hero__title">
            Answer security questionnaires in an afternoon. <span>With the evidence attached.</span>
          </h1>
          <p className="hero__lede">
            Exhibit reads your policies, SOC 2 report and pentest summary, drafts every answer in the customer’s
            spreadsheet, and pins the exact sentence that backs it up. Your reviewer approves. Your library remembers.
          </p>
          <div className="hero__ctas">
            <Link
              to={signedIn ? '/app' : '/signup'}
              className={button({ variant: 'signal', size: 'xl', pill: true })}
            >
              {signedIn ? 'Open Exhibit' : 'Start free'}
            </Link>
            <Link
              to={signedIn ? '/onboarding?demo=1' : '/signup?demo=1'}
              className={button({ variant: 'outline', size: 'xl', pill: true })}
            >
              Explore the demo workspace
            </Link>
          </div>
          <ul className="hero__fine">
            <li>
              <CheckIcon size={16} /> Free for 2 questionnaires a month
            </li>
            <li>
              <CheckIcon size={16} /> No card to start
            </li>
            <li>
              <CheckIcon size={16} /> Zero data retention
            </li>
          </ul>
        </div>
        <HeroMock />
      </section>

      <div className="formats" aria-label="Formats Exhibit reads">
        <div className="page-col formats__inner">
          <span className="label-mono">Reads</span>
          {FORMATS.map((f) => (
            <span key={f} className="formats__item">
              {f}
            </span>
          ))}
        </div>
      </div>

      <section id="how" className="home-section page-col" aria-labelledby="how-title">
        <SectionNum n={1}>How it works</SectionNum>
        <h2 id="how-title" className="home-h2 mt-8 max-w-[22ch]">
          From a 200-row spreadsheet to a cited answer set, in four steps.
        </h2>
        <ol className="how">
          {STEPS.map((s, i) => (
            <li key={s.title} className="how__step">
              <span className="how__num">{String(i + 1).padStart(2, '0')}</span>
              <h3 className="how__title">{s.title}</h3>
              <p className="how__body">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="home-section page-col" aria-labelledby="trust-title">
        <SectionNum n={2}>Why reviewers trust it</SectionNum>
        <div className="home-split mt-8">
          <h2 id="trust-title" className="home-h2">
            A draft is only as good as the evidence it can show you.
          </h2>
          <ul className="trust">
            {TRUST.map((t) => (
              <li key={t.tag} className="trust__item">
                <span className="exhibit-tag">{t.tag}</span>
                <h3 className="trust__title">{t.title}</h3>
                <p className="trust__body">{t.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <LiveQuality />

      <section className="home-section page-col" aria-labelledby="pricing-title">
        <SectionNum n={4}>Pricing</SectionNum>
        <div className="home-split mt-8">
          <div>
            <h2 id="pricing-title" className="home-h2">
              Priced for a 30-person company, not a procurement department.
            </h2>
            <p className="home-p mt-4">
              The established tools start near $10,000 a year and are sold through a sales call. Exhibit starts free and
              tops out at $149 a month, with the AI spend capped by a budget you set.
            </p>
            <Link to="/pricing" className="home-link mt-6">
              Compare plans <ChevronRightIcon size={16} />
            </Link>
          </div>
          <ul className="price-rows">
            {PLAN_LIST.map((p) => (
              <li key={p.id} className="price-row">
                <span className="price-row__name">{p.name}</span>
                <span className="price-row__blurb">{p.blurb}</span>
                <span className="price-row__price mono">
                  ${p.priceUsdMonthly}
                  <small>/mo</small>
                </span>
              </li>
            ))}
            <li className="price-row price-row--compare">
              <span className="price-row__name">Enterprise tools</span>
              <span className="price-row__blurb">Annual contracts, sales-led onboarding</span>
              <span className="price-row__price mono">
                $9,600+<small>/yr</small>
              </span>
            </li>
          </ul>
        </div>
      </section>

      <section className="home-section page-col" aria-labelledby="faq-title">
        <SectionNum n={5}>Questions</SectionNum>
        <div className="home-split mt-8">
          <h2 id="faq-title" className="home-h2">
            Asked before you sign up.
          </h2>
          <div className="faq">
            {FAQ.map((f) => (
              <details key={f.q} className="faq__item">
                <summary className="faq__q">{f.q}</summary>
                <p className="faq__a">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="closing" aria-labelledby="closing-title">
        <div className="page-col closing__inner">
          <p className="label-mono closing__label">Exhibit A</p>
          <h2 id="closing-title" className="closing__title">
            The next questionnaire is already in someone’s inbox.
          </h2>
          <div className="flex flex-wrap gap-3">
            <Link to={signedIn ? '/app' : '/signup'} className={button({ variant: 'secondary', size: 'xl', pill: true })}>
              {signedIn ? 'Open Exhibit' : 'Start free'}
            </Link>
            <Link to="/security" className="closing__link">
              How we handle your data <ArrowUpRightIcon size={16} />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
