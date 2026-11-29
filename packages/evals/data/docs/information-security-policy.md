# Information Security Policy

Northwind Analytics, Inc. · Document NW-SEC-001 · Version 4.1
Owner: Security Lead · Approved by: Chief Technology Officer
Effective date: 15 January 2026 · Next review: 15 January 2027

## 1. Purpose and scope

This policy sets the minimum security requirements for Northwind Analytics, Inc. ("Northwind"), a 35-person company that builds a product analytics platform for business customers. It applies to every employee and contractor, to every system that stores or processes customer data, and to the corporate SaaS applications the team uses to run the business.

The Northwind platform runs on Cloudflare Workers, with application metadata in Cloudflare D1, event archives and exports in Cloudflare R2, and the primary analytics store in managed PostgreSQL hosted by Neon in the AWS us-east-1 region. Northwind operates no data centers or server rooms of its own. Physical and environmental security for production infrastructure is provided by these cloud providers and is covered by their own independent audits.

## 2. Roles and responsibilities

The Chief Technology Officer owns this policy and approves exceptions. The Security Lead maintains the security program, runs access reviews and tracks remediation. System owners are named for each production system and critical SaaS application, and they are accountable for who has access to it. Every employee is responsible for following this policy and reporting suspected incidents in the #security channel or to security@northwind-analytics.example.

Exceptions to this policy must be requested in writing, include a compensating control and an expiry date no later than 90 days out, and be approved by the Chief Technology Officer. Open exceptions are reviewed at the monthly security meeting.

## 3. Access control

### 3.1 Identity and single sign-on

Workforce identity is managed centrally in Google Workspace, and single sign-on through Google Workspace is enforced for every application that supports SAML or OIDC. Northwind does not use Okta or any other third-party identity provider. Applications that cannot use single sign-on are recorded in the system inventory and their credentials are stored in the company password manager.

### 3.2 Multi-factor authentication

All workforce accounts require multi-factor authentication with FIDO2 hardware security keys. Each employee is issued two YubiKey 5 series keys at onboarding, one for daily use and one kept as a backup. SMS and app-based one-time codes are disabled as second factors in Google Workspace and GitHub. Access to the Cloudflare dashboard, the Neon console and the AWS account used for backups also requires a hardware security key.

### 3.3 Least privilege and provisioning

Production access is granted on the principle of least privilege. Engineers request production roles through a ticket that states the business reason, and the request is approved by the Head of Engineering before the role is assigned. Administrative roles in Cloudflare and Neon are limited to four named engineers. Direct write access to the production database is time-bound to eight hours and is logged.

<!-- page 2 -->

### 3.4 Access reviews

Access rights to production systems and critical SaaS applications are reviewed quarterly by system owners and the Security Lead. Each review compares current access against the HR roster and the role matrix, and any access that is no longer needed is removed within five business days. Review evidence, including screenshots and the signed-off checklist, is kept in the compliance folder for three years.

### 3.5 Offboarding

When an employee or contractor leaves, their Google Workspace account is suspended on their last working day, which removes single sign-on access to all connected applications. Remaining accounts that are not connected to single sign-on must be removed within one business day of departure, and the hardware security keys are collected.

## 4. Data protection and encryption

### 4.1 Data classification

Northwind classifies information as Public, Internal, Confidential or Customer Data. Customer Data includes event data, user identifiers sent by customers' applications, dashboards and exports. Customer Data may only be stored in approved production systems and must never be copied to laptops or personal storage.

### 4.2 Encryption at rest

All customer data is encrypted at rest using AES-256. This covers the PostgreSQL databases, Cloudflare D1 databases, objects stored in Cloudflare R2, and the backup copies held in Amazon S3. Employee laptops are company-managed MacBooks with FileVault full-disk encryption enforced through the device management system.

### 4.3 Encryption in transit

Data in transit over public networks is encrypted with TLS 1.2 or higher. TLS 1.0 and 1.1 are disabled on all public endpoints, and HTTP Strict Transport Security is enabled on every Northwind domain. Connections from Workers to the PostgreSQL database use TLS with certificate verification.

### 4.4 Key management

Encryption keys are generated, stored and rotated by the cloud provider's key management service. Northwind does not offer customer-managed keys or bring-your-own-key (BYOK), and customers cannot supply or revoke their own encryption keys. Application secrets such as API tokens are stored as encrypted Cloudflare Worker secrets and are rotated at least annually or immediately after a suspected exposure.

<!-- page 3 -->

## 5. Logging and monitoring

### 5.1 Log sources

Northwind collects audit logs from Google Workspace, GitHub, Cloudflare, Neon and AWS, together with application logs from the Workers that serve the product. Logged events include authentication attempts, administrative changes, permission changes, access to customer data by staff, and deployments.

### 5.2 Log retention and protection

Security and audit logs are retained for 400 days in a dedicated R2 bucket with object lock enabled, so that entries cannot be altered or deleted during the retention period. Only the Security Lead and the Chief Technology Officer can read the log archive.

### 5.3 Alerting

Alerts for suspicious sign-ins, disabled security keys, new administrator grants and unusual data export volumes are routed to the on-call engineer through PagerDuty. Alerts are triaged according to the Incident Response Plan (NW-SEC-004).

## 6. Vulnerability management

### 6.1 Scanning

Production dependencies and container images are scanned continuously, and the external attack surface is scanned weekly. Findings are tracked as tickets with a severity based on CVSS and the exposure of the affected system.

### 6.2 Remediation timelines

Critical vulnerabilities must be remediated within 7 days and high severity vulnerabilities within 30 days of discovery. Medium severity vulnerabilities must be remediated within 90 days, and low severity issues are fixed as part of normal work. A finding that cannot meet its deadline needs an approved exception with a compensating control.

### 6.3 Patching

Workers runtimes are patched by Cloudflare. Laptops must install operating system updates within 14 days of release, which is enforced by the device management system.

## 7. Policy review and enforcement

This policy is reviewed at least annually and after any significant change to the platform or the business. Violations may lead to disciplinary action, up to and including termination of employment or contract. All employees acknowledge this policy at onboarding and again each year during security awareness training.
