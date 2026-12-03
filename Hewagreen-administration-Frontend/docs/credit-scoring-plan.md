# Phase 0 Audit & Phase 1 Plan: Credit Scoring Platform

## Project Overview

**Goal**: Build a comprehensive credit scoring platform for KIVUGREEN/HEWAGRI agricultural cooperative members, enabling automated KYC-compliant credit assessment, risk scoring, and decision workflows.

**Branch**: `feature/credit-scoring`

---

## Phase 0: Audit of Existing Assets vs. 13 Required Data Categories

### 13 Required Data Categories for Credit Scoring

| # | Category | Description | Existing Coverage |
|---|----------|-------------|-------------------|
| 1 | **Member Identity & Demographics** | Name, DOB, gender, phone, email, ID documents | ✅ `Users` model (nom, postnom, prenom, date_naiss, sexe, phone, email) |
| 2 | **Geolocation & Administrative** | Province, territory, village, GPS coordinates | ✅ `Users` (idprovince, idterritoire, idvillage), `Provinces`, `Territoires`, `Villages`, `Cooperatives` (coordonnees_gps) |
| 3 | **Cooperative Affiliation** | Membership card, cooperative details, registration status | ✅ `Hasmembers` (carte, is_payed, date_expiration), `Cooperatives` (sigle, num_enregistrement, isformel) |
| 4 | **Agricultural Profile** | Hectares cultivated, crops, seasons, production history | ⚠️ Partial: `Users.hectare_cultive`; `Historiquesmembersstocks` for production history |
| 5 | **Commercial/Sales History** | Transaction records, revenue, basket size, frequency | ✅ `Commandes` (prix_total, qte, currency, createdAt, transaction), `_loadStatistiqueByMember` |
| 6 | **Production/Inventory History** | Harvest volumes, stock movements, product categories | ✅ `Stocks`, `Historiquesmembersstocks`, `Hasproducts` (qte, date_production) |
| 7 | **Credit History** | Past loans, amounts, status, repayment periods, banks | ✅ `Credits` (montant, currency, status, periode_remboursement, type_credit, motif, validated_by_bank) |
| 8 | **Repayment Behavior** | Payment timeliness, defaults, restructuring | ❌ Missing: No repayment schedule/payment tracking table |
| 9 | **Financial Ratios & KPIs** | Credit/Revenue ratio, debt service coverage, liquidity | ⚠️ Computed at runtime in `MemberHistoryDrawer` (revenueToCreditRatio) |
| 10 | **Risk Assessment & Scoring** | Risk level (Faible/Acceptable/Élevé), score, committee opinion | ⚠️ Partial: `creditRiskAssessment.ts` utility (ratio-based only) |
| 11 | **Exchange Rates & Multi-currency** | USD/CDF rates, conversion history | ✅ `Configs.taux_change`, `_taux` endpoint, `MemberHistoryDrawer` logic |
| 12 | **Document Management** | KYC docs, contracts, guarantees, collateral | ⚠️ Partial: `Cooperatives.file`, `Codelivraisons`, no member document table |
| 13 | **Decision Workflow & Audit Trail** | Application → review → approval/rejection → disbursement → monitoring | ⚠️ Partial: `Credits.status` (0/1/2/3), `validate`/`changestatus` endpoints, no workflow engine |

### Legend
- ✅ **Fully covered** - Model + API + frontend integration exists
- ⚠️ **Partially covered** - Model exists but missing fields, API gaps, or no frontend
- ❌ **Missing** - No model, API, or frontend component

---

## Gap Analysis Summary

### Critical Gaps (Must Build)

| Area | Missing Components |
|------|-------------------|
| **Repayment Tracking** | `CreditRepayments` table (schedule, actual payments, penalties, late days) |
| **Credit Scoring Engine** | Configurable scoring model, feature store, model versioning |
| **Decision Workflow** | Multi-level approval (analyst → committee → director), SLA tracking |
| **Document/KYC Store** | Member documents (ID, land title, harvest proofs, guarantees) |
| **Guarantee/Collateral Management** | Guarantee types, valuation, linkage to credits |
| **Credit Bureau Integration** | External score fetch, blacklist check (placeholder for future) |
| **Monitoring & Early Warning** | Portfolio dashboards, covenant breach alerts, restructuring triggers |

