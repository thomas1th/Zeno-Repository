# Security Policy

## Reporting a Vulnerability

Please do not open a public issue for security vulnerabilities. Contact the repository owner privately through the GitHub profile associated with this project and include:

- A short description of the vulnerability and its impact
- The affected file, endpoint, or deployment surface
- Reproduction steps or a minimal proof of concept
- Any suggested mitigation

Allow reasonable time for investigation before publicly disclosing the issue. Do not include real API keys, service-role keys, personal data, or production images in a report.

## Scope Notes

- Keep Supabase service keys, Hugging Face tokens, and `ZENO_API_SECRET` in environment variables.
- Treat `.env.local` and deployment settings as sensitive.
- Analytics uses an anonymous browser identifier; avoid adding personally identifying data to event payloads.
