# DEBT-042: Searchable Range Bucketing Architecture & Threat Model: Minimum Bucket Width Enforcement, Sensitive Field Restrictions & Zero-Leakage Claim Sanitization

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P2` (Security Threat Model, Architecture & Documentation Debt) |
| **Package** | `@katlux/providers`, `docs` |
| **Subsystem** | Searchable Encryption & Range Bucketing (`rangeBucketing.ts`, `types/search.ts`) |
| **Affected Files** | `packages/katlux-providers/services/EncryptionProvider/rangeBucketing.ts`<br>`packages/katlux-providers/services/EncryptionProvider/types/search.ts`<br>`docs/features/providers/encryption-searchable.md`<br>`todo/archive/v0.4.0-alpha/tasks/TASK-031-encrypted-range-queries-shadow-bucketing.md` |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Audit Context

External review of Katlux's searchable encryption architecture revealed serious discrepancies between claimed security guarantees and actual cryptographic realities in range queries:

1. **False "Zero Leakage" Claims for Range Bucketing**:
   - In documentation and task specifications (`TASK-031`, `RFC-001`), stepped range queries were characterized as "Zero Leakage Encrypted Range Queries".
   - In reality, range bucketing operates by computing deterministic plaintext or HMAC shadow bucket columns (e.g. `col_bucket = Math.floor(val / step)`).
   - This represents **deterministic bucketing**, which is inherently susceptible to frequency analysis, order inference, and distribution profiling attacks. Claiming "zero leakage" or "zero plaintext" misleads consumers on compliance (GDPR, HIPAA, SOC 2).

2. **Absence of Minimum Bucket Width Enforcement**:
   - `rangeBucketing.ts` allows callers to configure arbitrary bucket steps (e.g. `step: 1` or `step: 10`).
   - When a bucket step is overly fine-grained, each bucket holds only a single distinct value or tiny range, degenerating the bucket index into a direct equality blind index and completely destroying differential privacy.
   - The system lacks a safety floor (`minBucketWidth` / `minStep`) to prevent unsafe micro-bucketing.

3. **Missing Sensitive Field Restrictions & Denylist Guidelines**:
   - High-cardinality, highly sensitive attributes such as exact `salary`, `age`, `birthDate`, or `creditScore` should never use narrow deterministic stepped buckets due to well-known inference attacks in cryptographic literature (e.g. Naveed et al., Grubbs et al.).
   - The documentation and sample code lack explicit warnings or a "Do Not Use" field denylist guiding developers on safe range query usage.

---

## 2. Root Cause Analysis

- **Marketing/Spec Hyperbole vs Cryptographic Reality**:
  - The feature was conceptualized as a privacy-preserving range index, but marketing it as "zero leakage" created dangerous expectations.
- **Unconstrained Configuration API**:
  - The API accepted arbitrary step sizes without defensive validation against dangerous micro-bucketing.

---

## 3. Required Remediation

1. **Sanitize Documentation and Specifications**:
   - Replace all occurrences of "zero leakage encrypted range query" with accurate terminology: "Deterministic Shadow-Bucket Range Index" or "Stepped Range Indexing".
   - Explicitly document the cryptographic threat model, disclosing that shadow buckets reveal value distributions and order relations between distinct buckets.
2. **Enforce Minimum Bucket Widths**:
   - In `rangeBucketing.ts`, enforce a configurable minimum step size or throw `ERR_BUCKET_STEP_TOO_NARROW` if a caller configures a step that provides fewer than $k$ distinct potential values per bucket.
3. **Establish High-Sensitivity Field Usage Guidelines**:
   - Add clear warning callouts in documentation and types advising against fine-grained bucketing on high-sensitivity attributes (`salary`, `age`, `birthDate`).
   - Provide recommended best-practice tier bucketing configurations (e.g. broad salary bands of \$25,000+).

---

## 4. Acceptance Criteria

- [x] Documentation and task references remove "zero leakage" claims and accurately describe shadow bucket leakage models.
- [x] `rangeBucketing.ts` enforces minimum step width validation or emits configuration warnings on micro-buckets.
- [x] Documentation includes a dedicated security disclaimer and "Do Not Use" guidance for sensitive personal data fields.
- [x] Tests verify that step validation functions as intended.

