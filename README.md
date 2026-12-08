# Curral Sync

Servidor de sincronização do app Fazenda VS Curral.
Os celulares mandam os lançamentos (POST /manejo) e puxam o estado (GET /estado),
pra todos trabalharem juntos (protocolo IATF, etc.).

- Cloudflare Worker + KV (binding SYNC)
- Protegido por token (SYNC_TOKEN, segredo do Cloudflare — fora do código)
- Deploy automático pelo GitHub (Workers Builds)
