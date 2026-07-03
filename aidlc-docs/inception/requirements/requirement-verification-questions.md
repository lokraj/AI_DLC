# Requirements Verification Questions

Please answer the following questions to clarify implementation details not fully covered in the project specification.

---

## Question 1
What is the Engine Number validation pattern/format? (You specified Frame Number is 17 or 25 characters, but Engine Number pattern was not defined.)

A) Fixed length numeric (e.g., 12 digits)
B) Alphanumeric with fixed length (please specify length after [Answer]: tag)
C) Variable length alphanumeric with min/max bounds
D) No strict validation needed — just capture whatever is scanned
E) Other (please describe after [Answer]: tag below)

[Answer]: alphaneumeric character range is 17 to 25 (minimum 17 maximum 25)

---

## Question 2
How should the Model Master data (Model Code, Model Name, Model Year) be managed in the system?

A) Pre-loaded as seed data in PostgreSQL and managed via admin interface
B) Imported from a CSV/Excel file periodically by admin
C) Derived algorithmically from VIN character positions (e.g., positions 4-6 = Model Code)
D) Fetched from an external Yamaha API at runtime
E) Other (please describe after [Answer]: tag below)

[Answer]: B. imported from a csv/excel fole periodically by admin

---

## Question 3
What determines the fiscal year for revision sequence tracking? (When does the fiscal year start/end?)

A) April 1 to March 31 (Japanese fiscal year)
B) January 1 to December 31 (calendar year)
C) July 1 to June 30
D) Configurable start date
E) Other (please describe after [Answer]: tag below)

[Answer]: D- configurable start/end date for each year

---

## Question 4
For the daily export timing, should the Celery scheduled task run at a fixed time, or should operators manually trigger it?

A) Fixed schedule via Celery Beat (e.g., runs automatically at a specific UTC time before deadline)
B) Manual trigger by operator/admin via dashboard button
C) Both — automatic scheduled run plus manual trigger option for retries
D) Other (please describe after [Answer]: tag below)

[Answer]: Operator manually trigger it with the capability to configure the automated trigger time

---

## Question 5
How should user authentication work for the system? (Operators, Supervisors, Admin, Support Staff)

A) Simple username/password with role-based access (Django's built-in auth)
B) Integration with factory's existing Active Directory / LDAP
C) No authentication needed — it's on an isolated factory network
D) Token-based auth with session management
E) Other (please describe after [Answer]: tag below)

[Answer]: A- simple username/password with role-based access

---

## Question 6
For the Supervisor Review Dashboard, what actions should a supervisor be able to take on a duplicate record?

A) Approve (override duplicate check and mark as Validated) or Reject (discard the record)
B) Approve, Reject, or Merge (combine with existing record)
C) Approve, Reject, or Reassign (send back to operator for re-scan)
D) Approve only (supervisor confirms it's intentional, no reject option)
E) Other (please describe after [Answer]: tag below)

[Answer]: Approve, reject or reassign 

---

## Question 7
Should the export file contain ALL model types in a single file, or should it generate separate files per model (given model-wise revision sequences)?

A) Single file containing all models, one revision counter shared across models
B) Separate file per model, each with its own revision counter
C) Single file but revision counter tracked per model internally
D) Other (please describe after [Answer]: tag below)

[Answer]: single file containing all models, one revision counter shared across models

---

## Question 8
What is the DateTime format in the file naming convention `{BaseCode}_{DateTime}_{RevisionNo}.data`?

A) YYYYMMDDHHmmss (e.g., 20260630210707) — 14 digits, local time
B) YYYYMMDDHHmmss — 14 digits, UTC time
C) YYYYMMDD — date only, 8 digits
D) Other (please describe after [Answer]: tag below)

[Answer]: 14 digits local time

---

## Question 9
What is the format of the RevisionNo in the filename? (Based on your example `MAW_20260630210707_00.data`)

A) Two-digit zero-padded (00, 01, 02... up to 99)
B) Three-digit zero-padded (000, 001, 002...)
C) Variable length without padding (0, 1, 2...)
D) Other (please describe after [Answer]: tag below)

[Answer]: two digit zero padded

---

## Question 10
For the pipe-delimited file row format, should each row start AND end with a pipe delimiter? (Your example shows: `|{SCCU_Code}|{Model_Code}|{Model_Name}|{Model_Year}|{Frame_No}|`)

A) Yes — both leading and trailing pipes (as shown in the example)
B) No leading pipe, only separators between fields and trailing pipe
C) Standard pipe-separated (no leading/trailing): `field1|field2|field3|...`
D) Other (please describe after [Answer]: tag below)

[Answer]: opption A

---

## Question 11
How should the local backup be stored?

A) Same file saved to a local filesystem directory (e.g., /backups/{BaseCode}/)
B) Database blob storage of the file content
C) Both local filesystem AND database record of file metadata
D) Other (please describe after [Answer]: tag below)

[Answer]: C- Both local filesystem and database record of file metadata

---

## Question 12
Is there a header row in the export file, or is it data rows only?

A) No header — data rows only
B) Yes — first row is a header with field names
C) Yes — first row is a metadata/control row (record count, date, etc.)
D) Other (please describe after [Answer]: tag below)

[Answer]: B

---
