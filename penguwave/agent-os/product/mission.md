# Mission

PenguWave is a portal used by a company's security analysts to review security events and manage users. We received a frontend-only version with no backend and several intentional security flaws.

Our job is to make it a working, secure full-stack application, and to show our security reasoning clearly.

## Who reads the result
A reviewer who is a software engineer but not necessarily a security specialist. They evaluate thinking, reasoning, and approach, not only the final output.

## Principles
1. Threats first: understand the risks before writing code.
2. The server enforces security; the client only reflects it.
3. Simple over clever. Avoid over-engineering.
4. Every decision is written down with its reason and trade-off.

## Users and roles
- **admin** — manages users; reads all events.
- **analyst** — reads their own events.
- **viewer** — currently the same as analyst; reserved for future differentiation (D-8).

Permissions are data, not code: roles map to permissions in the database (D-6).

## Out of scope
- Real deployment (documented only).
- Features not required by the assignment, unless time remains after everything required is done.
