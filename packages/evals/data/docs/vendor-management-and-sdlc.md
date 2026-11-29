# Vendor Management, Secure Development and Personnel Security Standard

Northwind Analytics, Inc. · Document NW-SEC-006 · Version 1.4
Owner: Security Lead · Approved by: Chief Technology Officer
Effective date: 20 May 2026 · Next review: 20 May 2027

## 1. Purpose

This standard sets out how Northwind assesses the vendors it relies on, how software changes move from a developer's laptop to production, and the security requirements for the people who build and run the platform.

## 2. Vendor management

### 2.1 Vendor inventory

The Security Lead maintains an inventory of every vendor that stores, processes or can access customer data or production systems. Each vendor has a business owner, a risk tier and the date of its last review. There are currently 14 vendors in the inventory, six of which are subprocessors of customer data.

### 2.2 Risk tiers

Tier 1 vendors process customer data or host production systems. Tier 2 vendors hold internal confidential data, such as HR or finance tools. Tier 3 vendors hold no confidential data.

### 2.3 Due diligence before onboarding

Before a Tier 1 or Tier 2 vendor is approved, the Security Lead reviews its SOC 2 report or ISO 27001 certificate, its data processing terms, its breach notification commitments and its subprocessors. Vendors that cannot provide an independent attestation must complete Northwind's vendor security questionnaire. A data processing agreement is signed with every vendor that processes personal data.

### 2.4 Ongoing reviews

Vendor risk reviews are performed annually for Tier 1 and Tier 2 vendors, and every two years for Tier 3 vendors. The annual review checks for a current attestation report, any exceptions noted in it, security incidents disclosed by the vendor during the year, and changes to how Northwind uses the vendor. The 2026 reviews of all Tier 1 vendors were completed in July 2026.

<!-- page 2 -->

## 3. Secure software development

### 3.1 Source control and branch protection

All Northwind source code is hosted in GitHub under a single organization that enforces single sign-on and hardware security keys. Branch protection is enabled on the main branch of every production repository. Direct pushes to main are blocked, force pushes are disabled, and status checks must pass before merging.

### 3.2 Code review

Every change to production code requires code review and approval by at least one engineer other than the author before it can be merged. Changes to authentication, authorization, encryption or infrastructure configuration also require approval from a member of the security reviewers group, which is enforced through GitHub code owners.

### 3.3 Automated security testing

Static application security testing (SAST) runs in the CI pipeline on every pull request using Semgrep with Northwind's custom rules for tenant isolation and SQL construction. Dependency scanning runs on every pull request and daily on the main branch through GitHub Dependabot and npm audit, and secret scanning with push protection is enabled for the whole organization. A pull request with a new high or critical finding cannot be merged until the finding is fixed or formally accepted.

### 3.4 Environments and deployment

Development, staging and production are separate Cloudflare accounts with separate databases. Production data is never copied to development or staging; test data is synthetic. Deployments to production happen only through the CI pipeline from the main branch, and every deployment is logged with the commit, the approver and the time.

### 3.5 Change management

Infrastructure is defined as code and changed through the same review process as application code. Emergency changes may be deployed with a single approval from the on-call engineer but must receive a full retrospective review within two business days.

<!-- page 3 -->

## 4. Personnel security

### 4.1 Background checks

Background checks are performed on all employees and contractors with access to production systems before their start date, where permitted by local law. Checks include identity verification, employment history and criminal record checks, and are carried out by an accredited screening provider.

### 4.2 Confidentiality agreements

Every employee and contractor signs a confidentiality agreement and acknowledges the Information Security Policy before receiving access to any Northwind system.

### 4.3 Security awareness training

All employees complete security awareness training within 30 days of joining and annually thereafter. The annual course covers phishing, handling customer data, reporting incidents and the acceptable use of company devices. Engineers also complete secure coding training each year focused on the OWASP Top 10. Completion is tracked by the Security Lead, and in 2025 all 35 staff completed the annual training.

### 4.4 Phishing simulations

Northwind runs a phishing simulation each quarter. Employees who submit credentials to a simulation are assigned a short refresher course.

## 5. Exceptions

Exceptions to this standard follow the exception process in the Information Security Policy (NW-SEC-001).
