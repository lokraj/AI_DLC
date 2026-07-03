# User Personas: Yamaha Y-Connect Factory Integration Platform

---

## Persona 1: Rajesh — Production Line Operator

| Attribute | Detail |
|-----------|--------|
| **Name** | Rajesh Thapa |
| **Role** | Production Line Operator (Final Inspection Station) |
| **Age** | 28 |
| **Tech Proficiency** | Basic — comfortable with barcode scanners and simple touchscreen interfaces |
| **Location** | Factory floor, Final Inspection Station |

### Goals
- Complete motorcycle scanning as fast as possible without errors
- Get immediate feedback on scan success/failure
- Never block the assembly line due to system issues
- Finish daily quota (100-200 bikes per shift) on time

### Pain Points
- Slow or unresponsive systems break scanning rhythm
- Unclear error messages cause confusion and delays
- Having to re-scan due to system misreads wastes time
- Noisy factory environment makes visual-only feedback insufficient

### Daily Tasks
1. Log in at shift start
2. Scan Frame Number (VIN) for each motorcycle
3. Scan Engine Number for each motorcycle
4. Scan SCCU QR Code for each motorcycle
5. Verify binding confirmation on screen
6. Trigger daily export at end of shift (when designated)
7. Log out at shift end

### Environment
- Standing workstation with mounted barcode scanner
- Noisy factory floor — relies on audio + visual cues
- Keyboard-only interaction (no mouse)
- Works under time pressure with steady motorcycle flow

---

## Persona 2: Sunita — Production Supervisor

| Attribute | Detail |
|-----------|--------|
| **Name** | Sunita Sharma |
| **Role** | Production Supervisor (Quality Assurance) |
| **Age** | 35 |
| **Tech Proficiency** | Moderate — comfortable with dashboards, reports, and data review |
| **Location** | Supervisor office adjacent to factory floor |

### Goals
- Quickly resolve duplicate/exception records without stopping production
- Maintain data integrity across all motorcycle-SCCU bindings
- Ensure daily upload deadline (04:30 UTC) is met
- Monitor overall scanning progress and detect anomalies

### Pain Points
- Being overwhelmed by too many exception records without context
- Lack of clarity on why a duplicate was flagged
- Not knowing if the daily upload succeeded or failed
- Having to physically go to the floor to understand an issue

### Daily Tasks
1. Review flagged duplicate/exception records
2. Approve, reject, or reassign records back to operators
3. Monitor daily scanning progress
4. Verify export completion before deadline
5. Escalate unresolved issues to Admin

### Environment
- Desktop workstation in supervisor office
- Monitors dashboard throughout the day
- Can see the factory floor from office
- Receives notifications for new exceptions

---

## Persona 3: Bikash — System Administrator

| Attribute | Detail |
|-----------|--------|
| **Name** | Bikash Karki |
| **Role** | System Administrator / IT Lead |
| **Age** | 32 |
| **Tech Proficiency** | High — comfortable with system configuration, database management, and troubleshooting |
| **Location** | IT office, remote access available |

### Goals
- Keep the system running smoothly with minimal downtime
- Maintain accurate Model Master data for all motorcycle models
- Manage user accounts and access permissions
- Ensure data integrity and correct any pre-export errors

### Pain Points
- Model Master changes from Yamaha HQ arriving with short notice
- Having to manually fix records due to operator errors
- System configuration changes requiring service restarts
- Lack of visibility into system health and performance

### Daily Tasks
1. Monitor system health and logs
2. Import/update Model Master CSV when new models arrive
3. Manage user accounts (create, modify, deactivate)
4. Configure system parameters (BaseCode, fiscal year, export schedule)
5. Edit records when operators make correctable mistakes (pre-export only)
6. Troubleshoot system issues

### Environment
- Desktop workstation with full admin access
- Accesses system via web browser
- Has direct database access for emergencies
- On-call for critical system issues

---

## Persona 4: Anita — Technical Support Staff

| Attribute | Detail |
|-----------|--------|
| **Name** | Anita Gurung |
| **Role** | Technical Support / Customer Liaison |
| **Age** | 30 |
| **Tech Proficiency** | Moderate-High — comfortable with search tools, data lookup, and troubleshooting workflows |
| **Location** | Support office, handles queries from dealers and internal teams |

### Goals
- Quickly find and verify mapping records when customer pairing issues arise
- Decrypt CCU IDs for troubleshooting Bluetooth pairing failures
- Retry failed uploads when network issues prevented timely delivery
- Provide accurate information to dealers and Yamaha support teams

### Pain Points
- Customer complaints about Y-Connect pairing failures with no easy way to verify
- Network outages near the upload deadline causing missed uploads
- Having to contact IT/Admin for simple data lookups
- Incomplete search results when records span multiple dates

### Daily Tasks
1. Respond to dealer/customer queries about pairing failures
2. Search mapping records by Frame Number, Engine Number, or date
3. Verify CCU ID decryption for troubleshooting
4. Retry failed S3 uploads after network recovery
5. Document and escalate unresolved issues

### Environment
- Desktop workstation with support console access
- Phone/email communication with dealers and Yamaha support
- Time-sensitive during upload deadline windows
- Needs access to historical records across all dates

---

## Persona Summary Matrix

| Persona | Role | Primary Interface | Key Action | Tech Level |
|---------|------|-------------------|------------|------------|
| Rajesh | Operator | Scanning Console | Scan & Bind | Basic |
| Sunita | Supervisor | Review Dashboard | Approve/Reject/Reassign | Moderate |
| Bikash | Admin | Admin Panel | Configure & Manage | High |
| Anita | Support | Search Console | Search & Retry | Moderate-High |
