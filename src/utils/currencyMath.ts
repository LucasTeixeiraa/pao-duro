/**
 * currencyMath.ts
 * Funções puras em centavos inteiros para cálculo de rateio do casal,
 * proporções ponderadas e acerto de contas sem perda de precisão ou centavos.
 */

export function toCents(val: number): number {
  if (!Number.isFinite(val) || Number.isNaN(val)) return 0;
  return Math.round(val * 100);
}

export function fromCents(cents: number): number {
  return cents / 100;
}

/**
 * Divide um total em parcelas de centavos inteiros. O resto vai para a
 * primeira parcela, então a soma sempre fecha com o total.
 */
export function splitInstallmentCents(totalCents: number, count: number): number[] {
  const n = Math.max(1, Math.round(count));
  const base = Math.floor(totalCents / n);
  const remainder = totalCents - base * n;
  return Array.from({ length: n }, (_, i) => base + (i === 0 ? remainder : 0));
}

export function roundTo2Decimals(val: number): number {
  if (!Number.isFinite(val) || Number.isNaN(val)) return 0;
  return Math.round(val * 100) / 100;
}

export interface ProportionalWeightsResult {
  myWeightPct: number;
  partnerWeightPct: number;
  isManual: boolean;
}

/**
 * Calcula os pesos proporcionais do casal baseados nas rendas mensais.
 * Garante estritamente que myWeightPct + partnerWeightPct === 100.00%.
 */
export function calculateProportionalWeights(
  myIncome: number,
  partnerIncome: number,
  manualMyWeightPct?: number
): ProportionalWeightsResult {
  if (manualMyWeightPct !== undefined && manualMyWeightPct !== null) {
    const clampedMy = Math.max(0, Math.min(100, roundTo2Decimals(manualMyWeightPct)));
    const partner = roundTo2Decimals(100 - clampedMy);
    return {
      myWeightPct: clampedMy,
      partnerWeightPct: partner,
      isManual: true,
    };
  }

  const myCents = Math.max(0, toCents(myIncome));
  const partnerCents = Math.max(0, toCents(partnerIncome));
  const totalCents = myCents + partnerCents;

  if (totalCents <= 0) {
    return {
      myWeightPct: 50,
      partnerWeightPct: 50,
      isManual: false,
    };
  }

  // Multiplica por 10.000 para arredondamento correto em centésimos de porcentagem
  const rawMyPct = (myCents / totalCents) * 100;
  const myWeightPct = roundTo2Decimals(rawMyPct);
  const partnerWeightPct = roundTo2Decimals(100 - myWeightPct);

  return {
    myWeightPct,
    partnerWeightPct,
    isManual: false,
  };
}

export interface FairShareSettlementResult {
  totalShared: number;
  myPaid: number;
  partnerPaid: number;
  myFairShare: number;
  partnerFairShare: number;
  netReceiver: 'me' | 'partner' | 'none';
  netAmount: number;
}

/**
 * Calcula a divisão justa dos gastos em comum e apura o saldo líquido do acerto.
 * Usa a Regra do Resto (partnerFairShareCents = totalSharedCents - myFairShareCents)
 * para garantir soma exata sem perda de centavos.
 */
export function calculateFairShareAndSettlement(
  myPaid: number,
  partnerPaid: number,
  myWeightPct: number
): FairShareSettlementResult {
  const myPaidCents = toCents(myPaid);
  const partnerPaidCents = toCents(partnerPaid);
  const totalSharedCents = myPaidCents + partnerPaidCents;

  const myWeightFraction = Math.max(0, Math.min(100, myWeightPct)) / 100;
  const myFairShareCents = Math.round(totalSharedCents * myWeightFraction);
  const partnerFairShareCents = totalSharedCents - myFairShareCents;

  const netCents = myPaidCents - myFairShareCents;

  let netReceiver: 'me' | 'partner' | 'none' = 'none';
  let netAmount = 0;

  if (netCents > 0) {
    netReceiver = 'me';
    netAmount = fromCents(netCents);
  } else if (netCents < 0) {
    netReceiver = 'partner';
    netAmount = fromCents(Math.abs(netCents));
  }

  return {
    totalShared: fromCents(totalSharedCents),
    myPaid: fromCents(myPaidCents),
    partnerPaid: fromCents(partnerPaidCents),
    myFairShare: fromCents(myFairShareCents),
    partnerFairShare: fromCents(partnerFairShareCents),
    netReceiver,
    netAmount,
  };
}
