import { SQLiteDatabase } from 'expo-sqlite';
import { closuresToSyncItems, ClosureSyncItem } from '../domain/closures';
import { HouseFunding, isHouseFunding, resolveSyncedHouseAccount } from '../domain/household';
import { AppSettingsRepository, SETTING_KEYS } from '../db/repositories/AppSettingsRepository';
import { ClosureMergeSummary, ClosureRepository } from '../db/repositories/ClosureRepository';
import { HouseBudgetRepository, HouseBudgetSyncItem } from '../db/repositories/HouseBudgetRepository';
import { HouseholdRepository, HouseholdSyncItem } from '../db/repositories/HouseholdRepository';
import { CoupleGoalRepository, CoupleGoalSyncItem } from '../db/repositories/CoupleGoalRepository';
import { SharedExpenseRepository } from '../db/repositories/SharedExpenseRepository';
import { TransactionRepository } from '../db/repositories/TransactionRepository';
import { roundTo2Decimals } from '../utils/currencyMath';
import { GDRIVE_CONFIG } from './driveConfig';

export interface CouplePairingInfo {
  coupleSecretKey: string; // Base64 de 32 bytes (AES-256)
  folderId: string;
  partnerName: string;
  deviceRole: 'userA' | 'userB';
}

export interface CoupleSyncMetadata {
  isPaired: boolean;
  deviceRole: 'userA' | 'userB' | null;
  partnerName: string | null;
  folderId: string | null;
  hasPendingSync: boolean;
  lastSyncDate: string | null;
}

export interface SharedTransactionSyncItem {
  id: string;
  title: string;
  amount: number;
  date: string;
  classification: string;
  categoryName: string;
  categoryColor: string;
  categoryIcon: string;
  subcategory?: string;
  paidBy: 'me' | 'partner';
  settlementId?: string;
  createdAt: number;
  /** v4: última edição (ms). Pacote v3 não tem: vale o createdAt */
  updatedAt?: number;
  /** v4: percentuais próprios do item, do ponto de vista de quem enviou */
  customMyWeightPct?: number | null;
  customPartnerWeightPct?: number | null;
  /** v5: gasto da casa (uma renda só). null = dividido; ausente = pacote antigo */
  houseFunding?: HouseFunding | null;
  isDeleted?: boolean;
}

/** v4: gasto em comum excluído (ou que deixou de ser em comum) por quem enviou. */
export interface SharedTransactionTombstone {
  id: string;
  isDeleted: true;
  /** Momento da exclusão (ms) */
  updatedAt: number;
}

export interface CoupleSyncResult {
  uploadedCount: number;
  mergedCount: number;
  closures: ClosureMergeSummary | null;
  /** Edições/exclusões da outra pessoa recusadas por um acerto já confirmado aqui */
  conflicts: number;
}

export interface CoupleSyncPayload {
  version: number;
  senderRole: 'userA' | 'userB';
  senderName: string;
  exportedAt: number;
  months: {
    monthKey: string;
    effectiveIncome: number;
    manualWeightOverride?: number;
    partnerIncome: number;
  }[];
  sharedTransactions: SharedTransactionSyncItem[];
  /** Metas do casal (payload v2+); aparelhos com versão antiga simplesmente ignoram */
  coupleGoals?: CoupleGoalSyncItem[];
  /** Acertos do casal por lote (payload v3+), do ponto de vista de quem enviou */
  closures?: ClosureSyncItem[];
  /**
   * Tombstones (payload v4+). Lista separada de `sharedTransactions` de propósito:
   * um APK antigo (v3) ignora o campo em vez de tentar inserir um item vazio.
   */
  deletedSharedTransactions?: SharedTransactionTombstone[];
  /** v5: como a casa funciona (última escolha vence) */
  household?: HouseholdSyncItem;
  /** v5: orçamento da casa (última edição de cada teto vence) */
  houseBudgets?: HouseBudgetSyncItem[];
}

export const COUPLE_SYNC_PAYLOAD_VERSION = 5;

/** Nome enviado por quem não preencheu o perfil: não vale como nome da outra pessoa. */
const DEFAULT_SENDER_NAME = 'Usuário';

/** Tombstones mais velhos que isto não viajam mais (o outro lado já teve tempo de receber). */
const TOMBSTONE_TTL_MS = 365 * 24 * 60 * 60 * 1000;

const isExpense = (c: string): c is 'despesa_fixa' | 'despesa_variavel' =>
  c === 'despesa_fixa' || c === 'despesa_variavel';

