# PharmaDistro deployment checks

- Use HTTPS for the application and the API. Configure `FRONTEND_ORIGINS` with the exact HTTPS origins of the office frontend. Set `TRUST_PROXY_HOPS` only after checking the ingress topology and blocking direct access to the backend.
- Store a randomly generated `JWT_SECRET` and a unique owner password in the host's secret manager. Keep `backend/.env` out of Git. Set separate credentials for staging.
- Keep MongoDB private. On Atlas, narrowly allow the backend's network access and give the runtime database user access only to the PharmaDistro database. Keep backup and restore credentials separate.
- For multiple workers or serverless deployment, enforce a shared login and API rate limit at the ingress. The application's counters operate per process.
- Schedule backups on a persistent host. Store an encrypted offsite copy and test restoration into a separate replica set. Verify stock, invoices and balances before using restored data.
- Monitor `GET /health` and keep request IDs in incident records. Run `npm audit` for both applications and verify role restrictions against the deployed configuration.
- Current browser sessions use bearer tokens stored by the frontend. Plan a same-origin HttpOnly session migration and validate it with CSRF protection. Review the deployed application independently before a production rollout.