### Enhancement Opportunities

| Area | Current State | Target State |
|------|---------------|--------------|
| `Credits` model | Basic fields only | Add: interest_rate, grace_period, purpose_category, guarantee_id, scoring_version |
| `Users` model | Basic KYC | Add: national_id, id_type, id_expiry, marital_status, dependents, income_estimate |
| `Hasmembers` | Membership only | Add: join_date, member_tier, contribution_history |
| Risk Assessment | Single ratio (Credit/Revenue) | Multi-factor: repayment history, production stability, cooperative strength, guarantees |
| API | CRUD only | Add: `/scoring/score`, `/scoring/features`, `/workflow/decision`, `/monitoring/portfolio` |

---

## Phase 1: Implementation Plan

### 1. Data Model Extensions (Migrations)

#### 1.1 New Tables

```sql
-- Credit Repayment Schedule & Actuals
CREATE TABLE __tbl_ecom_credit_repayments (
    id INT PRIMARY KEY AUTO_INCREMENT,
    id_credit INT NOT NULL,
    due_date DATE NOT NULL,
    due_amount_cdf DECIMAL(15,2) NOT NULL,
    due_amount_usd DECIMAL(15,2) DEFAULT 0,
    paid_amount_cdf DECIMAL(15,2) DEFAULT 0,
    paid_amount_usd DECIMAL(15,2) DEFAULT 0,
    paid_date DATE NULL,
    status ENUM('pending','partial','paid','overdue','waived') DEFAULT 'pending',
    late_days INT DEFAULT 0,
    penalty_cdf DECIMAL(15,2) DEFAULT 0,
    payment_ref VARCHAR(100),
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (id_credit) REFERENCES __tbl_ecom_credits(id)
);

-- Credit Guarantees / Collateral
CREATE TABLE __tbl_ecom_credit_guarantees (
    id INT PRIMARY KEY AUTO_INCREMENT,
    id_credit INT NOT NULL,
    type ENUM('personal','solidarity','crop_pledge','land_title','equipment','warehouse_receipt','bank_guarantee','other') NOT NULL,
    description TEXT,
    estimated_value_cdf DECIMAL(15,2),
    estimated_value_usd DECIMAL(15,2),
    valuation_date DATE,
    documents JSON, -- array of {type, url, verified}
    status ENUM('proposed','accepted','rejected','released') DEFAULT 'proposed',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (id_credit) REFERENCES __tbl_ecom_credits(id)
);

-- Member Documents (KYC)
CREATE TABLE __tbl_ecom_member_documents (
    id INT PRIMARY KEY AUTO_INCREMENT,
    id_user INT NOT NULL,
    type ENUM('national_id','passport','land_title','harvest_cert','coop_membership','bank_statement','guarantee_letter','other') NOT NULL,
    file_url VARCHAR(500) NOT NULL,
    original_name VARCHAR(255),
    mime_type VARCHAR(100),
    size_bytes INT,
    verified BOOLEAN DEFAULT FALSE,
    verified_by INT,
    verified_at TIMESTAMP NULL,
    expiry_date DATE NULL,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (id_user) REFERENCES __tbl_ecom_users(id)
);

-- Credit Scoring Models & Versions
CREATE TABLE __tbl_ecom_scoring_models (
    id INT PRIMARY KEY AUTO_INCREMENT,
    version VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    features JSON NOT NULL, -- {feature_name: weight, ...}
    thresholds JSON NOT NULL, -- {risk_level: min_score, ...}
    is_active BOOLEAN DEFAULT FALSE,
    trained_at TIMESTAMP NULL,
    metrics JSON, -- {auc, gini, ks, psi, ...}
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by INT
);

-- Credit Scoring Results (per application)
CREATE TABLE __tbl_ecom_credit_scores (
    id INT PRIMARY KEY AUTO_INCREMENT,
    id_credit INT NOT NULL,
    id_model INT NOT NULL,
    score DECIMAL(5,2) NOT NULL, -- 0-1000
    risk_level ENUM('very_low','low','moderate','high','very_high') NOT NULL,
    probability_default DECIMAL(5,4),
    features_snapshot JSON NOT NULL, -- computed features at scoring time
    shap_values JSON, -- explainability
    computed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (id_credit) REFERENCES __tbl_ecom_credits(id),
    FOREIGN KEY (id_model) REFERENCES __tbl_ecom_scoring_models(id)
);

-- Decision Workflow Steps
CREATE TABLE __tbl_ecom_credit_workflow (
    id INT PRIMARY KEY AUTO_INCREMENT,
    id_credit INT NOT NULL,
    step ENUM('submitted','under_review','committee','approved','rejected','disbursed','restructured','closed') NOT NULL,
    actor_id INT, -- user who performed action
    actor_role VARCHAR(50),
    decision ENUM('approve','reject','request_info','escalate','restructure') NULL,
    comments TEXT,
    conditions JSON, -- conditions for approval
    sla_due_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (id_credit) REFERENCES __tbl_ecom_credits(id),
    FOREIGN KEY (actor_id) REFERENCES __tbl_ecom_users(id)
);

-- Portfolio Monitoring Alerts
CREATE TABLE __tbl_ecom_portfolio_alerts (
    id INT PRIMARY KEY AUTO_INCREMENT,
    id_credit INT NOT NULL,
    id_user INT NOT NULL,
    type ENUM('overdue','covenant_breach','score_deterioration','concentration_risk','guarantee_expiry','restructuring_needed') NOT NULL,
    severity ENUM('info','warning','critical') NOT NULL,
    message TEXT NOT NULL,
    data JSON, -- contextual data
    acknowledged BOOLEAN DEFAULT FALSE,
    acknowledged_by INT NULL,
    acknowledged_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (id_credit) REFERENCES __tbl_ecom_credits(id),
    FOREIGN KEY (id_user) REFERENCES __tbl_ecom_users(id),
    FOREIGN KEY (acknowledged_by) REFERENCES __tbl_ecom_users(id)
);
```

