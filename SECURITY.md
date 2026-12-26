# Security Policy

## Secrets

- Store wallet keys only in `.env` or a secret manager.
- Never commit `.env`, keypair JSON, or base58 private keys.
- Use a dedicated trading wallet with limited funds.
- The logger redacts common secret field names, but do not log raw environment dumps.

## Live trading controls

- Paper mode is the default.
- Live mode requires `LIVE_CONFIRM=I_UNDERSTAND_LIVE_TRADING_RISK`.
- Token safety checks reject mint/freeze authority and thin markets by default.

## Reporting

If you find a vulnerability, do not open a public issue with exploit details. Contact the repository maintainer privately.
