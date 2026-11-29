# Eval report: Northwind Analytics v1

Generated 2026-11-29T18:02:44.066Z in offline mode. Model `local/extractive`, embedder `local/hash-embed`. 48 questions over 7 evidence documents; documents past their review date on 2026-11-29 count as stale.

| Metric | Value | Gate | Status |
| --- | ---: | ---: | --- |
| Retrieval recall@5 | 100.0% | >= 95.0% | ok |
| Answer accuracy | 77.5% | >= 75.0% | ok |
| Citation validity | 100.0% | >= 99.0% | ok |
| Abstention precision | 100.0% | >= 90.0% | ok |
| Abstention recall | 62.5% | >= 60.0% | ok |
| Hallucination rate | 6.3% | <= 7.0% | ok |
| Library reuse rate | 6.3% | >= 5.0% | ok |
| Cost per question | $0 | <= $0 | ok |
| Latency p50 | 1 ms |  |  |
| Latency p95 | 1.6 ms | <= 250 ms | ok |

## Pass rate by category

| Category | Passed |
| --- | ---: |
| answerable | 19/25 |
| negative | 4/6 |
| stale | 2/3 |
| paraphrase | 6/6 |
| abstain | 5/8 |

## Cases

| ID | Result | Question | Expected | Got |
| --- | --- | --- | --- | --- |
| AC-01 | pass | Do you require multi-factor authentication for all employee access to production systems? | yes · mentions hardware security keys · from information-security-policy.md | yes · Yes. All workforce accounts require multi-factor authentication with FIDO2 hardware security keys. |
| AC-02 | pass | Are user access rights to production systems reviewed periodically? | yes · mentions quarterly · from information-security-policy.md | yes · Yes. Access rights to production systems and critical SaaS applications are reviewed quarterly by system owners and the Security Lead. |
| AC-03 | pass | Do you use single sign-on (SSO) for workforce applications? | yes · mentions google workspace · from information-security-policy.md | yes · Yes. Workforce identity is managed centrally in Google Workspace, and single sign-on through Google Workspace is enforced for every application that supports SAML or OIDC. |
| AC-04 | pass | Do you use Okta as your workforce identity provider? | no · from information-security-policy.md | no · No. Northwind does not use Okta or any other third-party identity provider. |
| EN-01 | pass | Is customer data encrypted at rest? | yes · mentions aes-256 · from information-security-policy.md | yes · Yes. All customer data is encrypted at rest using AES-256. |
| EN-02 | pass | Is data encrypted in transit over public networks? | yes · mentions tls 1.2 · from information-security-policy.md | yes · Yes. Data in transit over public networks is encrypted with TLS 1.2 or higher. |
| EN-03 | pass | Do you support customer-managed encryption keys (BYOK)? | no · from information-security-policy.md | no · No. Northwind does not offer customer-managed keys or bring-your-own-key (BYOK), and customers cannot supply or revoke their own encryption keys. |
| EN-04 | pass | Describe how encryption keys are generated, stored and rotated. | answer · mentions key management · from information-security-policy.md | Encryption keys are generated, stored and rotated by the cloud provider's key management service. |
| LM-01 | **fail** | Are security and audit logs retained, and for how long? | yes · mentions 400 days · from information-security-policy.md | no · No. Security and audit logs are retained for 400 days in a dedicated R2 bucket with object lock enabled, so that entries cannot be altered or deleted during the retention period. |
| VM-01 | pass | What are your remediation timelines for critical and high severity vulnerabilities? | answer · mentions 7 days, 30 days · from information-security-policy.md | Critical vulnerabilities must be remediated within 7 days and high severity vulnerabilities within 30 days of discovery. |
| VM-02 | pass | Do you conduct independent penetration testing at least annually? | yes · from penetration-test-summary-2025.md | yes · Yes. Northwind commissions an independent penetration test of its platform at least once a year and after major architectural changes. |
| VM-03 | **fail** | Summarize the findings of your most recent penetration test. | answer · mentions medium · from penetration-test-summary-2025.md | The most recent test was completed in March 2026 and simulated the loss of the us-east-1 region. |
| VM-04 | pass | Were any critical or high severity findings identified in your last penetration test? | no · from penetration-test-summary-2025.md | no · No. The assessment identified no critical or high severity findings. |
| VM-05 | pass | Do you operate a public bug bounty program, and what are the maximum payouts? | abstain (not covered by the evidence) | abstained: No passage in the evidence addresses this question. |
| IR-01 | pass | Do you maintain a documented incident response plan? | yes · from incident-response-plan.md | yes · Yes. At least two people are trained for every critical operational task, and on-call coverage is maintained as described in the Incident Response Plan. |
| IR-02 | **fail** | Do you have 24/7 on-call coverage for security incidents? | yes · mentions pagerduty · from incident-response-plan.md | yes · Yes. The on-call engineer is Incident Commander until they hand over to the Security Lead or the Chief Technology Officer. |
| IR-03 | pass | How quickly will you notify customers of a confirmed data breach? | answer · mentions 72 hours · from incident-response-plan.md | Northwind notifies affected customers within 72 hours of confirming a security breach involving their data. |
| IR-04 | pass | Is the incident response plan tested at least annually? | yes · mentions tabletop · from incident-response-plan.md | yes · Yes. Northwind tests this plan at least annually with a tabletop exercise that walks through a realistic scenario. |
| IR-05 | pass | What is the coverage amount of your cyber liability insurance policy? | abstain (not covered by the evidence) | abstained: No passage in the evidence addresses this question. |
| BC-01 | pass | What are your recovery point objective and recovery time objective? | answer · mentions 1 hour, 4 hours · from business-continuity-and-dr.md | Northwind's recovery point objective (RPO) is 1 hour and its recovery time objective (RTO) is 4 hours for the production platform. |
| BC-02 | pass | Are database backups performed daily, and how long are they retained? | yes · mentions 35 days · from business-continuity-and-dr.md | yes · Yes. Full database backups are taken daily at 02:00 UTC and retained for 35 days. |
| BC-03 | **fail** | When was your disaster recovery plan last tested? | answer · mentions march 2026 · from business-continuity-and-dr.md | The full disaster recovery plan is tested annually. |
| BC-04 | pass | Can customers tour your physical data center facilities? | abstain (not covered by the evidence) | abstained: No passage in the evidence addresses this question. |
| BC-05 | **fail** | What monthly uptime percentage do you commit to in your service level agreement? | abstain (not covered by the evidence) | It summarizes the commitments in Northwind's Data Processing Agreement and Terms of Service. |
| CO-01 | pass | Do you have a current SOC 2 Type II report? | yes · mentions type ii · from soc2-type2-summary.md | yes · Yes. This document summarizes Northwind's most recent SOC 2 Type II report for customers and prospects. |
| CO-02 | **fail** | What period does your most recent SOC 2 report cover, and who was the auditor? | answer · mentions ledgerline · from soc2-type2-summary.md | This document summarizes Northwind's most recent SOC 2 Type II report for customers and prospects. |
| CO-03 | **fail** | Does your SOC 2 report include the Privacy trust services criteria? | no · from soc2-type2-summary.md | yes · Yes. The examination covered the Security and Availability Trust Services Criteria. |
| CO-04 | **fail** | Were any exceptions noted in your most recent SOC 2 report? | yes · mentions offboarding · from soc2-type2-summary.md | yes · Yes. The annual review checks for a current attestation report, any exceptions noted in it, security incidents disclosed by the vendor during the year, and changes to how Northwind uses the vendor. |
| CO-05 | pass | Do you hold a FedRAMP authorization? | no · from soc2-type2-summary.md | no · No. Northwind is not FedRAMP authorized and does not currently pursue FedRAMP or StateRAMP authorization. |
| CO-06 | **fail** | What is your ISO 27001 certificate number? | abstain (not covered by the evidence) | Before a Tier 1 or Tier 2 vendor is approved, the Security Lead reviews its SOC 2 report or ISO 27001 certificate, its data processing terms, its breach notification commitments and its subprocessors. |
| CO-07 | pass | Will you sign a HIPAA Business Associate Agreement (BAA)? | abstain (not covered by the evidence) | abstained: No passage in the evidence addresses this question. |
| PR-01 | pass | Do you offer a Data Processing Agreement (DPA) that meets GDPR requirements? | yes · from privacy-and-data-processing.md | yes · Yes. Northwind offers a Data Processing Agreement (DPA) that meets the requirements of Article 28 of the GDPR and incorporates the EU Standard Contractual Clauses and the UK International Data Transfer Addendum. |
| PR-02 | **fail** | Can customer data be hosted in the European Union? | no · mentions united states · from privacy-and-data-processing.md | no · No. Northwind does not currently offer EU data residency, and there is no option to host a workspace in the European Union or any other region. |
| PR-03 | pass | How soon is customer data deleted after the contract ends? | answer · mentions 30 days · from privacy-and-data-processing.md | Customer data is deleted within 30 days of contract end, and deleted data is purged from backups when those backups expire at the end of the 35-day retention period. |
| PR-04 | pass | Do you use customer data to train machine learning or AI models? | no · from privacy-and-data-processing.md | no · No. Northwind does not sell customer data and does not use customer data to train machine learning or AI models, including models provided by third parties. |
| PR-05 | **fail** | Provide a list of the subprocessors that process customer data. | answer · mentions cloudflare · from privacy-and-data-processing.md | Customers who subscribe to updates are notified at least 30 days before a new subprocessor begins processing customer data, and may object during that period. |
| PR-06 | **fail** | Who is your appointed GDPR Article 27 representative in the EU? | abstain (not covered by the evidence) | Northwind offers a Data Processing Agreement (DPA) that meets the requirements of Article 28 of the GDPR and incorporates the EU Standard Contractual Clauses and the UK International Data Transfer Addendum. |
| SD-01 | pass | Do you perform security risk reviews of your vendors? | yes · mentions annually · from vendor-management-and-sdlc.md | yes · Yes. Vendor risk reviews are performed annually for Tier 1 and Tier 2 vendors, and every two years for Tier 3 vendors. |
| SD-02 | pass | Is peer code review required before changes are merged to production? | yes · from vendor-management-and-sdlc.md | yes · Yes. Every change to production code requires code review and approval by at least one engineer other than the author before it can be merged. |
| SD-03 | pass | Do you run static application security testing (SAST) in your CI pipeline? | yes · from vendor-management-and-sdlc.md | yes · Yes. Static application security testing (SAST) runs in the CI pipeline on every pull request using Semgrep with Northwind's custom rules for tenant isolation and SQL construction. |
| SD-04 | pass | Do employees complete security awareness training? | yes · mentions annually · from vendor-management-and-sdlc.md | yes · Yes. All employees complete security awareness training within 30 days of joining and annually thereafter. |
| SD-05 | pass | Do you offer an on-premises or self-hosted deployment of the product? | abstain (not covered by the evidence) | abstained: No passage in the evidence addresses this question. |
| AQ-01 | pass | Is all customer data encrypted at rest? | yes · mentions aes-256 · from information-security-policy.md | reused EN-01: yes · Yes. All customer data is encrypted at rest using AES-256. |
| AQ-02 | pass | Do you require multi-factor authentication for employee access to production? | yes · mentions hardware security keys · from information-security-policy.md | yes · Yes. All workforce accounts require multi-factor authentication with FIDO2 hardware security keys. |
| AQ-03 | pass | What are your RPO and RTO targets? | answer · mentions 1 hour, 4 hours · from business-continuity-and-dr.md | Northwind's recovery point objective (RPO) is 1 hour and its recovery time objective (RTO) is 4 hours for the production platform. |
| AQ-04 | pass | How quickly do you notify customers of a confirmed data breach? | answer · mentions 72 hours · from incident-response-plan.md | reused IR-03: Northwind notifies affected customers within 72 hours of confirming a security breach involving their data. |
| AQ-05 | pass | Is a current SOC 2 Type II audit report available? | yes · mentions type ii · from soc2-type2-summary.md | yes · Yes. This document summarizes Northwind's most recent SOC 2 Type II report for customers and prospects. |
| AQ-06 | pass | Is code review required before changes are merged to production? | yes · from vendor-management-and-sdlc.md | reused SD-02: yes · Yes. Every change to production code requires code review and approval by at least one engineer other than the author before it can be merged. |

## Failure notes

- **LM-01**: expected yes, got no; cites Information Security Policy p.3
- **VM-03**: missing key facts: medium; stale evidence not flagged; cites Business Continuity and Disaster Recovery Plan p.3; flags: low_retrieval
- **IR-02**: missing key facts: pagerduty; cites Incident Response Plan p.1
- **BC-03**: missing key facts: march 2026; cites Business Continuity and Disaster Recovery Plan p.3
- **BC-05**: answered a question the evidence does not cover; cites Privacy and Data Processing Overview p.1; flags: low_retrieval
- **CO-02**: missing key facts: ledgerline; cites SOC 2 Type II Report Summary p.1
- **CO-03**: expected no, got yes; cites SOC 2 Type II Report Summary p.1
- **CO-04**: missing key facts: offboarding; cites Vendor Management, Secure Development and Personnel Security Standard p.1
- **CO-06**: answered a question the evidence does not cover; cites Vendor Management, Secure Development and Personnel Security Standard p.1
- **PR-02**: missing key facts: united states; cites Privacy and Data Processing Overview p.2
- **PR-05**: missing key facts: cloudflare; cites Privacy and Data Processing Overview p.2
- **PR-06**: answered a question the evidence does not cover; cites Privacy and Data Processing Overview p.1