#### 1.2 Extensions to Existing Tables

```sql
-- Extend Credits table
ALTER TABLE __tbl_ecom_credits
ADD COLUMN interest_rate DECIMAL(5,2) DEFAULT 0 COMMENT 'Annual %',
ADD COLUMN grace_period_months INT DEFAULT 0,
ADD COLUMN purpose_category ENUM('input_purchase','equipment','land_prep','harvest','working_capital','emergency','other') DEFAULT 'working_capital',
ADD COLUMN guarantee_id INT NULL,
ADD COLUMN scoring_version VARCHAR(50) NULL,
ADD COLUMN score_at_origination DECIMAL(5,2) NULL,
ADD COLUMN risk_level_at_origination ENUM('very_low','low','moderate','high','very_high') NULL,
ADD COLUMN approved_amount_cdf DECIMAL(15,2) NULL,
ADD COLUMN approved_amount_usd DECIMAL(15,2) DEFAULT 0,
ADD COLUMN disbursed_amount_cdf DECIMAL(15,2) DEFAULT 0,
ADD COLUMN disbursed_amount_usd DECIMAL(15,2) DEFAULT 0,
ADD COLUMN disbursed_at TIMESTAMP NULL,
ADD COLUMN first_repayment_date DATE NULL,
ADD COLUMN last_repayment_date DATE NULL,
ADD COLUMN outstanding_balance_cdf DECIMAL(15,2) DEFAULT 0,
ADD COLUMN outstanding_balance_usd DECIMAL(15,2) DEFAULT 0,
ADD COLUMN days_past_due INT DEFAULT 0,
ADD COLUMN restructured_from_id INT NULL,
ADD COLUMN committee_meeting_date DATE NULL,
ADD COLUMN committee_decision_ref VARCHAR(100) NULL;

-- Extend Users table (additional KYC fields)
ALTER TABLE __tbl_ecom_users
ADD COLUMN national_id VARCHAR(50) NULL,
ADD COLUMN id_type ENUM('national_id','passport','voter_card','driver_license','other') NULL,
ADD COLUMN id_expiry DATE NULL,
ADD COLUMN marital_status ENUM('single','married','divorced','widowed') NULL,
ADD COLUMN dependents INT DEFAULT 0,
ADD COLUMN estimated_annual_income_cdf DECIMAL(15,2) NULL,
ADD COLUMN estimated_annual_income_usd DECIMAL(15,2) DEFAULT 0,
ADD COLUMN income_source VARCHAR(255) NULL,
ADD COLUMN bank_account VARCHAR(100) NULL,
ADD COLUMN bank_name VARCHAR(100) NULL,
ADD COLUMN kyc_completed BOOLEAN DEFAULT FALSE,
ADD COLUMN kyc_completed_at TIMESTAMP NULL,
ADD COLUMN kyc_verified_by INT NULL;

-- Extend Hasmembers table
ALTER TABLE __tbl_ecom_hasmembers
ADD COLUMN join_date DATE NULL,
ADD COLUMN member_tier ENUM('bronze','silver','gold','platinum') DEFAULT 'bronze',
ADD COLUMN annual_contribution_cdf DECIMAL(15,2) DEFAULT 0,
ADD COLUMN total_contributions_cdf DECIMAL(15,2) DEFAULT 0,
ADD COLUMN last_activity_date DATE NULL;
```

