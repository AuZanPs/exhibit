# Incident Response Plan

Northwind Analytics, Inc. · Document NW-SEC-004 · Version 3.0
Owner: Security Lead · Approved by: Chief Technology Officer
Effective date: 1 February 2026 · Next review: 1 February 2027

## 1. Purpose

This plan describes how Northwind detects, contains, resolves and learns from security incidents that affect the Northwind platform, corporate systems or customer data. It complements the Information Security Policy (NW-SEC-001) and the Business Continuity and Disaster Recovery Plan (NW-OPS-002).

A security incident is any event that compromises, or credibly threatens, the confidentiality, integrity or availability of customer data or of the systems that process it. Examples include unauthorized access to a production system, a leaked credential, malware on a company laptop, a misconfigured storage bucket, and a vulnerability that is being actively exploited.

## 2. Roles

### 2.1 Incident Commander

Every incident has one Incident Commander, who coordinates the response, makes decisions and keeps the timeline. The on-call engineer is Incident Commander until they hand over to the Security Lead or the Chief Technology Officer.

### 2.2 Supporting roles

For SEV-1 and SEV-2 incidents the Incident Commander also assigns a Communications Lead, who writes status updates for customers and staff, and a Scribe, who records actions and evidence in the incident document. Legal counsel and the Chief Executive Officer are informed of every SEV-1 incident.

## 3. Detection and on-call

Northwind maintains a 24/7 on-call rotation managed in PagerDuty. Two engineers are on call each week, a primary and a secondary, and the rotation includes six engineers. A page that is not acknowledged within 10 minutes escalates to the secondary, and after 20 minutes to the Chief Technology Officer.

Incidents can be raised by automated alerts, by employees in the #security channel, by customers through support, or by external researchers writing to security@northwind-analytics.example. Every report is acknowledged within one business day.

<!-- page 2 -->

## 4. Severity levels

Incidents are classified into four severity levels when they are declared, and the level is revisited as facts emerge.

- SEV-1 (critical): confirmed unauthorized access to customer data, or a complete outage of the platform. Response begins immediately at any hour.
- SEV-2 (high): a likely compromise of a production system or credential, or a major degradation affecting many customers. Response begins within 1 hour.
- SEV-3 (moderate): a contained security event with no evidence of data access, such as a blocked phishing attempt or a misconfiguration found before exposure. Response begins within one business day.
- SEV-4 (low): minor policy violations and informational reports. These are handled in the normal ticket queue.

## 5. Response phases

### 5.1 Triage and declaration

The on-call engineer assesses the alert, declares an incident if the definition is met, opens a dedicated Slack channel and incident document, and sets the initial severity.

### 5.2 Containment

Containment comes before root cause analysis. Typical actions include revoking credentials and sessions, suspending a Google Workspace account, rotating Worker secrets, blocking an IP range with Cloudflare WAF rules, and taking a database snapshot to preserve evidence.

### 5.3 Eradication and recovery

Once contained, the team removes the cause, restores affected systems from known-good state, and monitors for recurrence for at least 72 hours before closing a SEV-1 or SEV-2 incident.

### 5.4 Evidence handling

Logs, snapshots and screenshots relevant to an incident are copied to a restricted incident folder and kept for at least three years, separate from the normal 400-day log retention.

<!-- page 3 -->

## 6. Customer notification

Northwind notifies affected customers within 72 hours of confirming a security breach involving their data. The notice is sent by email to each customer's designated security contact and explains what happened, which data was involved, what Northwind has done, and what the customer should do. Updates follow at least every 48 hours until the incident is resolved.

Where a customer's contract or data processing agreement sets a shorter notification period, the contractual period applies. Notification to regulators is coordinated with legal counsel and with the customer when Northwind acts as a processor.

## 7. Post-incident review

A blameless post-incident review is written for every SEV-1 and SEV-2 incident within 10 business days of resolution. The review records the timeline, root cause, impact and follow-up actions, and each action has an owner and a due date. Reviews are shared with all engineering staff.

## 8. Testing and training

Northwind tests this plan at least annually with a tabletop exercise that walks through a realistic scenario. The most recent exercise, held on 14 October 2026, simulated a leaked GitHub token used to read a customer export from R2, and it resulted in three improvements to alert routing. New on-call engineers shadow one full rotation before they take the primary role.

## 9. Plan maintenance

The Security Lead reviews this plan annually, after every SEV-1 incident, and after each tabletop exercise. Changes are approved by the Chief Technology Officer and announced to engineering staff.
