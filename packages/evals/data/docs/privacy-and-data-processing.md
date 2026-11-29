# Privacy and Data Processing Overview

Northwind Analytics, Inc. · Document NW-LEG-003 · Version 2.0
Owner: Chief Technology Officer, with outside privacy counsel
Effective date: 1 March 2026 · Next review: 1 March 2027

## 1. Purpose

This overview explains how Northwind processes personal data on behalf of its customers, which subprocessors are involved, where data is stored, and how data is returned and deleted. It summarizes the commitments in Northwind's Data Processing Agreement and Terms of Service.

## 2. Roles under data protection law

### 2.1 Processor and controller

For the event data and end-user identifiers that customers send to the platform, the customer is the controller and Northwind acts as a processor. Northwind is a controller only for the account and billing details of its own customers' staff, such as names and work email addresses of dashboard users.

### 2.2 Data Processing Agreement

Northwind offers a Data Processing Agreement (DPA) that meets the requirements of Article 28 of the GDPR and incorporates the EU Standard Contractual Clauses and the UK International Data Transfer Addendum. The DPA is available to every customer on request and is pre-signed by Northwind, and it also covers the California Consumer Privacy Act as a service provider addendum.

## 3. Categories of data

Customers decide what they send. Typical event data includes page views, feature usage events, device and browser attributes, coarse location derived from IP address, and the pseudonymous user IDs assigned by the customer's application. Northwind's contracts prohibit customers from sending special category data, government identifiers or payment card data, and the ingestion API rejects fields that match common patterns for these.

<!-- page 2 -->

## 4. Data residency

All customer data is stored and processed in the United States. Northwind does not currently offer EU data residency, and there is no option to host a workspace in the European Union or any other region. Transfers of personal data from the EU and UK rely on the Standard Contractual Clauses and the UK Addendum in the DPA.

The primary database is in AWS us-east-1, with replicas and backups in AWS us-west-2. Cloudflare Workers process requests at the Cloudflare location nearest the user, but customer data at rest stays in US storage locations, and R2 buckets use the US jurisdiction setting.

## 5. Subprocessors

Northwind uses the following subprocessors to deliver the service:

- Cloudflare, Inc. (United States): application hosting on Workers, D1 databases, R2 object storage, CDN and DDoS protection.
- Neon, Inc. (United States): managed PostgreSQL for the analytics store.
- Amazon Web Services, Inc. (United States): infrastructure for the managed database and storage for backups.
- Google LLC (United States): Google Workspace for email and documents used by support staff when customers send data in support requests.
- Stripe, Inc. (United States): subscription billing for customer accounts.
- Postmark, by ActiveCampaign (United States): transactional email such as invitations and scheduled report delivery.

The current list is published on the trust page. Customers who subscribe to updates are notified at least 30 days before a new subprocessor begins processing customer data, and may object during that period.

## 6. Use of customer data

Northwind uses customer data only to provide, secure and support the service as instructed by the customer. Northwind does not sell customer data and does not use customer data to train machine learning or AI models, including models provided by third parties. Aggregate, de-identified usage metrics about the platform itself, such as query volumes, are used for capacity planning.

<!-- page 3 -->

## 7. Data subject requests

The dashboard and API let customers export and delete the events associated with a given user ID, which supports access and erasure requests from their end users. Erasure requests made through the API are applied to the live database within 7 days and age out of backups within the 35-day backup retention period.

## 8. Retention and deletion

During the subscription, customers control event retention for each workspace, from 3 months up to 25 months. When a contract ends, customers have 14 days to export their data. Customer data is deleted within 30 days of contract end, and deleted data is purged from backups when those backups expire at the end of the 35-day retention period. Northwind provides written confirmation of deletion on request.

## 9. Security of processing

The technical and organizational measures in Annex II of the DPA follow the Information Security Policy (NW-SEC-001), including encryption at rest and in transit, hardware-key multi-factor authentication and quarterly access reviews. Personal data breaches are notified as described in the Incident Response Plan (NW-SEC-004).

## 10. Contact

Privacy questions and requests for the DPA can be sent to privacy@northwind-analytics.example.