### 2. Backend API Endpoints

#### 2.1 Scoring Engine (`/api/scoring`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/scoring/score` | Compute score for a credit application (id_credit) |
| GET | `/scoring/features/:memberId` | Get computed features for a member |
| GET | `/scoring/model/active` | Get active scoring model config |
| POST | `/scoring/model` | Create new model version (admin) |
| PUT | `/scoring/model/:id/activate` | Activate a model version |
| GET | `/scoring/history/:memberId` | Scoring history for member |

#### 2.2 Credit Workflow (`/api/credits/workflow`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/credits/:id/submit` | Submit application for review |
| GET | `/credits/:id/workflow` | Get workflow history |
| POST | `/credits/:id/review` | Analyst review action |
| POST | `/credits/:id/committee` | Committee decision |
| POST | `/credits/:id/disburse` | Record disbursement |
| POST | `/credits/:id/restructure` | Initiate restructuring |

#### 2.3 Repayment Management (`/api/credits/repayments`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/credits/:id/schedule` | Get repayment schedule |
| POST | `/credits/:id/schedule` | Generate schedule (on approval) |
| PUT | `/repayments/:id/pay` | Record payment |
| GET | `/credits/:id/arrears` | Get overdue amounts |
| POST | `/repayments/bulk` | Bulk payment import |

#### 2.4 Document Management (`/api/members/documents`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/members/:id/documents` | Upload document |
| GET | `/members/:id/documents` | List documents |
| PUT | `/documents/:id/verify` | Verify document |
| DELETE | `/documents/:id` | Delete document |

#### 2.5 Portfolio Monitoring (`/api/monitoring`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/monitoring/portfolio` | Portfolio overview (NPL, coverage, concentration) |
| GET | `/monitoring/alerts` | Active alerts |
| PUT | `/alerts/:id/acknowledge` | Acknowledge alert |
| GET | `/monitoring/credit/:id` | Single credit monitoring view |

#### 2.6 Guarantee Management (`/api/credits/guarantees`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/credits/:id/guarantees` | Add guarantee |
| GET | `/credits/:id/guarantees` | List guarantees |
| PUT | `/guarantees/:id` | Update guarantee |
| DELETE | `/guarantees/:id` | Remove guarantee |

