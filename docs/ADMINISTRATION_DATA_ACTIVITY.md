# Administration data and activity

Administration groups historical imports, data exports and system activity with
the existing church configuration and access controls.

## Exports

`administration.export_data` permits opening the export workflow. Each record
type also requires its normal module view permission. The server resolves the
current global branch selection and uses an explicit column allowlist. Auth
credentials, tokens and password hashes are never exported.

CSV and Excel support members, services, attendance, baptisms, contributions,
follow-ups and member movements. Exports use keyset pagination and reject a
selection above 25,000 rows rather than delivering a partial file. Date filters
use member registration, service dates for attendance, and the applicable event
date for other records. Blank baptism dates are retained when no date filter is
set. Contributions retain exact two-decimal peso values as text in workbooks.
Spreadsheet formula prefixes in textual CSV cells are escaped.

Historical contributions and baptisms retain their receiving branch. A member
movement export masks an inaccessible branch's identifier and name. Rows are
read during the request; this download is not a transactional database backup.
Successful exports record their kind, format, row count and selected dates.
Completed files use a chunked streaming response to avoid the hosting platform's
[buffered response size limit](https://vercel.com/docs/functions/limitations#request-body-size).

## System activity

`administration.logs.view` permits branch-scoped review. Only an active system
administrator viewing All branches also sees system-wide events. This permission
and the export permission are assigned to the system administrator role by the
migration; other roles can be assigned them through normal role management.

Server-bound page events store the authenticated actor and a module name, never
the URL or its query parameters. Database triggers record committed changes to
operational, account, configuration and import-batch tables. Rolled-back changes
leave no activity event. Update metadata contains changed field names, not the
old or new personal information. Privileged application writes receive their
actor from the authenticated server request, not a browser-supplied actor ID.

Activity is append-only through restricted server functions. Browser roles have
no direct table access or function execution. The service role can read the table
but cannot directly insert, update or delete its rows. Trusted database-owner
maintenance remains possible and is not presented as an authenticated app user.
This feature is application activity history, not an external tamper-proof audit
service or a reconstruction of usage before tracking was deployed.

Generated historical examples retain `source = 'sample'`, a unique batch key,
the represented event time and their actual insertion time. They are visibly
distinguishable in the activity view and can be filtered by source. They must
never be converted into verified historical usage.

## Shared chart interaction

`ReportChart` supplies the dashboard and module summaries. Non-sparkline charts
share selectable HTML legends and a body-portal tooltip. Line and vertical bar
tooltips move by category on the horizontal axis; horizontal bars move on the
vertical axis. Bars report the hovered dataset, and hidden series/categories are
excluded from the plot and keyboard selection. The tooltip cannot intercept the
pointer or be clipped by a chart card. Full data tables remain available.

The member trend sparkline keeps its existing interaction. Migration flow uses
the same legend and tooltip components. Stable numeric scales continue to hold
between filters, including when a series is hidden.

## Validation

Regression coverage includes chart pointer/keyboard interaction, all-off legend
recovery, CSV/Excel completeness and formula escaping, proxy-origin checks,
historical branch redaction, transactional activity capture, permissions, branch
scope and closed direct-write grants. Browser checks exercise dashboard and
module charts, administration, actual downloads, activity rows and mobile width.
