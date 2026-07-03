# Application Design Plan

## Plan Overview
Define the high-level component architecture, method signatures, service layer, and dependencies for the Yamaha Y-Connect Factory Integration Platform.

---

## Design Questions

### Question 1
For the Django backend structure, how should the application be organized?

A) Single Django app with all models, views, and services in one package
B) Multiple Django apps by domain: `scanning`, `export`, `supervisor`, `admin`, `support`, `core`
C) Multiple Django apps by layer: `api`, `services`, `models`, `tasks`
D) Other (please describe after [Answer]: tag below)

[Answer]: A

---

### Question 2
How should the React frontend be structured?

A) Single-page app with route-based code splitting (one app, multiple views per role)
B) Separate React apps per role (scanning-app, supervisor-app, admin-app, support-app)
C) Single app with role-based routing and lazy-loaded modules
D) Other (please describe after [Answer]: tag below)

[Answer]: A

---

### Question 3
For the API communication pattern between React and Django, what approach?

A) RESTful API with DRF ViewSets and standard CRUD endpoints
B) RESTful API with custom action endpoints grouped by use case
C) GraphQL for flexible querying
D) Mix of REST for mutations and WebSocket for real-time scan feedback
E) Other (please describe after [Answer]: tag below)

[Answer]: D

---

### Question 4
How should the scanning console handle the real-time flow between frontend and backend? (When SCCU QR is scanned, it needs backend decryption before showing confirmation)

A) Synchronous REST call — frontend waits for decryption response (simple, slight delay)
B) WebSocket — persistent connection for instant push-back of decryption result
C) REST call with optimistic UI — show "processing" then update when response arrives
D) Other (please describe after [Answer]: tag below)

[Answer]: C

---

### Question 5
For database model relationships, how should the VIN mapping and audit system relate?

A) Single `VINMapping` model with all fields + separate `AuditLog` model with JSON payload referencing mapping ID
B) Normalized models: `VINMapping`, `SCCUDevice`, `MotorcycleModel`, `AuditLog` (separate tables for each entity)
C) Single `VINMapping` model with embedded JSON fields for flexibility + `AuditLog` with action type
D) Other (please describe after [Answer]: tag below)

[Answer]: C

---

---

## Design Execution Steps

### Step 1: Generate Components
- [x] Define component boundaries and responsibilities
- [x] Create `aidlc-docs/inception/application-design/components.md`

### Step 2: Generate Component Methods
- [x] Define method signatures for each component
- [x] Create `aidlc-docs/inception/application-design/component-methods.md`

### Step 3: Generate Services
- [x] Define service layer orchestration
- [x] Create `aidlc-docs/inception/application-design/services.md`

### Step 4: Generate Component Dependencies
- [x] Define dependency relationships and communication patterns
- [x] Create `aidlc-docs/inception/application-design/component-dependency.md`

### Step 5: Validate Design
- [x] Ensure all user stories are covered by components
- [x] Verify no circular dependencies
- [x] Confirm communication patterns are consistent

---