### 3. Frontend Screens (Next.js App Router)

#### 3.1 Credit Application & Scoring

| Route | Component | Description |
|-------|-----------|-------------|
| `/creditbank/scoring/application/:id` | `CreditScoringApplication` | View application with computed score, features, risk level |
| `/creditbank/scoring/simulator` | `CreditScoreSimulator` | What-if simulator for members/officers |
| `/creditbank/scoring/models` | `ScoringModelManager` | Admin: manage model versions, weights, thresholds |

#### 3.2 Decision Workflow

| Route | Component | Description |
|-------|-----------|-------------|
| `/creditbank/workflow/queue` | `WorkflowQueue` | Analyst/Committee queue with filters |
| `/creditbank/workflow/review/:id` | `CreditReviewPanel` | Side-by-side: application, KYC, score, guarantees, committee notes |
| `/creditbank/workflow/committee/:id` | `CommitteeDecision` | Committee voting interface |
| `/creditbank/workflow/history/:id` | `WorkflowTimeline` | Full audit trail |

#### 3.3 Portfolio Monitoring

| Route | Component | Description |
|-------|-----------|-------------|
| `/creditbank/monitoring/dashboard` | `PortfolioDashboard` | KPIs: NPL%, coverage, concentration, trends |
| `/creditbank/monitoring/alerts` | `AlertCenter` | Real-time alerts with acknowledgment |
| `/creditbank/monitoring/credit/:id` | `CreditMonitoringView` | Single credit: schedule, payments, alerts, restructuring |
| `/creditbank/monitoring/reports` | `PortfolioReports` | Regulatory/management reports |

#### 3.4 Member 360° View (Enhanced)

| Route | Component | Description |
|-------|-----------|-------------|
| `/creditbank/member/:id/profile` | `Member360Profile` | Unified view: KYC, scores, credits, repayments, docs, alerts |
| `/creditbank/member/:id/documents` | `MemberDocumentVault` | Document upload/verification |
| `/creditbank/member/:id/guarantees` | `MemberGuarantees` | Guarantee portfolio |

#### 3.5 Repayment Operations

| Route | Component | Description |
|-------|-----------|-------------|
| `/creditbank/repayments/schedule/:creditId` | `RepaymentSchedule` | View/edit schedule |
| `/creditbank/repayments/collection` | `CollectionDashboard` | Daily collection ops |
| `/creditbank/repayments/arrears` | `ArrearsManagement` | Overdue tracking, calls, promises |

### 4. Scoring Specification

#### 4.1 Feature Engineering (v1.0)

| Feature Group | Features | Weight | Source |
|---------------|----------|--------|--------|
| **Repayment History** (30%) | On-time rate (12m), max DPD, restructured count, default flag | 0.30 | `CreditRepayments` |
| **Financial Capacity** (25%) | Credit/Revenue ratio, DSCR, revenue trend (6m), revenue volatility | 0.25 | `Credits`, `Commandes` |
| **Production Stability** (15%) | Harvest volume trend, crop diversification, seasonality index | 0.15 | `Historiquesmembersstocks`, `Hasproducts` |
| **Cooperative Strength** (10%) | Coop formel status, member tenure, collective repayment rate | 0.10 | `Cooperatives`, `Hasmembers` |
| **Guarantee Quality** (10%) | Coverage ratio (guarantee/credit), guarantee type score, legal enforceability | 0.10 | `CreditGuarantees` |
| **Behavioral/KYC** (10%) | KYC completeness, member tier, document verification rate, digital footprint | 0.10 | `Users`, `MemberDocuments` |

#### 4.2 Score Calculation

```
Raw Score = Σ (feature_value_normalized * weight) * 1000
Score Range: 0 - 1000
```

#### 4.3 Risk Bands (Configurable via Scoring Model)

