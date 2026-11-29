# Business Continuity and Disaster Recovery Plan

Northwind Analytics, Inc. · Document NW-OPS-002 · Version 2.3
Owner: Head of Engineering · Approved by: Chief Technology Officer
Effective date: 10 April 2026 · Next review: 10 April 2027

## 1. Purpose and scope

This plan explains how Northwind keeps the analytics platform available and recovers it after a serious disruption, such as the loss of a cloud region, data corruption, a destructive security incident or the unavailability of key staff. It covers the production platform, its data stores and the corporate tools needed to operate it.

## 2. Recovery objectives

### 2.1 Targets

Northwind's recovery point objective (RPO) is 1 hour and its recovery time objective (RTO) is 4 hours for the production platform. In practice, continuous write-ahead log archiving means that most failures lose less than five minutes of data, but the 1 hour objective is the commitment used for planning.

### 2.2 Critical services

The services with these objectives are event ingestion, the query API, the dashboard web application and scheduled exports. Billing and internal reporting tools have an RTO of 24 hours.

## 3. Architecture for resilience

### 3.1 Compute

The application runs on Cloudflare Workers, which are deployed across Cloudflare's global network. A failure in a single Cloudflare location is absorbed by the network without intervention from Northwind.

### 3.2 Databases

The primary PostgreSQL database runs on Neon in AWS us-east-1, with cross-region read replicas maintained in AWS us-west-2. If us-east-1 becomes unavailable, a replica in us-west-2 can be promoted to primary. Application metadata in Cloudflare D1 uses D1's built-in replication and Time Travel point-in-time restore, which allows any minute within the last 30 days to be restored.

### 3.3 Object storage

Event archives and customer exports in Cloudflare R2 are replicated nightly to an Amazon S3 bucket in us-west-2 that is owned by a separate AWS account with restricted access.

<!-- page 2 -->

## 4. Backups

### 4.1 Schedule and retention

Full database backups are taken daily at 02:00 UTC and retained for 35 days. Write-ahead logs are archived continuously between full backups, which enables point-in-time recovery to any moment in the retention window. Monthly snapshots are kept for 12 months to meet customer audit requests.

### 4.2 Protection of backups

Backups are encrypted with AES-256 and stored in the separate AWS account described in section 3.3. Backup storage uses S3 Object Lock in compliance mode, so backups cannot be deleted before their retention period ends, including by Northwind administrators. Access to the backup account requires a hardware security key.

### 4.3 Restore testing

A restore of the previous day's backup into an isolated environment is performed every month, and the restored data is checked against row counts and checksums. Results are recorded in the operations log.

## 5. Disaster recovery procedure

### 5.1 Invocation

The Incident Commander, as defined in the Incident Response Plan (NW-SEC-004), can invoke disaster recovery when a failure is expected to exceed 30 minutes or when data integrity is in doubt. The Chief Technology Officer is informed immediately.

### 5.2 Regional failover

The documented runbook covers promoting the us-west-2 replica, updating the connection configuration held in Worker secrets, verifying ingestion and queries, and announcing the change on the public status page. The runbook is stored in the engineering wiki and in an offline copy held by the Head of Engineering.

### 5.3 Communication

Customers are updated through the status page at least every 30 minutes during a declared disaster, and by email for outages longer than 2 hours.

<!-- page 3 -->

## 6. Testing

### 6.1 Annual disaster recovery test

The full disaster recovery plan is tested annually. The most recent test was completed in March 2026 and simulated the loss of the us-east-1 region. The team promoted the us-west-2 replica and restored full service in 2 hours and 41 minutes, with 6 minutes of data loss, both within the stated objectives.

### 6.2 Findings from the last test

The March 2026 test found that two scheduled export jobs pointed to a hard-coded database host. Both were moved to configuration by 30 April 2026, and a check for hard-coded hosts was added to code review.

## 7. Business continuity for people and tools

Northwind is a remote-first company, so the loss of an office does not affect operations. At least two people are trained for every critical operational task, and on-call coverage is maintained as described in the Incident Response Plan. Corporate tools are SaaS applications accessed through Google Workspace single sign-on.

## 8. Plan maintenance

This plan is reviewed annually, after each disaster recovery test and after any significant change to the architecture. The Head of Engineering owns the plan and its runbooks.