/** Percentual próprio do item visto do outro lado (meu 70 → parceiro 70). */
const mirroredMyPct = (item: SharedTransactionSyncItem): number | undefined => {
  if (item.customPartnerWeightPct !== undefined && item.customPartnerWeightPct !== null) {
    return item.customPartnerWeightPct;
  }
  if (item.customMyWeightPct !== undefined && item.customMyWeightPct !== null) {
    return roundTo2Decimals(100 - item.customMyWeightPct);
  }
  return undefined;
};

/** Pasta ainda desconhecida: `syncNow` recebe a de verdade, descoberta com a conta Google conectada. */
const DRIVE_FOLDER_PENDING = 'drive';

/** Chave AES-256 em Base64: 32 bytes. */
const isValidKey = (key: string): boolean => {
  try {
    return base64ToUint8Array(key).length === 32;
  } catch {
    return false;
  }
};

const errorDetail = (err: unknown) => (err instanceof Error ? err.message : String(err));

export interface EncryptedSyncEnvelope {
  iv: string; // Base64
  ciphertext: string; // Base64
  timestamp: number;
}

// Utilitários de conversão Base64 sem dependências nativas
function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return globalThis.btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = globalThis.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export const CoupleSyncService = {
  /**
   * Gera uma chave criptográfica simétrica segura de 256 bits (AES-256).
   */
  generateSecretKey(): string {
    const rawKey = new Uint8Array(32);
    globalThis.crypto.getRandomValues(rawKey);
    return uint8ArrayToBase64(rawKey);
  },

  /**
   * Criptografa dados textuais usando AES-256-GCM.
   */
  async encryptPayload(
    payload: CoupleSyncPayload,
    secretKeyBase64: string
  ): Promise<EncryptedSyncEnvelope> {
    const rawKey = base64ToUint8Array(secretKeyBase64);
    const key = await globalThis.crypto.subtle.importKey(
      'raw',
      rawKey as unknown as BufferSource,
      { name: 'AES-GCM' },
      false,
      ['encrypt']
    );

    const iv = new Uint8Array(12);
    globalThis.crypto.getRandomValues(iv);

    const jsonString = JSON.stringify(payload);
    const encoded = new TextEncoder().encode(jsonString);

    const cipherBuffer = await globalThis.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv as unknown as BufferSource },
      key,
      encoded as unknown as BufferSource
    );

    return {
      iv: uint8ArrayToBase64(iv),
      ciphertext: uint8ArrayToBase64(new Uint8Array(cipherBuffer)),
      timestamp: Date.now(),
    };
  },

  /**
   * Decriptografa dados usando AES-256-GCM com validação de integridade.
   */
  async decryptEnvelope(
    envelope: EncryptedSyncEnvelope,
    secretKeyBase64: string
  ): Promise<CoupleSyncPayload> {
    if (!envelope || !envelope.iv || !envelope.ciphertext) {
      throw new Error('Envelope criptografado inválido ou corrompido.');
    }

    const rawKey = base64ToUint8Array(secretKeyBase64);
    const key = await globalThis.crypto.subtle.importKey(
      'raw',
      rawKey as unknown as BufferSource,
      { name: 'AES-GCM' },
      false,
      ['decrypt']
    );

    const iv = base64ToUint8Array(envelope.iv);
    const cipherBytes = base64ToUint8Array(envelope.ciphertext);

    const decryptedBuffer = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as unknown as BufferSource },
      key,
      cipherBytes as unknown as BufferSource
    );

    const decodedText = new TextDecoder().decode(decryptedBuffer);
    const parsed = JSON.parse(decodedText) as CoupleSyncPayload;

    if (!parsed || !Array.isArray(parsed.sharedTransactions)) {
      throw new Error('Conteúdo decifrado com formato inválido de sincronização.');
    }

    return parsed;
  },

  /**
   * Retorna os metadados atuais do pareamento e sincronização.
   */
  async getSyncMetadata(db: SQLiteDatabase): Promise<CoupleSyncMetadata> {
    const [key, role, partner, folder, pending, lastDate] = await Promise.all([
      AppSettingsRepository.get(db, 'couple_secret_key'),
      AppSettingsRepository.get(db, 'couple_device_role'),
      AppSettingsRepository.get(db, 'couple_partner_name'),
      AppSettingsRepository.get(db, 'couple_sync_folder_id'),
      AppSettingsRepository.get(db, 'pending_couple_sync'),
      AppSettingsRepository.get(db, 'last_couple_sync_date'),
    ]);

    const isPaired = !!key && !!role && !!folder;

    return {
      isPaired,
      deviceRole: (role as 'userA' | 'userB') || null,
      partnerName: partner,
      folderId: folder,
      hasPendingSync: pending === '1',
      lastSyncDate: lastDate,
    };
  },

  /**
   * Configura o pareamento a partir de dados lidos via QR Code ou criados manualmente.
   */
  async setPairingInfo(
    db: SQLiteDatabase,
    info: CouplePairingInfo
  ): Promise<void> {
    await Promise.all([
      AppSettingsRepository.set(db, 'couple_secret_key', info.coupleSecretKey),
      AppSettingsRepository.set(db, 'couple_device_role', info.deviceRole),
      AppSettingsRepository.set(db, 'couple_partner_name', info.partnerName),
      AppSettingsRepository.set(db, 'couple_sync_folder_id', info.folderId),
      AppSettingsRepository.set(db, 'pending_couple_sync', '1'),
    ]);
  },

  /**
   * Desfaz o pareamento atual entre os aparelhos.
   */
  async unpair(db: SQLiteDatabase): Promise<void> {
    await Promise.all([
      AppSettingsRepository.delete(db, 'couple_secret_key'),
      AppSettingsRepository.delete(db, 'couple_device_role'),
      AppSettingsRepository.delete(db, 'couple_partner_name'),
      AppSettingsRepository.delete(db, 'couple_sync_folder_id'),
      AppSettingsRepository.delete(db, 'pending_couple_sync'),
      AppSettingsRepository.delete(db, 'last_couple_sync_date'),
      AppSettingsRepository.delete(db, SETTING_KEYS.partnerPayloadVersion),
    ]);
  },

  /**
   * Monta o payload contendo ESTRITAMENTE o que é do casal (Zero Data Leakage):
   * gastos em comum (com os tombstones das exclusões), rendas do rateio e metas compartilhadas.
   */
  async buildLocalSyncPayload(
    db: SQLiteDatabase,
    role: 'userA' | 'userB'
  ): Promise<CoupleSyncPayload> {
    // Busca transações marcadas com is_shared = 1
    const txRows = await db.getAllAsync<{
      id: string;
      title: string;
      amount: number;
      date: string;
      classification: string;
      category_name: string;
      category_color: string;
      category_icon: string;
      subcategory: string | null;
      paid_by: string | null;
      settlement_id: string | null;
      created_at: number;
      updated_at: number;
      custom_my_weight_pct: number | null;
      custom_partner_weight_pct: number | null;
      house_funding: string | null;
    }>(
      `SELECT id, title, amount, date, classification, category_name, category_color,
              category_icon, subcategory, paid_by, settlement_id, created_at,
              COALESCE(updated_at, created_at) AS updated_at,
              custom_my_weight_pct, custom_partner_weight_pct, house_funding
       FROM transactions
       WHERE is_shared = 1
       ORDER BY date DESC, created_at DESC
       LIMIT 1000`
    );

    const tombstoneRows = await db.getAllAsync<{ id: string; deleted_at: number }>(
      `SELECT id, deleted_at FROM sync_tombstones
       WHERE deleted_at >= ?
       ORDER BY deleted_at DESC
       LIMIT 1000`,
      [Date.now() - TOMBSTONE_TTL_MS]
    );

    // Busca os meses de acerto do casal
    const settlementRows = await db.getAllAsync<{
      month_key: string;
      my_calculated_income: number;
      my_override_income: number | null;
      partner_income: number;
      my_weight_pct: number;
      is_manual_weight: number;
    }>('SELECT * FROM couple_settlements ORDER BY month_key DESC LIMIT 12');

    const userName = (await AppSettingsRepository.get(db, 'profile_name')) || DEFAULT_SENDER_NAME;
    // Metas do casal: só o que é dos dois (nome, alvo, prazo e o MEU aporte)
    const coupleGoals = CoupleGoalRepository.toSyncItems(
      await CoupleGoalRepository.getAllIncludingDeleted(db)
    );

    // Acertos por lote confirmados/desfeitos neste aparelho (os espelhos não voltam)
    const closures = closuresToSyncItems(await ClosureRepository.getAll(db));

    return {
      version: COUPLE_SYNC_PAYLOAD_VERSION,
      coupleGoals,
      closures,
      household: await HouseholdRepository.toSyncItem(db, role),
      houseBudgets: await HouseBudgetRepository.getAllIncludingDeleted(db),
      senderRole: role,
      senderName: userName,
      exportedAt: Date.now(),
      months: settlementRows.map((s) => ({
        monthKey: s.month_key,
        effectiveIncome: s.my_override_income ?? s.my_calculated_income,
        manualWeightOverride: s.is_manual_weight === 1 ? s.my_weight_pct : undefined,
        partnerIncome: s.partner_income,
      })),
      sharedTransactions: txRows.map((tx) => ({
        id: tx.id,
        title: tx.title,
        amount: tx.amount,
        date: tx.date,
        classification: tx.classification,
        categoryName: tx.category_name,
        categoryColor: tx.category_color,
        categoryIcon: tx.category_icon,
        subcategory: tx.subcategory ?? undefined,
        paidBy: (tx.paid_by as 'me' | 'partner') ?? 'me',
        settlementId: tx.settlement_id ?? undefined,
        createdAt: tx.created_at,
        updatedAt: tx.updated_at,
        customMyWeightPct: tx.custom_my_weight_pct,
        customPartnerWeightPct: tx.custom_partner_weight_pct,
        houseFunding: isHouseFunding(tx.house_funding) ? tx.house_funding : null,
      })),
      deletedSharedTransactions: tombstoneRows.map((t) => ({
        id: t.id,
        isDeleted: true as const,
        updatedAt: t.deleted_at,
      })),
    };
  },

  /**
   * Sincronização completa bidirecional Single-Writer E2EE:
   * 1. Gera e encripta o arquivo local do usuário (ex: couple_sync_userA.enc) e envia ao Google Drive.
   * 2. Baixa o arquivo do parceiro (ex: couple_sync_userB.enc), decifra com a chave E2EE e mescla no SQLite.
   *
   * Só "o parceiro ainda não enviou o arquivo" conta como sucesso sem dados. Qualquer
   * outra falha (rede, HTTP, arquivo corrompido, chave errada, erro no merge) rejeita,
   * mantém `pending_couple_sync = '1'` e não mexe em `last_couple_sync_date`.
   */
  async syncNow(
    db: SQLiteDatabase,
    accessToken: string,
    /** Pasta do app na conta Google conectada; sem ela, vale a gravada no pareamento */
    driveFolderId?: string
  ): Promise<CoupleSyncResult> {
    const meta = await this.getSyncMetadata(db);
    const folderId = driveFolderId ?? meta.folderId;
    if (!meta.isPaired || !meta.deviceRole || !folderId) {
      throw new Error('Dispositivo não pareado para sincronização do casal.');
    }

    const secretKey = await AppSettingsRepository.get(db, 'couple_secret_key');
    if (!secretKey) {
      throw new Error('Chave criptográfica do casal ausente.');
    }

    const partner = meta.partnerName || 'a outra pessoa';
    // Single-Writer: arquivo local e arquivo remoto do parceiro
    const myFileName =
      meta.deviceRole === 'userA' ? 'couple_sync_userA.enc' : 'couple_sync_userB.enc';
    const partnerFileName =
      meta.deviceRole === 'userA' ? 'couple_sync_userB.enc' : 'couple_sync_userA.enc';

    try {
      // 1. Exporta, criptografa e envia o arquivo exclusivo deste aparelho
      const localPayload = await this.buildLocalSyncPayload(db, meta.deviceRole);
      const envelope = await this.encryptPayload(localPayload, secretKey);
      try {
        await this.uploadEncryptedFile(accessToken, folderId, myFileName, JSON.stringify(envelope));
      } catch (err) {
        throw new Error(
          `Não foi possível enviar seus dados ao Google Drive. Verifique a conexão e tente de novo. (${errorDetail(err)})`
        );
      }

      // 2. Baixa o arquivo do parceiro (null = ainda não enviou: não é erro)
      let partnerEnvelopeJson: string | null;
      try {
        partnerEnvelopeJson = await this.downloadEncryptedFile(accessToken, folderId, partnerFileName);
      } catch (err) {
        throw new Error(
          `Não foi possível baixar os dados de ${partner} do Google Drive. Verifique a conexão e tente de novo. (${errorDetail(err)})`
        );
      }

      const merged = partnerEnvelopeJson
        ? await this.openAndMerge(db, partnerEnvelopeJson, secretKey, meta.deviceRole, partner)
        : { mergedCount: 0, closures: null, conflicts: 0 };

      // Sucesso: limpa a pendência
      await AppSettingsRepository.set(db, 'pending_couple_sync', '0');
      await AppSettingsRepository.set(db, 'last_couple_sync_date', new Date().toISOString());

      return {
        uploadedCount: localPayload.sharedTransactions.length,
        ...merged,
      };
    } catch (err) {
      await AppSettingsRepository.set(db, 'pending_couple_sync', '1');
      throw err;
    }
  },

  /** Abre o pacote cifrado da outra pessoa e mescla. Erro no merge desfaz tudo e sobe com a mensagem original. */
  async openAndMerge(
    db: SQLiteDatabase,
    envelopeJson: string,
    secretKey: string,
    myRole: 'userA' | 'userB',
    partner: string
  ): Promise<Omit<CoupleSyncResult, 'uploadedCount'>> {
    let payload: CoupleSyncPayload;
    try {
      payload = await this.decryptEnvelope(JSON.parse(envelopeJson) as EncryptedSyncEnvelope, secretKey);
    } catch {
      throw new Error(
        `Não foi possível abrir o arquivo de ${partner}: a chave do casal não confere ou o arquivo está corrompido. Se continuar, refaça o pareamento.`
      );
    }
    if (payload.senderRole === myRole) {
      throw new Error(`Este arquivo saiu deste celular. Escolha o que ${partner} enviou.`);
    }
    const out: { closures?: ClosureMergeSummary; conflicts?: number } = {};
    const mergedCount = await this.mergePartnerPayload(db, payload, out);
    return { mergedCount, closures: out.closures ?? null, conflicts: out.conflicts ?? 0 };
  },

  /**
   * Sincronizar sem o Drive (contas Google diferentes, ou nenhuma): o mesmo pacote cifrado
   * vai num arquivo, por onde a pessoa quiser. Só abre no aparelho pareado.
   */
  async exportForPartner(db: SQLiteDatabase): Promise<string> {
    const { deviceRole, secretKey } = await this.requirePairing(db);
    return JSON.stringify(await this.encryptPayload(await this.buildLocalSyncPayload(db, deviceRole), secretKey));
  },

  /** Recebe o arquivo gerado por `exportForPartner` no outro aparelho. */
  async importFromPartner(db: SQLiteDatabase, envelopeJson: string): Promise<CoupleSyncResult> {
    const { deviceRole, secretKey, partnerName } = await this.requirePairing(db);
    const merged = await this.openAndMerge(db, envelopeJson, secretKey, deviceRole, partnerName);
    await AppSettingsRepository.set(db, 'last_couple_sync_date', new Date().toISOString());
    return { uploadedCount: 0, ...merged };
  },

  async requirePairing(
    db: SQLiteDatabase
  ): Promise<{ deviceRole: 'userA' | 'userB'; secretKey: string; partnerName: string }> {
    const meta = await this.getSyncMetadata(db);
    const secretKey = await AppSettingsRepository.get(db, 'couple_secret_key');
    if (!meta.isPaired || !meta.deviceRole || !secretKey) {
      throw new Error('Este celular ainda não está conectado ao da outra pessoa.');
    }
    return { deviceRole: meta.deviceRole, secretKey, partnerName: meta.partnerName || 'a outra pessoa' };
  },

  /**
   * Convite deste aparelho: gera a chave e já grava o pareamento daqui (o outro lado grava ao
   * ler). Chamado de novo, devolve o mesmo convite: trocar a chave desconectaria quem já leu.
   */
  async createInvite(db: SQLiteDatabase): Promise<string> {
    const meta = await this.getSyncMetadata(db);
    let secretKey = await AppSettingsRepository.get(db, 'couple_secret_key');
    if (!meta.isPaired || !secretKey) {
      secretKey = this.generateSecretKey();
      await this.setPairingInfo(db, {
        coupleSecretKey: secretKey,
        folderId: DRIVE_FOLDER_PENDING,
        partnerName: '',
        deviceRole: 'userA',
      });
    }
    const invite: CouplePairingInfo = {
      coupleSecretKey: secretKey,
      folderId: DRIVE_FOLDER_PENDING,
      partnerName: (await AppSettingsRepository.get(db, 'profile_name'))?.trim() || 'parceiro(a)',
      // Papel de quem convida: quem lê assume o outro
      deviceRole: meta.deviceRole ?? 'userA',
    };
    return JSON.stringify(invite);
  },

  /** Lê o convite do outro aparelho e devolve o nome de quem convidou. */
  async acceptInvite(db: SQLiteDatabase, text: string): Promise<string> {
    let invite: Partial<CouplePairingInfo>;
    try {
      // O convite pode ter vindo dentro de uma mensagem: pega só o trecho dele
      invite = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as Partial<CouplePairingInfo>;
    } catch {
      throw new Error('Este não é um convite do Pão Duro.');
    }
    if (!invite.coupleSecretKey || !isValidKey(invite.coupleSecretKey)) {
      throw new Error('Este não é um convite do Pão Duro.');
    }
    if (invite.coupleSecretKey === (await AppSettingsRepository.get(db, 'couple_secret_key'))) {
      throw new Error('Este convite é deste celular (ou já foi lido aqui). Leia-o no celular da outra pessoa.');
    }
    const partnerName = invite.partnerName?.trim() || 'parceiro(a)';
    await this.setPairingInfo(db, {
      coupleSecretKey: invite.coupleSecretKey,
      folderId: invite.folderId || DRIVE_FOLDER_PENDING,
      partnerName,
      deviceRole: invite.deviceRole === 'userB' ? 'userA' : 'userB',
    });
    return partnerName;
  },

  /**
   * Mescla os dados do parceiro no banco SQLite local de forma atômica e consistente.
   * - Gastos em comum: upsert pela edição mais recente (`updatedAt`) e tombstones.
   * - Item travado por acerto confirmado aqui não muda: vira conflito (`out.conflicts`).
   * - O merge nunca associa a conta padrão da categoria: só mexe em saldo quando a
   *   edição é de um lançamento que este aparelho já tinha vinculado a uma conta.
   */
  async mergePartnerPayload(
    db: SQLiteDatabase,
    partnerPayload: CoupleSyncPayload,
    /** Recebe o resumo da mescla dos acertos e o número de conflitos */
    out?: { closures?: ClosureMergeSummary; conflicts?: number }
  ): Promise<number> {
    let affected = 0;
    let conflicts = 0;

    await db.withTransactionAsync(async () => {
      // 0. Como a casa funciona: vem antes dos gastos, que dependem de quem tem a renda
      await HouseholdRepository.setPartnerPayloadVersion(db, partnerPayload.version);
      if (await HouseholdRepository.mergeFromPartnerWithinTransaction(db, partnerPayload.household, partnerPayload.senderRole)) {
        affected++;
      }
      const household = await HouseholdRepository.get(db);
      // Quem convidou só descobre o nome da outra pessoa aqui
      const senderName = partnerPayload.senderName?.trim();
      if (senderName && senderName !== DEFAULT_SENDER_NAME) {
        await AppSettingsRepository.set(db, 'couple_partner_name', senderName);
      }

      // 1. Renda da outra pessoa em todos os meses recebidos. Mês quitado guarda a
      //    renda, mas os pesos e o líquido do acerto confirmado ficam como estão.
      for (const m of partnerPayload.months ?? []) {
        const income = roundTo2Decimals(m.effectiveIncome);
        const existing = await db.getFirstAsync<{ status: string; partner_income: number }>(
          'SELECT status, partner_income FROM couple_settlements WHERE month_key = ?',
          [m.monthKey]
        );
        if (existing && roundTo2Decimals(existing.partner_income) === income) continue;
        if (existing?.status === 'settled') {
          await db.runAsync(
            'UPDATE couple_settlements SET partner_income = ?, updated_at = ? WHERE month_key = ?',
            [income, Date.now(), m.monthKey]
          );
        } else {
          await SharedExpenseRepository.updateSettlementWeights(db, m.monthKey, { partnerIncome: income });
        }
      }

      // 2. Exclusões (tombstones). Pacote v3 não tem.
      const tombstones = [
        ...(partnerPayload.deletedSharedTransactions ?? []),
        ...partnerPayload.sharedTransactions
          .filter((t) => t.isDeleted)
          .map((t) => ({ id: t.id, updatedAt: t.updatedAt ?? t.createdAt })),
      ];
      const lockedDeletes: string[] = [];
      for (const t of tombstones) {
        const local = await db.getFirstAsync<{ is_shared: number; settlement_id: string | null; updated_at: number }>(
          'SELECT is_shared, settlement_id, COALESCE(updated_at, created_at) AS updated_at FROM transactions WHERE id = ?',
          [t.id]
        );
        // Ausente, já não é em comum aqui, ou editado aqui depois da exclusão: fica
        if (!local || local.is_shared !== 1 || local.updated_at > t.updatedAt) continue;
        if (local.settlement_id) {
          lockedDeletes.push(t.id);
          continue;
        }
        await TransactionRepository.deleteWithinTransaction(db, t.id);
        affected++;
      }

      // 3. Inserções e edições
      const defaultCatRow = await db.getFirstAsync<{ id: string }>(
        "SELECT id FROM categories WHERE classification = 'despesa_variavel' AND is_active = 1 LIMIT 1"
      );
      const fallbackCatId = defaultCatRow?.id || 'cat-diversos';
      const insertedIds: string[] = [];
      type PartnerEdit = Parameters<typeof TransactionRepository.applyPartnerEditWithinTransaction>;
      const lockedEdits: [PartnerEdit[1], PartnerEdit[2]][] = [];

      for (const item of partnerPayload.sharedTransactions) {
        if (item.isDeleted) continue;
        // Lançado pelo parceiro como "eu paguei" lá é "a outra pessoa pagou" aqui
        const localPaidBy: 'me' | 'partner' = item.paidBy === 'me' ? 'partner' : 'me';
        const classification = isExpense(item.classification) ? item.classification : 'despesa_variavel';
        const incomingUpdatedAt = item.updatedAt ?? item.createdAt;
        const existing = await db.getFirstAsync<{ is_shared: number; updated_at: number }>(
          'SELECT is_shared, COALESCE(updated_at, created_at) AS updated_at FROM transactions WHERE id = ?',
          [item.id]
        );

        if (!existing) {
          // Excluído aqui depois da última edição de lá: não ressuscita
          const tomb = await db.getFirstAsync<{ deleted_at: number }>(
            'SELECT deleted_at FROM sync_tombstones WHERE id = ?',
            [item.id]
          );
          if (tomb && tomb.deleted_at >= incomingUpdatedAt) continue;

          const matchedCat = await db.getFirstAsync<{ id: string; name: string; icon: string; color: string }>(
            'SELECT id, name, icon, color FROM categories WHERE name = ? LIMIT 1',
            [item.categoryName]
          );
          // resolveAccount: false — o gasto do outro aparelho nunca puxa a conta padrão daqui.
          // Só o pago com a conta da casa sai de uma conta: a escolhida por quem tem a renda.
          const houseFunding = isHouseFunding(item.houseFunding) ? item.houseFunding : undefined;
          const accountId = houseFunding
            ? resolveSyncedHouseAccount({ household, paidBy: localPaidBy, funding: houseFunding, changed: true })
            : null;
          await TransactionRepository.insertWithinTransaction(
            db,
            {
              id: item.id,
              title: item.title,
              amount: item.amount,
              date: item.date,
              classification,
              categoryId: matchedCat?.id || fallbackCatId,
              categoryName: matchedCat?.name || item.categoryName,
              categoryIcon: matchedCat?.icon || item.categoryIcon || 'people',
              categoryColor: matchedCat?.color || item.categoryColor || '#6366F1',
              subcategory: item.subcategory,
              isShared: true,
              paidBy: localPaidBy,
              customMyWeightPct: mirroredMyPct(item),
              houseFunding,
              accountId: accountId ?? undefined,
              settlementId: item.settlementId,
              createdAt: item.createdAt,
            },
            { resolveAccount: false, fromPartner: true }
          );
          await db.runAsync('UPDATE transactions SET updated_at = ? WHERE id = ?', [incomingUpdatedAt, item.id]);
          insertedIds.push(item.id);
          affected++;
          continue;
        }

        // Já existe: só a edição mais recente vence (e só enquanto for gasto em comum aqui)
        if (existing.is_shared !== 1 || incomingUpdatedAt <= existing.updated_at) continue;
        const edit: PartnerEdit[2] = {
          title: item.title,
          amount: item.amount,
          date: item.date,
          classification,
          subcategory: item.subcategory,
          paidBy: localPaidBy,
          customMyWeightPct: mirroredMyPct(item) ?? null,
          houseFunding: item.houseFunding === null || isHouseFunding(item.houseFunding) ? item.houseFunding : undefined,
          updatedAt: incomingUpdatedAt,
        };
        const status = await TransactionRepository.applyPartnerEditWithinTransaction(db, item.id, edit);
        if (status === 'locked') lockedEdits.push([item.id, edit]);
        else if (status === 'applied') affected++;
      }

      // 3b. Acertos por lote (v3): espelha os da outra pessoa e registra conflitos
      if (Array.isArray(partnerPayload.closures)) {
        const closureSummary = await ClosureRepository.mergeFromPartnerWithinTransaction(
          db,
          partnerPayload.closures
        );
        if (out) out.closures = closureSummary;
        // Item novo que chegou vinculado a um lote que não entrou aqui (conflito) fica em aberto
        for (let i = 0; i < insertedIds.length; i += 500) {
          const chunk = insertedIds.slice(i, i + 500);
          await db.runAsync(
            `UPDATE transactions SET settlement_id = NULL
             WHERE id IN (${chunk.map(() => '?').join(', ')})
               AND settlement_id IS NOT NULL
               AND settlement_id NOT IN (SELECT id FROM closures WHERE status = 'confirmed')
               AND settlement_id NOT IN (SELECT id FROM couple_settlements WHERE status = 'settled')`,
            chunk
          );
        }
      }

      // 3c. O que estava travado pode ter sido liberado por um acerto desfeito acima
      for (const id of lockedDeletes) {
        const row = await db.getFirstAsync<{ settlement_id: string | null }>(
          'SELECT settlement_id FROM transactions WHERE id = ?',
          [id]
        );
        if (!row) continue;
        if (row.settlement_id) {
          conflicts++;
          continue;
        }
        await TransactionRepository.deleteWithinTransaction(db, id);
        affected++;
      }
      for (const [id, edit] of lockedEdits) {
        const status = await TransactionRepository.applyPartnerEditWithinTransaction(db, id, edit);
        if (status === 'locked') conflicts++;
        else if (status === 'applied') affected++;
      }

      // 4. Metas do casal: aporte do outro + edição mais recente vence
      if (Array.isArray(partnerPayload.coupleGoals)) {
        affected += await CoupleGoalRepository.mergeFromPartnerWithinTransaction(
          db,
          partnerPayload.coupleGoals
        );
      }

      // 5. Orçamento da casa: última edição de cada teto vence
      if (Array.isArray(partnerPayload.houseBudgets)) {
        affected += await HouseBudgetRepository.mergeFromPartnerWithinTransaction(db, partnerPayload.houseBudgets);
      }
    });

    if (out) out.conflicts = conflicts;
    return affected;
  },

  /**
   * Realiza upload de arquivo cifrado (.enc) no Google Drive. Resposta não-OK lança erro.
   */
  async uploadEncryptedFile(
    accessToken: string,
    folderId: string,
    fileName: string,
    content: string
  ): Promise<void> {
    const q = encodeURIComponent(
      `name = '${fileName}' and '${folderId}' in parents and trashed = false`
    );
    const searchUrl = `${GDRIVE_CONFIG.DRIVE_API_BASE}/files?q=${q}&fields=files(id,name)`;
    const searchRes = await fetch(searchUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!searchRes.ok) {
      throw new Error(`Google Drive respondeu ${searchRes.status} ao procurar o arquivo.`);
    }

    const data = (await searchRes.json()) as { files?: { id: string }[] };
    const existingFileId = data.files && data.files.length > 0 ? data.files[0].id : null;

    let res: Response;
    if (existingFileId) {
      const updateUrl = `${GDRIVE_CONFIG.UPLOAD_API_BASE}/files/${existingFileId}?uploadType=media`;
      res = await fetch(updateUrl, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: content,
      });
    } else {
      const boundary = 'sync_boundary_' + Date.now();
      const metadata = JSON.stringify({
        name: fileName,
        parents: [folderId],
        mimeType: 'application/json',
      });

      const body =
        `\r\n--${boundary}\r\n` +
        'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
        metadata +
        `\r\n--${boundary}\r\n` +
        'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
        content +
        `\r\n--${boundary}--`;

      const uploadUrl = `${GDRIVE_CONFIG.UPLOAD_API_BASE}/files?uploadType=multipart`;
      res = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body,
      });
    }
    if (!res.ok) {
      throw new Error(`Google Drive respondeu ${res.status} ao enviar o arquivo.`);
    }
  },

  /**
   * Baixa arquivo cifrado (.enc) da pasta do Google Drive.
   * `null` só quando o arquivo não existe (o parceiro ainda não sincronizou);
   * resposta não-OK ou falha de rede lança erro.
   */
  async downloadEncryptedFile(
    accessToken: string,
    folderId: string,
    fileName: string
  ): Promise<string | null> {
    const q = encodeURIComponent(
      `name = '${fileName}' and '${folderId}' in parents and trashed = false`
    );
    const searchUrl = `${GDRIVE_CONFIG.DRIVE_API_BASE}/files?q=${q}&fields=files(id,name)`;
    const searchRes = await fetch(searchUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!searchRes.ok) {
      throw new Error(`Google Drive respondeu ${searchRes.status} ao procurar o arquivo.`);
    }

    const data = (await searchRes.json()) as { files?: { id: string }[] };
    if (!data.files || data.files.length === 0) return null;

    const fileId = data.files[0].id;
    const downloadUrl = `${GDRIVE_CONFIG.DRIVE_API_BASE}/files/${fileId}?alt=media`;
    const downloadRes = await fetch(downloadUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    // Apagado entre a busca e o download: equivale a "ainda não existe"
    if (downloadRes.status === 404) return null;
    if (!downloadRes.ok) {
      throw new Error(`Google Drive respondeu ${downloadRes.status} ao baixar o arquivo.`);
    }
    return downloadRes.text();
  },
};
