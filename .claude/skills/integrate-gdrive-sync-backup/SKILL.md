---
name: integrate-gdrive-sync-backup
description: Implementa Backup em pasta visível no Google Drive com data/tamanho na UI e Sincronização E2EE Offline-First via QR Code entre dois celulares.
---

# Skill 5: Backup Google Drive (Pasta Visível) e Sincronização E2EE do Casal

## Regras Determinísticas para o Gemini 3.8 Flash (Zero Alucinação)
1. **PROIBIDO** enviar fotos/imagens (`receipt_uri`) para o Google Drive. Exporte apenas os dados textuais/JSON das 16 tabelas do SQLite.
2. **PROIBIDO** usar escopo amplo do Drive; use apenas `https://www.googleapis.com/auth/drive.file`.
3. **PROIBIDO** que ambos os aparelhos escrevam no mesmo arquivo de sincronização; use arquivos separados (`couple_sync_userA.enc` e `couple_sync_userB.enc`).
