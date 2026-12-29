# Projectdashboard

Private WFM dashboard. Authenticate via Supabase Auth. Only a verified, authorized account with a valid session can read data. Login is kept in memory. Refreshes on login, visibility change and every minute. Never commit project data, user identifiers or private keys.

## Dashboard bewerken

The **Bewerken** button is shown only when the authenticated capability RPC returns true. The CAO editor changes one existing Markdown chapter at a time, with an escaped preview. The roadmap editor changes one existing project and its milestones through form fields. Existing dependencies, project indices and milestone counts are preserved. CAO and the shared calculation-engine milestone obtain their status from the register; only other milestone statuses are manually editable. The optional third part of a roadmap milestone is its status (`name|detail|status`); legacy two-part entries keep working.

Changes are saved only with the version timestamp originally loaded. A newer version, revoked write permission or expired session rejects the save. The draft stays in memory; copy it or load the latest version. There is no insertion, deletion or management action in the editor.

## Backend contract

The project has these authenticated-only, **SECURITY INVOKER** RPC functions in Supabase:

- `wfm_dashboard_can_edit()` returns a boolean. It verifies the current authenticated session against the existing explicit writer authorization; there are no client-side identities in the repository.
- `wfm_dashboard_save(p_id text, p_expected_updated_at timestamptz, p_body text)` updates the existing `cao` or `plan` row, only when its timestamp matches and existing RLS permits the write. It sets a server-side timestamp and returns the saved row; an empty result is a conflict or rejected write. It rejects empty or oversized content. Anonymous callers cannot execute either RPC.

The RPC migration is recorded in the existing Supabase project as `dashboard_editor_optimistic_save`. Existing read/update policies and grants are unchanged. If deploying to a different project, configure the same contract with its authorized writer identity in the database—not in frontend code. If the capability RPC is absent or unavailable, the dashboard remains read-only.

## Tests

`node --test tests/editor.test.mjs`

Optional isolated browser regression test (Puppeteer installed, no actual Supabase requests):

`node tests/browser-editor.mjs`

The browser workflow covers both save paths, conflict handling, cancelling, read-only fallback, and dashboard route rendering using synthetic data.