| Risk Level | Score Range | Probability Default | Action |
|------------|-------------|---------------------|--------|
| Very Low | 800-1000 | < 1% | Auto-approve (straight-through) |
| Low | 650-799 | 1-3% | Analyst review, fast-track |
| Moderate | 500-649 | 3-8% | Committee review required |
| High | 350-499 | 8-20% | Committee + additional guarantees |
| Very High | 0-349 | > 20% | Decline or heavy restructuring |

#### 4.4 Committee Decision Matrix

| Score Band | Min Guarantees | Max LTV | Max Tenor | Approval Authority |
|------------|---------------|---------|-----------|-------------------|
| Very Low | None | 80% | 24m | Analyst |
| Low | Personal | 70% | 18m | Analyst + Supervisor |
| Moderate | Personal + Solidarity | 60% | 12m | Committee |
| High | Collateral (land/equipment) | 50% | 9m | Committee + Director |
| Very High | Full collateral + cash cover | 40% | 6m | Director Only |

---

## Implementation Sequence

### Sprint 1-2: Data Foundation (2 weeks)
- [ ] Create migration scripts for 7 new tables + 3 table extensions
- [ ] Add Sequelize models with associations
- [ ] Seed scoring model v1.0 (default config)
- [ ] Unit tests for models

### Sprint 3-4: Scoring Engine (2 weeks)
- [ ] Feature computation service (batch + real-time)
- [ ] Scoring API (`/scoring/score`, `/features`)
- [ ] Model versioning & activation
- [ ] Explainability (SHAP-lite: top 5 drivers)
- [ ] Integration tests

### Sprint 5-6: Workflow & Repayments (2 weeks)
- [ ] Credit workflow API + state machine
- [ ] Repayment schedule generation (annuity/linear)
- [ ] Payment recording + arrears calculation
- [ ] Bulk import (CSV/Excel) for collections

### Sprint 7-8: Frontend - Scoring & Workflow (2 weeks)
- [ ] CreditScoringApplication page
- [ ] WorkflowQueue + ReviewPanel
- [ ] CommitteeDecision interface
- [ ] CreditScoreSimulator

### Sprint 9-10: Frontend - Monitoring & Member 360 (2 weeks)
- [ ] PortfolioDashboard with charts
- [ ] AlertCenter
- [ ] Member360Profile (unified view)
- [ ] DocumentVault + Guarantees

### Sprint 11-12: Polish & Integration (2 weeks)
- [ ] End-to-end testing (application → disbursement → repayment)
- [ ] PDF report generation (scoring report, committee pack)
- [ ] Performance optimization (caching, pagination)
- [ ] Documentation & training materials
- [ ] UAT with credit officers

---

## Technical Considerations

### Performance
- Feature computation: Materialized views or scheduled batch jobs (nightly)
- Scoring: Cache results per credit application; invalidate on data change
- Portfolio dashboard: Pre-aggregate daily snapshots

### Security
- KYC documents: Encrypted storage, access logging
- Scoring models: Audit trail for all parameter changes
- Workflow: Role-based action permissions (analyst/committee/director)

### Compliance
- GDPR/DRC data protection: Right to access, rectify, delete
- Audit trail: Immutable workflow logs
- Model governance: Version control, backtesting records

### Integration Points
- Existing: `Credits`, `Users`, `Commandes`, `Stocks`, `Cooperatives`, `Hasmembers`
- New: `CreditRepayments`, `CreditGuarantees`, `MemberDocuments`, `CreditScores`, `CreditWorkflow`, `PortfolioAlerts`, `ScoringModels`
- External (future): Credit bureau API, mobile money payment confirmation

---

## Success Metrics (KPIs)

| Metric | Target |
|--------|--------|
| Scoring accuracy (Gini) | > 0.60 within 6 months |
| Auto-approval rate (Very Low + Low) | > 40% of applications |
| Time-to-decision (Median) | < 48h (from submit to committee) |
| NPL ratio (portfolio) | < 5% |
| KYC completion rate | > 90% active members |
| Document verification SLA | < 24h |

