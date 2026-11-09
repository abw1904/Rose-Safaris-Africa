# Dependency security remediation

This branch contains a coordinated dependency security update.

The dependency refresh workflow regenerates package-lock.json from package.json, installs the locked tree without lifecycle scripts, records npm audit findings, and opens a pull request only when no high or critical npm audit findings remain.

The resulting dependency pull request must pass the repository's full CI suite before merge. Do not deploy until the lockfile, runtime compatibility, and security alerts have been reviewed.
