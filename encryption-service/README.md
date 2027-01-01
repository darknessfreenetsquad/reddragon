# RedDragon Encryption Service

Run this as a **separate Node.js application/server in your hosting panel**. It does not use SourceAPI.

## Panel setup

1. Create a second Node.js service/application from this repository's `encryption-service/` directory.
2. Set its startup file to `server.js` and install dependencies with `npm install`.
3. Set a persistent volume/path for `REDDRAGON_KEY_DIR`. Do not use ephemeral storage.
4. Configure these environment variables:

- `PORT`: panel-assigned port.
- `REDDRAGON_ENCRYPTION_TOKEN`: long random secret, identical in the bot and service.
- `REDDRAGON_KEY_DIR`: persistent directory, e.g. `/home/container/encryption-keys`.
- `REDDRAGON_MAX_UPLOAD_MB`: optional, default 8.

The service generates a 3072-bit RSA key pair on first boot. The private key stays in the persistent key directory and is never returned by the API. Back up that directory securely. Losing it means previously encrypted files cannot be decrypted. Do not commit the key directory.

## Bot variables

Set on the bot application:

- `REDDRAGON_ENCRYPTION_URL`: service base URL, e.g. `http://127.0.0.1:PORT` only if both apps share a network namespace; otherwise use the panel's private service hostname.
- `REDDRAGON_ENCRYPTION_TOKEN`: same secret as the service.

## Commands

- `.encryptjava` with a JS/CJS/MJS document or ZIP; alternatively use a public GitHub repository URL.
- `.decryptjava` with a RedDragon `.rdenc` file or encrypted ZIP.

The service encrypts JavaScript file bytes reversibly with AES-256-GCM. Each file uses a random data key wrapped by the service's RSA-OAEP-SHA256 public key. ZIPs retain non-JavaScript entries and directory paths; JavaScript files are stored as `.rdenc` entries and restored by decryption.

CI includes single-file and ZIP encrypt/decrypt round-trip smoke tests.\n\nThis is file encryption, not JavaScript obfuscation. Encrypted JavaScript must be decrypted before execution. The service does not compile/obfuscate Python, Java, PHP, Lua, C or C++.

## Limits and safety

Uploads default to 8 MB, ZIP expanded size to 25 MB, 300 entries, and each JS file to 150 KB. The API requires bearer authentication. Do not expose it publicly without HTTPS and a strong token. Restrict panel access and keep the key directory persistent.