---

## Risk & Mitigation

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Insufficient historical defaults for model training | High | High | Start with expert scorecard; transition to ML when N>500 defaults |
| Data quality gaps (missing repayments, informal sales) | High | Medium | Data cleansing sprint; proxy features; manual override with audit |
| Change resistance from credit officers | Medium | High | Involve in design; simulator for training; phased rollout |
| Multi-currency complexity (USD/CDF volatility) | Medium | Medium | Daily rate snapshots; hedging policy; CDF as base currency |
| Regulatory changes (DRC banking law) | Low | High | Modular scoring config; legal review checkpoint |

---

## Appendix: File Mapping (Existing → New)

### Backend Models
```
src/__models/
├── model.credits.ts              → EXTEND (add scoring, guarantee, workflow fields)
├── model.users.ts                → EXTEND (add KYC fields)
├── model.hasmembers.ts           → EXTEND (add tier, contribution)
├── model.credit_repayments.ts    → NEW
├── model.credit_guarantees.ts    → NEW
├── model.member_documents.ts     → NEW
├── model.scoring_models.ts       → NEW
├── model.credit_scores.ts        → NEW
├── model.credit_workflow.ts      → NEW
└── model.portfolio_alerts.ts     → NEW
```

### Backend Controllers
```
src/__controllers/
├── controller.credits.ts         → EXTEND (workflow actions)
├── controller.scoring.ts         → NEW
├── controller.repayments.ts      → NEW
├── controller.guarantees.ts      → NEW
├── controller.member_documents.ts → NEW
├── controller.monitoring.ts      → NEW
└── controller.workflow.ts        → NEW
```

### Backend Routes
```
src/__routes/
├── routes.credits.ts             → EXTEND
├── routes.scoring.ts             → NEW
├── routes.repayments.ts          → NEW
├── routes.guarantees.ts          → NEW
├── routes.member_documents.ts    → NEW
├── routes.monitoring.ts          → NEW
└── routes.workflow.ts            → NEW
```

### Frontend Pages
```
src/app/(app)/creditbank/
├── scoring/
│   ├── application/[id]/page.tsx      → NEW
│   ├── simulator/page.tsx             → NEW
│   └── models/page.tsx                → NEW
├── workflow/
│   ├── queue/page.tsx                 → NEW
│   ├── review/[id]/page.tsx           → NEW
│   ├── committee/[id]/page.tsx        → NEW
│   └── history/[id]/page.tsx          → NEW
├── monitoring/
│   ├── dashboard/page.tsx             → NEW
│   ├── alerts/page.tsx                → NEW
│   ├── credit/[id]/page.tsx           → NEW
│   └── reports/page.tsx               → NEW
└── member/
    ├── [id]/profile/page.tsx          → NEW
    ├── [id]/documents/page.tsx        → NEW
    └── [id]/guarantees/page.tsx       → NEW
```

### Frontend Components (Reusable)
```
src/components/creditbank/
├── ScoringCard.tsx
├── RiskBadge.tsx
├── FeatureContributionChart.tsx
├── WorkflowTimeline.tsx
├── RepaymentScheduleTable.tsx
├── PortfolioKPICards.tsx
├── AlertList.tsx
├── DocumentUploader.tsx
├── GuaranteeManager.tsx
├── CommitteeVotePanel.tsx
└── ScoreSimulator.tsx
```

---

## Validation Checkpoint

**Before Sprint 3 begins**, validate with stakeholders:
- [ ] Scoring feature weights & thresholds v1.0 approved
- [ ] Workflow steps & SLA targets confirmed
- [ ] Guarantee types & valuation methods agreed
- [ ] Document types & verification process defined
- [ ] Portfolio alert rules configured
- [ ] UI/UX wireframes signed off for key screens

---

*Document Version: 1.0*  
*Created: 2026-12-03*  
*Branch: feature/credit-scoring*  
*Author: Credit Scoring Platform Team*