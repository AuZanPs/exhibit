# SOC 2 Type II Report Summary

Northwind Analytics, Inc. · Prepared by the Security Lead for customer due diligence
Issued: 28 February 2026 · Next report expected: February 2027

## 1. About this summary

This document summarizes Northwind's most recent SOC 2 Type II report for customers and prospects. The full report is confidential and is available under a mutual non-disclosure agreement by request to security@northwind-analytics.example. Where this summary and the full report differ, the full report governs.

## 2. Report details

### 2.1 Report type and period

Northwind holds a SOC 2 Type II report covering the period from January 1, 2025 to December 31, 2025. The report was issued on 28 February 2026 by Ledgerline CPA LLP, an independent certified public accounting firm, and contains an unqualified opinion.

### 2.2 Trust Services Criteria in scope

The examination covered the Security and Availability Trust Services Criteria. Confidentiality, Processing Integrity and Privacy were not included in the scope of the report. Northwind plans to add the Confidentiality criterion to the examination for the 2026 period.

### 2.3 System description

The system in scope is the Northwind product analytics platform, including event ingestion, the query API, the dashboard web application, scheduled exports and the supporting operational processes for access management, change management, monitoring, incident response and backups.

## 3. Subservice organizations

Northwind uses the carve-out method for its subservice organizations. Cloudflare, Inc. (compute, D1 databases and R2 object storage), Neon, Inc. (managed PostgreSQL), and Amazon Web Services (infrastructure for Neon and backup storage) are responsible for physical security, environmental controls and the underlying infrastructure. Their controls are not tested in Northwind's report, and Northwind reviews their own SOC 2 reports each year as part of vendor management.

<!-- page 2 -->

## 4. Results of testing

### 4.1 Opinion

Ledgerline CPA LLP concluded that Northwind's controls were suitably designed and operated effectively throughout the period to meet the in-scope criteria.

### 4.2 Exceptions noted

The auditor noted one exception, related to offboarding timeliness. In a sample of 25 terminated users, two accounts in non-SSO applications were removed three and five business days after departure, rather than within the one business day required by policy. Neither account was used after the employee's departure, which the auditor confirmed from application logs.

### 4.3 Management response and remediation

Northwind remediated the exception in September 2025. The offboarding checklist is now generated automatically from the HR system, every non-SSO application has a named owner who must confirm removal in the ticket, and the Security Lead reviews open offboarding tickets every week. The remaining months of the period were tested without further exceptions in this area.

## 5. Complementary user entity controls

Customers are responsible for the controls the report lists as complementary user entity controls, including managing their own users' access to the Northwind dashboard, protecting their API keys, enabling single sign-on for their workspace where available, and reviewing the data they choose to send to Northwind.

<!-- page 3 -->

## 6. Other compliance frameworks

Northwind is not FedRAMP authorized and does not currently pursue FedRAMP or StateRAMP authorization. Customers that need answers mapped to other frameworks can request Northwind's completed CAIQ questionnaire.

## 7. Bridge letter

For the gap between the end of the report period and the issue of the next report, Northwind provides a bridge letter signed by the Chief Technology Officer. The bridge letter confirms that there have been no material changes to the system or its controls since December 31, 2025, other than those disclosed in it.

## 8. Requesting the report

Customers and qualified prospects can request the full report, the bridge letter and the latest penetration test summary through the trust page or by emailing security@northwind-analytics.example. Requests are normally fulfilled within two business days once a non-disclosure agreement is in place.
