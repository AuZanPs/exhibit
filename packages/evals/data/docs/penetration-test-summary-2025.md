# Penetration Test Summary 2025

Northwind Analytics, Inc. · Executive summary for customers
Assessment dates: 8 to 26 September 2025 · Summary issued: 17 October 2025

## 1. Overview

Northwind commissions an independent penetration test of its platform at least once a year and after major architectural changes. This document summarizes the 2025 assessment for customers. The full technical report is confidential and is shared only with Northwind's security team and auditors.

## 2. Assessor and methodology

### 2.1 Assessor

The 2025 external penetration test was performed by Harbor & Finch Security, an independent security consultancy with no other commercial relationship with Northwind. The engagement was led by a tester holding the OSCP and OSWE certifications.

### 2.2 Approach

The assessment was a grey-box test. Testers received two standard user accounts and one workspace administrator account in a dedicated test workspace, along with API documentation, but no access to source code. The methodology followed the OWASP Web Security Testing Guide and the OWASP API Security Top 10.

## 3. Scope

The following were in scope for the September 2025 assessment:

- The dashboard web application at app.northwind-analytics.example.
- The public ingestion and query APIs, including authentication with API keys and OAuth tokens.
- Tenant isolation between customer workspaces.
- The export pipeline that writes files to Cloudflare R2 and issues signed download links.
- Northwind's externally reachable DNS records and marketing site.

Cloud provider infrastructure, Northwind's corporate SaaS applications and social engineering of staff were out of scope.

<!-- page 2 -->

## 4. Summary of findings

The assessment identified no critical or high severity findings. Testers reported 2 medium severity findings, 3 low severity findings and 4 informational observations. No finding allowed one customer to read or change another customer's data.

### 4.1 Medium severity findings

- M-1, rate limiting on the password reset endpoint: the endpoint allowed more requests per minute than intended, which could support email flooding of a known user. Northwind added per-account and per-IP limits through Cloudflare rate limiting rules.
- M-2, signed export links valid too long: download links for exports stayed valid for 7 days, longer than needed. Northwind reduced the lifetime of signed links to 15 minutes and now binds each link to the requesting session.

### 4.2 Low severity and informational findings

The low severity findings concerned a verbose error message on one API route, a missing security header on the marketing site and an outdated JavaScript library on a static page. The informational observations were recommendations on cookie attributes and content security policy reporting.

### 4.3 Tenant isolation

Because tenant isolation is the most important property of a multi-tenant analytics platform, testers spent four of the fifteen testing days on it. They attempted to read and modify other workspaces' dashboards, saved queries, exports and API keys by changing identifiers in requests, replaying tokens across workspaces, abusing the sharing feature and crafting query filters. Every attempt was rejected by the authorization layer, and the testers found that workspace scoping is enforced on the server for every API route they exercised.

## 5. Remediation and retest

Both medium severity findings were fixed and verified by a retest on 21 October 2025. All three low severity findings were fixed by 14 November 2025. Harbor & Finch Security confirmed the fixes in a retest letter dated 24 November 2025.

<!-- page 3 -->

## 6. Next assessment

Northwind's next annual penetration test was scheduled for September 2026 and will cover the same scope plus the new workspace audit log feature. This summary will be replaced when the new report is available.

## 7. Contact

Questions about this summary can be sent to security@northwind-analytics.example. Customers who need the retest letter for their own vendor review can request it under a non-disclosure agreement.
