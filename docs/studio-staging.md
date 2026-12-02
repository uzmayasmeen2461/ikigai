# Carousel and Story Studio staging checks

Use a separate staging Supabase project and designated non-customer Meta test assets.
Apply `scripts/orva-studio-publications.sql` there first. Confirm the existing
Facebook Page and Instagram Login connections and actual granted scopes with
Meta's developer tools. Do not add OAuth scopes or use customer credentials.

Once the effective Graph versions have been established, configure
`STUDIO_VERIFIED_GRAPH_VERSIONS` as a comma-separated allowlist in staging.
Enable only the formats being tested via `STUDIO_PUBLISH_FORMATS`:
`instagram:carousel,instagram:story,facebook:carousel`. Leave both settings
unset in production pending verification.

Run `node --test tests/studio-media.test.mjs`. In staging, publish two numbered
photos as an Instagram carousel and a Facebook multi-photo post, then publish
one portrait photo as an Instagram Story from a Business account. Verify order,
final media IDs, and the database history. Verify Creator Story rejection,
expired connections, cross-user access denials and duplicate attempt rejection.
An unconfirmed final request requires manual reconciliation; do not blindly retry.

Facebook Stories, video Stories, persistent drafts, and scheduling are outside
this implementation. No production deployment or migration should be performed
until the staging tests pass. Removing the format allowlist disables publishing.
