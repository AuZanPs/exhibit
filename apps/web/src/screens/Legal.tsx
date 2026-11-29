import type { ReactNode } from 'react';
import { usePageTitle } from '@/lib/hooks';

function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  usePageTitle(title);
  return (
    <div className="page-col">
      <article className="prose-page">
        <p className="eyebrow">Legal · last updated {updated}</p>
        <h1 className="mt-2">{title}</h1>
        <p className="note template-note">
          This is a template written in plain English. Review it with a lawyer before relying on it. “Exhibit”, “we” and
          “us” refer to the company that operates the service.
        </p>
        {children}
      </article>
    </div>
  );
}

export function Terms() {
  return (
    <LegalPage title="Terms of Service" updated="November 2026">
      <h2>1. The service</h2>
      <p>Exhibit helps you draft answers to security questionnaires from documents you upload. Drafts are suggestions; you are responsible for reviewing and approving every answer you send to a customer.</p>
      <h2>2. Your account</h2>
      <p>Keep your credentials secure and tell us promptly about any unauthorised use. Workspace owners control who has access to their workspace.</p>
      <h2>3. Your content</h2>
      <p>You keep all rights to the documents, questionnaires and answers you put into Exhibit. You give us permission to store and process them only to provide the service to you.</p>
      <h2>4. Acceptable use</h2>
      <ul>
        <li>Do not upload content you do not have the right to share.</li>
        <li>Do not attempt to access other workspaces or disrupt the service.</li>
        <li>Do not use Exhibit to produce statements you know to be false.</li>
      </ul>
      <h2>5. Plans and billing</h2>
      <p>Paid plans are billed monthly in advance and renew until cancelled. AI usage is capped by the monthly budget set in your workspace. Fees are non-refundable except where the law requires.</p>
      <h2>6. Availability and changes</h2>
      <p>We aim for high availability but do not guarantee uninterrupted service. We may change features; we will give notice of material changes to these terms.</p>
      <h2>7. Liability</h2>
      <p>To the extent the law allows, our total liability is limited to the fees you paid in the twelve months before the claim. We are not liable for indirect or consequential losses.</p>
      <h2>8. Ending the agreement</h2>
      <p>You can cancel at any time. We may suspend accounts that break these terms. After termination you can request export or deletion of your data.</p>
    </LegalPage>
  );
}

export function Privacy() {
  return (
    <LegalPage title="Privacy Policy" updated="November 2026">
      <h2>What we collect</h2>
      <ul>
        <li>Account data: your name, email address and password hash.</li>
        <li>Workspace content: documents, questionnaires, drafted and approved answers.</li>
        <li>Usage data: model calls, token counts and costs, needed to enforce your AI budget.</li>
        <li>Billing data, handled by our payment provider. We never see full card numbers.</li>
      </ul>
      <h2>How we use it</h2>
      <p>Only to run the service: to index your evidence, draft answers, show you usage, and bill you. We do not sell personal data and do not use your content to train models.</p>
      <h2>Who processes it</h2>
      <p>Our hosting provider (Cloudflare), our AI model providers (configured for zero data retention), our email provider, and our payment provider. A current list is available on request.</p>
      <h2>Retention and deletion</h2>
      <p>Content is kept while your workspace exists. Delete a document and it is removed from the index; ask us to delete a workspace and its content is erased within 30 days, including backups.</p>
      <h2>Your rights</h2>
      <p>You can access, correct, export or delete your personal data. Contact us at privacy@exhibit.example.</p>
    </LegalPage>
  );
}

export function Security() {
  return (
    <LegalPage title="Security" updated="November 2026">
      <p>Security questionnaires are full of sensitive detail. Here is how we handle yours.</p>
      <h2>Where your data lives</h2>
      <p>Structured data is stored in Cloudflare D1 and uploaded files in Cloudflare R2. Both are encrypted at rest by the platform, and all traffic uses TLS.</p>
      <h2>Model providers</h2>
      <p>Passages from your evidence are sent to model providers only to draft an answer. Providers are configured with zero data retention, and no customer data is used to train any model.</p>
      <h2>Verification</h2>
      <p>Every quote in a draft is checked against the passage it cites. Quotes that are not found are dropped and the answer is flagged, so a reviewer never approves an invented citation.</p>
      <h2>Access</h2>
      <p>Workspaces are isolated. Members have owner, editor or viewer roles; settings and billing are owner only. Sessions use secure, HTTP-only cookies.</p>
      <h2>Deletion</h2>
      <p>Delete any document at any time. Request deletion of a workspace and its content is erased within 30 days.</p>
      <h2>Reporting a vulnerability</h2>
      <p>Email security@exhibit.example. We respond within two business days.</p>
    </LegalPage>
  );
}

export function Dpa() {
  return (
    <LegalPage title="Data Processing Summary" updated="November 2026">
      <p>A short summary of our data processing terms. A full Data Processing Agreement is available on request.</p>
      <table>
        <tbody>
          <tr><th>Roles</th><td>You are the controller; Exhibit is the processor.</td></tr>
          <tr><th>Purpose</th><td>Indexing evidence and drafting questionnaire answers for you.</td></tr>
          <tr><th>Data</th><td>Business documents and account contact details. Avoid uploading special-category personal data.</td></tr>
          <tr><th>Subprocessors</th><td>Cloudflare (hosting, storage), AI model providers (zero retention), email and payment providers.</td></tr>
          <tr><th>Security</th><td>Encryption in transit and at rest, workspace isolation, role-based access.</td></tr>
          <tr><th>Breach notice</th><td>Without undue delay, and within 72 hours of becoming aware.</td></tr>
          <tr><th>Deletion</th><td>On request, or within 30 days of termination.</td></tr>
        </tbody>
      </table>
    </LegalPage>
  );
}
